"use client";

import { Calendar, Clock, TrendingUp, Wallet } from "lucide-react";
import { fmt } from "@/lib/format";
import Section from "./Section";
import type { DashboardPackage, Stats } from "./types";

export default function SummaryCards({ stats, pkg, targetDays }: { stats: Stats; pkg: DashboardPackage; targetDays: number }) {
  const daysPaid = stats.settledDates.length;
  const cards = [
    { label: "Days contributed", value: `${daysPaid}/${targetDays}`, icon: Calendar, color: "text-sage-600" },
    { label: "Total saved", value: fmt(stats.totalSaved), icon: Wallet, color: "text-blue-600" },
    { label: "Days remaining", value: `${Math.max(0, targetDays - daysPaid)} days`, icon: Clock, color: "text-gold-600" },
    {
      label: "Loan entitlement",
      value: stats.isFlexible || pkg.loanMax <= 0 ? "No loans" : fmt(pkg.loanMax),
      icon: TrendingUp,
      color: "text-purple-600",
    },
  ];
  return (
    <Section delay={0.1} className='grid grid-cols-2 lg:grid-cols-4 gap-4'>
      {cards.map((s) => (
        <div key={s.label} className='rounded-2xl bg-card border border-border p-5 shadow-sm'>
          <div className='flex items-center gap-2 mb-3'>
            <s.icon className={`h-4 w-4 ${s.color}`} />
            <span className='text-xs text-muted-foreground'>{s.label}</span>
          </div>
          <p className='text-xl font-bold'>{s.value}</p>
        </div>
      ))}
    </Section>
  );
}
