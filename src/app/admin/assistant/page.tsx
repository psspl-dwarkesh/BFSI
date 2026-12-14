// Data assistant (control console): ask about users, configuration, models, partners, audit and health, and get
// an answer read from live records. A fixed set of read-only questions matched by keyword rules; it changes
// nothing. Answers only cover the areas the asker's roles can open (same gates as each admin page).
import type { Metadata } from 'next';
import { requirePortal } from '@/server/portal';
import { AREA_LABELS, areasFor, openers, type AssistantAnswer } from '@/server/read/admin-assistant-intents';
import { AdminAssistant } from './AdminAssistant';
import '@/app/_shell/ai-chat.css';

export const metadata: Metadata = { title: 'Ask the console' };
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
      text: 'Your roles do not open any data area of the control console yet, so there is nothing I can look up for you. Ask the administrator to review your access.',
      suggestions: [],
    };

  // The chat takes the whole page: its own header carries the title, and the opening message offers the
  // questions this role can ask.
  return <AdminAssistant opening={opening} userInitials={initialsOf(actor.name)} />;
}
