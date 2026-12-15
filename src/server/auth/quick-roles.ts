// The five people offered as one-click sign-in cards and in the header's role switcher: the policyholder, the hospital
// desk, the claims processor, the claims manager and the one Administrator. Keep the sign-in page and the switcher on
// this one list. Every other account still exists and can be opened with a sign-in link (`/sign-in?as=ops-finance`).
// 'admin-rules' is the rules account from before the admins became one (migration 20261215000100_one_admin). Cards only
// show active accounts, so exactly one admin card appears whether or not that migration has run.
export const QUICK_ROLES = ['cust-midclaim', 'partner-hospital', 'ops-processor', 'ops-manager', 'admin', 'admin-rules'] as const;
