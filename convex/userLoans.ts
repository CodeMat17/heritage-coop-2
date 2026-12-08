import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { getCurrentUser } from "./users";
import { isoDateUTC } from "./lib/ledger";
import { loadMember } from "./lib/member";

export const ACTIVE_LOAN_STATUSES = ["pending", "approved", "disbursed"];

export const getMyLoans = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    return await ctx.db
      .query("userLoans")
      .withIndex("byUserId", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();
  },
});

// Eligibility is decided by the ledger: fixed-rate package, 3 calendar months
// since registration and no missed days. Flexible (Brass) members never qualify.
export const applyForLoan = mutation({
  args: { amount: v.number(), packageId: v.string() },
  handler: async (ctx, { amount, packageId }) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error("Not authenticated");
    if (user.selectedPackage !== packageId) throw new Error("Package mismatch");

    const { pkg, ledger } = await loadMember(ctx, user, isoDateUTC(Date.now()));
    if (!pkg) throw new Error(`Unknown package "${packageId}"`);
    if (!ledger.loan.eligible) throw new Error(ledger.loan.reason);
    if (!(amount > 0)) throw new Error("Enter a valid loan amount.");
    if (amount > pkg.loanMax) {
      throw new Error(`Amount exceeds the loan cap for your package (₦${pkg.loanMax.toLocaleString("en-NG")})`);
    }

    const loans = await ctx.db
      .query("userLoans")
      .withIndex("byUserId", (q) => q.eq("userId", user._id))
      .collect();
    if (loans.some((l) => ACTIVE_LOAN_STATUSES.includes(l.status))) {
      throw new Error("You already have an active loan");
    }

    const loanId = await ctx.db.insert("userLoans", {
      userId: user._id,
      amount,
      packageId,
      status: "pending",
      appliedAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.notifications.notifyLoanEvent, { loanId, event: "applied" });
    return loanId;
  },
});
