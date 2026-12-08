import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";

export type Stats = NonNullable<FunctionReturnType<typeof api.userContributions.getMyStats>>;
export type Contributions = FunctionReturnType<typeof api.userContributions.getMyContributions>;
export type Loans = FunctionReturnType<typeof api.userLoans.getMyLoans>;

export type DashboardPackage = {
  packageId: string;
  name: string;
  daily: number;
  loanMax: number;
  durationDays: number;
  flexibleDaily?: boolean;
};

export const Card = "rounded-2xl bg-card border border-border p-6 shadow-sm";
