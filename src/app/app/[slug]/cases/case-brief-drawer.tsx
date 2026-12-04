'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { CaseDetail } from '@/features/cases/http';
import { buildCaseCsv } from '@/features/cases/csv';
import { displayAmount, displayDate, nextSteps, stageLabels } from '@/features/cases/presentation';
import { Icon } from '@/features/site/icons';
import styles from '../../workspace.module.css';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function CaseToolbar({ item, workspaceName }: { item: CaseDetail; workspaceName: string }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  const jumpTo = (selector: string, tab: 'evidence' | 'review') => {
    setOpen(false);
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(selector);
      if (!target) {
        // The section is hidden by the active tab filter; open the tab that holds it.
        const hash = tab === 'review' ? '#review-heading' : '#evidence-heading';
        router.push(`${pathname}?tab=${tab}${hash}`);
        return;
      }
      document.querySelectorAll<HTMLElement>('[data-hot="true"]').forEach((el) => {
        delete el.dataset.hot;
      });
      target.dataset.hot = 'true';
      target.focus({ preventScroll: true });
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    });
  };

  const exportCsv = () => {
    const csv = buildCaseCsv(item, workspaceName);
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${item.caseRef}-case-export.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className={styles.actions}>
        <button ref={triggerRef} type="button" className="button secondary" onClick={() => setOpen(true)}>
          <Icon name="eye" size={15} />
          Case brief
        </button>
        <button type="button" className="button secondary" onClick={exportCsv}>
          <Icon name="file" size={15} />
          Export case
        </button>
      </div>
      {open && (
        <CaseBriefDrawer
          item={item}
          onClose={() => {
            setOpen(false);
            triggerRef.current?.focus();
          }}
          onJump={jumpTo}
        />
      )}
    </>
  );
}

function CaseBriefDrawer({
  item,
  onClose,
  onJump,
}: {
  item: CaseDetail;
  onClose: () => void;
  onJump: (selector: string, tab: 'evidence' | 'review') => void;
}) {
  const asideRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const handoffRef = useRef<HTMLPreElement>(null);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'selected'>('idle');
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    headingRef.current?.focus();
    const body = document.body;
    const saved = body.style.overflow;
    body.style.overflow = 'hidden';

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.defaultPrevented || event.isComposing) return;
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const aside = asideRef.current;
      if (!aside) return;
      const els = Array.from(aside.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
      if (!els.length) {
        event.preventDefault();
        return;
      }
      const first = els[0];
      const last = els[els.length - 1];
      const active = document.activeElement;
      const inside = active instanceof Node && aside.contains(active);
      if (event.shiftKey && (!inside || active === first || active === headingRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      body.style.overflow = saved;
    };
  }, []);

  const regLatest = item.evidence.find((entry) => entry.slot === 'registration');
  const invLatest = item.evidence.find((entry) => entry.slot === 'inventory');

  const handoffText = [
    `${item.caseRef} · ${item.applicantName ?? 'Untitled case'} (${displayAmount(item.amountMinor)})`,
    `Stage: ${stageLabels[item.stage]} · v${item.version}`,
    `Next action: ${nextSteps[item.stage]}`,
    `Registration: ${regLatest ? `v${regLatest.revision} (${regLatest.verifiedAt ? 'Verified' : 'Unverified'})` : 'Missing'}`,
    `Inventory: ${invLatest ? `v${invLatest.revision} (${invLatest.verifiedAt ? 'Verified' : 'Unverified'})` : 'Missing'}`,
    item.assessment ? `Recommendation rev ${item.assessment.revision}: ${item.assessment.outcome} (${item.assessment.reason})` : 'Recommendation: Pending',
    item.decision ? `Simulated decision: ${item.decision.outcome} (${item.decision.reason})` : '',
  ].filter(Boolean).join('\n');

  const copyHandoff = async () => {
    try {
      await navigator.clipboard.writeText(handoffText);
      setCopy('copied');
    } catch {
      const pre = handoffRef.current;
      const sel = window.getSelection();
      if (pre && sel) {
        sel.selectAllChildren(pre);
        setCopy('selected');
      }
    }
    setTimeout(() => setCopy('idle'), 2000);
  };

  return (
    <div className={styles.drawerBackdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside ref={asideRef} className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="brief-heading">
        <div className={styles.drawerHead}>
          <div>
            <p className={styles.context}>{item.caseRef} · v{item.version}</p>
            <h2 id="brief-heading" ref={headingRef} tabIndex={-1} style={{ margin: 0, outline: 'none' }}>
              Case brief
            </h2>
          </div>
          <button type="button" className="button secondary" onClick={onClose} aria-label="Close case brief">
            Close
          </button>
        </div>

        <div className={styles.drawerBody}>
          <section className={styles.drawerSection}>
            <h3>Current state</h3>
            <p>
              <strong>{stageLabels[item.stage]}.</strong> {nextSteps[item.stage]}.
              {item.dueAt ? ` Target due ${displayDate(item.dueAt)}.` : ''}
            </p>
          </section>

          <section className={styles.drawerSection}>
            <h3>Cited evidence</h3>
            <p>
              Business registration:{' '}
              <button type="button" className={styles.citeBtn} onClick={() => onJump('[data-slot="registration"]', 'evidence')}>
                {regLatest ? `v${regLatest.revision} · ${regLatest.verifiedAt ? 'Verified' : 'Awaiting review'}` : 'None yet'}
              </button>
            </p>
            <p>
              Inventory statement:{' '}
              <button type="button" className={styles.citeBtn} onClick={() => onJump('[data-slot="inventory"]', 'evidence')}>
                {invLatest ? `v${invLatest.revision} · ${invLatest.verifiedAt ? 'Verified' : 'Awaiting review'}` : 'None yet'}
              </button>
            </p>
            {item.evidenceRequest && (
              <p>
                Open evidence request ({item.evidenceRequest.slot}): {item.evidenceRequest.reason}
              </p>
            )}
          </section>

          {item.assessment && (
            <section className={styles.drawerSection}>
              <h3>Recommendation snapshot</h3>
              <p>
                <button type="button" className={styles.citeBtn} onClick={() => onJump('#review-heading', 'review')}>
                  Revision {item.assessment.revision} · {item.assessment.outcome}
                </button>{' '}
                against {item.assessment.evidence.length} snapshotted documents.
              </p>
              <p>{item.assessment.rationale}</p>
            </section>
          )}

          <section className={styles.drawerSection}>
            <div className={styles.panelHead}>
              <h3 style={{ margin: 0 }}>Handoff note</h3>
              <button type="button" className="button secondary" onClick={copyHandoff}>
                <Icon name={copy === 'copied' ? 'check' : 'file'} size={14} />
                {copy === 'copied' ? 'Copied' : copy === 'selected' ? 'Selected' : 'Copy'}
              </button>
            </div>
            <pre ref={handoffRef} className={styles.drawerPre}>{handoffText}</pre>
            <span className="sr-only" role="status" aria-live="polite">
              {copy === 'copied' ? 'Handoff summary copied.' : copy === 'selected' ? 'Handoff summary selected.' : ''}
            </span>
          </section>
        </div>
      </aside>
    </div>
  );
}
