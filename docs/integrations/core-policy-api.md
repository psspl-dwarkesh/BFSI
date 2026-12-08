# Core policy system API

The portal asks the insurer's core policy administration system for the live policy before every coverage check
(requirements §6.4 CLM-04 and §11). The core system is the system of record. The portal keeps its own copy of each
policy for screens, documents and for when the core system cannot answer.

Code: [`src/server/adapters/core-policy.ts`](../../src/server/adapters/core-policy.ts), called from `runCoverage` in
[`src/server/domain/claims/pipeline.ts`](../../src/server/domain/claims/pipeline.ts).
Tests: [`tests/core-policy.test.ts`](../../tests/core-policy.test.ts).

## Configuration

| Variable | Required | Meaning |
| --- | --- | --- |
| `CORE_POLICY_API_URL` | yes | Base address, for example `https://core.insurer.in/api/v1`. HTTPS only, except `http://localhost` and `http://127.0.0.1` for local testing. |
| `CORE_POLICY_API_KEY` | yes | Sent as `Authorization: Bearer <key>`. Keep it in `.env.local` or deployment secrets. |
| `CORE_POLICY_TIMEOUT_MS` | no | Per request. Default 4000, limited to 500 to 15000. |

With either required variable missing, or an `http://` address that is not local, the portal's own policy tables are
the system of record and nothing is called.

## Request

```
GET {CORE_POLICY_API_URL}/policies/{policyNo}
Authorization: Bearer {CORE_POLICY_API_KEY}
Accept: application/json
```

`policyNo` is URL-encoded. One request per coverage check, no caching, no retries inside a check. The request runs
inside the claim's write transaction, so the timeout bounds how long that transaction stays open.

## Response

`200` with this JSON. Amounts are integer paise. Dates are `YYYY-MM-DD`. Fields marked optional may be left out.

| Field | Type | Notes |
| --- | --- | --- |
| `policyNo` | string | Must equal the requested number, or the answer is rejected. |
| `status` | `active` `grace` `lapsed` `cancelled` `expired` `renewed` `ported_out` | |
| `periodStart`, `periodEnd` | date | Current policy period. |
| `firstInception` | date | Start of continuous cover, used for waiting periods. |
| `premiumMode` | `annual` `half_yearly` `quarterly` `monthly` | |
| `premiumPaidUpTo` | date or null, optional | Cover is paid up to and including this day. Null means nothing is paid. Left out, premium counts as received unless the status is `lapsed` or `cancelled`. |
| `sumInsuredPaise` | integer > 0 | |
| `cumulativeBonusPaise` | integer, optional | Default 0. |
| `addOns` | string[], optional | Add-on codes as the portal knows them, for example `consumables`, `zero_dep`. |
| `deductiblePaise` | integer, optional | Default 0. |
| `copayPercent` | integer 0 to 100, optional | Default 0. |
| `wordingVersion` | string | Policy wording the clauses come from. |
| `members` | array, optional | `memberNo`, `name`, `dob`, `coveredSince`, `preExisting` (string[]), `active` (boolean, default true). |
| `vehicle` | object or null, optional | `regNo`, `make`, `model`, `cc`, `use` (`private` or `commercial`), `manufactureYear`, `idvPaise`. |
| `financier` | string or null, optional | Hypothecation. |
| `endorsements` | array, optional | `no`, `effectiveFrom`, `summary`. Accepted, not used in rules yet. |

Other status codes:

| Status | Outcome reason |
| --- | --- |
| `404` | `not_found`: the core system does not know the policy. |
| `401`, `403` | `unauthorised`: the key is wrong or lacks access. |
| other non-2xx | `server_error` |
| no answer within the timeout | `timeout` |
| connection failure | `network` |
| 200 with a body that does not match the schema | `invalid_response` |

## What the portal does with the answer

| Outcome | Coverage check | Claim routing |
| --- | --- | --- |
| Core answered | Runs on the core values: status, period, inception, premium paid for the loss date, sum insured, bonus, add-ons, deductible, co-payment, wording, vehicle and IDV, and the claimant's cover date, date of birth and pre-existing conditions. Each difference from the portal copy is listed on the coverage sheet and audited as `policy.core.difference`. | Normal rules. If the claimant's `memberNo` is missing or inactive in the core answer, rule `CORE-02` refers the claim to a person. |
| Core configured but unavailable | Runs on the portal copy. | Rule `CORE-01` refers the claim to a person, so it never goes straight through. |
| No core system configured | Runs on the portal copy. | Normal rules. |

The coverage sheet stores the source (`summary.policySource`) and the Claim 360 page shows it on the coverage card:
which system answered, when, how long it took, and the differences. The `claim.coverage.evaluated` event carries the
source as `core`, `core_unavailable` or `portal`.

## Not covered yet

- The portal copy is not updated from the core answer. Differences are shown and audited for a person to reconcile.
- Policy issuance on renewal writes to the portal tables only. Pushing the new policy to the core system is a separate
  integration.
- No health check in the admin console calls the core system on its own.
