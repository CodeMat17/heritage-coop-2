"use client";

import { fmt, fmtKobo, plural } from "@/lib/format";
import Section from "./Section";
import type { Stats } from "./types";

// 8.5% p.a. interest bonus (one rate for every package).
export default function InterestCard({ interest }: { interest: Stats["interest"] }) {
  if (!(interest.ratePercentPerAnnum > 0)) return null;
  const daysLeft = Math.max(0, interest.unlockDays - interest.daysSaved);
  return (
    <Section delay={0.22}>
      <h2 className='font-semibold mb-1'>Interest Bonus · {interest.ratePercentPerAnnum}% per annum</h2>
      <p className='text-sm text-muted-foreground mb-4'>
        Savings balance: {fmt(interest.principal)}
        {interest.periodDays > 0 && ` · saving for ${plural(interest.periodDays, "day")}`}
      </p>
      {interest.unlocked ? (
        <p className='text-gold-600 dark:text-gold-400 font-bold text-xl'>Interest earned: {fmtKobo(interest.interestAmount)}</p>
      ) : (
        <>
          <p className='text-muted-foreground text-sm mb-1'>Interest earned so far: {fmtKobo(interest.interestAmount)}</p>
          <p className='text-gold-700 dark:text-gold-400 font-medium'>
            Unlocks in {plural(daysLeft, "day")} ({interest.daysSaved}/{interest.unlockDays} days saved)
          </p>
        </>
      )}
    </Section>
  );
}
