import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireRole } from "./lib/adminAuth";
import { INTEREST_SETTINGS_KEY } from "./lib/interest";
import { loadInterestSettings } from "./lib/member";

// Interest bonus settings shared by every package (rate per annum + unlock days).
export const getInterestSettings = query({
  args: {},
  handler: async (ctx) => loadInterestSettings(ctx),
});

export const setInterestSettings = mutation({
  args: { ratePercentPerAnnum: v.number(), unlockDays: v.number() },
  handler: async (ctx, { ratePercentPerAnnum, unlockDays }) => {
    await requireRole(ctx, ["content-admin", "finance-admin"]);
    if (!Number.isFinite(ratePercentPerAnnum) || ratePercentPerAnnum < 0 || ratePercentPerAnnum > 100) {
      throw new Error("Interest rate must be between 0 and 100.");
    }
    if (!Number.isInteger(unlockDays) || unlockDays < 0 || unlockDays > 3650) {
      throw new Error("Unlock days must be a whole number between 0 and 3650.");
    }
    const identity = await ctx.auth.getUserIdentity();
    const existing = await ctx.db
      .query("content")
      .withIndex("byKey", (q) => q.eq("key", INTEREST_SETTINGS_KEY))
      .unique();
    const patch = {
      key: INTEREST_SETTINGS_KEY,
      data: { ratePercentPerAnnum, unlockDays },
      updatedAt: Date.now(),
      updatedBy: identity!.subject,
    };
    if (existing) await ctx.db.patch(existing._id, patch);
    else await ctx.db.insert("content", patch);
  },
});
