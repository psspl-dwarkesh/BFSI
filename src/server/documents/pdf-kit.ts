// A small layout layer over pdf-lib (MIT) for the documents the portal issues: a branded header, sections, two-column
// key/value grids, tables and wrapped paragraphs, with automatic page breaks and a footer on every page.
// Standard PDF fonts only (no font files to ship), so text is reduced to the WinAnsi character set: "₹" becomes "Rs."
// and anything else outside it is dropped. Documents are therefore English.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';

const A4 = { w: 595.28, h: 841.89 };
const M = { x: 48, top: 56, bottom: 64 };
const BRAND = rgb(0x0b / 255, 0x3c / 255, 0x5d / 255);
const INK = rgb(0.11, 0.13, 0.16);
const MUTED = rgb(0.38, 0.42, 0.47);
const RULE = rgb(0.85, 0.87, 0.9);
const BAND = rgb(0.95, 0.96, 0.98);

/** Keeps text printable in a standard PDF font. */
export function pdfSafe(text: string): string {
  return text
    .replace(/₹\s?/g, 'Rs. ')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
    .replace(/[  ]/g, ' ')
    .replace(/[^\x20-\x7E¡-ÿ\n]/g, '');
}

export function rupees(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return '-';
  return `Rs. ${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function day(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export type Column = { header: string; width: number; align?: 'left' | 'right' };

export class PdfWriter {
  private doc!: PDFDocument;
  private page!: PDFPage;
  private regular!: PDFFont;
  private bold!: PDFFont;
  private y = 0;
  private pages: PDFPage[] = [];
  private readonly meta: { title: string; reference: string; issuedOn: string; issuer: string; footer: string };

  private constructor(meta: { title: string; reference: string; issuedOn: string; issuer: string; footer: string }) {
    this.meta = meta;
  }

  static async create(meta: { title: string; reference: string; issuedOn: string; issuer: string; footer: string }): Promise<PdfWriter> {
    const w = new PdfWriter(meta);
    w.doc = await PDFDocument.create();
    w.doc.setTitle(pdfSafe(`${meta.title} ${meta.reference}`));
    w.doc.setAuthor(pdfSafe(meta.issuer));
    w.doc.setCreator(pdfSafe(meta.issuer));
    w.doc.setProducer(pdfSafe(meta.issuer));
    w.doc.setCreationDate(new Date());
    w.regular = await w.doc.embedFont(StandardFonts.Helvetica);
    w.bold = await w.doc.embedFont(StandardFonts.HelveticaBold);
    w.newPage(true);
    return w;
  }

  private get width() { return A4.w - 2 * M.x; }

  private newPage(first: boolean) {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.pages.push(this.page);
    if (first) {
      this.page.drawRectangle({ x: 0, y: A4.h - 96, width: A4.w, height: 96, color: BRAND });
      this.page.drawText(pdfSafe(this.meta.issuer), { x: M.x, y: A4.h - 44, size: 18, font: this.bold, color: rgb(1, 1, 1) });
      this.page.drawText(pdfSafe(this.meta.title), { x: M.x, y: A4.h - 70, size: 12, font: this.regular, color: rgb(0.85, 0.92, 0.97) });
      const ref = pdfSafe(this.meta.reference);
      const issued = pdfSafe(`Issued ${this.meta.issuedOn}`);
      this.page.drawText(ref, { x: A4.w - M.x - this.bold.widthOfTextAtSize(ref, 12), y: A4.h - 44, size: 12, font: this.bold, color: rgb(1, 1, 1) });
      this.page.drawText(issued, { x: A4.w - M.x - this.regular.widthOfTextAtSize(issued, 10), y: A4.h - 70, size: 10, font: this.regular, color: rgb(0.85, 0.92, 0.97) });
      this.y = A4.h - 96 - 28;
    } else {
      const head = pdfSafe(`${this.meta.title} · ${this.meta.reference}`);
      this.page.drawText(head, { x: M.x, y: A4.h - 36, size: 9, font: this.regular, color: MUTED });
      this.page.drawLine({ start: { x: M.x, y: A4.h - 44 }, end: { x: A4.w - M.x, y: A4.h - 44 }, thickness: 0.6, color: RULE });
      this.y = A4.h - M.top - 8;
    }
  }

  private ensure(height: number) {
    if (this.y - height < M.bottom) this.newPage(false);
  }

  private wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const out: string[] = [];
    for (const para of pdfSafe(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
        if (line) out.push(line);
        // A single word wider than the column is cut, never allowed to run off the page.
        let rest = word;
        while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
          let cut = rest.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut -= 1;
          out.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
      }
      out.push(line);
    }
    return out;
  }

  heading(text: string) {
    this.ensure(40);
    this.y -= 10;
    this.page.drawText(pdfSafe(text).toUpperCase(), { x: M.x, y: this.y, size: 9.5, font: this.bold, color: BRAND });
    this.y -= 6;
    this.page.drawLine({ start: { x: M.x, y: this.y }, end: { x: A4.w - M.x, y: this.y }, thickness: 0.8, color: BRAND });
    this.y -= 14;
  }

  paragraph(text: string, opts: { size?: number; muted?: boolean; bold?: boolean } = {}) {
    const size = opts.size ?? 9.5;
    const font = opts.bold ? this.bold : this.regular;
    for (const line of this.wrap(text, font, size, this.width)) {
      this.ensure(size + 4);
      this.page.drawText(line, { x: M.x, y: this.y, size, font, color: opts.muted ? MUTED : INK });
      this.y -= size + 4;
    }
    this.y -= 4;
  }

  /** Label/value pairs in two columns. */
  keyValues(items: Array<[string, string]>) {
    const colW = this.width / 2 - 8;
    const labelW = 112;
    for (let i = 0; i < items.length; i += 2) {
      const pair = items.slice(i, i + 2).map(([label, value]) => ({
        label: this.wrap(label, this.regular, 8.5, labelW - 6), value: this.wrap(value || '-', this.bold, 9.5, colW - labelW),
      }));
      const rows = Math.max(...pair.map((p) => Math.max(p.label.length, p.value.length)));
      const h = rows * 12 + 6;
      this.ensure(h);
      pair.forEach((p, k) => {
        const x = M.x + k * (colW + 16);
        p.label.forEach((t, r) => this.page.drawText(t, { x, y: this.y - r * 12, size: 8.5, font: this.regular, color: MUTED }));
        p.value.forEach((t, r) => this.page.drawText(t, { x: x + labelW, y: this.y - r * 12, size: 9.5, font: this.bold, color: INK }));
      });
      this.y -= h;
    }
    this.y -= 4;
  }

  /** A table; widths are fractions of the text width and must add up to 1. */
  table(columns: Column[], rows: string[][], opts: { totalRow?: string[] } = {}) {
    const widths = columns.map((c) => c.width * this.width);
    const drawRow = (cells: string[], font: PDFFont, fill: RGB | null, color: RGB) => {
      const wrapped = cells.map((c, i) => this.wrap(c || '', font, 9, widths[i] - 10));
      const h = Math.max(...wrapped.map((w) => w.length)) * 11.5 + 8;
      this.ensure(h);
      if (fill) this.page.drawRectangle({ x: M.x, y: this.y - h + 9, width: this.width, height: h, color: fill });
      let x = M.x;
      wrapped.forEach((lines, i) => {
        lines.forEach((t, r) => {
          const tw = font.widthOfTextAtSize(t, 9);
          const tx = columns[i].align === 'right' ? x + widths[i] - 5 - tw : x + 5;
          this.page.drawText(t, { x: tx, y: this.y - r * 11.5, size: 9, font, color });
        });
        x += widths[i];
      });
      this.y -= h;
      this.page.drawLine({ start: { x: M.x, y: this.y + 9 }, end: { x: A4.w - M.x, y: this.y + 9 }, thickness: 0.5, color: RULE });
    };
    drawRow(columns.map((c) => c.header), this.bold, BAND, BRAND);
    for (const row of rows) drawRow(row, this.regular, null, INK);
    if (opts.totalRow) drawRow(opts.totalRow, this.bold, BAND, INK);
    this.y -= 8;
  }

  spacer(height = 8) { this.y -= height; }

  async finish(): Promise<Uint8Array> {
    const total = this.pages.length;
    this.pages.forEach((p, i) => {
      p.drawLine({ start: { x: M.x, y: 44 }, end: { x: A4.w - M.x, y: 44 }, thickness: 0.6, color: RULE });
      for (const [k, line] of this.wrap(this.meta.footer, this.regular, 7.5, this.width - 60).entries()) {
        p.drawText(line, { x: M.x, y: 32 - k * 9, size: 7.5, font: this.regular, color: MUTED });
      }
      const n = `Page ${i + 1} of ${total}`;
      p.drawText(n, { x: A4.w - M.x - this.regular.widthOfTextAtSize(n, 7.5), y: 32, size: 7.5, font: this.regular, color: MUTED });
    });
    return this.doc.save();
  }
}
