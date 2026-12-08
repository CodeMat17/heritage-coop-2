"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fmt, fmtDay, fmtIsoDate } from "@/lib/format";
import Section from "./Section";
import type { DashboardPackage, Loans, Stats } from "./types";

const ACTIVE = ["pending", "approved", "disbursed"];

// Loan eligibility (3 calendar months, no missed days) and applications.
export default function LoanCard({
  stats,
  pkg,
  loans,
  packageNames,
}: {
  stats: Stats;
  pkg: DashboardPackage;
  loans: Loans | undefined;
  packageNames: Record<string, string>;
}) {
  const offersLoans = !stats.isFlexible && pkg.loanMax > 0;
  const hasActiveLoan = (loans ?? []).some((l) => ACTIVE.includes(l.status));

  return (
    <>
      <Section delay={0.3}>
        <h2 className='font-semibold mb-3'>Loans</h2>
        {!offersLoans ? (
          <p className='text-sm text-muted-foreground'>This package does not include loans.</p>
        ) : stats.loan.eligible ? (
          <div className='p-3 rounded-xl bg-sage-50 dark:bg-sage-900/20 border border-sage-200 dark:border-sage-800'>
            <div className='flex items-center gap-2'>
              <CheckCircle2 className='h-4 w-4 text-sage-600 shrink-0' />
              <p className='text-sm text-sage-700 dark:text-sage-400 font-medium'>
                You are eligible for a loan of up to {fmt(pkg.loanMax)}.
              </p>
            </div>
            {hasActiveLoan ? (
              <p className='text-xs text-muted-foreground mt-2'>You already have an active loan application.</p>
            ) : (
              <ApplyDialog pkg={pkg} />
            )}
          </div>
        ) : (
          <p className='text-sm text-muted-foreground'>
            {stats.loan.eligibleFromIso && stats.arrearsDays === 0
              ? `Your ${fmt(pkg.loanMax)} loan entitlement opens on ${fmtIsoDate(stats.loan.eligibleFromIso)} — three full months after registration — as long as every day is paid.`
              : stats.loan.reason}
          </p>
        )}
      </Section>

      {loans && loans.length > 0 && (
        <Section delay={0.35}>
          <h2 className='font-semibold mb-5'>Loan Applications</h2>
          <div className='space-y-3'>
            {loans.map((loan) => (
              <div key={loan._id} className='flex items-center justify-between py-3 border-b border-border last:border-0'>
                <div>
                  <p className='text-sm font-medium capitalize'>{packageNames[loan.packageId] ?? loan.packageId} Package Loan</p>
                  <p className='text-xs text-muted-foreground'>Applied {fmtDay(loan.appliedAt)}</p>
                  {loan.approvedAt && <p className='text-xs text-muted-foreground'>Approved {fmtDay(loan.approvedAt)}</p>}
                  {loan.disbursedAt && <p className='text-xs text-muted-foreground'>Disbursed {fmtDay(loan.disbursedAt)}</p>}
                  {loan.clearedAt && <p className='text-xs text-muted-foreground'>Cleared {fmtDay(loan.clearedAt)}</p>}
                  {loan.rejectedAt && (
                    <p className='text-xs text-muted-foreground'>
                      Declined {fmtDay(loan.rejectedAt)}{loan.notes && ` · ${loan.notes}`}
                    </p>
                  )}
                </div>
                <div className='text-right'>
                  <p className='text-sm font-bold'>{fmt(loan.amount)}</p>
                  <Badge
                    className={`text-xs border-transparent capitalize ${
                      loan.status === "cleared" || loan.status === "disbursed"
                        ? "bg-sage-100 text-sage-700 dark:bg-sage-900/30 dark:text-sage-400"
                        : loan.status === "approved"
                          ? "bg-blue-100 text-blue-700"
                          : loan.status === "pending"
                            ? "bg-orange-100 text-orange-700"
                            : loan.status === "rejected"
                              ? "bg-destructive/10 text-destructive"
                              : "bg-muted text-muted-foreground"
                    }`}>
                    {loan.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

function ApplyDialog({ pkg }: { pkg: DashboardPackage }) {
  const applyForLoan = useMutation(api.userLoans.applyForLoan);
  const [open, setOpen] = useState(false);
  const [amountInput, setAmountInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    const amount = Number(amountInput);
    if (!amount || amount <= 0) return toast.error("Enter a valid loan amount.");
    if (amount > pkg.loanMax) return toast.error(`Amount cannot exceed your loan cap of ${fmt(pkg.loanMax)}.`);
    setSubmitting(true);
    try {
      await applyForLoan({ amount, packageId: pkg.packageId });
      toast.success("Loan application submitted!");
      setOpen(false);
      setAmountInput("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to apply for loan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className='bg-sage-600 hover:bg-sage-700 text-white mt-3' size='sm'>
          Apply for a Loan
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Apply for a Loan</DialogTitle>
        </DialogHeader>
        <div className='space-y-3'>
          <p className='text-sm text-muted-foreground'>
            Your maximum loan cap for the {pkg.name} package is{" "}
            <span className='font-semibold text-foreground'>{fmt(pkg.loanMax)}</span>. Enter the amount you&apos;d like to
            apply for.
          </p>
          <div className='space-y-1.5'>
            <Label htmlFor='loan-amount'>Loan amount (₦)</Label>
            <Input
              id='loan-amount'
              type='number'
              min={1}
              max={pkg.loanMax}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={`Up to ${fmt(pkg.loanMax)}`}
            />
          </div>
          <Button onClick={submit} disabled={submitting} className='bg-sage-600 hover:bg-sage-700 text-white w-full'>
            {submitting ? "Submitting…" : "Submit Application"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
