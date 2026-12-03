import 'server-only';

/* Demo role metadata for the sign-in / demo screens. Only the synthetic email is
   surfaced to the client so a role card can visibly fill the email field; the
   password is never read here and never leaves the server (resolved inside the
   enterDemo action). Emails are fabricated @casefile.example.test addresses. */

export type DemoRole = { id: string; name: string; icon: string; blurb: string; email: string };

const ROLES: Omit<DemoRole, 'email'>[] = [
  { id: 'intake', name: 'Intake officer', icon: 'file', blurb: 'Open applications and supply evidence' },
  { id: 'analyst', name: 'Credit analyst', icon: 'scale', blurb: 'Review documents and recommend' },
  { id: 'approver', name: 'Approver', icon: 'stamp', blurb: 'Record an independent decision' },
  { id: 'auditor', name: 'Auditor', icon: 'eye', blurb: 'Inspect activity and reports' },
];

export function getDemoRoles(): DemoRole[] {
  let accounts: Record<string, { email?: string }> = {};
  try {
    accounts = JSON.parse(process.env.CASEFILE_DEMO_CREDENTIALS ?? '{}');
  } catch {
    accounts = {};
  }
  return ROLES.map((role) => {
    const email = accounts[role.id]?.email;
    return { ...role, email: typeof email === 'string' ? email : `${role.id}@casefile.example.test` };
  });
}
