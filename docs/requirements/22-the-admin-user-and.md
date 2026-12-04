[← 21. Design system, brand and the feel of security](21-design-system-brand-and.md) · [Index](../README.md) · [23. Technology stack, libraries and build concepts →](23-technology-stack-libraries-and.md)

# 22. The admin user and control console, in depth

Admin is not one superuser. It is a family of narrow, heavily audited roles (section 5.2) whose shared property is that their changes affect everyone else's behaviour — so every admin action is drafted, second-approved, effective-dated, reversible and logged. No admin role can read claim content by default: operating the system and seeing its data are separate privileges.

## 22.1 Admin roles and their boundaries

| Admin role | Can | Cannot |
| --- | --- | --- |
| User administrator | Create/disable users, assign roles and attributes, set authority limits from the approved delegation matrix, run access reviews | Approve their own grant; raise anyone's limit above the matrix; see claim or medical content |
| Product / rules configurator | Author rule sets, document checklists, SLA definitions, reason codes; run shadow tests; schedule effective dates | Publish without a second approver; edit a rule version already in force (new version only) |
| Threshold owner (risk) | Tune STP caps, confidence cut-offs, fraud bands, velocity limits | Exceed board-approved outer bounds coded as guardrails on the guardrails |
| Template & campaign admin | Manage message templates, languages, cadences, offer catalogues | Send anything without compliance approval state = approved |
| Network administrator | Empanel, suspend and de-list hospitals/garages/surveyors, maintain rate cards | Change a partner's bank details without verification + second approval |
| Model owner | Register, promote, roll back models; set shadow mode; acknowledge drift alerts | Push a model that lacks a validation report; disable decision logging |
| Integration/system admin | Manage connections, keys (in the vault), webhooks, environments, feature flags, catastrophe-mode switch | Read message payloads containing personal data in plain form |
| Security administrator | Sessions, MFA policy, IP rules, break-glass approvals, incident runbook | Grant themselves business roles (separation enforced) |
| Compliance / auditor | Read everything incl. audit trail, decision logs, committee minutes; export regulator returns | Change anything |

## 22.2 The lifecycle every admin change follows

1. **Draft** — change captured with a reason and a diff view of before/after.
2. **Test** — rules and thresholds replay against the last N days of real decisions; the diff report ("would have changed 214 of 18,000 outcomes, ₹X impact") attaches to the draft.
3. **Approve** — a different person in the approving role signs off; conflicts (author = approver) are blocked.
4. **Schedule** — effective date/time; emergency "now" requires the security admin as a third eye.
5. **Live** — the version stamps every decision it touches (9.1), so any claim can be replayed against the exact configuration that decided it.
6. **Roll back** — one click restores the prior version; the rollback is itself a versioned, approved change.

## 22.3 What the console must make easy (because someone will do it monthly)

- Clone a product's checklist and rules to launch a variant.
- Add a language to all templates and see translation coverage per template.
- Raise the STP cap by ₹5,000 and see the replay impact before approving.
- Declare a catastrophe: pick region + perils, and the relaxed checklist, surge queues and daily regulator report switch on together.
- Answer an IRDAI query: one search in the audit explorer returns the claim's full history, every viewer, every decision version, exportable as a signed PDF.
- Quarterly access certification: managers get a list of their people's entitlements to confirm or revoke; unconfirmed access expires by itself.

## 22.4 Admin telemetry

The console's own dashboard watches the watchers: configuration changes per week with approval latency, rules awaiting approval past 7 days, emergency changes this quarter (target: rare), break-glass uses and their reviews, kill-switch activations, drift alerts unacknowledged, and access reviews overdue. These numbers go to the quarterly governance pack automatically — the same evidence the 2025 fraud framework and the 2026 cyber guidelines expect boards to see.

---

[← 21. Design system, brand and the feel of security](21-design-system-brand-and.md) · [Index](../README.md) · [23. Technology stack, libraries and build concepts →](23-technology-stack-libraries-and.md)
