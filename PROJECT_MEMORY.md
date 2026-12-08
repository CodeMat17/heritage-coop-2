# Heritage Coop 2 — Project Memory

This file is the persistent reference for what this app is, how it works, and the rules
governing it. Read this before making assumptions about the domain or architecture.

## What this app is

Heritage Coop is a cooperative (thrift/esusu-style) society web app. Members:
1. Sign up and get onboarded (KYC-style profile capture).
2. Select a contribution package (bronze / silver / gold / diamond / emerald).
3. Pay a one-time registration fee tied to their package.
4. Make ongoing contributions (tracked per day/period).
5. Can apply for loans against a package.

## Tech stack

- **Next.js 16.2.4** (App Router) — this is *not* the Next.js you know from training data.
  Breaking changes exist; consult `node_modules/next/dist/docs/` before assuming API behavior.
- **Convex 1.36** — backend (database + serverless functions). Always read
  `convex/_generated/ai/guidelines.md` before writing/editing Convex code.
- **Clerk** (`@clerk/nextjs`) — authentication. Convex `users` table is keyed by Clerk's
  `externalId`; a webhook (`convex/webhooks.ts` → `users.upsertFromClerk`) keeps it in sync.
- **Squad** — Nigerian payment gateway, used for registration fees and contributions.
  Handled via `app/api/webhooks/squad/route.ts` and verify routes under `app/api/squad/`.
- **Resend + react-email** — transactional emails (e.g. welcome email after paid registration).
- **Tailwind v4 + radix-ui/shadcn + framer-motion** — UI layer.

## Domain model (`convex/schema.ts`)

- `users` — core identity, `isOnboarded`, `selectedPackage`, registration payment
  status/ref/amount, `isAdmin` flag. Indexed by `externalId`, `email`, `registrationRef`.
- `userData` — KYC/profile data: personal info, next-of-kin, banking details, and an
  **encrypted BVN** (see `convex/lib/bvnCrypto.ts`). One-to-one with `users` via `userId`.
- `userContributions` — recurring payments: `transactionRef`, `amount`, `coveredDates`,
  `status`. Indexed by `userId`, `transactionRef`, `status`.
- `userLoans` — loan applications tied to a `packageId`, with lifecycle timestamps
  (`appliedAt` → `approvedAt` → `disbursedAt` → `clearedAt`).

## Key business rules

- **Registration fee tiers** (`convex/registration.ts`): bronze ₦5,000 · silver ₦10,000 ·
  gold ₦20,000 · diamond ₦30,000 · emerald ₦40,000.
- **Idempotent payment processing** — `markRegistrationPaid` checks `registrationPaid` first
  and returns `"duplicate"` rather than double-processing. Underpayment is rejected with
  `"insufficient_amount"`.
- **Shared payment path** — both the client-side verify route and the Squad webhook route
  call the same `registration.processRegistrationPayment` action, gated by
  `CONVEX_WEBHOOK_SECRET`.
- **BVN handling** — BVN is encrypted (`lib/bvnCrypto`) before it ever reaches persisted
  storage. Encryption happens in an `action` (not a `mutation`), since IV generation needs
  non-deterministic randomness that Convex mutations disallow.
- **Registration refs** — human-readable IDs like `HC-2026-123456`, auto-generated on first
  Clerk sync (`upsertFromClerk`).

- **Package changes** — unpaid members can switch via "Change package" on `/payment-instructions`
  (`/select-package?change=1`). Clicking Pay records `registrationCheckoutPackage/StartedAt`;
  for 60 min after that, `users.selectPackage` refuses upgrades (a pending payment for the cheaper
  package would be rejected as short). Downgrades are always allowed. Admins can change any unpaid
  member's package (`admin.changeMemberPackage`, no lock). Paid members can't switch.

- **Switching after payment** — not allowed (decision Dec 2026): it would break the arrears
  maths (past days paid at another rate) and let members save cheaply then upgrade for a bigger
  loan. Exceptions are an admin matter.
- **Ledger** — `convex/lib/ledger.ts` (`computeLedger`, shared by Convex and the UI) is the one
  place that turns contributions into days paid, arrears, days paid ahead and loan eligibility.
  `convex/lib/member.ts` (`loadMember`) loads a member and runs it. Fixed-rate packages owe one
  daily contribution per day from the registration-payment date; every paid day settles the
  OLDEST unpaid day, so members can pay today, pay missed days and pay ahead. Missed past days are
  arrears. The webhook stores a payment's `coveredDates` from the payment day onwards; the ledger
  re-reads them in settled order (`settledDates`). Stored data is never rewritten.
- **Loan eligibility** — fixed-rate packages only: **3 calendar months** after the registration
  payment (`LOAN_MONTHS`) and no missed past days. Days paid late still count. Up to
  `pkg.loanMax`, one active loan at a time.
- **Loan lifecycle** (`convex/admin.ts`, finance roles): pending → approved → disbursed → cleared,
  or pending/approved → rejected (optional reason stored in `notes`, emailed to the member). Each
  step checks the current status server-side. A rejected loan is not active, so the member can
  reapply. `getUserDetail` never returns the encrypted BVN (only `bvnOnFile`) and gives profile
  data only to assist/finance roles.
- **Brass** (flexible) — pays any amount, ₦1,000 registration fee, never accrues arrears, never
  eligible for loans (enforced in code whatever `loanMax` says).
  `packages:applyBrassTerms` sets regFee 1000 / loanMax 0 on the flexible package (run once).
- **Bulk payments** — fixed-rate members pick 1–30 days or "All/Rest of *month*" (+ any missed
  days) on the dashboard; the amount is `daily × days`, and the payment handler credits
  `amount ÷ daily` days.
- **Interest bonus** (manager decision, Dec 2026) — one rate for every package (Brass, Bronze,
  Silver, Gold, Diamond, Emerald): **8.5% per annum** on the whole saved balance for the full
  period since the first contribution: `principal × rate × periodDays / 365`. Unlocks after
  **90 days saved**. Stored as the `interest-settings` row in the `content` table (admin-editable
  under Packages); defaults and maths in `convex/lib/interest.ts`. The legacy per-package
  `interestRatePercent/interestUnlockDays` fields are cleared by
  `packages:clearLegacyInterestFields` (run once per deployment) and no longer written.

## Automation (`convex/crons.ts`)

- Rules engine: `convex/lib/automationRules.ts` is a declarative list of member rules
  (registration/onboarding reminders, ID expiry, daily reminder, Monday statement, loan eligible,
  interest unlocked). Each rule reads the member's current state and returns at most one email;
  rules keep no state. Keep dedupe keys stable — changing one re-sends that email to everyone.
  Loan-eligible emails go once per loan cycle (before the first loan, then after each is cleared).
- Daily 06:00 UTC: `automation.runDailyJobs` runs the rules for every member — contribution reminders (with arrears and a
  `/dashboard#pay` link to pay missed days + today), Monday
  statements, unpaid-registration and incomplete-onboarding follow-ups, loan-eligible and
  interest-unlocked milestones, ID-expiry warnings, then the admin digest.
- Loan apply/approve/disburse/clear schedule `notifications.notifyLoanEvent`.
- All emails go through `notifications.deliverEmails` (Resend REST, deduped via the
  `notifications` table). Convex env: `RESEND_API_KEY`, `AUTOMATION_EMAILS_ENABLED=true`,
  `ADMIN_ALERT_EMAILS`, `APP_URL`.
- Contribution receipts are not automated yet: `contributionReceiptEmail` exists in
  `convex/lib/emailTemplates.ts`, to be wired in when Squad is connected.
- Squad payment files (`app/api/squad/*`, `app/api/webhooks/squad`, `convex/webhooks.ts`,
  `convex/registration.ts`) are deliberately not touched by automation.

## App routes

`sign-in` / `sign-up` (Clerk) · `onboarding` · `select-package` · `payment-instructions` ·
`payment-callback` · `dashboard` (+ `dashboard/admin`) · API: `api/squad/init-payment`,
`api/squad/verify-registration/[ref]`, `api/squad/verify-contributions/[ref]`,
`api/webhooks/squad`.

## Where to look for more

- `convex/_generated/ai/guidelines.md` — Convex API rules and patterns (overrides training data).
- `node_modules/next/dist/docs/` — this project's actual Next.js API surface (overrides training data).
