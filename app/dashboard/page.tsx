"use client";

import { api } from "@/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { ArrowLeft, Settings } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { todayIsoUTC } from "@/lib/format";
import SummaryCards from "./_components/SummaryCards";
import StatusBanner from "./_components/StatusBanner";
import PayPanel from "./_components/PayPanel";
import InterestCard from "./_components/InterestCard";
import ContributionMap from "./_components/ContributionMap";
import LoanCard from "./_components/LoanCard";
import type { DashboardPackage } from "./_components/types";

const ADMIN_ROLES = ["content-admin", "finance-admin", "assist-admin", "finance-assist-admin", "super-admin"];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { user: clerkUser } = useUser();
  const router = useRouter();
  const todayIso = todayIsoUTC();
  const convexUser = useQuery(api.users.current);
  const stats = useQuery(api.userContributions.getMyStats, { today: todayIso });
  const contributions = useQuery(api.userContributions.getMyContributions);
  const loans = useQuery(api.userLoans.getMyLoans);
  const packages = useQuery(api.packages.list);

  // Route guards: sign in → onboarding → package → registration fee → dashboard.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/sign-in");
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (convexUser === undefined) return;
    if (convexUser === null || !convexUser.isOnboarded) router.replace("/onboarding");
    else if (!convexUser.selectedPackage) router.replace("/select-package");
    else if (!convexUser.registrationPaid) router.replace("/payment-instructions");
  }, [convexUser, router]);

  // Reminder emails link to /dashboard#pay; the section only exists once data
  // has loaded, so scroll to it manually.
  const dataReady = !!stats && packages !== undefined;
  useEffect(() => {
    if (dataReady && window.location.hash === "#pay") {
      document.getElementById("pay")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [dataReady]);

  const pkg: DashboardPackage | undefined = packages?.find((p) => p.packageId === convexUser?.selectedPackage);

  if (!convexUser || !pkg || !stats) {
    return (
      <div className='min-h-screen flex items-center justify-center'>
        <div className='h-8 w-8 rounded-full border-2 border-sage-600 border-t-transparent animate-spin' />
      </div>
    );
  }

  // Flexible members track progress towards the interest unlock instead of a
  // package term.
  const targetDays = (stats.isFlexible ? stats.interest.unlockDays : pkg.durationDays) || pkg.durationDays || 90;
  const packageNames = Object.fromEntries((packages ?? []).map((p) => [p.packageId, p.name]));
  const isAdmin = ADMIN_ROLES.includes(clerkUser?.publicMetadata?.role as string);

  return (
    <div className='min-h-screen bg-muted/30'>
      <div className='max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6'>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className='flex flex-col sm:flex-row items-start justify-between gap-4'>
          <div>
            <p className='text-muted-foreground text-sm'>{getGreeting()},</p>
            <h1 className='text-2xl sm:text-3xl font-bold mt-0.5'>
              {convexUser.name?.split(" ")[0] || "Member"} <span className='text-lg'>👋</span>
            </h1>
            <div className='flex items-center gap-2 mt-2'>
              <Badge
                variant='outline'
                className='border-sage-300 text-sage-700 dark:border-sage-700 dark:text-sage-400 capitalize'>
                {pkg.name} Package
              </Badge>
              {stats.loan.eligible && <Badge className='bg-sage-600 text-white'>Loan Eligible ✓</Badge>}
            </div>
          </div>
          <div className='flex items-center gap-2'>
            <Link href='/'>
              <Button variant='outline' size='sm' className='text-xs'>
                <ArrowLeft className='h-3.5 w-3.5' />
                Homepage
              </Button>
            </Link>
            {isAdmin && (
              <Link href='/dashboard/admin'>
                <Button variant='outline' size='sm' className='gap-1.5'>
                  <Settings className='h-3.5 w-3.5' /> Admin
                </Button>
              </Link>
            )}
          </div>
        </motion.div>

        <SummaryCards stats={stats} pkg={pkg} targetDays={targetDays} />
        {!stats.isFlexible && <StatusBanner stats={stats} pkg={pkg} />}
        <PayPanel stats={stats} pkg={pkg} email={convexUser.email} todayIso={todayIso} />
        <InterestCard interest={stats.interest} />
        <ContributionMap stats={stats} contributions={contributions} pkg={pkg} targetDays={targetDays} />
        <LoanCard stats={stats} pkg={pkg} loans={loans} packageNames={packageNames} />
      </div>
    </div>
  );
}
