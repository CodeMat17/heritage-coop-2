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
import { Plus, Trash2 } from "lucide-react";
import { StatSpinner } from "./shared";

// ── Content management (content-admin) ──────────────────────────────────

export type HeroContent = { badge: string; headline: string; subtext: string; bullets: string[] };
export type StepContent = { step: string; title: string; desc: string };
export type FeatureContent = { title: string; desc: string };
export type FaqContent = { q: string; a: string };

export const DEFAULT_CONTENT = {
  hero: {
    badge: "Registered Cooperative Society · Nigeria",
    headline: "Save Daily. Build Wealth. Access Loans.",
    subtext:
      "Heritage Multipurpose Cooperative helps you develop a consistent savings habit and rewards you with loan access after 3 months of contribution.",
    bullets: ["No hidden charges", "Secure payments", "Loans after 3 months"],
  } as HeroContent,
  "how-it-works": [
    { step: "01", title: "Create Account", desc: "Sign up and complete your KYC onboarding in minutes. Your data is secured and encrypted." },
    { step: "02", title: "Choose a Package", desc: "Select from 5 packages (Bronze to Emerald) based on your daily savings capacity." },
    { step: "03", title: "Save & Unlock Loan", desc: "Contribute your daily amount for 3 full months to unlock your loan entitlement." },
  ] as StepContent[],
  "why-us": [
    { title: "Legally Registered", desc: "Registered under Nigerian cooperative law. Your contributions are protected." },
    { title: "Flexible Loan Access", desc: "Unlock loans up to ₦2,000,000 based on your package after 3 months." },
    { title: "Track Your Progress", desc: "Real-time dashboard showing contribution days, total saved, and loan eligibility." },
    { title: "No Collateral", desc: "Access cooperative loans without physical collateral — your contribution record is enough." },
    { title: "Community Driven", desc: "A cooperative model where members support each other's financial growth." },
    { title: "Secure Payments", desc: "All transactions processed via Squadco — PCI-DSS compliant payment infrastructure." },
  ] as FeatureContent[],
  faq: [
    { q: "How does Heritage Cooperative work?", a: "You select a savings package, contribute your daily amount every day for 3 months, and then become eligible to access a loan equal to your package's entitlement." },
    { q: "Can I change my package after selecting one?", a: "Yes — you can switch packages at any time before applying for a loan. Your existing contribution days are preserved; only the daily amount and loan entitlement change. Package changes are locked once a loan application is pending or approved." },
    { q: "How is the loan amount determined?", a: "Each package has a fixed loan entitlement. After 3 months with every day paid, you can apply for up to your package's maximum loan amount." },
    { q: "What payment methods are supported?", a: "We accept all major Nigerian cards, bank transfers, and USSD payments through our secure Squadco payment gateway." },
    { q: "How long does loan approval take?", a: "Loan applications are reviewed within 3–5 business days after submission. You will be notified via your registered email." },
    { q: "Is my money safe?", a: "Heritage Multipurpose Cooperative Society is a registered cooperative operating under Nigerian cooperative law. All payments are processed via PCI-DSS compliant Squadco infrastructure." },
  ] as FaqContent[],
};

export function HeroEditor({
  value,
  onSave,
  onSaved,
}: {
  value: HeroContent;
  onSave: (v: HeroContent) => Promise<unknown>;
  onSaved: () => void;
}) {
  const [badge, setBadge] = useState(value.badge);
  const [headline, setHeadline] = useState(value.headline);
  const [subtext, setSubtext] = useState(value.subtext);
  const [bullets, setBullets] = useState(value.bullets.join("\n"));
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      await onSave({
        badge,
        headline,
        subtext,
        bullets: bullets.split("\n").map((b) => b.trim()).filter(Boolean),
      });
      toast.success("Hero section updated.");
      onSaved();
    } catch {
      toast.error("Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <Label className="text-xs mb-1.5 block">Badge text</Label>
        <Input value={badge} onChange={(e) => setBadge(e.target.value)} />
      </div>
      <div>
        <Label className="text-xs mb-1.5 block">Headline</Label>
        <Input value={headline} onChange={(e) => setHeadline(e.target.value)} />
      </div>
      <div>
        <Label className="text-xs mb-1.5 block">Subtext</Label>
        <Textarea value={subtext} onChange={(e) => setSubtext(e.target.value)} rows={3} />
      </div>
      <div>
        <Label className="text-xs mb-1.5 block">Checklist bullets (one per line)</Label>
        <Textarea value={bullets} onChange={(e) => setBullets(e.target.value)} rows={3} />
      </div>
      <Button className="w-full" disabled={saving} onClick={handleSave}>
        {saving ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}

export function ListEditor<T extends Record<string, string>>({
  value,
  fields,
  emptyItem,
  onSave,
  onSaved,
}: {
  value: T[];
  fields: { key: keyof T; label: string; multiline?: boolean }[];
  emptyItem: T;
  onSave: (v: T[]) => Promise<unknown>;
  onSaved: () => void;
}) {
  const [items, setItems] = useState<T[]>(value);
  const [saving, setSaving] = useState(false);

  function updateItem(i: number, key: keyof T, val: string) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, [key]: val } : it)));
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onSave(items);
      toast.success("Section updated.");
      onSaved();
    } catch {
      toast.error("Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
        {items.map((item, i) => (
          <div key={i} className="rounded-xl border border-border p-3 space-y-2 relative">
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}
              className="absolute top-2 right-2 text-muted-foreground hover:text-destructive"
              aria-label="Remove item"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            {fields.map((f) => (
              <div key={String(f.key)}>
                <Label className="text-xs mb-1 block">{f.label}</Label>
                {f.multiline ? (
                  <Textarea
                    value={item[f.key] ?? ""}
                    onChange={(e) => updateItem(i, f.key, e.target.value)}
                    rows={2}
                  />
                ) : (
                  <Input
                    value={item[f.key] ?? ""}
                    onChange={(e) => updateItem(i, f.key, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setItems((prev) => [...prev, { ...emptyItem }])}>
        <Plus className="h-3.5 w-3.5" /> Add item
      </Button>
      <Button className="w-full" disabled={saving} onClick={handleSave}>
        {saving ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}

export function ContentSectionDialog({
  label,
  children,
}: {
  label: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">Edit</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>
        {children(() => setOpen(false))}
      </DialogContent>
    </Dialog>
  );
}

export function ContentAdminPanel() {
  const content = useQuery(api.content.getAll);
  const upsertSection = useMutation(api.content.upsertSection);

  if (content === undefined) {
    return (
      <div className="flex items-center justify-center py-16">
        <StatSpinner />
      </div>
    );
  }

  const hero = (content.hero as HeroContent | undefined) ?? DEFAULT_CONTENT.hero;
  const howItWorks = (content["how-it-works"] as StepContent[] | undefined) ?? DEFAULT_CONTENT["how-it-works"];
  const whyUs = (content["why-us"] as FeatureContent[] | undefined) ?? DEFAULT_CONTENT["why-us"];
  const faq = (content.faq as FaqContent[] | undefined) ?? DEFAULT_CONTENT.faq;

  const sections = [
    {
      key: "hero",
      title: "Hero section",
      description: "Badge, headline, subtext and checklist bullets shown at the top of the homepage.",
      node: (close: () => void) => (
        <HeroEditor value={hero} onSave={(v) => upsertSection({ key: "hero", data: v })} onSaved={close} />
      ),
    },
    {
      key: "how-it-works",
      title: "How It Works",
      description: "The 3-step process shown on the homepage.",
      node: (close: () => void) => (
        <ListEditor
          value={howItWorks}
          fields={[
            { key: "step", label: "Step number" },
            { key: "title", label: "Title" },
            { key: "desc", label: "Description", multiline: true },
          ]}
          emptyItem={{ step: "0" + (howItWorks.length + 1), title: "", desc: "" }}
          onSave={(v) => upsertSection({ key: "how-it-works", data: v })}
          onSaved={close}
        />
      ),
    },
    {
      key: "why-us",
      title: "Why Heritage Cooperative",
      description: "Feature cards explaining why members should join.",
      node: (close: () => void) => (
        <ListEditor
          value={whyUs}
          fields={[
            { key: "title", label: "Title" },
            { key: "desc", label: "Description", multiline: true },
          ]}
          emptyItem={{ title: "", desc: "" }}
          onSave={(v) => upsertSection({ key: "why-us", data: v })}
          onSaved={close}
        />
      ),
    },
    {
      key: "faq",
      title: "FAQ",
      description: "Frequently asked questions shown on the homepage.",
      node: (close: () => void) => (
        <ListEditor
          value={faq}
          fields={[
            { key: "q", label: "Question" },
            { key: "a", label: "Answer", multiline: true },
          ]}
          emptyItem={{ q: "", a: "" }}
          onSave={(v) => upsertSection({ key: "faq", data: v })}
          onSaved={close}
        />
      ),
    },
  ];

  return (
    <div className="rounded-2xl bg-card border border-border shadow-sm overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-border">
        <h2 className="font-semibold">Landing Page Content</h2>
        <p className="text-sm text-muted-foreground">Edit the copy shown on the public homepage.</p>
      </div>
      <div className="divide-y divide-border">
        {sections.map((s) => (
          <div key={s.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-4">
            <div className="min-w-0">
              <p className="text-sm font-medium">{s.title}</p>
              <p className="text-xs text-muted-foreground">{s.description}</p>
            </div>
            <ContentSectionDialog label={s.title}>{s.node}</ContentSectionDialog>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Financial reports (finance-admin) ────────────────────────────────────
