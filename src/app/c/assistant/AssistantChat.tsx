'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Button, Icon, Textarea, StatusChip } from '@/ui';
import { askCustomerAssistant, askForHuman, type AssistantTurn } from './actions';

type Msg = { role: 'user' | 'assistant'; text: string; sources?: Array<{ ref?: string | null; label?: string }>; handedOff?: boolean; engine?: string | null };

export function AssistantChat({ locale, suggestions }: { locale: Locale; suggestions: string[] }) {
  const hi = locale === 'hi';
  const [messages, setMessages] = useState<Msg[]>([{ role: 'assistant', text: hi ? 'नमस्ते! मैं आपके क्लेम, दस्तावेज़ और रिन्यूअल के बारे में मदद कर सकता हूँ। क्या जानना है?' : 'Hello! I can help with your claims, documents, payments and renewals. What would you like to know?' }]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [handedOff, setHandedOff] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, pending]);

  function send(text: string) {
    const message = text.trim();
    if (!message || pending) return;
    setError(null);
    setInput('');
    setMessages((m) => [...m, { role: 'user', text: message }]);
    const form = new FormData();
    form.set('message', message);
    if (conversationId) form.set('conversationId', conversationId);
    startTransition(async () => {
      const res: AssistantTurn = await askCustomerAssistant(null, form);
      if (!res.ok) { setError(res.error); return; }
      setConversationId(res.conversationId);
      setHandedOff(res.handedOff);
      setMessages((m) => [...m, { role: 'assistant', text: res.answer, sources: res.sources, handedOff: res.handedOff, engine: res.engine }]);
    });
  }

  function handOff() {
    if (!conversationId) return;
    startTransition(async () => {
      const res = await askForHuman(conversationId);
      if (res.ok) { setHandedOff(true); setMessages((m) => [...m, { role: 'assistant', text: hi ? 'मैंने आपको हमारी टीम से जोड़ने का अनुरोध भेज दिया है। कोई जल्द ही संपर्क करेगा।' : 'I have asked our team to take over. Someone will get in touch shortly.', handedOff: true }]); }
    });
  }

  return (
    <div className="pg-stack">
      <div ref={logRef} className="asst-log" role="log" aria-live="polite" aria-label={hi ? 'बातचीत' : 'Conversation'}>
        {messages.map((m, i) => (
          <div key={i} className={`asst-msg asst-msg--${m.role}`}>
            <div className="asst-bubble">
              {m.text.split('\n').map((line, j) => <p key={j}>{line}</p>)}
              {m.sources && m.sources.length ? (
                <p className="asst-sources">{hi ? 'स्रोत' : 'Based on'}: {m.sources.map((s) => s.ref ?? s.label).filter(Boolean).join(', ')}</p>
              ) : null}
            </div>
            {m.engine && m.engine.startsWith('model:') ? <span className="asst-engine">{hi ? 'सहायक' : 'Assistant'}</span> : null}
          </div>
        ))}
        {pending ? <div className="asst-msg asst-msg--assistant"><div className="asst-bubble asst-bubble--typing"><span /><span /><span /></div></div> : null}
      </div>

      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      {handedOff ? <StatusChip tone="info" icon="user-check">{hi ? 'एक व्यक्ति से जुड़ रहे हैं' : 'Connecting you to a person'}</StatusChip> : null}

      {!handedOff && suggestions.length ? (
        <div className="pg-cluster">
          {suggestions.slice(0, 4).map((s) => <button key={s} type="button" className="asst-chip" onClick={() => send(s)} disabled={pending}>{s}</button>)}
        </div>
      ) : null}

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="pg-stack pg-stack--tight">
        <Textarea label={hi ? 'अपना सवाल लिखें' : 'Type your question'} labelHidden value={input} rows={2} maxLength={1000} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} placeholder={hi ? 'जैसे: मेरे क्लेम की स्थिति क्या है?' : 'e.g. What is the status of my claim?'} />
        <div className="pg-cluster pg-cluster--between">
          <Button type="button" variant="ghost" size="sm" icon="user-check" onClick={handOff} disabled={pending || !conversationId || handedOff}>{hi ? 'किसी व्यक्ति से बात करें' : 'Talk to a person'}</Button>
          <Button type="submit" variant="primary" icon="arrow-right" disabled={pending || !input.trim()}>{hi ? 'भेजें' : 'Send'}</Button>
        </div>
      </form>
    </div>
  );
}
