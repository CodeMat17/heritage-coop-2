import { QueryCtx } from "../_generated/server";
import { Doc } from "../_generated/dataModel";
import { computeLedger, Ledger } from "./ledger";
import {
  computeInterestStatus,
  INTEREST_SETTINGS_KEY,
  InterestSettings,
  InterestStatus,
  resolveInterestSettings,
} from "./interest";

export async function loadInterestSettings(ctx: QueryCtx): Promise<InterestSettings> {
  const row = await ctx.db
    .query("content")
    .withIndex("byKey", (q) => q.eq("key", INTEREST_SETTINGS_KEY))
    .unique();
  return resolveInterestSettings(row?.data);
}

export async function loadPackage(ctx: QueryCtx, packageId: string | undefined) {
  if (!packageId) return null;
  return await ctx.db
    .query("packages")
    .withIndex("byPackageId", (q) => q.eq("packageId", packageId))
    .unique();
}

export type Member = {
  pkg: Doc<"packages"> | null;
  // Successful contributions only.
  contributions: Doc<"userContributions">[];
  ledger: Ledger;
  interest: InterestStatus;
};

// Loads everything about a member's savings as of `todayIso`: package,
// successful contributions, the ledger and the interest bonus. Pass
// `interestSettings` when loading many members to avoid re-reading it.
export async function loadMember(
  ctx: QueryCtx,
  user: Doc<"users">,
  todayIso: string,
  interestSettings?: InterestSettings
): Promise<Member> {
  const pkg = await loadPackage(ctx, user.selectedPackage);
  const contributions = await ctx.db
    .query("userContributions")
    .withIndex("byUserId", (q) => q.eq("userId", user._id))
    .filter((q) => q.eq(q.field("status"), "success"))
    .collect();

  const ledger = computeLedger({
    contributions,
    registrationPaidAt: user.registrationPaid ? user.registrationPaidAt : undefined,
    pkg,
    todayIso,
  });
  const interest = computeInterestStatus({
    contributions,
    settledDates: ledger.settledDates,
    todayIso,
    settings: interestSettings ?? (await loadInterestSettings(ctx)),
  });
  return { pkg, contributions, ledger, interest };
}
