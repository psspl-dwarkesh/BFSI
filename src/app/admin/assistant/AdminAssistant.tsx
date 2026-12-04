'use client';

// Data assistant chat (control console). Each question goes to a server action that returns a typed answer
// (text, optional figures, table and link, follow-up chips). The conversation lives in client state only.
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/ui/Button';
import { Card, CardBody, CardHeader } from '@/ui/Card';
import { DataTable, type DataTableColumn } from '@/ui/DataTable';
import { Icon } from '@/ui/Icon';
import { cx } from '@/ui/cx';
import type { AnswerCell, AssistantAnswer, AssistantArea } from '@/server/read/admin-assistant-intents';
import { askAdminAssistant } from './actions';

type Msg =
  | { id: number; role: 'user'; text: string }
  | { id: number; role: 'assistant'; answer: AssistantAnswer }
  | { id: number; role: 'error'; text: string; retry: string };

export type StarterGroup = { area: AssistantArea; label: string; questions: string[] };

export function AdminAssistant({ opening, starters, children }: { opening: AssistantAnswer; starters: StarterGroup[]; children?: ReactNode }) {
  const nextId = useRef(1);
  const [messages, setMessages] = useState<Msg[]>([{ id: 0, role: 'assistant', answer: opening }]);
  const [input, setInput] = useState('');
  const [pending, startTransition] = useTransition();
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = useId();

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pending]);

  function ask(text: string) {
    const question = text.trim().slice(0, 300);
    if (!question || pending) return;
    setInput('');
    setMessages((m) => [...m, { id: nextId.current++, role: 'user', text: question }]);
    inputRef.current?.focus();
    const form = new FormData();
    form.set('message', question);
    startTransition(async () => {
      try {
        const res = await askAdminAssistant(null, form);
        setMessages((m) => [...m, res.ok
          ? { id: nextId.current++, role: 'assistant', answer: res.answer }
          : { id: nextId.current++, role: 'error', text: res.error, retry: question }]);
      } catch {
        setMessages((m) => [...m, { id: nextId.current++, role: 'error', text: 'The connection dropped before an answer came back. Check your network and try again.', retry: question }]);
      }
    });
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    ask(input);
  }

  function startOver() {
    setMessages([{ id: nextId.current++, role: 'assistant', answer: opening }]);
    setInput('');
    inputRef.current?.focus();
  }

  const lastId = messages[messages.length - 1]?.id;

  return (
    <div className="aa-layout">
      <Card className="aa-chat" aria-labelledby="aa-chat-title">
        <CardHeader
          id="aa-chat-title"
          title="Conversation"
          subtitle="Ask in your own words, or tap a question."
          icon="message"
          actions={<Button variant="ghost" size="sm" icon="refresh" onClick={startOver} disabled={pending || messages.length <= 1}>Start over</Button>}
        />
        <CardBody className="aa-chat__body">
          <div ref={threadRef} className="aa-thread" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation" tabIndex={0}>
            {messages.map((m) => {
              if (m.role === 'user') {
                return (
                  <div key={m.id} className="aa-msg aa-msg--user">
                    <span className="visually-hidden">You asked: </span>
                    <div className="aa-bubble aa-bubble--user"><p>{m.text}</p></div>
                  </div>
                );
              }
              if (m.role === 'error') {
                return (
                  <div key={m.id} className="aa-msg aa-msg--assistant">
                    <div className="aa-bubble aa-bubble--error" role="alert">
                      <p className="aa-error"><Icon name="alert-circle" size={18} /> <span>{m.text}</span></p>
                      {m.id === lastId ? (
                        <div className="aa-chips">
                          <button type="button" className="aa-chip" onClick={() => ask(m.retry)} disabled={pending}>Try again</button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              }
              return <AnswerView key={m.id} answer={m.answer} showChips={m.id === lastId} pending={pending} onAsk={ask} />;
            })}
            {pending ? (
              <div className="aa-msg aa-msg--assistant">
                <div className="aa-bubble aa-typing" aria-hidden="true"><span /><span /><span /></div>
                <span className="visually-hidden">Looking up the records</span>
              </div>
            ) : null}
          </div>

          <form className="aa-composer" onSubmit={onSubmit} aria-busy={pending}>
            <label htmlFor={inputId} className="visually-hidden">Your question</label>
            <input
              ref={inputRef}
              id={inputId}
              name="message"
              className="ui-input aa-input"
              type="text"
              autoComplete="off"
              maxLength={300}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Who has more than one role?"
              aria-describedby={hintId}
            />
            <Button type="submit" variant="primary" icon="send" disabled={pending || !input.trim()}>{pending ? 'Looking up' : 'Ask'}</Button>
            <p id={hintId} className="aa-hint">Press Enter to ask. Answers read live records and change nothing.</p>
          </form>
        </CardBody>
      </Card>

      <aside className="aa-side" aria-label="Questions and help">
        <Card>
          <CardHeader title="Starter questions" subtitle="Only areas your role can open are listed." icon="sparkle" />
          <CardBody>
            {starters.length ? (
              <div className="aa-groups">
                {starters.map((g) => (
                  <section key={g.area} className="aa-group" aria-labelledby={`aa-group-${g.area}`}>
                    <h3 id={`aa-group-${g.area}`} className="aa-group__title">{g.label}</h3>
                    <div className="aa-chips">
                      {g.questions.map((q) => (
                        <button key={q} type="button" className="aa-chip" onClick={() => ask(q)} disabled={pending}>{q}</button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <p className="pg-muted">Your roles do not open any data area of the control console yet.</p>
            )}
          </CardBody>
        </Card>
        {children}
      </aside>
    </div>
  );
}

function AnswerView({ answer, showChips, pending, onAsk }: { answer: AssistantAnswer; showChips: boolean; pending: boolean; onAsk: (q: string) => void }) {
  return (
    <div className="aa-msg aa-msg--assistant">
      <div className={cx('aa-bubble', answer.kind === 'denied' && 'aa-bubble--denied')}>
        {answer.kind === 'denied' ? <p className="aa-denied"><Icon name="lock" size={16} /> <span>{answer.text}</span></p> : <p>{answer.text}</p>}
        {answer.figures && answer.figures.length ? (
          <dl className="aa-figures">
            {answer.figures.map((f) => (
              <div key={f.label} className="aa-figure">
                <dt>{f.label}</dt>
                <dd className="pg-num">{typeof f.value === 'number' ? f.value.toLocaleString('en-IN') : f.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {answer.table && answer.table.rows.length ? <AnswerTable columns={answer.table.columns} rows={answer.table.rows} /> : null}
        {answer.link ? (
          <Link href={answer.link.href} className="aa-link">
            <span>{answer.link.label}</span>
            <Icon name="arrow-right" size={16} />
          </Link>
        ) : null}
      </div>
      {showChips && answer.suggestions.length ? (
        <div className="aa-chips" role="group" aria-label="Follow-up questions">
          {answer.suggestions.map((q) => (
            <button key={q} type="button" className="aa-chip" onClick={() => onAsk(q)} disabled={pending}>{q}</button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AnswerTable({ columns, rows }: { columns: string[]; rows: AnswerCell[][] }) {
  const numeric = columns.map((_, i) => rows.every((r) => typeof r[i] === 'number'));
  const cols: Array<DataTableColumn<AnswerCell[]>> = columns.map((header, i) => ({
    key: `c${i}`,
    header,
    align: numeric[i] ? 'end' : 'start',
    rowHeader: i === 0,
    render: (row) => {
      const v = row[i];
      return typeof v === 'number' ? <span className="pg-num">{v.toLocaleString('en-IN')}</span> : v;
    },
  }));
  return (
    <div className="aa-table">
      <DataTable caption="Answer details" captionHidden dense columns={cols} rows={rows} rowKey={(_, i) => String(i)} />
    </div>
  );
}
