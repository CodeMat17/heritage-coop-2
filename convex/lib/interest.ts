// Pure interest-bonus maths shared by Convex functions and the Next.js UI.
// No Convex imports here so the app can import it directly.
//
// Rule (manager, Dec 2026): every package earns the same interest bonus,
// quoted per annum. The member's whole saved balance earns that rate for the
// full period since their first contribution:
//
//   interest = principal × rate% × periodDays / 365
//
// The bonus unlocks once the member has saved for `unlockDays` days.

import { daysBetweenIso, isoDateUTC, paidAtMs } from "./ledger";

export const DEFAULT_INTEREST_RATE_PERCENT_PA = 8.5;
export const DEFAULT_INTEREST_UNLOCK_DAYS = 90;

// Key of the admin-editable settings row in the `content` table.
export const INTEREST_SETTINGS_KEY = "interest-settings";

export type InterestSettings = {
  ratePercentPerAnnum: number;
  unlockDays: number;
};

export function resolveInterestSettings(data: unknown): InterestSettings {
  const d = (data ?? {}) as Partial<Record<keyof InterestSettings, unknown>>;
  const rate = typeof d.ratePercentPerAnnum === "number" && d.ratePercentPerAnnum >= 0
    ? d.ratePercentPerAnnum
    : DEFAULT_INTEREST_RATE_PERCENT_PA;
  const unlock = typeof d.unlockDays === "number" && d.unlockDays >= 0
    ? Math.floor(d.unlockDays)
    : DEFAULT_INTEREST_UNLOCK_DAYS;
  return { ratePercentPerAnnum: rate, unlockDays: unlock };
}

export type InterestStatus = {
  principal: number;
  // Distinct days saved up to today (prepaid future days don't count yet).
  daysSaved: number;
  // Days since the first contribution, inclusive of today.
  periodDays: number;
  unlockDays: number;
  ratePercentPerAnnum: number;
  unlocked: boolean;
  // Interest earned so far (rounded to kobo); paid out only once unlocked.
  interestAmount: number;
};

export function computeInterestStatus(args: {
  contributions: { _creationTime: number; squadCreatedAt?: string; amount: number }[];
  // The member's settled dates from the ledger (missed days first).
  settledDates: string[];
  todayIso: string;
  settings: InterestSettings;
}): InterestStatus {
  const { contributions, todayIso, settings } = args;

  let principal = 0;
  let firstPaidMs = Infinity;
  for (const c of contributions) {
    principal += c.amount;
    firstPaidMs = Math.min(firstPaidMs, paidAtMs(c));
  }
  const daysSaved = args.settledDates.filter((d) => d <= todayIso).length;
  const periodDays = Number.isFinite(firstPaidMs)
    ? Math.max(0, daysBetweenIso(isoDateUTC(firstPaidMs), todayIso) + 1)
    : 0;

  const raw = principal * (settings.ratePercentPerAnnum / 100) * (periodDays / 365);
  const interestAmount = Math.round(raw * 100) / 100;

  return {
    principal,
    daysSaved,
    periodDays,
    unlockDays: settings.unlockDays,
    ratePercentPerAnnum: settings.ratePercentPerAnnum,
    unlocked: daysSaved >= settings.unlockDays,
    interestAmount,
  };
}
