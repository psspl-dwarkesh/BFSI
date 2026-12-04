// Data assistant (control console): ask about users, configuration, models, partners, audit and health, and get
// an answer read from live records. A fixed set of read-only questions matched by keyword rules; it changes
// nothing. Answers only cover the areas the asker's roles can open (same gates as each admin page).
import type { Metadata } from 'next';
import { ROLE_LABELS } from '@/server/core/types';
import { requirePortal } from '@/server/portal';
import { AREA_LABELS, areasFor, openers, startersFor, type AssistantAnswer } from '@/server/read/admin-assistant-intents';
import { Card, CardBody, CardHeader, PageHeader } from '@/ui';
import { AdminAssistant } from './AdminAssistant';
import './admin-assistant.css';

export const metadata: Metadata = { title: 'AI Analyst' };
export const dynamic = 'force-dynamic';

function initialsOf(name: string): string {
  const parts = name.replace(/^(Dr\.?|Admin:)\s+/i, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || 'You';
}

export default async function AdminAssistantPage() {
  const actor = await requirePortal('admin');
  const areas = areasFor(actor.roles);
  const opening: AssistantAnswer = areas.length
    ? {
      kind: 'help',
      text: `Ask me about ${areas.map((a) => AREA_LABELS[a].toLowerCase()).join(', ')}. I read the live records each time you ask. Try one of these to start.`,
      suggestions: openers(areas),
    }
    : {
      kind: 'help',
      text: 'Your roles do not open any data area of the control console yet, so there is nothing I can look up for you. Ask a user administrator to review your access.',
      suggestions: [],
    };

  return (
    <div className="pg">
      <PageHeader
        title="AI Analyst"
        subtitle="Ask about users, rules, models, partners and audit. Answers come from live records."
        meta={actor.roles.map((r) => ROLE_LABELS[r]).join(', ')}
      />
      <AdminAssistant opening={opening} starters={startersFor(areas)} userInitials={initialsOf(actor.name)}>
        <Card tone="muted">
          <CardHeader title="How it works" icon="info" level={3} />
          <CardBody className="aa-how">
            <p>Answers are read from the live database at the moment you ask. Nothing is changed.</p>
            <p>Questions are matched to a fixed set of lookups, so phrasing like the starter questions works best. Type &quot;help&quot; to see them all.</p>
            <p>You only get answers for the areas your role can open. Lists stop at 20 rows; open the linked page for the full record.</p>
          </CardBody>
        </Card>
      </AdminAssistant>
    </div>
  );
}
