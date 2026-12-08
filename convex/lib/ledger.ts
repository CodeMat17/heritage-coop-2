// The member ledger: one pure function that turns a member's successful
// contributions into everything the app shows or enforces — days paid,
// arrears, days paid ahead, loan eligibility. Shared by Convex functions and
// the Next.js UI (no Convex imports).
//
// Rules
// - Fixed-rate packages owe one daily contribution per day from the
//   registration-payment date. Every paid day settles the OLDEST unpaid day,
//   whatever calendar dates the payment row was stored against (the Squad
//   webhook stores bulk payments from "today" onwards; we never rewrite it).
// - Flexible packages (Brass) pay any amount, never accrue arrears and are
//   never eligible for loans.
// - Loan: fixed-rate members qualify once 3 calendar months have passed since
//   registration and no past day is unpaid. Days paid late still count.
//
// Dates are YYYY-MM-DD strings in UTC.

export const LOAN_MONTHS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

// ─── Date helpers ─────────────────────────────────────────────────────────────

export function isoDateUTC(ms: number): string {
  return new Date(ms).toISOString().split("T")[0];
}

export function addDaysIso(iso: string, days: number): string {
  return isoDateUTC(Date.parse(iso + "T00:00:00Z") + days * DAY_MS);
}

// Whole days from `fromIso` to `toIso` (negative when `toIso` is earlier).
export function daysBetweenIso(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso + "T00:00:00Z") - Date.parse(fromIso + "T00:00:00Z")) / DAY_MS);
}

// Same day-of-month `months` later, clamped to the month's last day
// (30 Nov + 3 months → 28/29 Feb).
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return isoDateUTC(target.getTime());
}

export function endOfMonthIso(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return isoDateUTC(Date.UTC(y, m, 0));
}

// ─── Payments ─────────────────────────────────────────────────────────────────

export type ContributionRow = {
  _creationTime: number;
  squadCreatedAt?: string;
  amount: number;
  coveredDates: string[];
};

// When the money was actually received: Squad's own transaction time if it is
// earlier than our insert time (webhooks can arrive late).
export function paidAtMs(c: { _creationTime: number; squadCreatedAt?: string }): number {
  const squadMs = c.squadCreatedAt ? Date.parse(c.squadCreatedAt) : NaN;
  return Number.isFinite(squadMs) ? Math.min(squadMs, c._creationTime) : c._creationTime;
}

export type LedgerPackage = { daily: number; flexibleDaily?: boolean; loanMax: number };

function fixedStart(registrationPaidAt: number | undefined, pkg: LedgerPackage | null): string | null {
  if (registrationPaidAt === undefined || !pkg || pkg.flexibleDaily || !(pkg.daily > 0)) return null;
  return isoDateUTC(registrationPaidAt);
}

// The calendar dates each contribution actually settled, aligned with the
// input order. Fixed packages settle the oldest unpaid day since registration
// first; stored dates before registration are kept as-is; a date already
// covered by an earlier payment isn't counted twice. Flexible packages keep
// their stored dates. Pass successful contributions only.
export function settledDatesByContribution(args: {
  contributions: ContributionRow[];
  registrationPaidAt?: number;
  pkg: LedgerPackage | null;
}): string[][] {
  const { contributions } = args;
  const startIso = fixedStart(args.registrationPaidAt, args.pkg);
  if (!startIso) return contributions.map((c) => [...c.coveredDates]);

  const order = contributions
    .map((_, i) => i)
    .sort((a, b) => paidAtMs(contributions[a]) - paidAtMs(contributions[b]) || a - b);
  const result: string[][] = contributions.map(() => []);
  const seen = new Set<string>();
  let slot = 0;
  for (const i of order) {
    for (const d of contributions[i].coveredDates) {
      if (seen.has(d)) continue;
      seen.add(d);
      result[i].push(d < startIso ? d : addDaysIso(startIso, slot++));
    }
  }
  return result;
}

// ─── Ledger ───────────────────────────────────────────────────────────────────

export type Ledger = {
  isFlexible: boolean;
  totalSaved: number;
  lastPaymentAt: number | null;
  // Every day paid for (settled order), unique, ascending.
  settledDates: string[];
  // Days paid on/after the registration date (prepaid future days included).
  paidDays: number;
  todayCovered: boolean;
  // Missed past days (today excluded) and what clears them.
  arrearsDays: number;
  arrearsAmount: number;
  // Everything owed including today — pay this to be up to date.
  owedDays: number;
  owedAmount: number;
  // Days paid beyond today.
  aheadDays: number;
  // Last day covered so far, and the next day the next payment will settle.
  paidThroughIso: string | null;
  nextUnpaidIso: string | null;
  loan: {
    eligible: boolean;
    eligibleFromIso: string | null;
    reason: string;
  };
};

export function computeLedger(args: {
  contributions: ContributionRow[];
  // Only pass when registration is paid.
  registrationPaidAt?: number;
  pkg: LedgerPackage | null;
  todayIso: string;
}): Ledger {
  const { contributions, todayIso, pkg } = args;
  const startIso = fixedStart(args.registrationPaidAt, pkg);
  const regIso = args.registrationPaidAt !== undefined ? isoDateUTC(args.registrationPaidAt) : null;

  let totalSaved = 0;
  let lastPaymentAt: number | null = null;
  for (const c of contributions) {
    totalSaved += c.amount;
    if (lastPaymentAt === null || c._creationTime > lastPaymentAt) lastPaymentAt = c._creationTime;
  }

  const settled = [
    ...new Set(settledDatesByContribution({ contributions, registrationPaidAt: args.registrationPaidAt, pkg }).flat()),
  ].sort();
  const paidDays = regIso ? settled.filter((d) => d >= regIso).length : settled.length;

  if (!startIso) {
    // Flexible package (or registration not paid yet): no daily obligation.
    const flexible = !pkg || !!pkg.flexibleDaily || !(pkg.daily > 0);
    return {
      isFlexible: flexible,
      totalSaved,
      lastPaymentAt,
      settledDates: settled,
      paidDays,
      todayCovered: settled.includes(todayIso),
      arrearsDays: 0,
      arrearsAmount: 0,
      owedDays: 0,
      owedAmount: 0,
      aheadDays: 0,
      paidThroughIso: null,
      nextUnpaidIso: null,
      loan: {
        eligible: false,
        eligibleFromIso: null,
        reason: flexible
          ? "Flexible savings plans don't include loans."
          : "Loans open after your registration fee is paid.",
      },
    };
  }

  const daily = pkg!.daily;
  const expectedThroughToday = Math.max(0, daysBetweenIso(startIso, todayIso) + 1);
  const owedDays = Math.max(0, expectedThroughToday - paidDays);
  const todayCovered = owedDays === 0;
  // Today's unpaid contribution is "due", not yet overdue.
  const arrearsDays = todayCovered ? 0 : owedDays - 1;

  const eligibleFromIso = addMonthsIso(startIso, LOAN_MONTHS);
  let reason: string;
  let eligible = false;
  if (!(pkg!.loanMax > 0)) reason = "This package doesn't include loans.";
  else if (todayIso < eligibleFromIso) reason = `Loans open on ${eligibleFromIso}, ${LOAN_MONTHS} months after registration.`;
  else if (arrearsDays > 0) reason = `Pay your ${arrearsDays} missed day${arrearsDays === 1 ? "" : "s"} to qualify for a loan.`;
  else {
    eligible = true;
    reason = "Eligible for a loan.";
  }

  return {
    isFlexible: false,
    totalSaved,
    lastPaymentAt,
    settledDates: settled,
    paidDays,
    todayCovered,
    arrearsDays,
    arrearsAmount: arrearsDays * daily,
    owedDays,
    owedAmount: owedDays * daily,
    aheadDays: Math.max(0, paidDays - expectedThroughToday),
    paidThroughIso: paidDays > 0 ? addDaysIso(startIso, paidDays - 1) : null,
    nextUnpaidIso: addDaysIso(startIso, paidDays),
    loan: { eligible, eligibleFromIso, reason },
  };
}

// The ledger without the (potentially long) list of settled dates.
export function ledgerSummary(ledger: Ledger): Omit<Ledger, "settledDates"> {
  const summary: Partial<Ledger> = { ...ledger };
  delete summary.settledDates;
  return summary as Omit<Ledger, "settledDates">;
}
