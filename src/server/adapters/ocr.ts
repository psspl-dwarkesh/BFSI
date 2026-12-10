// Document reading for automated intake (§6.2, CLM-02). Open-source engines only, no paid service and no API key:
//   photos      tesseract.js (Apache-2.0) with the English LSTM model shipped in @tesseract.js-data/eng, after sharp
//               straightens, greys and sizes the image
//   PDFs        the text layer through unpdf (MIT, pdf.js). A scanned PDF has no text layer, so its first pages are
//               drawn with @napi-rs/canvas and read like photos
//   text files  read as they are
// The result is raw text with line confidences. engines/doc-reading.ts turns it into fields; nothing here knows what a
// discharge summary is. One tesseract worker per server process, created on first use and reused.

import type { OcrLine, OcrReading } from '../engines/doc-reading.ts';

export type { OcrLine, OcrReading } from '../engines/doc-reading.ts';

const OCR_TIMEOUT_MS = 25_000;
const MAX_OCR_PAGES = 3;
const MIN_PDF_TEXT = 40;
const MAX_SIDE = 2400;
const MIN_SIDE = 1000;
const ENGINE = 'tesseract.js 7 (eng LSTM)';

type TesseractWorker = Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>>;
let workerPromise: Promise<TesseractWorker> | null = null;

async function ocrWorker(): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const [{ createWorker, OEM }, eng, path] = await Promise.all([import('tesseract.js'), import('@tesseract.js-data/eng'), import('node:path')]);
      const langDir = (eng as unknown as { default?: { langPath: string }; langPath?: string });
      const base = langDir.default?.langPath ?? langDir.langPath ?? '';
      // The integer LSTM model is a quarter of the size of the default one and reads printed bills as well.
      return createWorker('eng', OEM.LSTM_ONLY, { langPath: path.join(path.dirname(base), '4.0.0_best_int'), gzip: true, cacheMethod: 'none' });
    })().catch((error: unknown) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

async function resetWorker() {
  const pending = workerPromise;
  workerPromise = null;
  if (pending) await pending.then((w) => w.terminate()).catch(() => undefined);
}

/** Stops the OCR worker thread so a script or test process can exit. The server never needs to call this. */
export async function closeOcr(): Promise<void> {
  await resetWorker();
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('ocr_timeout')), ms); });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Straightens (EXIF), greys, stretches contrast and sizes the image so small text is big enough to read. */
async function prepareImage(bytes: Uint8Array): Promise<{ png: Buffer; width: number; height: number }> {
  const { default: sharp } = await import('sharp');
  const base = sharp(bytes, { failOn: 'none', limitInputPixels: 80_000_000 }).rotate();
  const meta = await base.metadata();
  const w = meta.autoOrient?.width ?? meta.width ?? 0;
  const h = meta.autoOrient?.height ?? meta.height ?? 0;
  const longest = Math.max(w, h);
  const target = longest > MAX_SIDE ? MAX_SIDE : longest > 0 && longest < MIN_SIDE ? 1600 : null;
  const sized = target ? base.resize({ width: w >= h ? target : undefined, height: h > w ? target : undefined }) : base;
  const { data, info } = await sized.grayscale().normalise().png().toBuffer({ resolveWithObject: true });
  return { png: data, width: info.width, height: info.height };
}

async function ocrImage(bytes: Uint8Array, page: number): Promise<{ lines: OcrLine[]; confidence: number }> {
  const image = await prepareImage(bytes);
  const worker = await ocrWorker();
  let data: Awaited<ReturnType<TesseractWorker['recognize']>>['data'];
  try {
    ({ data } = await withTimeout(worker.recognize(image.png, {}, { text: true, blocks: true }), OCR_TIMEOUT_MS));
  } catch (error) {
    // A stuck job would hold every upload behind it: start a fresh worker next time.
    await resetWorker();
    throw error;
  }
  const pct = (v: number, of: number) => Math.round((v / Math.max(1, of)) * 1000) / 10;
  const lines: OcrLine[] = [];
  for (const block of data.blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const text = line.text.replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const { x0, y0, x1, y1 } = line.bbox;
        lines.push({
          text, confidence: Math.round(line.confidence) / 100, page,
          box: [pct(x0, image.width), pct(y0, image.height), pct(x1 - x0, image.width), pct(y1 - y0, image.height)],
        });
      }
    }
  }
  return { lines, confidence: Math.round(data.confidence) / 100 };
}

function meanOf(lines: OcrLine[]): number {
  const weight = lines.reduce((n, l) => n + l.text.length, 0);
  if (!weight) return 0;
  return Math.round((lines.reduce((n, l) => n + l.confidence * l.text.length, 0) / weight) * 100) / 100;
}

function result(method: OcrReading['method'], engine: string, lines: OcrLine[], pages: number, started: number, error?: string): OcrReading {
  return { engine, method, text: lines.map((l) => l.text).join('\n'), lines, meanConfidence: meanOf(lines), pages, ms: Date.now() - started, ...(error ? { error } : {}) };
}

async function readPdf(bytes: Uint8Array, started: number): Promise<OcrReading> {
  const { getDocumentProxy, extractText, renderPageAsImage } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const pages = Array.isArray(text) ? text : [text];
  const digital = pages.flatMap((pageText, i) => pageText.split(/\r?\n/).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
    .map((t): OcrLine => ({ text: t, confidence: 0.99, box: null, page: i + 1 })));
  if (digital.reduce((n, l) => n + l.text.length, 0) >= MIN_PDF_TEXT) return result('pdf_text', 'pdf.js text layer (unpdf)', digital, totalPages, started);

  // Scanned: draw the first pages and read them like photos.
  const lines: OcrLine[] = [];
  for (let page = 1; page <= Math.min(totalPages, MAX_OCR_PAGES); page += 1) {
    const png = await renderPageAsImage(pdf, page, { canvasImport: () => import('@napi-rs/canvas'), scale: 2 });
    lines.push(...(await ocrImage(new Uint8Array(png), page)).lines);
  }
  return result('pdf_ocr', `${ENGINE} on scanned PDF`, lines, totalPages, started);
}

/**
 * Reads the text of an uploaded document. Never throws: a file that cannot be read comes back with method 'none' and
 * an error code, and the intake rules treat it as unreadable so a person or a clearer copy takes over.
 */
export async function readDocument(bytes: Uint8Array, mime: string): Promise<OcrReading> {
  const started = Date.now();
  try {
    if (mime === 'text/plain') {
      const lines = new TextDecoder('utf-8', { fatal: false }).decode(bytes).split(/\r?\n/).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
        .map((t): OcrLine => ({ text: t, confidence: 1, box: null, page: 1 }));
      return result('plain_text', 'text file', lines, 1, started);
    }
    if (mime === 'application/pdf') return await readPdf(bytes, started);
    if (mime.startsWith('image/')) {
      const { lines } = await ocrImage(bytes, 1);
      return result('image_ocr', ENGINE, lines, 1, started);
    }
    return result('none', 'none', [], 0, started, 'unsupported_type');
  } catch (error) {
    const code = error instanceof Error && error.message === 'ocr_timeout' ? 'timeout' : 'read_failed';
    // tesseract.js rejects with plain strings, so keep whatever came back rather than dropping it.
    const message = error instanceof Error ? `${error.message} ${error.stack?.split('\n')[1]?.trim() ?? ''}` : String(error);
    console.error('[ocr] could not read document', { mime, code, message: message.slice(0, 400) });
    return result('none', ENGINE, [], 0, started, code);
  }
}
