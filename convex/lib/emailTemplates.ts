// HTML email templates for automated notifications sent from Convex.
// Plain string builders (no JSX) so they bundle in the default Convex runtime.
// Styling mirrors emails/RegistrationWelcome.tsx.

export type EmailContent = { subject: string; html: string };

const SUPPORT_EMAIL = "info@heritage-cooperative.com.ng";

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL ?? "https://www.heritage-cooperative.com.ng").replace(/\/$/, "");
  return base + path;
}

export function formatNaira(amount: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatIsoDate(iso: string): string {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTimestamp(ms: number): string {
  return new Date(ms).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });
}

function esc(value: string | number): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || "Member";
}

function paragraph(html: string): string {
  return `<p style="margin:0 0 20px;font-size:15px;color:#3F4A42;line-height:1.7;">${html}</p>`;
}

function table(rows: [string, string][]): string {
  const body = rows
    .map(
      ([k, val], i) => `<tr style="${i % 2 === 0 ? "background:#FAF7F0;" : ""}">
  <td style="padding:12px 16px;font-size:13px;color:#6B7468;font-weight:600;width:45%;border-bottom:1px solid #E7E2D6;">${esc(k)}</td>
  <td style="padding:12px 16px;font-size:13px;color:#2E3A31;border-bottom:1px solid #E7E2D6;">${val}</td>
</tr>`
    )
    .join("");
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E7E2D6;border-radius:8px;border-collapse:separate;overflow:hidden;margin:0 0 24px;">${body}</table>`;
}

function callout(html: string, tone: "green" | "amber" | "red" = "green"): string {
  const colors = {
    green: ["#F1F5EF", "#CFDCCB", "#3F5644"],
    amber: ["#FFF4EC", "#F6D2B5", "#9A3D12"],
    red: ["#FDF1F0", "#F5C9C4", "#912018"],
  }[tone];
  return `<div style="background:${colors[0]};border:1.5px solid ${colors[1]};border-radius:10px;padding:16px 20px;margin:0 0 24px;font-size:14px;color:${colors[2]};line-height:1.6;">${html}</div>`;
}

function button(label: string, href: string): string {
  return `<div style="text-align:center;margin:8px 0 8px;"><a href="${esc(href)}" style="display:inline-block;background:#C9973F;color:#1F2A22;font-size:15px;font-weight:700;text-decoration:none;padding:14px 40px;border-radius:8px;">${esc(label)}</a></div>`;
}

function layout(args: { title: string; preview: string; body: string; recipient: string; reason: string }): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(args.title)}</title></head>
<body style="background:#F3EFE6;font-family:Arial,Helvetica,sans-serif;margin:0;padding:0;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(args.preview)}</div>
<div style="max-width:600px;margin:32px auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
  <div style="background:#4A6350;padding:32px 40px;text-align:center;border-bottom:4px solid #C9973F;">
    <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#E8C27A;font-weight:600;">Heritage Cooperative Society</p>
    <h1 style="margin:0;font-size:24px;font-weight:700;color:#ffffff;line-height:1.3;">${esc(args.title)}</h1>
  </div>
  <div style="padding:36px 40px 28px;">${args.body}</div>
  <hr style="border:none;border-top:1px solid #E7E2D6;margin:0 40px;">
  <div style="padding:24px 40px;text-align:center;">
    <p style="margin:0 0 6px;font-size:13px;color:#9AA197;">Heritage Cooperative Society</p>
    <p style="margin:0 0 16px;font-size:12px;"><a href="mailto:${SUPPORT_EMAIL}" style="color:#6B7468;text-decoration:none;">${SUPPORT_EMAIL}</a></p>
    <p style="margin:0;font-size:11px;color:#9AA197;line-height:1.6;">This email was sent to ${esc(args.recipient)} ${esc(args.reason)}</p>
  </div>
</div>
</body></html>`;
}

const MEMBER_REASON = "because you are a member of Heritage Cooperative Society.";

// Loan status for member emails. `loanMax` is 0 for packages without loans
// (e.g. Brass), which hides the line.
export type LoanProgress = {
  loanMax: number;
  arrearsDays: number;
  loanEligible: boolean;
  // When loans open (3 calendar months after registration).
  loanEligibleFromIso: string | null;
};

function loanLine(p: LoanProgress): string {
  if (p.loanMax <= 0) return "";
  if (p.loanEligible) {
    return `You qualify for a loan of up to <strong>${formatNaira(p.loanMax)}</strong>.`;
  }
  const opensLater = p.loanEligibleFromIso !== null && new Date(p.loanEligibleFromIso + "T00:00:00Z").getTime() > Date.now();
  if (opensLater) {
    return `Loans of up to ${formatNaira(p.loanMax)} open on <strong>${esc(formatIsoDate(p.loanEligibleFromIso!))}</strong>${p.arrearsDays > 0 ? " — keep your days paid up to qualify" : ""}.`;
  }
  return p.arrearsDays > 0
    ? `Pay your missed day${p.arrearsDays === 1 ? "" : "s"} to qualify for a loan of up to <strong>${formatNaira(p.loanMax)}</strong>.`
    : "";
}

// Link to the dashboard's payment section, where the outstanding amount
// (missed days + today) is preselected.
export function payOutstandingUrl(): string {
  return appUrl("/dashboard#pay");
}

// ─── Member emails ────────────────────────────────────────────────────────────

export function contributionReceiptEmail(a: {
  name: string;
  email: string;
  status: string;
  amount: number;
  daysCount: number;
  coveredDates: string[];
  transactionRef: string;
  recordedAt: number;
  paymentMethod?: string;
  dailyRate: number;
  totalSaved: number;
  arrearsAmount: number;
} & LoanProgress): EmailContent {
  const isUnderpayment = a.status === "underpayment";
  const sorted = [...a.coveredDates].sort();
  const covers =
    sorted.length === 0
      ? "—"
      : sorted.length === 1
        ? formatIsoDate(sorted[0])
        : `${formatIsoDate(sorted[0])} → ${formatIsoDate(sorted[sorted.length - 1])}`;

  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    isUnderpayment
      ? callout(
          `We received <strong>${formatNaira(a.amount)}</strong>, which is below your daily contribution of <strong>${formatNaira(a.dailyRate)}</strong>, so no contribution days could be credited. Please contact us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#9A3D12;">${SUPPORT_EMAIL}</a> to resolve this.`,
          "amber"
        )
      : paragraph(`Thank you! Your contribution has been received and credited to your account.`),
    table([
      ["Amount", `<strong>${formatNaira(a.amount)}</strong>`],
      ...(isUnderpayment ? [] : ([["Days credited", `${a.daysCount}`], ["Covers", esc(covers)]] as [string, string][])),
      ["Reference", `<span style="font-family:monospace;font-size:12px;">${esc(a.transactionRef)}</span>`],
      ["Method", a.paymentMethod === "cash" ? "Cash (recorded by admin)" : "Bank transfer"],
      ["Recorded", `${esc(formatTimestamp(a.recordedAt))} (WAT)`],
      ["Total saved", formatNaira(a.totalSaved)],
    ]),
    a.arrearsDays > 0
      ? callout(
          `You still have <strong>${a.arrearsDays} missed day${a.arrearsDays === 1 ? "" : "s"}</strong> (${formatNaira(a.arrearsAmount)}). <a href="${esc(payOutstandingUrl())}" style="color:#9A3D12;font-weight:700;">Pay missed days now →</a>`,
          "amber"
        )
      : "",
    loanLine(a) ? paragraph(loanLine(a)) : "",
    button("View My Dashboard", appUrl("/dashboard")),
  ].join("");

  return {
    subject: isUnderpayment
      ? `Payment of ${formatNaira(a.amount)} received — below your daily rate`
      : `Contribution receipt — ${formatNaira(a.amount)} for ${a.daysCount} day${a.daysCount === 1 ? "" : "s"}`,
    html: layout({
      title: isUnderpayment ? "Payment Received — Action Needed" : "Contribution Received",
      preview: `${formatNaira(a.amount)} received. Ref ${a.transactionRef}`,
      body,
      recipient: a.email,
      reason: MEMBER_REASON,
    }),
  };
}

export function dailyReminderEmail(a: {
  name: string;
  email: string;
  dailyRate: number;
  owedDays: number;
  owedAmount: number;
  arrearsAmount: number;
} & LoanProgress): EmailContent {
  const hasArrears = a.arrearsDays > 0;
  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    paragraph(
      `This is a friendly reminder that today's contribution of <strong>${formatNaira(a.dailyRate)}</strong> has not been received yet.`
    ),
    hasArrears
      ? callout(
          `You have <strong>${a.arrearsDays} missed day${a.arrearsDays === 1 ? "" : "s"}</strong> (${formatNaira(a.arrearsAmount)}). Pay <strong>${formatNaira(a.owedAmount)}</strong> for ${a.owedDays} day${a.owedDays === 1 ? "" : "s"} — your missed day${a.arrearsDays === 1 ? "" : "s"} plus today — to bring your account up to date.`,
          "amber"
        )
      : "",
    loanLine(a) ? paragraph(loanLine(a)) : "",
    button(
      hasArrears ? `Pay ${formatNaira(a.owedAmount)} for Missed Days + Today` : `Pay Today's ${formatNaira(a.dailyRate)}`,
      payOutstandingUrl()
    ),
  ].join("");

  return {
    subject:
      a.arrearsDays > 0
        ? `Reminder: ${formatNaira(a.owedAmount)} outstanding on your contributions`
        : `Reminder: today's ${formatNaira(a.dailyRate)} contribution`,
    html: layout({
      title: "Contribution Reminder",
      preview: `Today's contribution of ${formatNaira(a.dailyRate)} is due.`,
      body,
      recipient: a.email,
      reason: MEMBER_REASON,
    }),
  };
}

export function weeklyStatementEmail(a: {
  name: string;
  email: string;
  periodStart: string;
  periodEnd: string;
  amountThisWeek: number;
  daysThisWeek: number;
  totalSaved: number;
  totalDays: number;
  arrearsDays: number;
  arrearsAmount: number;
  owedAmount: number;
} & LoanProgress): EmailContent {
  const rows: [string, string][] = [
    ["Period", `${esc(formatIsoDate(a.periodStart))} – ${esc(formatIsoDate(a.periodEnd))}`],
    ["Paid this week", `${formatNaira(a.amountThisWeek)} (${a.daysThisWeek} day${a.daysThisWeek === 1 ? "" : "s"})`],
    ["Total saved", `<strong>${formatNaira(a.totalSaved)}</strong>`],
    ["Total days paid", `${a.totalDays}`],
  ];
  if (a.loanMax > 0) rows.push(["Loan", a.loanEligible ? "Eligible ✓" : a.loanEligibleFromIso ? `Opens ${esc(formatIsoDate(a.loanEligibleFromIso))}` : "—"]);
  rows.push(["Missed days", a.arrearsDays > 0 ? `${a.arrearsDays} days (${formatNaira(a.arrearsAmount)})` : "None ✓"]);

  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    paragraph(`Here is your weekly savings statement.`),
    table(rows),
    loanLine(a) ? paragraph(loanLine(a)) : "",
    a.arrearsDays > 0
      ? button(`Pay ${formatNaira(a.owedAmount)} for Missed Days`, payOutstandingUrl())
      : button("View My Dashboard", appUrl("/dashboard")),
  ].join("");

  return {
    subject: `Your weekly statement — ${formatNaira(a.totalSaved)} saved`,
    html: layout({
      title: "Weekly Statement",
      preview: `You saved ${formatNaira(a.amountThisWeek)} this week.`,
      body,
      recipient: a.email,
      reason: MEMBER_REASON,
    }),
  };
}

export function registrationReminderEmail(a: {
  name: string;
  email: string;
  packageName: string;
  regFee: number;
  registrationRef: string;
  daysSinceSelection: number;
}): EmailContent {
  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    paragraph(
      `You selected the <strong>${esc(a.packageName)}</strong> package ${a.daysSinceSelection} day${a.daysSinceSelection === 1 ? "" : "s"} ago, but we have not yet received your one-time registration fee. Complete it to activate your membership and start saving.`
    ),
    table([
      ["Registration fee", `<strong>${formatNaira(a.regFee)}</strong>`],
      ["Your reference", `<span style="font-family:monospace;font-size:14px;font-weight:700;">${esc(a.registrationRef)}</span>`],
    ]),
    callout(`Use <strong>${esc(a.registrationRef)}</strong> as the transfer narration so your payment is matched to your account automatically.`),
    button("View Payment Instructions", appUrl("/payment-instructions")),
  ].join("");

  return {
    subject: `Complete your Heritage Cooperative registration — ${formatNaira(a.regFee)}`,
    html: layout({
      title: "Complete Your Registration",
      preview: `Your ${a.packageName} membership is waiting. Reference ${a.registrationRef}.`,
      body,
      recipient: a.email,
      reason: "because you started registering with Heritage Cooperative Society.",
    }),
  };
}

export function onboardingReminderEmail(a: { name: string; email: string }): EmailContent {
  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    paragraph(
      `Your registration fee has been received — thank you! One step remains: please complete your member profile (personal details, next of kin and bank details) so we can finish setting up your account.`
    ),
    button("Complete My Profile", appUrl("/onboarding")),
  ].join("");

  return {
    subject: "One more step: complete your member profile",
    html: layout({
      title: "Complete Your Profile",
      preview: "Finish your member profile to access your dashboard.",
      body,
      recipient: a.email,
      reason: MEMBER_REASON,
    }),
  };
}

export function loanEligibleEmail(a: { name: string; email: string; loanMax: number }): EmailContent {
  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    callout(
      `Congratulations! You have saved for three full months with every day paid, and now qualify for a loan of up to <strong>${formatNaira(a.loanMax)}</strong>.`
    ),
    paragraph(`You can apply from your dashboard. Keep your contributions up to date to stay eligible.`),
    button("Apply for a Loan", appUrl("/dashboard")),
  ].join("");

  return {
    subject: `You now qualify for a loan of up to ${formatNaira(a.loanMax)}`,
    html: layout({
      title: "You're Loan Eligible",
      preview: `Three months fully paid — your loan entitlement is unlocked.`,
      body,
      recipient: a.email,
      reason: MEMBER_REASON,
    }),
  };
}

export function interestUnlockedEmail(a: {
  name: string;
  email: string;
  principal: number;
  interestAmount: number;
  interestRatePercent: number;
}): EmailContent {
  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    callout(
      `Great news — your savings have reached the interest milestone. You have unlocked your <strong>${a.interestRatePercent}% per annum</strong> interest bonus, worth <strong>${formatNaira(a.interestAmount)}</strong> so far on ${formatNaira(a.principal)} saved.`
    ),
    paragraph("Your bonus keeps growing every day your savings stay with us."),
    button("View My Dashboard", appUrl("/dashboard")),
  ].join("");

  return {
    subject: `Interest unlocked: ${formatNaira(a.interestAmount)}`,
    html: layout({
      title: "Interest Unlocked",
      preview: `You've unlocked ${formatNaira(a.interestAmount)} in interest.`,
      body,
      recipient: a.email,
      reason: MEMBER_REASON,
    }),
  };
}

export function idExpiryEmail(a: {
  name: string;
  email: string;
  idType: string;
  expiryIso: string;
  expired: boolean;
}): EmailContent {
  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    callout(
      a.expired
        ? `Your means of identification (<strong>${esc(a.idType)}</strong>) on file expired on <strong>${esc(formatIsoDate(a.expiryIso))}</strong>.`
        : `Your means of identification (<strong>${esc(a.idType)}</strong>) on file expires on <strong>${esc(formatIsoDate(a.expiryIso))}</strong>.`,
      a.expired ? "red" : "amber"
    ),
    paragraph(
      `Please contact us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#4A6350;">${SUPPORT_EMAIL}</a> to update your identification so your account stays in good standing (this is required for loans).`
    ),
  ].join("");

  return {
    subject: a.expired ? "Your ID on file has expired" : "Your ID on file expires soon",
    html: layout({
      title: a.expired ? "ID Expired" : "ID Expiring Soon",
      preview: `Your ${a.idType} ${a.expired ? "has expired" : "expires soon"}.`,
      body,
      recipient: a.email,
      reason: MEMBER_REASON,
    }),
  };
}

export type LoanEvent = "applied" | "approved" | "disbursed" | "cleared" | "rejected";

export function loanStatusEmail(a: { name: string; email: string; amount: number; event: LoanEvent; reason?: string }): EmailContent {
  const copy: Record<LoanEvent, { title: string; subject: string; text: string }> = {
    applied: {
      title: "Loan Application Received",
      subject: `We received your loan application for ${formatNaira(a.amount)}`,
      text: `We have received your loan application for <strong>${formatNaira(a.amount)}</strong>. Our team will review it and you will be notified by email when its status changes.`,
    },
    approved: {
      title: "Loan Approved",
      subject: `Your loan of ${formatNaira(a.amount)} has been approved`,
      text: `Good news! Your loan application for <strong>${formatNaira(a.amount)}</strong> has been <strong>approved</strong>. You will be notified once the funds are disbursed to your registered bank account.`,
    },
    disbursed: {
      title: "Loan Disbursed",
      subject: `Your loan of ${formatNaira(a.amount)} has been disbursed`,
      text: `Your loan of <strong>${formatNaira(a.amount)}</strong> has been <strong>disbursed</strong> to your registered bank account.`,
    },
    cleared: {
      title: "Loan Cleared",
      subject: `Your loan of ${formatNaira(a.amount)} is fully cleared`,
      text: `Your loan of <strong>${formatNaira(a.amount)}</strong> has been marked as <strong>fully repaid</strong>. Thank you!`,
    },
    rejected: {
      title: "Loan Application Declined",
      subject: `Update on your loan application for ${formatNaira(a.amount)}`,
      text: `Your loan application for <strong>${formatNaira(a.amount)}</strong> was <strong>not approved</strong>.${a.reason ? ` Reason: ${esc(a.reason.trim().replace(/[.!]+$/, ""))}.` : ""} You can contact the cooperative office for more details, and you may apply again from your dashboard.`,
    },
  };
  const c = copy[a.event];
  const body = [
    paragraph(`Dear <strong>${esc(firstName(a.name))}</strong>,`),
    callout(c.text),
    button("View My Dashboard", appUrl("/dashboard")),
  ].join("");
  return {
    subject: c.subject,
    html: layout({ title: c.title, preview: c.subject, body, recipient: a.email, reason: MEMBER_REASON }),
  };
}

// ─── Admin emails ─────────────────────────────────────────────────────────────

const ADMIN_REASON = "because this address is configured to receive Heritage Cooperative admin alerts.";

export function adminNewLoanEmail(a: {
  recipient: string;
  memberName: string;
  memberEmail: string;
  amount: number;
  packageName: string;
  paidDays: number;
  arrearsDays: number;
}): EmailContent {
  const body = [
    paragraph(`A new loan application is waiting for review.`),
    table([
      ["Member", `${esc(a.memberName)}<br><span style="color:#6B7468;">${esc(a.memberEmail)}</span>`],
      ["Amount", `<strong>${formatNaira(a.amount)}</strong>`],
      ["Package", esc(a.packageName)],
      ["Days paid", `${a.paidDays}`],
      ["Arrears", a.arrearsDays > 0 ? `${a.arrearsDays} days` : "None"],
    ]),
    button("Open Admin Dashboard", appUrl("/dashboard/admin")),
  ].join("");
  return {
    subject: `New loan application: ${a.memberName} — ${formatNaira(a.amount)}`,
    html: layout({ title: "New Loan Application", preview: `${a.memberName} applied for ${formatNaira(a.amount)}`, body, recipient: a.recipient, reason: ADMIN_REASON }),
  };
}

export type DigestMember = { name: string; email: string; detail: string };

export type AdminDigestData = {
  dateIso: string;
  collectedAmount: number;
  collectedCount: number;
  underpayments: DigestMember[];
  registrationsPaid: number;
  registrationFees: number;
  newSignups: number;
  activeMembers: number;
  membersInArrears: number;
  totalArrearsAmount: number;
  topArrears: DigestMember[];
  newlyEligible: DigestMember[];
  pendingLoans: DigestMember[];
  approvedNotDisbursed: DigestMember[];
  unpaidRegistrations: number;
  incompleteOnboarding: DigestMember[];
  idExpiring: DigestMember[];
  unclaimedAccounts: DigestMember[];
};

function memberList(title: string, items: DigestMember[], limit = 20): string {
  if (items.length === 0) return "";
  const rows = items
    .slice(0, limit)
    .map(
      (m) =>
        `<li style="margin:0 0 6px;"><strong>${esc(m.name)}</strong> <span style="color:#6B7468;">(${esc(m.email || "no email")})</span> — ${esc(m.detail)}</li>`
    )
    .join("");
  const more = items.length > limit ? `<li style="color:#6B7468;">…and ${items.length - limit} more</li>` : "";
  return `<p style="margin:24px 0 8px;font-size:13px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:#6B7468;">${esc(title)} (${items.length})</p>
<ul style="margin:0 0 8px;padding-left:20px;font-size:13px;color:#2E3A31;line-height:1.5;">${rows}${more}</ul>`;
}

export function adminDigestEmail(recipient: string, d: AdminDigestData): EmailContent {
  const body = [
    paragraph(`Summary for <strong>${esc(formatIsoDate(d.dateIso))}</strong> (UTC day) and current action items.`),
    table([
      ["Contributions collected", `<strong>${formatNaira(d.collectedAmount)}</strong> (${d.collectedCount} payments)`],
      ["Registrations paid", `${d.registrationsPaid} (${formatNaira(d.registrationFees)})`],
      ["New sign-ups", `${d.newSignups}`],
      ["Active members", `${d.activeMembers}`],
      ["Members in arrears", `${d.membersInArrears} (${formatNaira(d.totalArrearsAmount)} total)`],
      ["Pending loan applications", `${d.pendingLoans.length}`],
      ["Approved, not disbursed", `${d.approvedNotDisbursed.length}`],
      ["Unpaid registrations", `${d.unpaidRegistrations}`],
    ]),
    memberList("Pending loan applications", d.pendingLoans),
    memberList("Approved loans awaiting disbursement", d.approvedNotDisbursed),
    memberList("Newly loan-eligible members", d.newlyEligible),
    memberList("Underpayments yesterday", d.underpayments),
    memberList("Highest arrears", d.topArrears),
    memberList("Paid but onboarding incomplete", d.incompleteOnboarding),
    memberList("ID expired or expiring within 30 days", d.idExpiring),
    memberList("Admin-registered accounts not yet claimed", d.unclaimedAccounts),
    `<div style="margin-top:24px;">${button("Open Admin Dashboard", appUrl("/dashboard/admin"))}</div>`,
  ].join("");

  return {
    subject: `Daily digest ${d.dateIso}: ${formatNaira(d.collectedAmount)} collected, ${d.pendingLoans.length} loans pending`,
    html: layout({
      title: "Admin Daily Digest",
      preview: `${formatNaira(d.collectedAmount)} collected · ${d.membersInArrears} members in arrears`,
      body,
      recipient,
      reason: ADMIN_REASON,
    }),
  };
}
