"use client";

import { api } from "@/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { CheckCircle2, Clock, Wallet, TrendingUp, ChevronDown, Trash2 } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel";
import { fmt, todayIsoUTC } from "@/lib/format";
import { computeLedger } from "@/convex/lib/ledger";
import { usePackagesLookup } from "./shared";
import { CashContributionDialog, EditCashDatesDialog, RegistrationCashDialog, ChangePackageDialog } from "./CashDialogs";

export function UserDetail({ userId, role }: { userId: Id<"users">; role: string | undefined }) {
  const detail = useQuery(api.admin.getUserDetail, { userId });
  const clearLoan = useMutation(api.admin.clearLoan);
  const approveLoan = useMutation(api.admin.approveLoan);
  const disburseLoan = useMutation(api.admin.disburseLoan);
  const rejectLoan = useMutation(api.admin.rejectLoan);
  const deleteCashContribution = useMutation(api.adminContributions.deleteCashContribution);
  const [loading, setLoading] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const canFinancial = role === "finance-admin" || role === "finance-assist-admin" || role === "super-admin";
  const canAssist = role === "assist-admin" || role === "finance-assist-admin" || role === "super-admin";
  const packages = usePackagesLookup();

  if (!detail) return (
    <div className="flex items-center justify-center py-20">
      <div className="h-6 w-6 rounded-full border-2 border-sage-600 border-t-transparent animate-spin" />
    </div>
  );

  const { user, userData, contributions, loans } = detail;

  const successContribs = contributions.filter((c) => c.status === "success");
  const pkg = user.selectedPackage ? packages[user.selectedPackage] : null;
  const durationDays = pkg?.durationDays ?? 90;
  const ledger = computeLedger({
    contributions: successContribs,
    registrationPaidAt: user.registrationPaid ? user.registrationPaidAt : undefined,
    pkg: pkg ? { daily: pkg.daily, flexibleDaily: pkg.flexibleDaily, loanMax: pkg.loan } : null,
    todayIso: todayIsoUTC(),
  });
  const daysContributed = ledger.settledDates.length;
  const totalSaved = ledger.totalSaved;
  // Days the cash picker must block: stored dates (the server rejects those)
  // plus missed days already cleared by a bulk payment stored on later dates,
  // so a cleared day can't be charged again.
  const blockedDates = new Set([...successContribs.flatMap((c) => c.coveredDates), ...ledger.settledDates]);

  async function handleDeleteCashContribution(contributionId: Id<"userContributions">) {
    if (!window.confirm("Remove this cash contribution? This cannot be undone.")) return;
    setLoading(`delete-contribution-${contributionId}`);
    try {
      await deleteCashContribution({ contributionId });
      toast.success("Contribution removed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove contribution.");
    } finally {
      setLoading(null);
    }
  }

  async function handleLoanAction(action: "approve" | "disburse" | "clear" | "reject", loanId: Id<"userLoans">) {
    let reason: string | undefined;
    if (action === "reject") {
      const input = window.prompt("Decline this loan application? Optionally enter a reason — it will be included in the email to the member.");
      if (input === null) return;
      reason = input.trim() || undefined;
    }
    setLoading(`${action}-${loanId}`);
    try {
      if (action === "approve") await approveLoan({ loanId });
      else if (action === "disburse") await disburseLoan({ loanId });
      else if (action === "clear") await clearLoan({ loanId });
      else await rejectLoan({ loanId, reason });
      const done = { approve: "approved", disburse: "marked disbursed", clear: "cleared", reject: "declined" }[action];
      toast.success(`Loan ${done}.`);
    } catch (err) {
      const message =
        err instanceof ConvexError && typeof err.data === "string"
          ? err.data
          : err instanceof Error
            ? err.message
            : "Action failed. Try again.";
      toast.error(message);
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className='space-y-6 pr-1'>
      {/* Registration status */}
      <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between rounded-xl px-4 py-3 text-sm ${
        user.registrationPaid
          ? "bg-sage-50 dark:bg-sage-900/20 border border-sage-200 dark:border-sage-800"
          : "bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800"
      }`}>
        <div>
          <p className="text-xs text-muted-foreground">Registration fee</p>
          <p className={`text-sm font-semibold ${user.registrationPaid ? "text-sage-700 dark:text-sage-400" : "text-orange-700 dark:text-orange-400"}`}>
            {user.registrationPaid ? "Paid ✓" : "Pending"}
          </p>
          {user.registrationPaidAt && (
            <p className="text-xs text-muted-foreground">
              {new Date(user.registrationPaidAt).toLocaleDateString("en-NG")}
              {user.registrationPaymentMethod === "cash" &&
                ` · Cash (recorded by ${user.registrationRecordedBy ?? "admin"})`}
            </p>
          )}
        </div>
        <div className="sm:text-right truncate">
          <p className="text-xs text-muted-foreground">Ref code</p>
          <p className="text-xs font-mono font-medium truncate">{user.registrationRef ?? "—"}</p>
        </div>
      </div>

      {canAssist && (
        <div className="flex justify-end gap-2 flex-wrap">
          {!user.registrationPaid && (
            <ChangePackageDialog
              userId={userId}
              currentPackage={user.selectedPackage}
              checkoutPackage={user.registrationCheckoutPackage}
              checkoutStartedAt={user.registrationCheckoutStartedAt}
            />
          )}
          {!user.registrationPaid && user.selectedPackage && (
            <RegistrationCashDialog userId={userId} packageId={user.selectedPackage} />
          )}
          {user.selectedPackage && user.registrationPaid && user.registrationPaidAt && (
            <CashContributionDialog
              userId={userId}
              packageId={user.selectedPackage}
              alreadyCoveredDates={[...blockedDates]}
              registrationPaidAt={user.registrationPaidAt}
            />
          )}
        </div>
      )}

      {/* Summary stats */}
      <div className='grid grid-cols-2 gap-3'>
        {[
          {
            label: "Days contributed",
            value: `${daysContributed}/${durationDays}`,
            icon: CheckCircle2,
          },
          { label: "Total saved", value: fmt(totalSaved), icon: Wallet },
          { label: "Package", value: pkg?.name ?? "None", icon: TrendingUp },
          {
            label: "Loan eligible",
            value: ledger.loan.eligible ? "Yes ✓" : ledger.isFlexible ? "No loans (flexible)" : ledger.loan.eligibleFromIso ? `No — opens ${ledger.loan.eligibleFromIso}` : "No",
            icon: Clock,
          },
          {
            label: "Arrears",
            value: ledger.arrearsDays > 0 ? `${ledger.arrearsDays} days · ${fmt(ledger.arrearsAmount)}` : "None",
            icon: Wallet,
          },
          {
            label: "Paid ahead",
            value: ledger.aheadDays > 0 ? `${ledger.aheadDays} days (to ${ledger.paidThroughIso})` : "—",
            icon: CheckCircle2,
          },
        ].map((s) => (
          <div key={s.label} className='rounded-xl bg-muted/40 p-3'>
            <div className='flex items-center gap-1.5 mb-1'>
              <s.icon className='h-3.5 w-3.5 text-muted-foreground' />
              <span className='text-xs text-muted-foreground'>{s.label}</span>
            </div>
            <p className='text-sm font-bold'>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Profile — collapsible (includes onboarding data) */}

      <div className='rounded-xl border border-border overflow-hidden'>
        <button
          type='button'
          onClick={() => setProfileOpen((o) => !o)}
          className='w-full flex items-center justify-between px-4 py-3 text-sm font-semibold hover:bg-muted/50 transition-colors'>
          Personal Information
          <ChevronDown
            className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${profileOpen ? "rotate-180" : ""}`}
          />
        </button>
        {profileOpen && (
          <div className='px-4 pb-4 pt-3 space-y-4 border-t border-border'>
            {/* Onboarding data */}
            {userData ? (
              <div className='grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm'>
                {[
                  ["Full name", userData.fullName],
                  ["Email", user.email],
                  ["Phone", userData.mobilePhoneNumber],
                  ["Gender", userData.gender],
                  ["Marital Status", userData.maritalStatus],
                  ["DOB", userData.dateOfBirth],
                  ["Nationality", userData.nationality],
                  ["State", userData.stateOfOrigin],
                  ["LGA", userData.lga],
                  ["Home Town", userData.homeTown],
                  ["Nickname", userData.nickName],
                  ["Mother Maiden Name", userData.motherMaidenName],
                  ["Means of ID", userData.meansOfIdentification],
                  ["ID Start", userData.meansOfIdentificationStartDate],
                  ["ID Expiry", userData.meansOfIdentificationExpiryDate],
                  ["Educational Background", userData.educationalBackground],
                  ["NOK First Name", userData.nokFirstName],
                  ["NOK Surname", userData.nokSurname],
                  ["NOK DOB", userData.nokDateOfBirth],
                  ["NOK Email", userData.nokEmail],
                  ["NOK Gender", userData.nokGender],
                  ["NOK Relationship", userData.nokRelationship],
                  ["NOK Phone", userData.nokPhoneNumber],
                  ["NOK House Address", userData.nokHouseAddress],

                  [
                    "Account",
                    `${userData.bankName} — ${userData.accountNumber}`,
                  ],
                  ["Account name", userData.accountName],
                  ["BVN", userData.bvnOnFile ? "On file (encrypted)" : "—"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span className='text-muted-foreground'>{k}:</span>{" "}
                    <span className='font-medium break-all'>{v}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className='text-sm text-muted-foreground'>
                No onboarding data yet.
              </p>
            )}
          </div>
        )}
      </div>

      <Separator />

      {/* Contributions */}
      <div>
        <h3 className='text-sm font-semibold mb-3'>
          Contributions ({contributions.length})
        </h3>
        {contributions.length === 0 ? (
          <p className='text-sm text-muted-foreground'>No contributions yet.</p>
        ) : (
          <div className='space-y-2 max-h-36 overflow-y-auto'>
            {contributions.map((c) => (
              <div
                key={c._id}
                className='flex items-center justify-between text-sm py-1.5 border-b border-border last:border-0'>
                <div>
                  <p className='font-medium'>{fmt(c.amount)}</p>
                  <p className='text-xs text-muted-foreground'>
                    {c.daysCount} day{c.daysCount !== 1 ? "s" : ""} ·{" "}
                    {new Date(c._creationTime).toLocaleDateString("en-NG")}
                    {c.paymentMethod === "cash" &&
                      ` · Cash (recorded by ${c.recordedBy ?? "admin"})`}
                  </p>
                </div>
                <div className='flex items-center gap-2'>
                  <Badge
                    className={`text-xs border-transparent ${c.status === "success" ? "bg-sage-100 text-sage-700 dark:bg-sage-900/30 dark:text-sage-400" : "bg-destructive/10 text-destructive"}`}>
                    {c.status}
                  </Badge>
                  {canAssist && c.paymentMethod === "cash" && (
                    <>
                      {c.coveredDates.length > 1 && (
                        <EditCashDatesDialog contributionId={c._id} coveredDates={c.coveredDates} />
                      )}
                      <Button
                        variant='ghost'
                        size='icon'
                        className='h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10'
                        disabled={loading === `delete-contribution-${c._id}`}
                        onClick={() => handleDeleteCashContribution(c._id)}>
                        <Trash2 className='h-3.5 w-3.5' />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Separator />

      {/* Loans */}
      <div>
        <h3 className='text-sm font-semibold mb-3'>Loans ({loans.length})</h3>
        {loans.length === 0 ? (
          <p className='text-sm text-muted-foreground'>No loan applications.</p>
        ) : (
          <div className='space-y-3'>
            {loans.map((loan) => (
              <div
                key={loan._id}
                className='rounded-xl border border-border p-4'>
                <div className='flex items-center justify-between mb-3'>
                  <div>
                    <p className='text-sm font-semibold'>{fmt(loan.amount)}</p>
                    <p className='text-xs text-muted-foreground capitalize'>
                      {packages[loan.packageId]?.name ?? loan.packageId} Package
                    </p>
                    <p className='text-xs text-muted-foreground mt-1'>
                      Applied {new Date(loan.appliedAt).toLocaleDateString("en-NG")}
                    </p>
                    {loan.approvedAt && (
                      <p className='text-xs text-muted-foreground'>
                        Approved {new Date(loan.approvedAt).toLocaleDateString("en-NG")}
                      </p>
                    )}
                    {loan.disbursedAt && (
                      <p className='text-xs text-muted-foreground'>
                        Disbursed {new Date(loan.disbursedAt).toLocaleDateString("en-NG")}
                      </p>
                    )}
                    {loan.clearedAt && (
                      <p className='text-xs text-muted-foreground'>
                        Cleared {new Date(loan.clearedAt).toLocaleDateString("en-NG")}
                      </p>
                    )}
                    {loan.rejectedAt && (
                      <p className='text-xs text-muted-foreground'>
                        Declined {new Date(loan.rejectedAt).toLocaleDateString("en-NG")}
                        {loan.notes && ` · ${loan.notes}`}
                      </p>
                    )}
                  </div>
                  <Badge
                    className={`text-xs border-transparent capitalize ${
                      loan.status === "rejected"
                        ? "bg-destructive/10 text-destructive"
                        : loan.status === "cleared"
                        ? "bg-muted text-muted-foreground"
                        : loan.status === "disbursed"
                          ? "bg-sage-100 text-sage-700 dark:bg-sage-900/30 dark:text-sage-400"
                          : loan.status === "approved"
                            ? "bg-gold-100 text-gold-800 dark:bg-gold-900/40 dark:text-gold-300"
                            : "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300"
                    }`}>
                    {loan.status}
                  </Badge>
                </div>
                <div className='flex gap-2 flex-wrap'>
                  {canFinancial && loan.status === "pending" && (
                    <Button
                      size='sm'
                      className='bg-sage-600 hover:bg-sage-700 text-white text-xs h-8'
                      disabled={loading === `approve-${loan._id}`}
                      onClick={() => handleLoanAction("approve", loan._id)}>
                      {loading === `approve-${loan._id}` ? "…" : "Approve"}
                    </Button>
                  )}
                  {canFinancial && loan.status === "approved" && (
                    <Button
                      size='sm'
                      className='bg-gold-500 hover:bg-gold-400 text-sage-950 font-semibold text-xs h-8'
                      disabled={loading === `disburse-${loan._id}`}
                      onClick={() => handleLoanAction("disburse", loan._id)}>
                      {loading === `disburse-${loan._id}`
                        ? "…"
                        : "Mark Disbursed"}
                    </Button>
                  )}
                  {canFinancial && loan.status === "disbursed" && (
                    <Button
                      size='sm'
                      variant='outline'
                      className='text-xs h-8'
                      disabled={loading === `clear-${loan._id}`}
                      onClick={() => handleLoanAction("clear", loan._id)}>
                      {loading === `clear-${loan._id}`
                        ? "…"
                        : "Mark Repaid & Clear"}
                    </Button>
                  )}
                  {canFinancial && (loan.status === "pending" || loan.status === "approved") && (
                    <Button
                      size='sm'
                      variant='outline'
                      className='text-xs h-8 text-destructive hover:text-destructive hover:bg-destructive/10'
                      disabled={loading === `reject-${loan._id}`}
                      onClick={() => handleLoanAction("reject", loan._id)}>
                      {loading === `reject-${loan._id}` ? "…" : "Decline"}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
