'use client';

// Fill a claim from photos (C3): the photo sections of the claim form. Health papers are read to fill the form; damage
// photos get a suggestion of damaged parts. Either way the customer checks and changes everything before submitting,
// and the photos are added to the claim's documents on submit. Server side: ./photo-actions.ts.

import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Button, Icon, Select } from '@/ui';
import type { DamageSuggestionView, FillState, HealthDocType, HealthFillView } from '@/server/domain/claims/photo-fill';
import { addDamagePhoto, addHealthPhoto, refreshHealthFill, suggestDamage } from './photo-actions';
import { preparePhoto } from './photo-prep';
import { DAMAGE_PANELS, SEVERITIES } from './panels';

type Lang = { hi: boolean };
const t = ({ hi }: Lang, en: string, hiText: string) => (hi ? hiText : en);

// ------------------------------------------------------------------------------------------------ field notes

export type NoteKind = 'from_photo' | Exclude<FillState, 'filled'>;

/** The line under a form field that says where its value came from, or why the photo did not fill it. */
export function ReadNote({ kind, locale }: { kind: NoteKind; locale: Locale }) {
  const l = { hi: locale === 'hi' };
  const text = {
    from_photo: t(l, 'Read from your photo. Check it.', 'आपकी फ़ोटो से पढ़ा गया। इसे जाँच लें।'),
    not_found: t(l, 'Not found on your photo. Fill this in yourself.', 'आपकी फ़ोटो पर नहीं मिला। इसे खुद भरें।'),
    unsure: t(l, 'We could not read this clearly. Fill it in yourself.', 'यह साफ़ नहीं पढ़ा जा सका। इसे खुद भरें।'),
    conflict: t(l, 'Your photos show different values. Fill this in yourself.', 'आपकी फ़ोटो में अलग-अलग जानकारी है। इसे खुद भरें।'),
  }[kind];
  return (
    <span className={`cn-read cn-read--${kind === 'from_photo' ? 'photo' : 'missing'}`}>
      <Icon name={kind === 'from_photo' ? 'camera' : 'info'} size={14} />
      <span>{text}</span>
    </span>
  );
}

function unreadableText(l: Lang, reason: string | null): string {
  if (reason === 'no_text') return t(l, 'We could not find any writing on it. Photograph the page flat, in good light, with all four corners showing.', 'इस पर कोई लिखावट नहीं मिली। पेज को सीधा, अच्छी रोशनी में, चारों कोने दिखाते हुए फ़ोटो लें।');
  if (reason === 'could_not_read') return t(l, 'We could not open this file. Try a photo or another PDF.', 'यह फ़ाइल खुल नहीं सकी। फ़ोटो या दूसरी PDF आज़माएँ।');
  return t(l, 'The photo is not sharp enough to read. Take it again in good light and hold the phone still.', 'फ़ोटो इतनी साफ़ नहीं है कि पढ़ी जा सके। अच्छी रोशनी में फ़ोन स्थिर रखकर दोबारा लें।');
}

function prepError(l: Lang, reason: 'type' | 'size' | 'decode', allowPdf: boolean): string {
  if (reason === 'size') return t(l, 'This file is too large. Use a photo, or a PDF under 1 MB.', 'यह फ़ाइल बहुत बड़ी है। फ़ोटो लें, या 1 MB से छोटी PDF चुनें।');
  if (reason === 'decode') return t(l, 'We could not open this photo. Try a JPG or PNG photo.', 'यह फ़ोटो खुल नहीं सकी। JPG या PNG फ़ोटो आज़माएँ।');
  return allowPdf ? t(l, 'Use a photo or a PDF.', 'फ़ोटो या PDF चुनें।') : t(l, 'Use a photo.', 'फ़ोटो चुनें।');
}

/** Two buttons that open the camera or the file picker. The file inputs have no name, so the claim form never posts them. */
function PickButtons({ l, disabled, allowPdf, multiple, onFiles, cameraLabel, chooseLabel }: {
  l: Lang; disabled: boolean; allowPdf: boolean; multiple: boolean; onFiles: (files: File[]) => void; cameraLabel: string; chooseLabel: string;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLInputElement>(null);
  const take = (input: HTMLInputElement | null) => {
    const files = input?.files ? [...input.files] : [];
    if (input) input.value = '';
    if (files.length) onFiles(files);
  };
  return (
    <div className="pg-actions">
      <Button icon="camera" disabled={disabled} onClick={() => camera.current?.click()}>{cameraLabel}</Button>
      <Button icon="upload" variant="ghost" disabled={disabled} onClick={() => choose.current?.click()}>{chooseLabel}</Button>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden tabIndex={-1} aria-hidden="true" onChange={(e) => take(e.currentTarget)} />
      <input ref={choose} type="file" accept={allowPdf ? 'image/jpeg,image/png,image/webp,application/pdf' : 'image/jpeg,image/png,image/webp'} multiple={multiple}
        hidden tabIndex={-1} aria-hidden="true" onChange={(e) => take(e.currentTarget)} />
      <span className="visually-hidden">{t(l, 'Photos are made smaller on your phone before they are sent.', 'फ़ोटो भेजने से पहले आपके फ़ोन पर छोटी की जाती हैं।')}</span>
    </div>
  );
}

function useObjectUrls() {
  const urls = useRef<string[]>([]);
  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u); }, []);
  return {
    keep: (url: string | null) => { if (url) urls.current.push(url); return url; },
    drop: (url: string | null) => { if (url) { URL.revokeObjectURL(url); urls.current = urls.current.filter((u) => u !== url); } },
  };
}

// ------------------------------------------------------------------------------------------------ health

type HealthPhoto = { id: string; name: string; mime: string; preview: string | null; docType: HealthDocType | ''; readable: boolean; reason: string | null };

const DOC_LABEL: Record<HealthDocType, { en: string; hi: string }> = {
  final_bill: { en: 'Final hospital bill', hi: 'अस्पताल का अंतिम बिल' },
  discharge_summary: { en: 'Discharge summary', hi: 'डिस्चार्ज सारांश' },
};

export function HealthPhotoFill({ locale, onFill, onBusy }: { locale: Locale; onFill: (view: HealthFillView | null) => void; onBusy: (busy: boolean) => void }) {
  const l = { hi: locale === 'hi' };
  const [photos, setPhotos] = useState<HealthPhoto[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusyState] = useState(false);
  const urls = useObjectUrls();
  const setBusy = (b: boolean) => { setBusyState(b); onBusy(b); };
  useEffect(() => () => onBusy(false), [onBusy]); // never leave the form blocked when this section goes away

  const describe = (view: HealthFillView, added: HealthPhoto | null) => {
    const filled = Object.values(view.slots).filter((s) => s.state === 'filled').length;
    if (added && !added.readable) return unreadableText(l, added.reason);
    if (filled) return t(l, `We filled ${filled} ${filled === 1 ? 'field' : 'fields'} from your photos. Check them below.`, `हमने आपकी फ़ोटो से ${filled} जानकारी भरी है। नीचे जाँच लें।`);
    return t(l, 'We could not fill anything clearly from your photos. Fill in the form yourself.', 'आपकी फ़ोटो से कुछ भी साफ़ नहीं भरा जा सका। फ़ॉर्म खुद भरें।');
  };

  const add = async (files: File[]) => {
    const file = files[0];
    setError(null);
    setBusy(true);
    setStatus(t(l, 'Reading your photo. This can take a few seconds.', 'आपकी फ़ोटो पढ़ी जा रही है। इसमें कुछ सेकंड लग सकते हैं।'));
    try {
      const prepared = await preparePhoto(file, true);
      if (!prepared.ok) { setError(prepError(l, prepared.reason, true)); setStatus(''); return; }
      const form = new FormData();
      form.append('file', prepared.file);
      form.append('keep', JSON.stringify(photos.map((p) => p.id)));
      const result = await addHealthPhoto(form);
      if (!result.ok) { urls.drop(prepared.preview); setError(result.error); setStatus(''); return; }
      const read = result.data.fill.photos.find((p) => p.id === result.data.id);
      const taken = new Set(photos.map((p) => p.docType));
      const guess = read?.docTypeGuess && !taken.has(read.docTypeGuess) ? read.docTypeGuess : '';
      const photo: HealthPhoto = { id: result.data.id, name: prepared.file.name, mime: prepared.file.type, preview: urls.keep(prepared.preview), docType: guess, readable: read?.readable ?? false, reason: read?.reason ?? null };
      setPhotos((all) => [...all, photo]);
      onFill(result.data.fill);
      setStatus(describe(result.data.fill, photo));
    } catch {
      setError(t(l, 'We could not read this photo right now. Fill in the form yourself, or try again.', 'यह फ़ोटो अभी पढ़ी नहीं जा सकी। फ़ॉर्म खुद भरें, या फिर कोशिश करें।'));
      setStatus('');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (photo: HealthPhoto) => {
    const rest = photos.filter((p) => p.id !== photo.id);
    setPhotos(rest);
    urls.drop(photo.preview);
    setError(null);
    if (!rest.length) { onFill(null); setStatus(t(l, 'Photo removed.', 'फ़ोटो हटा दी गई।')); return; }
    setBusy(true);
    try {
      const result = await refreshHealthFill(rest.map((p) => p.id));
      if (result.ok) { onFill(result.data); setStatus(t(l, 'Photo removed. The form now uses your other photo.', 'फ़ोटो हटा दी गई। फ़ॉर्म अब आपकी दूसरी फ़ोटो से भरा है।')); }
      else setError(result.error);
    } catch {
      setError(t(l, 'Photo removed. We could not update the form right now. Check every field yourself.', 'फ़ोटो हटा दी गई। अभी फ़ॉर्म अपडेट नहीं हो सका। हर जानकारी खुद जाँचें।'));
    } finally {
      setBusy(false);
    }
  };

  const choose = (photo: HealthPhoto, docType: HealthDocType | '') => setPhotos((all) => all.map((p) => {
    if (p.id === photo.id) return { ...p, docType };
    return docType && p.docType === docType ? { ...p, docType: photo.docType } : p; // two photos never share a type
  }));

  const chosen = photos.filter((p) => p.docType).map((p) => ({ id: p.id, docType: p.docType }));
  return (
    <section className="cn-photo" aria-labelledby="cn-photo-health">
      <input type="hidden" name="photosJson" value={JSON.stringify(chosen)} />
      <div className="cn-photo__head">
        <Icon name="camera" size={22} className="cn-photo__icon" />
        <div className="pg-stack pg-stack--tight">
          <h3 id="cn-photo-health" className="cn-photo__title">{t(l, 'Fill this form from your hospital papers', 'अस्पताल के कागज़ों से यह फ़ॉर्म भरें')}</h3>
          <p className="pg-small pg-muted">{t(l,
            'Take a photo of the final hospital bill or the discharge summary, or choose a PDF. We fill in what we can read clearly. Check every field before you submit.',
            'अस्पताल के अंतिम बिल या डिस्चार्ज सारांश की फ़ोटो लें, या PDF चुनें। जो साफ़ पढ़ा जा सके, वह हम भर देते हैं। जमा करने से पहले हर जानकारी जाँच लें।')}</p>
        </div>
      </div>
      {photos.length ? (
        <ul className="cn-photo__list" role="list">
          {photos.map((p, i) => (
            <li key={p.id} className="cn-photo__item">
              {p.preview
                // eslint-disable-next-line @next/next/no-img-element -- a local preview (blob: URL) of the photo just taken
                ? <img src={p.preview} alt={t(l, `Photo ${i + 1} you added`, `आपकी जोड़ी फ़ोटो ${i + 1}`)} className="cn-photo__thumb" />
                : <span className="cn-photo__thumb cn-photo__thumb--file" aria-hidden="true"><Icon name="file-text" size={24} /></span>}
              <div className="cn-photo__meta">
                <Select id={`photo-type-${p.id}`} label={t(l, `What is photo ${i + 1}?`, `फ़ोटो ${i + 1} क्या है?`)} value={p.docType} required
                  placeholder={t(l, 'Choose', 'चुनें')} onChange={(e) => choose(p, e.target.value as HealthDocType | '')}
                  options={(Object.keys(DOC_LABEL) as HealthDocType[]).map((k) => ({ value: k, label: l.hi ? DOC_LABEL[k].hi : DOC_LABEL[k].en }))} />
                {!p.readable ? <span className="cn-read cn-read--missing"><Icon name="info" size={14} /><span>{unreadableText(l, p.reason)}</span></span> : null}
              </div>
              <Button variant="ghost" size="sm" icon="trash" disabled={busy} onClick={() => remove(p)} aria-label={t(l, `Remove photo ${i + 1}`, `फ़ोटो ${i + 1} हटाएँ`)} />
            </li>
          ))}
        </ul>
      ) : null}
      {photos.length < 2 ? (
        <PickButtons l={l} disabled={busy} allowPdf multiple={false} onFiles={add}
          cameraLabel={photos.length ? t(l, 'Take another photo', 'एक और फ़ोटो लें') : t(l, 'Take a photo', 'फ़ोटो लें')}
          chooseLabel={t(l, 'Choose a photo or PDF', 'फ़ोटो या PDF चुनें')} />
      ) : null}
      <p className="pg-small cn-photo__status" role="status" aria-live="polite">{busy ? <span className="ui-spinner" aria-hidden="true" /> : null}{status}</p>
      {error ? <Alert tone="warning" compact role="alert">{error}</Alert> : null}
      <p className="pg-small pg-muted">{t(l,
        'One photo or PDF for each document. For a bill with several pages, choose it as one PDF. Your photos are added to your claim documents when you submit, so you do not upload them again.',
        'हर दस्तावेज़ के लिए एक फ़ोटो या PDF। कई पेज वाले बिल को एक PDF के रूप में चुनें। क्लेम जमा करने पर आपकी फ़ोटो दस्तावेज़ों में जुड़ जाती हैं, इसलिए उन्हें दोबारा अपलोड नहीं करना होगा।')}</p>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ motor

type DamagePhoto = { id: string; preview: string | null };
export type AppliedSuggestion = { fillId: string; status: 'suggested' | 'unavailable'; panels: Array<{ panel: string; severity: string }>; vehicleVisible: boolean; photoIds: string[] };

export function DamagePhotoSuggest({ locale, suggestion, onSuggestion, onBusy }: {
  locale: Locale; suggestion: AppliedSuggestion | null; onSuggestion: (s: AppliedSuggestion | null, view: DamageSuggestionView | null) => void; onBusy: (busy: boolean) => void;
}) {
  const l = { hi: locale === 'hi' };
  const [photos, setPhotos] = useState<DamagePhoto[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusyState] = useState(false);
  const urls = useObjectUrls();
  const setBusy = (b: boolean) => { setBusyState(b); onBusy(b); };
  useEffect(() => () => onBusy(false), [onBusy]); // never leave the form blocked when this section goes away
  const MAX = 6;

  const add = async (files: File[]) => {
    setError(null);
    setBusy(true);
    let added = 0;
    try {
      for (const file of files.slice(0, MAX - photos.length)) {
        setStatus(t(l, 'Adding your photo.', 'आपकी फ़ोटो जोड़ी जा रही है।'));
        const prepared = await preparePhoto(file, false);
        if (!prepared.ok) { setError(prepError(l, prepared.reason, false)); continue; }
        const form = new FormData();
        form.append('file', prepared.file);
        const result = await addDamagePhoto(form);
        if (!result.ok) { urls.drop(prepared.preview); setError(result.error); break; }
        added += 1;
        setPhotos((all) => [...all, { id: result.data.id, preview: urls.keep(prepared.preview) }]);
      }
      if (files.length > MAX - photos.length) setError(t(l, `You can add up to ${MAX} photos.`, `आप अधिकतम ${MAX} फ़ोटो जोड़ सकते हैं।`));
      setStatus(added ? t(l, `${added} ${added === 1 ? 'photo' : 'photos'} added.`, `${added} फ़ोटो जोड़ी गई।`) : '');
    } catch {
      setError(t(l, 'We could not add this photo right now. Try again, or mark the parts yourself.', 'यह फ़ोटो अभी जोड़ी नहीं जा सकी। फिर कोशिश करें, या हिस्से खुद चुनें।'));
      setStatus('');
    } finally {
      setBusy(false);
    }
  };

  const remove = (photo: DamagePhoto) => {
    setPhotos((all) => all.filter((p) => p.id !== photo.id));
    urls.drop(photo.preview);
    if (suggestion?.photoIds.includes(photo.id)) {
      onSuggestion(null, null);
      setStatus(t(l, 'Photo removed. The suggestion used it, so it was cleared. The parts you marked stay. Ask again, or check them yourself.', 'फ़ोटो हटा दी गई। सुझाव में इसका इस्तेमाल हुआ था, इसलिए सुझाव हटा दिया गया। आपके चुने हिस्से बने रहेंगे। फिर से सुझाव माँगें, या खुद जाँचें।'));
    } else setStatus(t(l, 'Photo removed.', 'फ़ोटो हटा दी गई।'));
  };

  const ask = async () => {
    setError(null);
    setBusy(true);
    setStatus(t(l, 'Looking at your photos. This can take up to a minute.', 'आपकी फ़ोटो देखी जा रही हैं। इसमें एक मिनट तक लग सकता है।'));
    try {
      const ids = photos.map((p) => p.id);
      const result = await suggestDamage(ids);
      if (!result.ok) { setError(result.error); setStatus(''); return; }
      const view = result.data;
      if (view.status === 'unavailable') {
        onSuggestion({ fillId: view.fillId, status: 'unavailable', panels: [], vehicleVisible: true, photoIds: ids }, view);
        setStatus(t(l, 'We could not get a suggestion from your photos right now. Mark the damaged parts yourself. Your photos are still added to your claim.', 'अभी आपकी फ़ोटो से सुझाव नहीं मिल सका। नुकसान वाले हिस्से खुद चुनें। आपकी फ़ोटो फिर भी क्लेम में जुड़ेंगी।'));
        return;
      }
      onSuggestion({ fillId: view.fillId, status: 'suggested', panels: view.panels, vehicleVisible: view.vehicleVisible, photoIds: ids }, view);
      if (!view.vehicleVisible) setStatus(t(l, 'Your photos do not seem to show a vehicle. Add photos of the damage, or mark the parts yourself.', 'आपकी फ़ोटो में वाहन नहीं दिख रहा। नुकसान की फ़ोटो जोड़ें, या हिस्से खुद चुनें।'));
      else if (!view.panels.length) setStatus(t(l, 'We could not see clear damage on the listed parts. Mark the damaged parts yourself.', 'सूची के हिस्सों पर साफ़ नुकसान नहीं दिखा। नुकसान वाले हिस्से खुद चुनें।'));
      else {
        const names = view.panels.map((p) => {
          const panel = DAMAGE_PANELS.find((d) => d.key === p.panel);
          const sev = SEVERITIES.find((s) => s.value === p.severity);
          return `${l.hi ? panel?.hi : panel?.en} (${(l.hi ? sev?.hi : sev?.en)?.split(' (')[0]})`;
        }).join(', ');
        setStatus(t(l, `From your photos, these parts look damaged: ${names}. We ticked them below. Check each one and change anything that is wrong.`,
          `आपकी फ़ोटो से ये हिस्से क्षतिग्रस्त लगते हैं: ${names}। हमने इन्हें नीचे चुन दिया है। हर हिस्सा जाँचें और जो गलत हो उसे बदलें।`));
      }
    } catch {
      setError(t(l, 'We could not get a suggestion right now. Mark the damaged parts yourself.', 'अभी सुझाव नहीं मिल सका। नुकसान वाले हिस्से खुद चुनें।'));
      setStatus('');
    } finally {
      setBusy(false);
    }
  };

  const stale = suggestion && photos.some((p) => !suggestion.photoIds.includes(p.id));
  return (
    <section className="cn-photo" aria-labelledby="cn-photo-damage">
      <input type="hidden" name="photosJson" value={JSON.stringify(photos.map((p) => ({ id: p.id, docType: 'damage' })))} />
      <input type="hidden" name="photoFillId" value={suggestion?.fillId ?? ''} />
      <div className="cn-photo__head">
        <Icon name="camera" size={22} className="cn-photo__icon" />
        <div className="pg-stack pg-stack--tight">
          <h3 id="cn-photo-damage" className="cn-photo__title">{t(l, 'Get a suggestion from photos', 'फ़ोटो से सुझाव पाएँ')}</h3>
          <p className="pg-small pg-muted">{t(l,
            'Take photos of the damage: each damaged part close up, and each damaged side from a few steps back. We suggest which parts look damaged. You check the list below and change anything that is wrong.',
            'नुकसान की फ़ोटो लें: हर क्षतिग्रस्त हिस्से की पास से, और हर क्षतिग्रस्त तरफ़ की कुछ कदम दूर से। हम सुझाते हैं कि कौन-से हिस्से क्षतिग्रस्त लगते हैं। आप नीचे सूची जाँचें और जो गलत हो उसे बदलें।')}</p>
        </div>
      </div>
      {photos.length ? (
        <ul className="cn-photo__grid" role="list">
          {photos.map((p, i) => (
            <li key={p.id} className="cn-photo__tile">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob: URL) of the photo just taken */}
              {p.preview ? <img src={p.preview} alt={t(l, `Photo ${i + 1} of the damage`, `नुकसान की फ़ोटो ${i + 1}`)} className="cn-photo__thumb cn-photo__thumb--wide" /> : null}
              <Button variant="ghost" size="sm" icon="trash" disabled={busy} onClick={() => remove(p)}>{t(l, `Remove photo ${i + 1}`, `फ़ोटो ${i + 1} हटाएँ`)}</Button>
            </li>
          ))}
        </ul>
      ) : null}
      {photos.length < MAX ? (
        <PickButtons l={l} disabled={busy} allowPdf={false} multiple onFiles={add}
          cameraLabel={photos.length ? t(l, 'Take another photo', 'एक और फ़ोटो लें') : t(l, 'Take a photo', 'फ़ोटो लें')}
          chooseLabel={t(l, 'Choose photos', 'फ़ोटो चुनें')} />
      ) : null}
      {photos.length ? (
        <div className="pg-actions">
          <Button variant="primary" icon="sparkle" disabled={busy} onClick={ask}>
            {suggestion && !stale ? t(l, 'Suggest again', 'फिर से सुझाव दें') : t(l, 'Suggest damaged parts', 'क्षतिग्रस्त हिस्से सुझाएँ')}
          </Button>
        </div>
      ) : null}
      {stale ? <p className="pg-small pg-muted">{t(l, 'You added photos after the suggestion. Ask again to include them.', 'सुझाव के बाद आपने फ़ोटो जोड़ी हैं। उन्हें शामिल करने के लिए फिर से सुझाव माँगें।')}</p> : null}
      <p className="pg-small cn-photo__status" role="status" aria-live="polite">{busy ? <span className="ui-spinner" aria-hidden="true" /> : null}{status}</p>
      {error ? <Alert tone="warning" compact role="alert">{error}</Alert> : null}
      <p className="pg-small pg-muted">{t(l,
        'Your photos are added to your claim documents when you submit. The estimate comes from our price list for the parts you confirm, not from the photos.',
        'क्लेम जमा करने पर आपकी फ़ोटो दस्तावेज़ों में जुड़ जाती हैं। अनुमान आपके पुष्टि किए हिस्सों के लिए हमारी कीमत सूची से बनता है, फ़ोटो से नहीं।')}</p>
    </section>
  );
}
