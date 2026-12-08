"use client";

import { useMemo, useState } from "react";
import { Separator } from "@/components/ui/separator";
import ContributionPayButton from "@/components/ContributionPayButton";
import FlexibleContributionPayButton from "@/components/FlexibleContributionPayButton";
import { addDaysIso, daysBetweenIso, endOfMonthIso } from "@/convex/lib/ledger";
import { fmt, fmtDateTime, fmtIsoDate, plural } from "@/lib/format";
import Section from "./Section";
import type { DashboardPackage, Stats } from "./types";

const DAY_OPTIONS = [1, 2, 3, 5, 7, 14, 30];

// `#pay` is the anchor reminder emails link to.
export default function PayPanel({ stats, pkg, email, todayIso }: { stats: Stats; pkg: DashboardPackage; email: string; todayIso: string }) {
  if (stats.isFlexible) {
    return (
      <Section id='pay' delay={0.2}>
        <h2 className='font-semibold mb-1'>Flexible Contribution</h2>
        <p className='text-sm text-muted-foreground mb-5'>Contribute any amount, any time — no fixed daily rate.</p>
        <Separator className='mb-5' />
        {stats.lastPaymentAt && (
          <p className='text-xs text-muted-foreground mb-4'>Last payment: {fmtDateTime(stats.lastPaymentAt)}</p>
        )}
        <FlexibleContributionPayButton email={email} />
        <p className='text-xs text-muted-foreground mt-3'>
          Your savings balance will be updated automatically once payment is confirmed.
        </p>
      </Section>
    );
  }
  return <FixedPayPanel stats={stats} pkg={pkg} email={email} todayIso={todayIso} />;
}

function FixedPayPanel({ stats, pkg, email, todayIso }: { stats: Stats; pkg: DashboardPackage; email: string; todayIso: string }) {
  const [choice, setChoice] = useState<number | "month">(1);
  // Every payment settles the oldest unpaid day first, starting here.
  const nextUnpaid = stats.nextUnpaidIso ?? todayIso;

  // "All of / Rest of <month>": every unpaid day up to the end of the month
  // that the first not-yet-due unpaid day falls in, missed days included.
  const monthOption = useMemo(() => {
    const aheadStart = nextUnpaid > todayIso ? nextUnpaid : todayIso;
    const end = endOfMonthIso(aheadStart);
    const days = daysBetweenIso(nextUnpaid, end) + 1;
    const monthName = new Date(aheadStart + "T00:00:00Z").toLocaleDateString("en-NG", { month: "long", timeZone: "UTC" });
    const label = `${aheadStart.endsWith("-01") ? "All of" : "Rest of"} ${monthName}`;
    return { days, label: stats.arrearsDays > 0 ? `${label} + ${stats.arrearsDays} missed` : label };
  }, [nextUnpaid, todayIso, stats.arrearsDays]);

  const daysCount = choice === "month" ? monthOption.days : choice;
  const dates = Array.from({ length: daysCount }, (_, i) => addDaysIso(nextUnpaid, i));
  const missed = dates.filter((d) => d < todayIso).length;
  const upcoming = dates.slice(missed);
  const amount = pkg.daily * daysCount;

  const optionClass = (active: boolean) =>
    `rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
      active
        ? "bg-sage-600 text-white border-sage-600"
        : "border-border bg-background hover:border-sage-400 hover:text-sage-600"
    }`;

  return (
    <Section id='pay' delay={0.2}>
      <h2 className='font-semibold mb-1'>Daily Contribution</h2>
      <p className='text-sage-600 font-bold text-xl mb-5'>{fmt(pkg.daily)}/day</p>

      <div className='mb-5'>
        <p className='text-sm font-medium mb-3'>Number of days to pay for</p>
        <div className='flex flex-wrap gap-2'>
          {DAY_OPTIONS.map((d) => (
            <button key={d} type='button' onClick={() => setChoice(d)} className={optionClass(choice === d)}>
              {plural(d, "day")}
            </button>
          ))}
          <button type='button' onClick={() => setChoice("month")} className={optionClass(choice === "month")}>
            {monthOption.label} ({plural(monthOption.days, "day")})
          </button>
        </div>
      </div>

      {daysCount > 1 && (
        <div className='mb-5'>
          <p className='text-sm font-medium mb-3'>Dates being paid for</p>
          <div className='space-y-2 max-h-48 overflow-y-auto pr-1'>
            {missed > 0 && (
              <div className='flex items-center justify-between rounded-lg bg-orange-50 dark:bg-orange-900/20 px-3 py-2'>
                <span className='text-sm'>{plural(missed, "missed day")}</span>
                <span className='text-sm font-medium'>{fmt(pkg.daily * missed)}</span>
              </div>
            )}
            {upcoming.map((d) => (
              <div key={d} className='flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2'>
                <span className='text-sm'>{fmtIsoDate(d)}</span>
                <span className='text-sm font-medium'>{fmt(pkg.daily)}</span>
              </div>
            ))}
          </div>
          {missed > 0 && (
            <p className='text-xs text-orange-700 dark:text-orange-400 mt-2'>
              Missed days are always cleared first; the rest of this payment covers the dates listed.
            </p>
          )}
        </div>
      )}

      <Separator className='mb-5' />

      <div className='flex items-baseline justify-between mb-5'>
        <span className='text-sm text-muted-foreground'>Total for {plural(daysCount, "day")}</span>
        <p className='text-2xl font-bold text-sage-600'>{fmt(amount)}</p>
      </div>

      {stats.lastPaymentAt && (
        <p className='text-xs text-muted-foreground mb-4'>Last payment: {fmtDateTime(stats.lastPaymentAt)}</p>
      )}

      {stats.owedDays > 1 && (
        <div className='space-y-2 mb-3'>
          <p className='text-sm text-orange-700 dark:text-orange-400 font-medium'>
            You have {plural(stats.arrearsDays, "missed day")}. Pay them together with today to be up to date.
          </p>
          <ContributionPayButton
            email={email}
            amount={stats.owedAmount}
            label={`Pay ${fmt(stats.owedAmount)} — missed days + today (${stats.owedDays} days)`}
          />
        </div>
      )}
      {amount > 0 && (
        <ContributionPayButton
          email={email}
          amount={amount}
          label={
            daysCount > 1
              ? `Pay ${fmt(amount)} for ${daysCount} days`
              : stats.owedDays > 1
                ? `Pay one day only (${fmt(amount)})`
                : `Pay ${fmt(amount)}`
          }
        />
      )}
      <p className='text-xs text-muted-foreground mt-3'>
        Your contribution days will be updated automatically once payment is confirmed.
      </p>
    </Section>
  );
}
