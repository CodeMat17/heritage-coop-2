import { mutation, query, MutationCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { requireRole, requireAnyAdmin, hasRole } from "./lib/adminAuth";

export const getTotalSaved = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, ["finance-admin", "finance-assist-admin"]);
    const contributions = await ctx.db
      .query("userContributions")
      .withIndex("byStatus", (q) => q.eq("status", "success"))
      .collect();
    return contributions.reduce((sum, c) => sum + c.amount, 0);
  },
});

// Headline numbers for the admin summary cards. Still reads every member row,
// but returns three numbers instead of the whole table. When the membership
// gets large, swap this for @convex-dev/aggregate counters.
export const getMemberCounts = query({
  args: {},
  handler: async (ctx) => {
    await requireAnyAdmin(ctx);
    let total = 0;
    let onboarded = 0;
    let withPackage = 0;
    for await (const u of ctx.db.query("users")) {
      total++;
      if (u.isOnboarded) onboarded++;
      if (u.selectedPackage) withPackage++;
    }
    return { total, onboarded, withPackage };
  },
});

// Member list for the Assist tab, newest first, one page at a time.
export const listMembers = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireAnyAdmin(ctx);
    return await ctx.db.query("users").order("desc").paginate(args.paginationOpts);
  },
});

const SEARCH_LIMIT = 20;

// Finds members by name (full-text), or by the start of their email or
// registration ref (e.g. "HC-2026-12"). Returns at most a few dozen matches.
export const searchMembers = query({
  args: { term: v.string() },
  handler: async (ctx, { term }) => {
    await requireAnyAdmin(ctx);
    const text = term.trim().slice(0, 100);
    if (!text) return [];
    const lower = text.toLowerCase();
    const upper = text.toUpperCase();

    const [byName, byEmail, byRef] = await Promise.all([
      ctx.db
        .query("users")
        .withSearchIndex("search_name", (q) => q.search("name", text))
        .take(SEARCH_LIMIT),
      ctx.db
        .query("users")
        .withIndex("byEmail", (q) => q.gte("email", lower).lt("email", lower + "￿"))
        .take(SEARCH_LIMIT),
      ctx.db
        .query("users")
        .withIndex("byRegistrationRef", (q) =>
          q.gte("registrationRef", upper).lt("registrationRef", upper + "￿"),
        )
        .take(SEARCH_LIMIT),
    ]);

    // Exact email/ref matches first, then name matches by relevance.
    const seen = new Set<string>();
    const results = [];
    for (const u of [...byEmail, ...byRef, ...byName]) {
      if (seen.has(u._id)) continue;
      seen.add(u._id);
      results.push(u);
    }
    return results.slice(0, SEARCH_LIMIT * 2);
  },
});

export const getUserDetail = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    await requireAnyAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (!user) return null;
    // Profile/KYC data (bank details, next of kin) only goes to the roles that
    // work with members' money or records. The encrypted BVN never leaves the
    // server — the client only learns whether one is on file.
    const canSeeProfile = await hasRole(ctx, ["assist-admin", "finance-admin", "finance-assist-admin"]);
    const userDataDoc = canSeeProfile
      ? await ctx.db
          .query("userData")
          .withIndex("byUserId", (q) => q.eq("userId", userId))
          .unique()
      : null;
    let userData = null;
    if (userDataDoc) {
      const { bvn, ...rest } = userDataDoc;
      userData = { ...rest, bvnOnFile: bvn.length > 0 };
    }
    const contributions = await ctx.db
      .query("userContributions")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .order("desc")
      .collect();
    const loans = await ctx.db
      .query("userLoans")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .order("desc")
      .collect();
    return { user, userData, contributions, loans };
  },
});

// Lets an admin move an unpaid member to another package, e.g. back to the one a
// short Squad payment actually covered. No checkout lock — the admin decides.
export const changeMemberPackage = mutation({
  args: { userId: v.id("users"), packageId: v.string() },
  handler: async (ctx, { userId, packageId }) => {
    await requireRole(ctx, ["assist-admin", "finance-assist-admin"]);
    const user = await ctx.db.get(userId);
    if (!user) throw new ConvexError("Member not found.");
    if (user.registrationPaid) {
      throw new ConvexError("Registration is already paid; the package can't be changed here.");
    }
    const pkg = await ctx.db
      .query("packages")
      .withIndex("byPackageId", (q) => q.eq("packageId", packageId))
      .unique();
    if (!pkg) throw new ConvexError("That package no longer exists.");
    await ctx.db.patch(userId, { selectedPackage: packageId, packageSelectedAt: Date.now() });
  },
});

// ── Loan lifecycle ──────────────────────────────────────────────────────────
// pending → approved → disbursed → cleared, or pending/approved → rejected.
// Each step checks the loan's current status inside the mutation, so a stale
// screen or two admins clicking at once can't skip, repeat or reverse a step
// (and the member never gets a duplicate email).

const LOAN_STEP_FROM = {
  approved: ["pending"],
  disbursed: ["approved"],
  cleared: ["disbursed"],
  rejected: ["pending", "approved"],
} as const;

type LoanStep = keyof typeof LOAN_STEP_FROM;

async function moveLoan(ctx: MutationCtx, loanId: Id<"userLoans">, to: LoanStep, notes?: string) {
  await requireRole(ctx, ["finance-admin", "finance-assist-admin"]);
  const loan = await ctx.db.get(loanId);
  if (!loan) throw new ConvexError("Loan not found.");
  const allowedFrom: readonly string[] = LOAN_STEP_FROM[to];
  if (!allowedFrom.includes(loan.status)) {
    throw new ConvexError(`This loan is already ${loan.status}; it can't be marked ${to}. Refresh to see its current state.`);
  }
  const now = Date.now();
  const stamp =
    to === "approved" ? { approvedAt: now }
    : to === "disbursed" ? { disbursedAt: now }
    : to === "cleared" ? { clearedAt: now }
    : { rejectedAt: now, ...(notes ? { notes } : {}) };
  await ctx.db.patch(loanId, { status: to, ...stamp });
  await ctx.scheduler.runAfter(0, internal.notifications.notifyLoanEvent, { loanId, event: to });
}

export const approveLoan = mutation({
  args: { loanId: v.id("userLoans") },
  handler: async (ctx, { loanId }) => moveLoan(ctx, loanId, "approved"),
});

export const disburseLoan = mutation({
  args: { loanId: v.id("userLoans") },
  handler: async (ctx, { loanId }) => moveLoan(ctx, loanId, "disbursed"),
});

export const clearLoan = mutation({
  args: { loanId: v.id("userLoans") },
  handler: async (ctx, { loanId }) => moveLoan(ctx, loanId, "cleared"),
});

// Declines a pending (or approved but not yet disbursed) loan. A rejected loan
// is no longer "active", so the member can apply again.
export const rejectLoan = mutation({
  args: { loanId: v.id("userLoans"), reason: v.optional(v.string()) },
  handler: async (ctx, { loanId, reason }) => {
    const trimmed = reason?.trim().slice(0, 500);
    await moveLoan(ctx, loanId, "rejected", trimmed || undefined);
  },
});
