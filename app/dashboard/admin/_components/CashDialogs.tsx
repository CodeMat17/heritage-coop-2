"use client";

import { api } from "@/convex/_generated/api";
import { useAction, useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConvexError } from "convex/values";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel";
import { fmt } from "@/lib/format";
import { usePackagesLookup } from "./shared";

export function CashContributionDialog({
  userId,
  packageId,
  alreadyCoveredDates,
  registrationPaidAt,
}: {
  userId: Id<"users">;
  packageId: string;
  alreadyCoveredDates: string[];
  registrationPaidAt: number;
}) {
  const recordCashContribution = useAction(api.adminContributions.recordCashContribution);
  const packages = usePackagesLookup();
  const dailyRate = packages[packageId]?.daily ?? 0;
  const isFlexible = packages[packageId]?.flexibleDaily ?? false;
  const [open, setOpen] = useState(false);
  const [selectedDates, setSelectedDates] = useState<Date[]>([]);
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const coveredSet = new Set(alreadyCoveredDates);
  const toIso = (d: Date) => {
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  };
  const registrationDate = new Date(registrationPaidAt);
  const registrationDay = new Date(
    registrationDate.getFullYear(),
    registrationDate.getMonth(),
    registrationDate.getDate()
  );

  async function handleSubmit() {
    if (selectedDates.length < 1) {
      toast.error("Select at least one day.");
      return;
    }
    const amountNaira = Number(amount);
    if (isFlexible && (!amount || !amountNaira || amountNaira < 1)) {
      toast.error("Enter the contribution amount.");
      return;
    }
    setSubmitting(true);
    try {
      const dates = selectedDates.map(toIso);
      const result = await recordCashContribution({
        userId,
        dates,
        ...(isFlexible ? { amount: amountNaira } : {}),
      });
      toast.success(`Recorded ${result.daysCount} day(s) covered.`);
      setOpen(false);
      setSelectedDates([]);
      setAmount("");
    } catch {
      toast.error("Failed to record cash contribution.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="text-xs h-8">
          Record Cash Contribution
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record Cash Contribution</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {isFlexible
              ? "Flexible package · Select the day this payment covers (from"
              : `Daily rate: ${fmt(dailyRate)} · Select the day(s) being paid for (from`}{" "}
            {registrationDay.toLocaleDateString("en-NG")})
          </p>
          {isFlexible ? (
            <Calendar
              mode="single"
              selected={selectedDates[0]}
              onSelect={(d) => setSelectedDates(d ? [d] : [])}
              disabled={(d) => coveredSet.has(toIso(d)) || d < registrationDay}
              className="rounded-lg border"
              captionLayout="dropdown"
            />
          ) : (
            <Calendar
              mode="multiple"
              selected={selectedDates}
              onSelect={(d) => setSelectedDates(d ?? [])}
              disabled={(d) => coveredSet.has(toIso(d)) || d < registrationDay}
              className="rounded-lg border"
              captionLayout="dropdown"
            />
          )}
          {isFlexible ? (
            <Field>
              <FieldLabel htmlFor="cash-contribution-amount">Contribution amount (₦)</FieldLabel>
              <Input
                id="cash-contribution-amount"
                type="number"
                min={1}
                placeholder="Enter amount paid"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
          ) : (
            <p className="text-sm font-semibold">
              Total: {fmt(dailyRate * selectedDates.length)} ({selectedDates.length} day
              {selectedDates.length === 1 ? "" : "s"})
            </p>
          )}
          <Button className="w-full" disabled={submitting} onClick={handleSubmit}>
            {submitting ? "Recording…" : "Record Payment"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function EditCashDatesDialog({
  contributionId,
  coveredDates,
}: {
  contributionId: Id<"userContributions">;
  coveredDates: string[];
}) {
  const removeCashContributionDates = useMutation(api.adminContributions.removeCashContributionDates);
  const [open, setOpen] = useState(false);
  const [keep, setKeep] = useState<Set<string>>(new Set(coveredDates));
  const [submitting, setSubmitting] = useState(false);

  function toggle(date: string) {
    setKeep((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  }

  async function handleSave() {
    const datesToRemove = coveredDates.filter((d) => !keep.has(d));
    if (datesToRemove.length === 0) {
      toast.error("Uncheck at least one day to remove.");
      return;
    }
    setSubmitting(true);
    try {
      await removeCashContributionDates({ contributionId, dates: datesToRemove });
      toast.success(`Removed ${datesToRemove.length} day(s).`);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update dates.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setKeep(new Set(coveredDates)); }}>
      <DialogTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          className='h-6 w-6 text-muted-foreground hover:text-foreground'>
          <Pencil className='h-3.5 w-3.5' />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Days Covered</DialogTitle>
        </DialogHeader>
        <div className='space-y-3'>
          <p className='text-xs text-muted-foreground'>
            Uncheck any day(s) that were marked in error, then save.
          </p>
          <div className='space-y-1.5 max-h-64 overflow-y-auto'>
            {[...coveredDates].sort().map((d) => (
              <label key={d} className='flex items-center gap-2 text-sm py-1 cursor-pointer'>
                <input
                  type='checkbox'
                  checked={keep.has(d)}
                  onChange={() => toggle(d)}
                  className='h-4 w-4 accent-sage-600'
                />
                {new Date(d + "T00:00:00").toLocaleDateString("en-NG", {
                  weekday: "short", day: "numeric", month: "short", year: "numeric",
                })}
              </label>
            ))}
          </div>
          <Button className='w-full' disabled={submitting} onClick={handleSave}>
            {submitting ? "Saving…" : "Save"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RegistrationCashDialog({ userId, packageId }: { userId: Id<"users">; packageId: string }) {
  const markRegistrationPaidCash = useAction(api.registration.markRegistrationPaidCash);
  const packages = usePackagesLookup();
  const requiredFee = packages[packageId]?.regFee ?? 0;
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setSubmitting(true);
    try {
      const result = await markRegistrationPaidCash({ userId, amountPaid: requiredFee });
      if (result.status === "duplicate") {
        toast.error("Registration fee was already marked paid.");
      } else {
        toast.success("Registration fee marked paid (cash).");
        setOpen(false);
      }
    } catch {
      toast.error("Failed to mark registration fee paid.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="text-xs h-8">
          Mark Registration Fee Paid (Cash)
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark Registration Fee Paid (Cash)</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm">
            Registration fee for this package: <span className="font-semibold">{fmt(requiredFee)}</span>
          </p>
          <Button className="w-full" disabled={submitting} onClick={handleSubmit}>
            {submitting ? "Recording…" : "Mark Paid"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ChangePackageDialog({
  userId,
  currentPackage,
  checkoutPackage,
  checkoutStartedAt,
}: {
  userId: Id<"users">;
  currentPackage?: string;
  checkoutPackage?: string;
  checkoutStartedAt?: number;
}) {
  const changeMemberPackage = useMutation(api.admin.changeMemberPackage);
  const packagesList = useQuery(api.packages.list);
  const packages = usePackagesLookup();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const selected = picked || currentPackage || "";

  async function handleSubmit() {
    if (!selected || selected === currentPackage) { setOpen(false); return; }
    setSubmitting(true);
    try {
      await changeMemberPackage({ userId, packageId: selected });
      toast.success(`Package changed to ${packages[selected]?.name ?? selected}.`);
      setOpen(false);
    } catch (err) {
      toast.error(
        err instanceof ConvexError && typeof err.data === "string" ? err.data : "Failed to change package."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setPicked(""); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="text-xs h-8">
          Change Package
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change Package</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm">
            Current package: <span className="font-semibold">{currentPackage ? packages[currentPackage]?.name ?? currentPackage : "None"}</span>
          </p>
          {checkoutPackage && checkoutStartedAt && (
            <p className="text-xs text-muted-foreground">
              Last checkout started for {packages[checkoutPackage]?.name ?? checkoutPackage} on{" "}
              {new Date(checkoutStartedAt).toLocaleString("en-NG")}. If a Squad payment was rejected as short,
              switch to the package it covers, then mark the registration fee paid.
            </p>
          )}
          <Select value={selected} onValueChange={setPicked}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a package" />
            </SelectTrigger>
            <SelectContent>
              {(packagesList ?? []).map((p) => (
                <SelectItem key={p.packageId} value={p.packageId}>
                  {p.name} — {fmt(p.regFee)} registration
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            className="w-full"
            disabled={submitting || !selected || selected === currentPackage}
            onClick={handleSubmit}
          >
            {submitting ? "Saving…" : "Change Package"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
