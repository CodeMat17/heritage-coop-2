// The automation rules engine: a declarative list of member rules, each a pure
// function from a member snapshot to at most one email. `automation.ts` runs
// every rule for every member once a day; `deliverEmails` sends each dedupe
// key at most once, so a rule can safely fire on every run until it is sent.
//
// Rules keep no state of their own — they read the member's current state —
// so changing or adding a rule never needs a data migration.
//
// Keep dedupe keys stable: changing one re-sends that email to everyone.

import type { Id } from "../_generated/dataModel";
import type { Ledger } from "./ledger";
import { daysBetweenIso, addDaysIso } from "./ledger";
import type { InterestStatus } from "./interest";
import {
  dailyReminderEmail,
  EmailContent,
  idExpiryEmail,
  interestUnlockedEmail,
  LoanProgress,
  loanEligibleEmail,
  onboardingReminderEmail,
  registrationReminderEmail,
  weeklyStatementEmail,
} from "./emailTemplates";

const DAY_MS = 24 * 60 * 60 * 1000;
export const REGISTRATION_REMINDER_DAYS = [1, 3, 7, 14];
export const ONBOARDING_REMINDER_DAYS = [2, 7];
export const ID_EXPIRY_WARNING_DAYS = 30;

export type MemberSnapshot = {
  userId: Id<"users">;
  name: string;
  email: string;
  createdAt: number;
  isOnboarded: boolean;
  registrationPaid: boolean;
  registrationPaidAt: number | null;
  registrationAmountPaid: number;
  registrationRef: string | null;
  packageSelectedAt: number | null;
  registeredByAdmin: boolean;
  accountClaimed: boolean;
  pkg: {
    packageId: string;
    name: string;
    daily: number;
    loanMax: number;
    regFee: number;
    flexibleDaily: boolean;
  } | null;
  ledger: Omit<Ledger, "settledDates">;
  interest: InterestStatus;
  weekAmount: number;
  weekDays: number;
  hasActiveLoan: boolean;
  // Loan-eligible emails are sent once per "loan cycle": before the first
  // loan, then again after each loan is cleared.
  loanCycleKey: string;
  loanEligibleSentThisCycle: boolean;
  idType: string | null;
  idExpiry: string | null;
};

export type RunContext = { todayIso: string; nowMs: number };

export type PlannedEmail = { kind: string; dedupeKey: string; content: EmailContent };

export type Rule = {
  id: string;
  plan: (m: MemberSnapshot, run: RunContext) => PlannedEmail | null;
};

function highestStage(stages: number[], ageDays: number): number | null {
  const reached = stages.filter((s) => ageDays >= s);
  return reached.length ? reached[reached.length - 1] : null;
}

// Paid, active member on a package (the gate for every savings rule).
function active(m: MemberSnapshot): m is MemberSnapshot & { pkg: NonNullable<MemberSnapshot["pkg"]> } {
  return m.registrationPaid && m.pkg !== null;
}

export function loanProgress(m: MemberSnapshot): LoanProgress {
  return {
    // Flexible packages never get loans, whatever loanMax is set to.
    loanMax: m.pkg && !m.ledger.isFlexible ? m.pkg.loanMax : 0,
    arrearsDays: m.ledger.arrearsDays,
    loanEligible: m.ledger.loan.eligible,
    loanEligibleFromIso: m.ledger.loan.eligibleFromIso,
  };
}

const who = (m: MemberSnapshot) => ({ name: m.name, email: m.email });

export const RULES: Rule[] = [
  {
    id: "registration-reminder",
    plan: (m, { nowMs }) => {
      if (m.registrationPaid || !m.pkg || !m.packageSelectedAt || !m.registrationRef || m.registeredByAdmin) return null;
      const ageDays = Math.floor((nowMs - m.packageSelectedAt) / DAY_MS);
      const stage = highestStage(REGISTRATION_REMINDER_DAYS, ageDays);
      if (stage === null) return null;
      return {
        kind: "registration-reminder",
        dedupeKey: `registration-reminder:${m.userId}:${stage}`,
        content: registrationReminderEmail({
          ...who(m),
          packageName: m.pkg.name,
          regFee: m.pkg.regFee,
          registrationRef: m.registrationRef,
          daysSinceSelection: ageDays,
        }),
      };
    },
  },
  {
    id: "onboarding-reminder",
    plan: (m, { nowMs }) => {
      if (!m.registrationPaid || m.isOnboarded || m.registrationPaidAt === null || m.registeredByAdmin) return null;
      const stage = highestStage(ONBOARDING_REMINDER_DAYS, Math.floor((nowMs - m.registrationPaidAt) / DAY_MS));
      if (stage === null) return null;
      return {
        kind: "onboarding-reminder",
        dedupeKey: `onboarding-reminder:${m.userId}:${stage}`,
        content: onboardingReminderEmail(who(m)),
      };
    },
  },
  {
    id: "id-expiry",
    plan: (m, { todayIso }) => {
      if (!m.registrationPaid || !m.idExpiry || !/^\d{4}-\d{2}-\d{2}/.test(m.idExpiry)) return null;
      const expiryIso = m.idExpiry.slice(0, 10);
      const daysLeft = daysBetweenIso(todayIso, expiryIso);
      if (daysLeft > ID_EXPIRY_WARNING_DAYS) return null;
      const expired = daysLeft < 0;
      return {
        kind: expired ? "id-expired" : "id-expiring",
        dedupeKey: `id-${expired ? "expired" : "expiring"}:${m.userId}:${expiryIso}`,
        content: idExpiryEmail({ ...who(m), idType: m.idType ?? "ID", expiryIso, expired }),
      };
    },
  },
  {
    // Fixed-rate packages only: today unpaid (with any missed days).
    id: "daily-reminder",
    plan: (m, { todayIso }) => {
      if (!active(m) || m.ledger.isFlexible || m.ledger.todayCovered) return null;
      const l = m.ledger;
      return {
        kind: "daily-reminder",
        dedupeKey: `daily-reminder:${m.userId}:${todayIso}`,
        content: dailyReminderEmail({
          ...who(m),
          dailyRate: m.pkg.daily,
          owedDays: l.owedDays,
          owedAmount: l.owedAmount,
          arrearsAmount: l.arrearsAmount,
          ...loanProgress(m),
        }),
      };
    },
  },
  {
    id: "weekly-statement",
    plan: (m, { todayIso }) => {
      if (!active(m) || new Date(todayIso + "T00:00:00Z").getUTCDay() !== 1) return null;
      const l = m.ledger;
      return {
        kind: "weekly-statement",
        dedupeKey: `weekly-statement:${m.userId}:${todayIso}`,
        content: weeklyStatementEmail({
          ...who(m),
          periodStart: addDaysIso(todayIso, -7),
          periodEnd: addDaysIso(todayIso, -1),
          amountThisWeek: m.weekAmount,
          daysThisWeek: m.weekDays,
          totalSaved: l.totalSaved,
          totalDays: l.paidDays,
          arrearsAmount: l.arrearsAmount,
          owedAmount: l.owedAmount,
          ...loanProgress(m),
        }),
      };
    },
  },
  {
    id: "loan-eligible",
    plan: (m) => {
      if (!active(m) || !m.ledger.loan.eligible || m.hasActiveLoan || m.loanEligibleSentThisCycle) return null;
      return {
        kind: "loan-eligible",
        dedupeKey: `loan-eligible:${m.userId}:${m.loanCycleKey}`,
        content: loanEligibleEmail({ ...who(m), loanMax: m.pkg.loanMax }),
      };
    },
  },
  {
    id: "interest-unlocked",
    plan: (m) => {
      const i = m.interest;
      if (!active(m) || !(i.ratePercentPerAnnum > 0) || !(i.principal > 0) || !i.unlocked) return null;
      return {
        kind: "interest-unlocked",
        dedupeKey: `interest-unlocked:${m.userId}:${m.pkg.packageId}`,
        content: interestUnlockedEmail({
          ...who(m),
          principal: i.principal,
          interestAmount: i.interestAmount,
          interestRatePercent: i.ratePercentPerAnnum,
        }),
      };
    },
  },
];

// Runs every rule for one member.
export function planMemberEmails(m: MemberSnapshot, run: RunContext): PlannedEmail[] {
  const out: PlannedEmail[] = [];
  for (const rule of RULES) {
    const planned = rule.plan(m, run);
    if (planned) out.push(planned);
  }
  return out;
}
