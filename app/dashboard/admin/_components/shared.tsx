"use client";

import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";

export function usePackagesLookup() {
  const packages = useQuery(api.packages.list);
  return Object.fromEntries(
    (packages ?? []).map((p) => [
      p.packageId,
      {
        name: p.name,
        daily: p.daily,
        loan: p.loanMax,
        regFee: p.regFee,
        durationDays: p.durationDays,
        flexibleDaily: p.flexibleDaily,
      },
    ])
  ) as Record<
    string,
    { name: string; daily: number; loan: number; regFee: number; durationDays: number; flexibleDaily?: boolean }
  >;
}

export function StatSpinner() {
  return <div className="h-6 w-6 rounded-full border-2 border-sage-600 border-t-transparent animate-spin" />;
}
