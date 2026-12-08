"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { fmt, fmtIsoDate, plural } from "@/lib/format";
import Section from "./Section";
import type { DashboardPackage, Stats } from "./types";

// Fixed-rate packages: arrears / up-to-date / paid-ahead summary.
export default function StatusBanner({ stats, pkg }: { stats: Stats; pkg: DashboardPackage }) {
  const behind = stats.arrearsDays > 0;
  return (
    <Section
      delay={0.15}
      className={`rounded-2xl border p-5 shadow-sm flex items-start gap-3 ${
        behind
          ? "bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800"
          : "bg-sage-50 dark:bg-sage-900/20 border-sage-200 dark:border-sage-800"
      }`}>
      {behind ? (
        <AlertCircle className='h-5 w-5 text-orange-600 shrink-0 mt-0.5' />
      ) : (
        <CheckCircle2 className='h-5 w-5 text-sage-600 shrink-0 mt-0.5' />
      )}
      <div className='text-sm space-y-1'>
        {behind ? (
          <p className='font-semibold text-orange-800 dark:text-orange-300'>
            {plural(stats.arrearsDays, "missed day")} in arrears ({fmt(stats.arrearsAmount)}). Pay{" "}
            {fmt(stats.owedAmount)} to bring your account up to date, including today.
          </p>
        ) : (
          <p className='font-semibold text-sage-800 dark:text-sage-300'>
            {!stats.todayCovered
              ? `No arrears. Today's ${fmt(pkg.daily)} contribution is due.`
              : stats.aheadDays > 0
                ? `You're paid up to ${fmtIsoDate(stats.paidThroughIso!)} — ${plural(stats.aheadDays, "day")} ahead.`
                : "You're all caught up — today's contribution is paid."}
          </p>
        )}
        {pkg.loanMax > 0 && <p className='text-muted-foreground'>{stats.loan.eligible ? "You qualify for a loan." : stats.loan.reason}</p>}
      </div>
    </Section>
  );
}
