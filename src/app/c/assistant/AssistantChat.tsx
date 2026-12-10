'use client';

// AI insights chat for customers (C13), in the same messenger layout as the control console's AI insights: header,
// scrolling thread with avatars, follow-up chips and a composer docked at the bottom (styles: _shell/ai-chat.css).
// Answers come from the customer's own records (server action ./actions.ts); a person can take over at any time.
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from 'react';
import type { Locale } from '@/i18n/shared';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { StatusChip } from '@/ui';
import { askCustomerAssistant, askForHuman, type AssistantTurn } from './actions';

type Source = { ref?: string | null; label?: string };
type Msg =
  | { id: number; role: 'user'; text: string; at?: number }
  | { id: number; role: 'assistant'; text: string; sources?: Source[]; at?: number }
  | { id: number; role: 'error'; text: string; retry: string; at?: number };

const MAX = 1000;

const COPY = {
  en: {
    title: 'AI insights', status: 'Your own records, read only', newChat: 'New chat', person: 'Talk to a person',
    hello: 'Hello! I answer from your own records: claims, documents, payments, renewals and your cover. I never ask for an OTP, PIN or card number. Try one of these to start.',
    youAsked: 'You asked: ', basedOn: 'Based on', typing: 'Reading your records', tryAgain: 'Try again', followUps: 'Suggested questions',
    dropped: 'The connection dropped before an answer came back. Check your network and try again.',
    handedOff: 'I have asked our team to take over. Someone will get in touch shortly.', connecting: 'Connecting you to a person',
    label: 'Your question', placeholder: 'Ask about your claims, documents, payments or cover', send: 'Ask', sending: 'Looking up',
    hintEnter: 'to ask,', hintShift: 'for a new line', conversation: 'Conversation', you: 'You',
  },
  hi: {
    title: 'AI इनसाइट्स', status: 'केवल आपके अपने रिकॉर्ड, सिर्फ़ पढ़ने के लिए', newChat: 'नई बातचीत', person: 'किसी व्यक्ति से बात करें',
    hello: 'नमस्ते! मैं आपके अपने रिकॉर्ड से जवाब देता हूँ: क्लेम, दस्तावेज़, भुगतान, रिन्यूअल और आपका कवर। मैं कभी OTP, PIN या कार्ड नंबर नहीं माँगता। शुरू करने के लिए इनमें से कोई सवाल चुनें।',
    youAsked: 'आपने पूछा: ', basedOn: 'स्रोत', typing: 'आपके रिकॉर्ड पढ़ रहे हैं', tryAgain: 'फिर से कोशिश करें', followUps: 'सुझाए गए सवाल',
    dropped: 'जवाब आने से पहले कनेक्शन टूट गया। अपना नेटवर्क जाँचें और फिर कोशिश करें।',
    handedOff: 'मैंने आपको हमारी टीम से जोड़ने का अनुरोध भेज दिया है। कोई जल्द ही संपर्क करेगा।', connecting: 'एक व्यक्ति से जुड़ रहे हैं',
    label: 'आपका सवाल', placeholder: 'अपने क्लेम, दस्तावेज़, भुगतान या कवर के बारे में पूछें', send: 'पूछें', sending: 'देख रहे हैं',
    hintEnter: 'पूछने के लिए,', hintShift: 'नई लाइन के लिए', conversation: 'बातचीत', you: 'आप',
  },
} as const;

export function AssistantChat({ locale, suggestions, userInitials }: { locale: Locale; suggestions: string[]; userInitials: string }) {
  const t = COPY[locale];
  const timeFmt = new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { hour: '2-digit', minute: '2-digit' });
  const timeOf = (at?: number) => (at ? timeFmt.format(at) : null);
  const opening = (): Msg => ({ id: 0, role: 'assistant', text: t.hello });

  const nextId = useRef(1);
  const [messages, setMessages] = useState<Msg[]>(() => [opening()]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [handedOff, setHandedOff] = useState(false);
  const [input, setInput] = useState('');
  const [pending, startTransition] = useTransition();
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const hintId = useId();

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pending]);

  function ask(text: string) {
    const question = text.trim().slice(0, MAX);
    if (!question || pending) return;
    setInput('');
    setMessages((m) => [...m, { id: nextId.current++, role: 'user', text: question, at: Date.now() }]);
    inputRef.current?.focus();
    const form = new FormData();
    form.set('message', question);
    if (conversationId) form.set('conversationId', conversationId);
    startTransition(async () => {
      try {
        const res: AssistantTurn = await askCustomerAssistant(null, form);
        if (!res.ok) {
          setMessages((m) => [...m, { id: nextId.current++, role: 'error', text: res.error, retry: question, at: Date.now() }]);
          return;
        }
        setConversationId(res.conversationId);
        if (res.handedOff) setHandedOff(true);
        setMessages((m) => [...m, { id: nextId.current++, role: 'assistant', text: res.answer, sources: res.sources, at: Date.now() }]);
      } catch {
        setMessages((m) => [...m, { id: nextId.current++, role: 'error', text: t.dropped, retry: question, at: Date.now() }]);
      }
    });
  }

  function handOff() {
    if (!conversationId || handedOff) return;
    startTransition(async () => {
      const res = await askForHuman(conversationId).catch(() => ({ ok: false }));
      if (res.ok) {
        setHandedOff(true);
        setMessages((m) => [...m, { id: nextId.current++, role: 'assistant', text: t.handedOff, at: Date.now() }]);
      }
    });
  }

  function startOver() {
    setMessages([opening()]);
    setConversationId(undefined);
    setHandedOff(false);
    setInput('');
    inputRef.current?.focus();
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    ask(input);
  }

  const lastId = messages[messages.length - 1]?.id;
  const sourceText = (sources?: Source[]) => (sources ?? []).map((s) => s.ref ?? s.label).filter(Boolean).join(', ');

  return (
    <div className="aa-layout">
      <Card className="aa-chat" flush aria-labelledby="aa-chat-title">
        <header className="aa-head">
          <span className="aa-avatar aa-avatar--bot aa-avatar--lg" aria-hidden="true"><Icon name="sparkle" size={20} /></span>
          <div className="aa-head__text">
            <h1 id="aa-chat-title" className="aa-head__title">{t.title}</h1>
            <p className="aa-head__status"><span className="aa-live" aria-hidden="true" />{t.status}</p>
          </div>
          <div className="aa-head__actions">
            <Button variant="ghost" size="sm" icon="user-check" onClick={handOff} disabled={pending || !conversationId || handedOff}>{t.person}</Button>
            <Button variant="ghost" size="sm" icon="refresh" onClick={startOver} disabled={pending || messages.length <= 1}>{t.newChat}</Button>
          </div>
        </header>

        <div ref={threadRef} className="aa-thread" role="log" aria-live="polite" aria-relevant="additions" aria-label={t.conversation} tabIndex={0}>
          {messages.map((m) => {
            if (m.role === 'user') {
              return (
                <div key={m.id} className="aa-row aa-row--user">
                  <div className="aa-msg aa-msg--user">
                    <span className="visually-hidden">{t.youAsked}</span>
                    <div className="aa-bubble aa-bubble--user"><p>{m.text}</p></div>
                    {timeOf(m.at) ? <span className="aa-time">{timeOf(m.at)}</span> : null}
                  </div>
                  <span className="aa-avatar aa-avatar--user" aria-hidden="true">{userInitials || t.you}</span>
                </div>
              );
            }
            if (m.role === 'error') {
              return (
                <div key={m.id} className="aa-row">
                  <span className="aa-avatar aa-avatar--bot" aria-hidden="true"><Icon name="sparkle" size={16} /></span>
                  <div className="aa-msg">
                    <div className="aa-bubble aa-bubble--error" role="alert">
                      <p className="aa-note"><Icon name="alert-circle" size={18} /> <span>{m.text}</span></p>
                    </div>
                    {m.id === lastId ? (
                      <div className="aa-chips">
                        <button type="button" className="aa-chip" onClick={() => ask(m.retry)} disabled={pending}><Icon name="refresh" size={14} />{t.tryAgain}</button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            }
            const sources = sourceText(m.sources);
            return (
              <div key={m.id} className="aa-row">
                <span className="aa-avatar aa-avatar--bot" aria-hidden="true"><Icon name="sparkle" size={16} /></span>
                <div className="aa-msg">
                  <div className="aa-bubble">
                    {m.text.split('\n').filter(Boolean).map((line, j) => <p key={j}>{line}</p>)}
                    {sources ? <p className="aa-sources">{t.basedOn}: {sources}</p> : null}
                  </div>
                  {timeOf(m.at) ? <span className="aa-time">{t.title} · {timeOf(m.at)}</span> : null}
                  {m.id === lastId && !handedOff && suggestions.length ? (
                    <div className="aa-chips" role="group" aria-label={t.followUps}>
                      {suggestions.slice(0, 4).map((q) => (
                        <button key={q} type="button" className="aa-chip" onClick={() => ask(q)} disabled={pending}><Icon name="sparkle" size={14} />{q}</button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
          {handedOff ? <StatusChip tone="info" icon="user-check" className="aa-handoff">{t.connecting}</StatusChip> : null}
          {pending ? (
            <div className="aa-row">
              <span className="aa-avatar aa-avatar--bot" aria-hidden="true"><Icon name="sparkle" size={16} /></span>
              <div className="aa-msg">
                <div className="aa-bubble aa-typing">
                  <span className="aa-typing__dots" aria-hidden="true"><span /><span /><span /></span>
                  <span className="aa-typing__text">{t.typing}</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <form className="aa-composer" onSubmit={onSubmit} aria-busy={pending}>
          <div className="aa-composer__box">
            <label htmlFor={inputId} className="visually-hidden">{t.label}</label>
            <textarea
              ref={inputRef}
              id={inputId}
              name="message"
              className="aa-input"
              rows={1}
              autoComplete="off"
              maxLength={MAX}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input); }
              }}
              placeholder={t.placeholder}
              aria-describedby={hintId}
            />
            <button type="submit" className="aa-send" disabled={pending || !input.trim()} aria-label={pending ? t.sending : t.send}>
              <Icon name="send" size={18} />
            </button>
          </div>
          <p id={hintId} className="aa-hint">
            <span><kbd>Enter</kbd> {t.hintEnter} <kbd>Shift</kbd> + <kbd>Enter</kbd> {t.hintShift}</span>
            <span className="aa-hint__count" aria-hidden="true">{input.length}/{MAX}</span>
          </p>
        </form>
      </Card>
    </div>
  );
}
