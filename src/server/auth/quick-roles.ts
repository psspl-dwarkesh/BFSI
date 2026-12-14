// The six people offered as one-click sign-in cards and in the header's role switcher: one from each portal, plus
// the claims manager and the compliance auditor (who can read every admin screen). Keep the sign-in page and the
// switcher on this one list.
// 'admin-rules' is the rules account from before the admins became one (migration 20261214000100_one_admin). Cards only
// show active accounts, so exactly one admin card appears whether or not that migration has run.
export const QUICK_ROLES = ['cust-midclaim', 'partner-hospital', 'ops-processor', 'ops-manager', 'admin', 'admin-rules', 'admin-audit'] as const;
