import { ActionCtx, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { isoDateUTC } from "./lib/ledger";
import { loadMember } from "./lib/member";
import { adminNewLoanEmail, LoanEvent, loanStatusEmail } from "./lib/emailTemplates";

// Email delivery for automated notifications (Resend REST API).
//
// Env vars (set on the Convex deployment, not just in Next.js):
//   RESEND_API_KEY             — Resend API key
//   AUTOMATION_EMAILS_ENABLED  — must be "true" to actually send; otherwise
//                                emails are only logged (safe default for dev)
//   ADMIN_ALERT_EMAILS         — comma-separated admin recipients
//   APP_URL                    — public site URL used in email links

const FROM = "Heritage Cooperative <noreply@heritage-cooperative.com.ng>";
const BATCH_SIZE = 100; // Resend batch API maximum

export type OutgoingEmail = {
  dedupeKey: string;
  kind: string;
  to: string;
  userId?: Id<"users">;
  subject: string;
  html: string;
};

export function adminRecipients(): string[] {
  return (process.env.ADMIN_ALERT_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
}

export const filterUnsent = internalQuery({
  args: { keys: v.array(v.string()) },
  handler: async (ctx, { keys }) => {
    const unsent: string[] = [];
    for (const key of keys) {
      const rows = await ctx.db
        .query("notifications")
        .withIndex("byDedupeKey", (q) => q.eq("dedupeKey", key))
        .take(10);
      if (!rows.some((r) => r.status === "sent")) unsent.push(key);
    }
    return unsent;
  },
});

export const recordDeliveries = internalMutation({
  args: {
    entries: v.array(
      v.object({
        dedupeKey: v.string(),
        kind: v.string(),
        recipient: v.string(),
        userId: v.optional(v.id("users")),
        subject: v.string(),
        status: v.union(v.literal("sent"), v.literal("failed")),
        error: v.optional(v.string()),
        providerId: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, { entries }) => {
    const sentAt = Date.now();
    for (const e of entries) await ctx.db.insert("notifications", { ...e, sentAt });
  },
});

// Sends each email at most once per dedupeKey. Returns how many were sent.
export async function deliverEmails(ctx: ActionCtx, emails: OutgoingEmail[]): Promise<number> {
  const valid = emails.filter((e) => e.to && e.to.includes("@"));
  if (valid.length === 0) return 0;

  const unsent = new Set<string>();
  for (let i = 0; i < valid.length; i += 200) {
    const keys = valid.slice(i, i + 200).map((e) => e.dedupeKey);
    const result: string[] = await ctx.runQuery(internal.notifications.filterUnsent, { keys });
    for (const k of result) unsent.add(k);
  }
  const pending = valid.filter((e, i, arr) => unsent.has(e.dedupeKey) && arr.findIndex((x) => x.dedupeKey === e.dedupeKey) === i);
  if (pending.length === 0) return 0;

  const apiKey = process.env.RESEND_API_KEY;
  if (process.env.AUTOMATION_EMAILS_ENABLED !== "true" || !apiKey) {
    console.log(
      `[notifications] email sending disabled (AUTOMATION_EMAILS_ENABLED/RESEND_API_KEY); would send ${pending.length}:`,
      pending.map((e) => `${e.kind} → ${e.to}`).join(", ")
    );
    return 0;
  }

  let sent = 0;
  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    const chunk = pending.slice(i, i + BATCH_SIZE);
    let ids: string[] = [];
    let error: string | undefined;
    try {
      const res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(chunk.map((e) => ({ from: FROM, to: [e.to], subject: e.subject, html: e.html }))),
      });
      const json = (await res.json().catch(() => null)) as { data?: { id: string }[]; message?: string } | null;
      if (!res.ok) error = `HTTP ${res.status}: ${json?.message ?? "unknown error"}`;
      else ids = (json?.data ?? []).map((d) => d.id);
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }

    if (error) console.error(`[notifications] Resend batch failed: ${error}`);
    else sent += chunk.length;

    await ctx.runMutation(internal.notifications.recordDeliveries, {
      entries: chunk.map((e, idx) => ({
        dedupeKey: e.dedupeKey,
        kind: e.kind,
        recipient: e.to,
        userId: e.userId,
        subject: e.subject,
        status: error ? ("failed" as const) : ("sent" as const),
        error,
        providerId: ids[idx],
      })),
    });

    // Stay under Resend's default rate limit (2 requests/second).
    if (i + BATCH_SIZE < pending.length) await new Promise((r) => setTimeout(r, 600));
  }
  return sent;
}

// ─── Loan lifecycle notifications ─────────────────────────────────────────────

export const getLoanNotificationData = internalQuery({
  args: { loanId: v.id("userLoans"), todayIso: v.string() },
  handler: async (ctx, { loanId, todayIso }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const user = await ctx.db.get(loan.userId);
    if (!user) return null;
    const { pkg, ledger } = await loadMember(ctx, user, todayIso);
    return {
      loan,
      user: { _id: user._id, name: user.name, email: user.email },
      packageName: pkg?.name ?? loan.packageId,
      paidDays: ledger.paidDays,
      arrearsDays: ledger.arrearsDays,
    };
  },
});

export const notifyLoanEvent = internalAction({
  args: {
    loanId: v.id("userLoans"),
    event: v.union(v.literal("applied"), v.literal("approved"), v.literal("disbursed"), v.literal("cleared"), v.literal("rejected")),
  },
  handler: async (ctx, { loanId, event }) => {
    const data = await ctx.runQuery(internal.notifications.getLoanNotificationData, {
      loanId,
      todayIso: isoDateUTC(Date.now()),
    });
    if (!data) return null;

    const emails: OutgoingEmail[] = [];
    const member = loanStatusEmail({ name: data.user.name, email: data.user.email, amount: data.loan.amount, event: event as LoanEvent, reason: event === "rejected" ? data.loan.notes : undefined });
    emails.push({
      dedupeKey: `loan-${event}:${loanId}`,
      kind: `loan-${event}`,
      to: data.user.email,
      userId: data.user._id,
      ...member,
    });

    if (event === "applied") {
      for (const admin of adminRecipients()) {
        const content = adminNewLoanEmail({
          recipient: admin,
          memberName: data.user.name,
          memberEmail: data.user.email,
          amount: data.loan.amount,
          packageName: data.packageName,
          paidDays: data.paidDays,
          arrearsDays: data.arrearsDays,
        });
        emails.push({ dedupeKey: `admin-new-loan:${loanId}:${admin}`, kind: "admin-new-loan", to: admin, ...content });
      }
    }

    await deliverEmails(ctx, emails);
    return null;
  },
});
