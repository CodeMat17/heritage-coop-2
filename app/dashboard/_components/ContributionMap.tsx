"use client";

import { useMemo } from "react";
import { CheckCircle2 } from "lucide-react";
import { fmt, fmtIsoDate } from "@/lib/format";
import Section from "./Section";
import type { Contributions, DashboardPackage, Stats } from "./types";

// Day grid plus the list of paid dates (in settled order: missed days first).
export default function ContributionMap({
  stats,
  contributions,
  pkg,
  targetDays,
}: {
  stats: Stats;
  contributions: Contributions | undefined;
  pkg: DashboardPackage;
  targetDays: number;
}) {
  const daysPaid = stats.settledDates.length;

  const amountByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of contributions ?? []) {
      if (c.status !== "success" || c.settledDates.length === 0) continue;
      const perDay = c.amount / c.settledDates.length;
      for (const d of c.settledDates) map.set(d, perDay);
    }
    return map;
  }, [contributions]);

  const newestFirst = [...stats.settledDates].reverse();

  return (
    <Section delay={0.25}>
      <h2 className='font-semibold mb-2 uppercase tracking-wide'>{targetDays}-Day contribution map</h2>
      <div className='flex flex-wrap gap-1'>
        {Array.from({ length: targetDays }, (_, i) => (
          <div
            key={i}
            title={`Day ${i + 1} — ${i < daysPaid ? "paid" : "remaining"}`}
            className={`h-4 w-4 rounded-sm ${i < daysPaid ? "bg-sage-500" : "bg-muted border border-border"}`}
          />
        ))}
      </div>
      <div className='flex items-center gap-4 mt-2'>
        <span className='flex items-center gap-1.5 text-xs text-muted-foreground'>
          <span className='inline-block h-3 w-3 rounded-sm bg-sage-500' />
          {daysPaid} days paid
        </span>
        <span className='flex items-center gap-1.5 text-xs text-muted-foreground'>
          <span className='inline-block h-3 w-3 rounded-sm bg-muted border border-border' />
          {Math.max(0, targetDays - daysPaid)} days remaining
        </span>
      </div>

      {newestFirst.length > 0 && (
        <div className='mt-4'>
          <p className='text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide'>Payment dates</p>
          <div className='space-y-1.5 max-h-44 overflow-y-auto pr-1'>
            {newestFirst.map((iso, idx) => (
              <div
                key={iso}
                className='flex items-center justify-between rounded-lg bg-sage-50 dark:bg-sage-900/10 border border-sage-100 dark:border-sage-800/40 px-3 py-2'>
                <div className='flex items-center gap-2'>
                  <CheckCircle2 className='h-3.5 w-3.5 text-sage-500 shrink-0' />
                  <span className='text-xs font-medium'>Day {daysPaid - idx}</span>
                  <span className='text-xs text-muted-foreground'>{fmtIsoDate(iso)}</span>
                </div>
                <span className='text-xs font-semibold text-sage-700 dark:text-sage-400'>
                  {fmt(amountByDate.get(iso) ?? pkg.daily)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}
