import { internalAction, internalQuery } from "./_generated/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { addDaysIso, isoDateUTC, ledgerSummary } from "./lib/ledger";
import { loadInterestSettings, loadMember } from "./lib/member";
import { MemberSnapshot, ONBOARDING_REMINDER_DAYS, planMemberEmails, PlannedEmail } from "./lib/automationRules";
import { ACTIVE_LOAN_STATUSES } from "./userLoans";
import { adminRecipients, deliverEmails, OutgoingEmail } from "./notifications";
import { adminDigestEmail, AdminDigestData, DigestMember, formatNaira } from "./lib/emailTemplates";

// Daily automation runner (scheduled in crons.ts):
//   1. page through members and build a snapshot of each,
//   2. run the rules in lib/automationRules.ts → member emails,
//   3. tally the admin digest and send it.

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 25;

export const getMemberPage = internalQuery({
  args: { paginationOpts: paginationOptsValidator, todayIso: v.string(), nowMs: v.number() },
  handler: async (ctx, { paginationOpts, todayIso, nowMs }) => {
    const page = await ctx.db.query("users").paginate(paginationOpts);
    const weekAgo = nowMs - 7 * DAY_MS;
    const interestSettings = await loadInterestSettings(ctx);

    const members: MemberSnapshot[] = [];
    for (const user of page.page) {
      if (user.isAdmin) continue;
      const { pkg, contributions, ledger, interest } = await loadMember(ctx, user, todayIso, interestSettings);

      let weekAmount = 0;
      const weekDates = new Set<string>();
      for (const c of contributions) {
        if (c._creationTime >= weekAgo) {
          weekAmount += c.amount;
          for (const d of c.coveredDates) weekDates.add(d);
        }
      }

      const loans = await ctx.db
        .query("userLoans")
        .withIndex("byUserId", (q) => q.eq("userId", user._id))
        .collect();
      const lastClearedAt = Math.max(0, ...loans.map((l) => l.clearedAt ?? 0));
      const lastEligibleEmail = await ctx.db
        .query("notifications")
        .withIndex("byUserId", (q) => q.eq("userId", user._id))
        .order("desc")
        .filter((q) => q.and(q.eq(q.field("kind"), "loan-eligible"), q.eq(q.field("status"), "sent")))
        .first();

      const userData = user.isOnboarded
        ? await ctx.db
            .query("userData")
            .withIndex("byUserId", (q) => q.eq("userId", user._id))
            .unique()
        : null;

      members.push({
        userId: user._id,
        name: user.name,
        email: user.email,
        createdAt: user._creationTime,
        isOnboarded: user.isOnboarded ?? false,
        registrationPaid: user.registrationPaid ?? false,
        registrationPaidAt: user.registrationPaidAt ?? null,
        registrationAmountPaid: user.registrationAmountPaid ?? 0,
        registrationRef: user.registrationRef ?? null,
        packageSelectedAt: user.packageSelectedAt ?? null,
        registeredByAdmin: user.registeredByAdmin ?? false,
        accountClaimed: user.accountClaimed ?? false,
        pkg: pkg
          ? {
              packageId: pkg.packageId,
              name: pkg.name,
              daily: pkg.daily,
              loanMax: pkg.loanMax,
              regFee: pkg.regFee,
              flexibleDaily: pkg.flexibleDaily ?? false,
            }
          : null,
        ledger: ledgerSummary(ledger),
        interest,
        weekAmount,
        weekDays: weekDates.size,
        hasActiveLoan: loans.some((l) => ACTIVE_LOAN_STATUSES.includes(l.status)),
        loanCycleKey: lastClearedAt > 0 ? String(lastClearedAt) : "first",
        loanEligibleSentThisCycle: lastEligibleEmail !== null && lastEligibleEmail.sentAt > lastClearedAt,
        idType: userData?.meansOfIdentification ?? null,
        idExpiry: userData?.meansOfIdentificationExpiryDate ?? null,
      });
    }
    return { members, isDone: page.isDone, continueCursor: page.continueCursor };
  },
});

export const getDigestData = internalQuery({
  args: { sinceMs: v.number(), untilMs: v.number() },
  handler: async (ctx, { sinceMs, untilMs }) => {
    const contributions = await ctx.db
      .query("userContributions")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", sinceMs).lt("_creationTime", untilMs))
      .collect();

    const names = new Map<Id<"users">, { name: string; email: string }>();
    const lookup = async (userId: Id<"users">) => {
      if (!names.has(userId)) {
        const u = await ctx.db.get(userId);
        names.set(userId, { name: u?.name ?? "Unknown", email: u?.email ?? "" });
      }
      return names.get(userId)!;
    };

    let collectedAmount = 0;
    let collectedCount = 0;
    const underpayments: DigestMember[] = [];
    for (const c of contributions) {
      if (c.status === "success") {
        collectedAmount += c.amount;
        collectedCount++;
      } else if (c.status === "underpayment") {
        underpayments.push({ ...(await lookup(c.userId)), detail: `paid ${formatNaira(c.amount)} (ref ${c.transactionRef})` });
      }
    }

    const loanList = async (status: string, dateField: "appliedAt" | "approvedAt") => {
      const loans = await ctx.db
        .query("userLoans")
        .withIndex("byStatus", (q) => q.eq("status", status))
        .take(200);
      const out: DigestMember[] = [];
      for (const l of loans) {
        const when = l[dateField];
        const age = when ? Math.floor((untilMs - when) / DAY_MS) : null;
        out.push({ ...(await lookup(l.userId)), detail: `${formatNaira(l.amount)}${age !== null ? ` · ${age} day${age === 1 ? "" : "s"} waiting` : ""}` });
      }
      return out;
    };

    return {
      collectedAmount,
      collectedCount,
      underpayments,
      pendingLoans: await loanList("pending", "appliedAt"),
      approvedNotDisbursed: await loanList("approved", "approvedAt"),
    };
  },
});

function emptyDigest(dateIso: string): AdminDigestData {
  return {
    dateIso,
    collectedAmount: 0,
    collectedCount: 0,
    underpayments: [],
    registrationsPaid: 0,
    registrationFees: 0,
    newSignups: 0,
    activeMembers: 0,
    membersInArrears: 0,
    totalArrearsAmount: 0,
    topArrears: [],
    newlyEligible: [],
    pendingLoans: [],
    approvedNotDisbursed: [],
    unpaidRegistrations: 0,
    incompleteOnboarding: [],
    idExpiring: [],
    unclaimedAccounts: [],
  };
}

// Adds one member to the admin digest. `planned` is what the rules produced.
function tallyDigest(d: AdminDigestData, m: MemberSnapshot, planned: PlannedEmail[], todayIso: string, nowMs: number) {
  const who = { name: m.name, email: m.email };
  const yesterdayStart = Date.parse(addDaysIso(todayIso, -1) + "T00:00:00Z");
  const todayStart = yesterdayStart + DAY_MS;
  const between = (t: number | null) => t !== null && t >= yesterdayStart && t < todayStart;

  if (between(m.createdAt)) d.newSignups++;
  if (m.registeredByAdmin && !m.accountClaimed) {
    d.unclaimedAccounts.push({ ...who, detail: m.registrationPaid ? "registration paid" : "registration unpaid" });
  }
  if (!m.registrationPaid) {
    if (m.pkg && m.packageSelectedAt) d.unpaidRegistrations++;
    return;
  }

  d.activeMembers++;
  if (between(m.registrationPaidAt)) {
    d.registrationsPaid++;
    d.registrationFees += m.registrationAmountPaid;
  }
  if (!m.isOnboarded && m.registrationPaidAt !== null) {
    const ageDays = Math.floor((nowMs - m.registrationPaidAt) / DAY_MS);
    if (ageDays >= ONBOARDING_REMINDER_DAYS[0]) d.incompleteOnboarding.push({ ...who, detail: `paid ${ageDays} days ago` });
  }
  if (m.ledger.arrearsDays > 0) {
    d.membersInArrears++;
    d.totalArrearsAmount += m.ledger.arrearsAmount;
    d.topArrears.push({ ...who, detail: `${m.ledger.arrearsDays} days · ${formatNaira(m.ledger.arrearsAmount)}` });
  }
  for (const p of planned) {
    if (p.kind === "id-expired" || p.kind === "id-expiring") {
      const expiry = m.idExpiry?.slice(0, 10) ?? "";
      d.idExpiring.push({ ...who, detail: p.kind === "id-expired" ? `expired ${expiry}` : `expires ${expiry}` });
    }
    if (p.kind === "loan-eligible" && m.pkg) {
      d.newlyEligible.push({ ...who, detail: `up to ${formatNaira(m.pkg.loanMax)}` });
    }
  }
}

export const runDailyJobs = internalAction({
  args: {},
  handler: async (ctx) => {
    const nowMs = Date.now();
    const todayIso = isoDateUTC(nowMs);
    const yesterdayIso = addDaysIso(todayIso, -1);
    const digest = emptyDigest(yesterdayIso);

    let cursor: string | null = null;
    let sent = 0;
    for (;;) {
      const page: { members: MemberSnapshot[]; isDone: boolean; continueCursor: string } = await ctx.runQuery(
        internal.automation.getMemberPage,
        { paginationOpts: { numItems: PAGE_SIZE, cursor }, todayIso, nowMs }
      );
      const emails: OutgoingEmail[] = [];
      for (const m of page.members) {
        const planned = planMemberEmails(m, { todayIso, nowMs });
        tallyDigest(digest, m, planned, todayIso, nowMs);
        for (const p of planned) {
          emails.push({ to: m.email, userId: m.userId, kind: p.kind, dedupeKey: p.dedupeKey, ...p.content });
        }
      }
      sent += await deliverEmails(ctx, emails);
      if (page.isDone) break;
      cursor = page.continueCursor;
    }

    const sinceMs = Date.parse(yesterdayIso + "T00:00:00Z");
    const data = await ctx.runQuery(internal.automation.getDigestData, { sinceMs, untilMs: sinceMs + DAY_MS });
    Object.assign(digest, data);
    digest.topArrears.sort((a, b) => parseInt(b.detail) - parseInt(a.detail));

    const adminEmails: OutgoingEmail[] = adminRecipients().map((admin) => ({
      dedupeKey: `admin-digest:${todayIso}:${admin}`,
      kind: "admin-digest",
      to: admin,
      ...adminDigestEmail(admin, digest),
    }));
    sent += await deliverEmails(ctx, adminEmails);

    console.log(`[automation] daily jobs for ${todayIso}: ${sent} emails sent`);
    return null;
  },
});
