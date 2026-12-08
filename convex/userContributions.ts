import { query } from "./_generated/server";
import { v } from "convex/values";
import { getCurrentUser } from "./users";
import { settledDatesByContribution } from "./lib/ledger";
import { loadMember, loadPackage } from "./lib/member";

// The member's payments, newest first. Each row also carries `settledDates`:
// the days it actually paid for, which can differ from the stored
// `coveredDates` (a bulk payment that cleared missed days is stored from the
// payment day onwards).
export const getMyContributions = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query("userContributions")
      .withIndex("byUserId", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();

    const pkg = await loadPackage(ctx, user.selectedPackage);
    const success = rows.filter((c) => c.status === "success");
    const settled = settledDatesByContribution({
      contributions: success,
      registrationPaidAt: user.registrationPaid ? user.registrationPaidAt : undefined,
      pkg,
    });
    const byId = new Map(success.map((c, i) => [c._id, settled[i]]));
    return rows.map((c) => ({ ...c, settledDates: byId.get(c._id) ?? [] }));
  },
});

// The member's ledger (days paid, arrears, loan eligibility) and interest
// bonus. `today` is the client's current UTC date (YYYY-MM-DD); queries must
// not read the wall clock themselves.
export const getMyStats = query({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const { pkg, ledger, interest } = await loadMember(ctx, user, today);
    return { ...ledger, durationDays: pkg?.durationDays ?? 90, interest };
  },
});
