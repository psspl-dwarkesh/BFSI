# One claim, every portal: the repeatable flow

This is a short script you can run again and again. Each run creates a new cashless claim and takes it from the
hospital desk to the bank, through operations, a manager and the auditor. Nothing needs resetting between runs.

Tested end to end on 14 Dec 2026 (claims CLM-104301 and CLM-104302).

## Before you start

- Sign in from the sign-in page by clicking a person card. The links below open the right card.
- One browser holds one signed-in person. Signing in as someone else signs the first person out. That is expected.
- If two people present from one machine, use two different browsers (or one normal and one private window).
- Everything you do is saved for real. The live site and the local copy share one database.

## Patients you can use

A hospital finds the patient by the number on their health card (the e-card).

| E-card | Patient | Policy | Note |
| --- | --- | --- | --- |
| ECARD-5001-1 | Aarav Sharma | ABHP-5001 family, cover ₹10 lakh | Clean history. Best first choice |
| ECARD-5001-2 | Sita Sharma | ABHP-5001 family | Aarav's wife |
| ECARD-5002-1 | Priya Patel | ABHP-5002 individual, cover ₹5 lakh | The customer persona ("Priya") can log in and see it |
| ECARD-5003-2 | Anjali Verma | ABHP-5003 family, cover ₹7 lakh | Family has a claim under investigation, so it may go to a person |
| ECARD-5004-1 | Lakshmi Iyer | ABHP-5004 senior | Senior plan |

Use a different policy for each run on the same day. Two cashless claims on one policy within 24 hours are flagged as a
possible duplicate (a task for a claims processor). That is correct behaviour, and you can show it on purpose.

Wrong or unknown numbers are refused with a plain message, for example "No policy matches that number".

## Two ways through

| Path | What you pick at step 1 | What happens |
| --- | --- | --- |
| Fast path | Procedure "Dengue fever medical management", estimate ₹45,000 | The rules authorise it in seconds. No person needed |
| People path | Procedure "Other treatment", for example Viral pneumonia, ₹60,000, 5 days | The rules send it to the medical officer with the reason |

The people path shows more of the portal. Use it for the main demo, and run the fast path once to show automation.

## The steps

### 1. Hospital raises the cashless request (Partner portal)

Sign in: `/sign-in?as=partner-hospital` (Anita Rao, Sunrise Multispecialty Hospital). Go to **Pre-authorisation**.

1. Under **Raise a cashless request**, type the e-card number and press **Find the patient**.
2. Check the policy, plan and policyholder. Pick the patient.
3. Pick the procedure, type the diagnosis and planned treatment, room, expected stay and estimate.
4. Press **Send cashless request**.

You see either "Cashless authorised" or "Sent to a medical officer" with the reason. Note the claim number (CLM-...).

Say: "The hospital never types policy details. The card number finds the policy, and only the people on it can be
chosen. The 1-hour regulatory clock starts now."

### 2. Customer sees it (Customer portal, optional here)

Sign in: `/sign-in?as=cust-midclaim` (Priya) if you used Priya's card. **Claims** shows the new claim at once, with
its timeline.

### 3. Medical officer authorises (Operations)

Sign in: `/sign-in?as=ops-medical` (Dr. Kavita Shah, authority ₹3 lakh). Go to **Medical officer**.

1. Find the request (status "With a medical officer" on the hospital side, "Referred" here).
2. Open **Decide this request**, keep **Authorise**, check the amount, write one line of clinical reasoning.
3. Press **Authorise**.

Say: "The machine can approve, but never refuse. Anything unusual goes to a named doctor, and the reason is recorded."

### 4. Hospital raises the discharge with the final bill (Partner portal)

Sign in as Anita again. Go to **Discharge & billing**.

1. **Cashless admission** lists only patients who are admitted and authorised.
2. Enter the final bill total, room rent per day and days admitted.
3. Enter each bill line. Add one line of **Non-medical items** (for example "Attendant food and toiletries", ₹2,000)
   to show a deduction.
4. Open **Confirm and submit the final bill** and press **Request discharge authorisation**.

Example that works: Room rent ₹15,000 (5 days), Medicines ₹24,000, Diagnostics and scans ₹21,500, Non-medical items
₹2,000. Total ₹62,500, room rent ₹3,000 a day.

The rules settle the bill line by line. In the example, ₹60,500 is approved and ₹2,000 is not payable, with the
policy clause named.

### 5. Finance releases the payment (Operations)

Sign in: `/sign-in?as=ops-finance` (Pooja Agarwal). Go to **Payment operations**.

1. The payment shows "Awaiting release".
2. Press **Release**, then **Release now**. The bank reference appears and the status becomes "Confirmed".

Say: "Whoever creates a payment can never release it. The system checks that on the server, not just on screen."

### 6. Customer sees the money and questions a deduction (Customer portal)

Sign in as Priya (`/sign-in?as=cust-midclaim`). Open the claim, then **Settlement**.

1. Every line shows what was paid, what was deducted, why, and the policy clause.
2. Under **Does a deduction look wrong?** press **Question this line**, write why, and press **Send for review**.

### 7. Operations manager answers (Operations)

Sign in: `/sign-in?as=ops-manager` (Arjun Reddy). Open the claim (`/ops/claims/CLM-...`).

1. The **Deduction disputes** card shows the customer's question with a 48-hour due date.
2. Pick an outcome: **Deduction stands**, **Refund in full** or **Refund in part**. Write the answer and press
   **Send answer**.

A refund creates a new payment that goes back to step 5. Arjun made it, so someone else (Pooja) must release it.

### 8. Auditor sees the whole trail (Admin)

Sign in: `/sign-in?as=admin-audit` (Compliance Auditor). Go to **Audit explorer** and type the claim number in the
filter.

Every step appears in order with who did it: hospital, rules, doctor, finance, customer, manager. The chain check says
"Intact".

### 9. Go again

Start at step 1 with the next patient card.

## If something does not go as expected

| You see | Why | What to do |
| --- | --- | --- |
| "Cashless is suspended for this hospital" | The hospital's cashless status was switched off in admin | Switch it back on in Admin, Network |
| The request goes to a person on the fast path | Risk score, kill switch, or duplicate check | Fine to show. Decide it as the medical officer |
| "This patient is not an insured member of that policy" | Wrong patient for that card | Find the card again |
| The discharge list is empty | No admitted patient is authorised yet | Finish step 3 first |
| "You created this payment, so you cannot release it" | Maker and checker must differ | Release it as a different finance person |
