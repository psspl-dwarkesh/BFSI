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
  | { id: number; role: 'user'; text: string; at?: number }
  | { id: number; role: 'assistant'; answer: AssistantAnswer; at?: number }
  | { id: number; role: 'error'; text: string; retry: string; at?: number };

const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit' });
const timeOf = (at?: number) => (at ? timeFmt.format(at) : null);

export type StarterGroup = { area: AssistantArea; label: string; questions: string[] };

export function AdminAssistant({ opening, starters, userInitials, children }: { opening: AssistantAnswer; starters: StarterGroup[]; userInitials: string; children?: ReactNode }) {
  const nextId = useRef(1);
  const [messages, setMessages] = useState<Msg[]>([{ id: 0, role: 'assistant', answer: opening }]);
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
    const question = text.trim().slice(0, 300);
    if (!question || pending) return;
    setInput('');
    setMessages((m) => [...m, { id: nextId.current++, role: 'user', text: question, at: Date.now() }]);
    inputRef.current?.focus();
    const form = new FormData();
    form.set('message', question);
    startTransition(async () => {
      try {
        const res = await askAdminAssistant(null, form);
        setMessages((m) => [...m, res.ok
          ? { id: nextId.current++, role: 'assistant', answer: res.answer, at: Date.now() }
          : { id: nextId.current++, role: 'error', text: res.error, retry: question, at: Date.now() }]);
      } catch {
        setMessages((m) => [...m, { id: nextId.current++, role: 'error', text: 'The connection dropped before an answer came back. Check your network and try again.', retry: question, at: Date.now() }]);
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
      <Card className="aa-chat" flush aria-labelledby="aa-chat-title">
        <header className="aa-head">
          <span className="aa-avatar aa-avatar--bot aa-avatar--lg" aria-hidden="true"><Icon name="sparkle" size={20} /></span>
          <div className="aa-head__text">
            <h2 id="aa-chat-title" className="aa-head__title">AI Analyst</h2>
            <p className="aa-head__status"><span className="aa-live" aria-hidden="true" />Live records, read only</p>
          </div>
          <Button variant="ghost" size="sm" icon="refresh" onClick={startOver} disabled={pending || messages.length <= 1}>New chat</Button>
        </header>

        <div ref={threadRef} className="aa-thread" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation" tabIndex={0}>
          {messages.map((m) => {
            if (m.role === 'user') {
              return (
                <div key={m.id} className="aa-row aa-row--user">
                  <div className="aa-msg aa-msg--user">
                    <span className="visually-hidden">You asked: </span>
                    <div className="aa-bubble aa-bubble--user"><p>{m.text}</p></div>
                    {timeOf(m.at) ? <span className="aa-time">{timeOf(m.at)}</span> : null}
                  </div>
                  <span className="aa-avatar aa-avatar--user" aria-hidden="true">{userInitials}</span>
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
                        <button type="button" className="aa-chip" onClick={() => ask(m.retry)} disabled={pending}><Icon name="refresh" size={14} />Try again</button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            }
            return <AnswerView key={m.id} answer={m.answer} at={m.at} showChips={m.id === lastId} pending={pending} onAsk={ask} />;
          })}
          {pending ? (
            <div className="aa-row">
              <span className="aa-avatar aa-avatar--bot" aria-hidden="true"><Icon name="sparkle" size={16} /></span>
              <div className="aa-msg">
                <div className="aa-bubble aa-typing">
                  <span className="aa-typing__dots" aria-hidden="true"><span /><span /><span /></span>
                  <span className="aa-typing__text">Reading live records</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <form className="aa-composer" onSubmit={onSubmit} aria-busy={pending}>
          <div className="aa-composer__box">
            <label htmlFor={inputId} className="visually-hidden">Your question</label>
            <textarea
              ref={inputRef}
              id={inputId}
              name="message"
              className="aa-input"
              rows={1}
              autoComplete="off"
              maxLength={300}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input); }
              }}
              placeholder="Ask about users, rules, models, partners or audit"
              aria-describedby={hintId}
            />
            <button type="submit" className="aa-send" disabled={pending || !input.trim()} aria-label={pending ? 'Looking up' : 'Ask'}>
              <Icon name="send" size={18} />
            </button>
          </div>
          <p id={hintId} className="aa-hint">
            <span><kbd>Enter</kbd> to ask, <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line</span>
            <span className="aa-hint__count" aria-hidden="true">{input.length}/300</span>
          </p>
        </form>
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

function AnswerView({ answer, at, showChips, pending, onAsk }: { answer: AssistantAnswer; at?: number; showChips: boolean; pending: boolean; onAsk: (q: string) => void }) {
  return (
    <div className="aa-row">
      <span className="aa-avatar aa-avatar--bot" aria-hidden="true"><Icon name="sparkle" size={16} /></span>
      <div className="aa-msg">
        <div className={cx('aa-bubble', answer.kind === 'denied' && 'aa-bubble--denied')}>
          {answer.kind === 'denied' ? <p className="aa-note"><Icon name="lock" size={16} /> <span>{answer.text}</span></p> : <p>{answer.text}</p>}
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
        {timeOf(at) ? <span className="aa-time">AI Analyst · {timeOf(at)}</span> : null}
        {showChips && answer.suggestions.length ? (
          <div className="aa-chips" role="group" aria-label="Follow-up questions">
            {answer.suggestions.map((q) => (
              <button key={q} type="button" className="aa-chip" onClick={() => onAsk(q)} disabled={pending}><Icon name="sparkle" size={14} />{q}</button>
            ))}
          </div>
        ) : null}
      </div>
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
