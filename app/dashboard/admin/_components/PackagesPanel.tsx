"use client";

import { api } from "@/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { StatSpinner } from "./shared";

export type PackageRow = {
  packageId: string;
  name: string;
  desc: string;
  daily: number;
  loanMax: number;
  regFee: number;
  durationDays: number;
  popular?: boolean;
  order: number;
  flexibleDaily?: boolean;
};

export function PackageEditorCard({
  pkg,
  onSave,
  onRemove,
}: {
  pkg: PackageRow;
  onSave: (v: PackageRow) => Promise<unknown>;
  onRemove?: (v: PackageRow) => Promise<unknown>;
}) {
  const [form, setForm] = useState(pkg);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);

  function set<K extends keyof PackageRow>(key: K, value: PackageRow[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onSave(form);
      toast.success(`${form.name || form.packageId} package updated.`);
    } catch {
      toast.error("Failed to save package.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (!onRemove) return;
    if (
      !window.confirm(
        `Remove the "${form.name || form.packageId}" package? This cannot be undone.`
      )
    )
      return;
    setRemoving(true);
    try {
      await onRemove(form);
      toast.success(`${form.name || form.packageId} package removed.`);
    } catch {
      toast.error("Failed to remove package.");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="rounded-xl border border-border p-4 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs mb-1 block">Package ID</Label>
          <Input value={form.packageId} onChange={(e) => set("packageId", e.target.value)} />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Display name</Label>
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
        </div>
      </div>
      <div>
        <Label className="text-xs mb-1 block">Description</Label>
        <Textarea value={form.desc} onChange={(e) => set("desc", e.target.value)} rows={2} />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <Label className="text-xs mb-1 block">Daily contribution (₦)</Label>
          <Input
            type="number"
            value={form.daily}
            disabled={!!form.flexibleDaily}
            onChange={(e) => set("daily", Number(e.target.value))}
          />
          {form.flexibleDaily && (
            <p className="text-[11px] text-muted-foreground mt-1">
              Ignored — members choose their own amount.
            </p>
          )}
        </div>
        <div>
          <Label className="text-xs mb-1 block">Loan maximum (₦)</Label>
          <Input type="number" value={form.loanMax} onChange={(e) => set("loanMax", Number(e.target.value))} />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Registration fee (₦)</Label>
          <Input type="number" value={form.regFee} onChange={(e) => set("regFee", Number(e.target.value))} />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Duration (days)</Label>
          <Input type="number" value={form.durationDays} onChange={(e) => set("durationDays", Number(e.target.value))} />
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={!!form.flexibleDaily}
            onChange={(e) => set("flexibleDaily", e.target.checked)}
            className="h-3.5 w-3.5 accent-sage-600"
          />
          Flexible daily amount
        </label>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-1.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={!!form.popular}
              onChange={(e) => set("popular", e.target.checked)}
              className="h-3.5 w-3.5 accent-sage-600"
            />
            Mark as &quot;Most Popular&quot;
          </label>
          <label className="flex items-center gap-1.5 text-xs">
            Display order
            <Input
              type="number"
              value={form.order}
              onChange={(e) => set("order", Number(e.target.value))}
              className="w-16 h-7"
            />
          </label>
        </div>
        <div className="flex items-center gap-2">
          {onRemove && (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
              disabled={removing || saving}
              onClick={handleRemove}>
              {removing ? "Removing…" : "Remove"}
            </Button>
          )}
          <Button size="sm" disabled={saving || removing} onClick={handleSave}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AddPackageDialog({
  packages,
  onSave,
}: {
  packages: PackageRow[];
  onSave: (v: PackageRow) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const nextOrder = packages.length
    ? Math.max(...packages.map((p) => p.order)) + 1
    : 1;
  const blank: PackageRow = {
    packageId: "",
    name: "",
    desc: "",
    daily: 0,
    loanMax: 0,
    regFee: 0,
    durationDays: 90,
    popular: false,
    order: nextOrder,
    flexibleDaily: false,
  };

  async function handleSave(v: PackageRow) {
    const id = v.packageId.trim().toLowerCase();
    if (!id || !v.name.trim()) {
      toast.error("Package ID and display name are required.");
      throw new Error("validation");
    }
    if (packages.some((p) => p.packageId.toLowerCase() === id)) {
      toast.error("A package with that ID already exists.");
      throw new Error("validation");
    }
    await onSave({ ...v, packageId: id });
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <Plus className="h-3.5 w-3.5" /> Add package
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add package</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-2">
          Package ID must be a unique slug (lowercase, no spaces), e.g.{" "}
          <code>platinum</code>.
        </p>
        <PackageEditorCard key={open ? "open" : "closed"} pkg={blank} onSave={handleSave} />
      </DialogContent>
    </Dialog>
  );
}

// One interest bonus applies to every package: rate per annum on the whole
// saved balance, unlocked after a number of days saved.
export function InterestSettingsCard() {
  const settings = useQuery(api.interest.getInterestSettings);
  const save = useMutation(api.interest.setInterestSettings);
  const [rate, setRate] = useState<string | null>(null);
  const [unlock, setUnlock] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const rateValue = rate ?? (settings ? String(settings.ratePercentPerAnnum) : "");
  const unlockValue = unlock ?? (settings ? String(settings.unlockDays) : "");

  async function handleSave() {
    setSaving(true);
    try {
      await save({ ratePercentPerAnnum: Number(rateValue), unlockDays: Number(unlockValue) });
      setRate(null);
      setUnlock(null);
      toast.success("Interest settings saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save interest settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="px-4 sm:px-6 py-4 border-b border-border">
      <h3 className="text-sm font-semibold mb-1">Interest bonus (all packages)</h3>
      <p className="text-xs text-muted-foreground mb-3">
        Each member&apos;s whole saved balance earns this rate per annum for the period since
        their first contribution. The bonus unlocks after the given number of days saved.
      </p>
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div>
          <Label className="text-xs mb-1 block">Rate (% per annum)</Label>
          <Input
            type="number"
            step="0.1"
            min={0}
            value={rateValue}
            disabled={!settings}
            onChange={(e) => setRate(e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs mb-1 block">Unlock after (days saved)</Label>
          <Input
            type="number"
            min={0}
            value={unlockValue}
            disabled={!settings}
            onChange={(e) => setUnlock(e.target.value)}
          />
        </div>
        <Button
          size="sm"
          disabled={!settings || saving || (rate === null && unlock === null)}
          onClick={handleSave}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </div>
  );
}

export function PackagesAdminPanel() {
  const packages = useQuery(api.packages.list);
  const upsert = useMutation(api.packages.upsert);
  const remove = useMutation(api.packages.remove);
  const seedDefaults = useMutation(api.packages.seedDefaults);
  const [seeding, setSeeding] = useState(false);

  async function handleSeed() {
    setSeeding(true);
    try {
      await seedDefaults({});
      toast.success("Default packages created.");
    } catch {
      toast.error("Failed to seed default packages.");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="rounded-2xl bg-card border border-border shadow-sm overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-border flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Package Details</h2>
          <p className="text-sm text-muted-foreground">
            Manage each package&apos;s name, description, daily contribution, loan maximum,
            registration fee, and duration. Changes apply everywhere these are shown.
          </p>
        </div>
        {packages && packages.length > 0 && (
          <AddPackageDialog
            packages={packages.map((p) => ({
              packageId: p.packageId,
              name: p.name,
              desc: p.desc,
              daily: p.daily,
              loanMax: p.loanMax,
              regFee: p.regFee,
              durationDays: p.durationDays,
              popular: p.popular,
              order: p.order,
              flexibleDaily: p.flexibleDaily,
            }))}
            onSave={(v) => upsert(v)}
          />
        )}
      </div>

      <InterestSettingsCard />

      {packages === undefined ? (
        <div className="flex items-center justify-center py-16">
          <StatSpinner />
        </div>
      ) : packages.length === 0 ? (
        <div className="text-center py-12 px-6">
          <p className="text-sm text-muted-foreground mb-4">No packages configured yet.</p>
          <Button disabled={seeding} onClick={handleSeed}>
            {seeding ? "Seeding…" : "Seed default packages"}
          </Button>
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-3">
          {[...packages].sort((a, b) => a.order - b.order).map((p) => (
            <PackageEditorCard
              key={p._id}
              pkg={{
                packageId: p.packageId,
                name: p.name,
                desc: p.desc,
                daily: p.daily,
                loanMax: p.loanMax,
                regFee: p.regFee,
                durationDays: p.durationDays,
                popular: p.popular,
                order: p.order,
                flexibleDaily: p.flexibleDaily,
              }}
              onSave={(v) => upsert(v)}
              onRemove={(v) => remove({ packageId: v.packageId })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
