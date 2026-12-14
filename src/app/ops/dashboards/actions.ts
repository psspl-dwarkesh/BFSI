'use server';

// O12: the claims manager pulls a kill switch (§6.6, §20). The type-to-confirm phrase is checked again here and the
// domain checks the role and the decision point name; the switch, who pulled it and why go to the audit log. The
// result comes back to the page, so a refusal is shown rather than lost.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { setKillSwitch } from '@/server/domain/admin';
import { killSwitchPhrase } from '@/app/admin/health/phrase';

const fields = z.object({
  decisionPoint: z.string().trim().min(1).max(60),
  scope: z.string().trim().min(1).max(60),
  active: z.enum(['true', 'false']),
  confirmation: z.string(),
});

/** Returns null when the switch changed, or a plain message saying why it did not. */
export async function setKillSwitchFromOpsAction(form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'The switch could not be read. Reload the page and try again.';
  const { decisionPoint, scope, active, confirmation } = parsed.data;
  const willPause = active === 'true';
  if (confirmation.trim() !== killSwitchPhrase(willPause)) return `Type ${killSwitchPhrase(willPause)} exactly to confirm.`;
  const result = await command('ops.set_kill_switch', (ctx) =>
    setKillSwitch(ctx, { decisionPoint, scope, active: willPause, reason: `${willPause ? 'Paused' : 'Resumed'} ${decisionPoint}/${scope} from the manager dashboard` }));
  if (!result.ok) return result.error;
  revalidatePath('/ops/dashboards');
  return null;
}
