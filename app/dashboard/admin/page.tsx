"use client";

import Link from "next/link";
import { api } from "@/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { motion } from "framer-motion";
import { useUser } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Users, CheckCircle2, Wallet, TrendingUp, ArrowLeft, Shield } from "lucide-react";
import { fmt } from "@/lib/format";
import { StatSpinner } from "./_components/shared";
import { ContentAdminPanel } from "./_components/ContentPanel";
import { PackagesAdminPanel } from "./_components/PackagesPanel";
import { FinanceReports } from "./_components/FinanceReports";
import { MembersSection } from "./_components/MembersSection";
import { AdminsPanel } from "./_components/AdminsPanel";

export default function AdminPage() {
  const { user: clerkUser } = useUser();
  const { isAuthenticated } = useConvexAuth();
  const role = clerkUser?.publicMetadata?.role as string | undefined;
  const isContent = role === "content-admin" || role === "super-admin";
  const isAssist = role === "assist-admin" || role === "finance-assist-admin" || role === "super-admin";
  const isFinance = role === "finance-admin" || role === "finance-assist-admin" || role === "super-admin";
  const isSuperAdmin = role === "super-admin";

  const counts = useQuery(api.admin.getMemberCounts, isAuthenticated ? {} : "skip");
  const totalSavedData = useQuery(api.admin.getTotalSaved, isAuthenticated && isFinance ? {} : "skip");

  const availableTabs = [
    isContent && { value: "content", label: "Content" },
    isAssist && { value: "assist", label: "Assist" },
    isFinance && { value: "finance", label: "Finance" },
    isSuperAdmin && { value: "admins", label: "Admins" },
  ].filter(Boolean) as { value: string; label: string }[];


  if (availableTabs.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-sm text-muted-foreground">You do not have access to any admin section.</p>
      </div>
    );
  }

  return (
    <div className='min-h-screen bg-muted/30'>
      <div className='max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6'>
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className='relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-sage-700 via-sage-800 to-sage-950 p-6 sm:p-8 text-sage-50 shadow-md flex flex-col gap-5'>
          <div className='absolute -top-16 -right-16 -z-10 h-56 w-56 rounded-full bg-gold-400/25 blur-3xl' />
          <div className='absolute -bottom-20 right-24 -z-10 h-48 w-48 rounded-full border border-gold-300/25' />
          <Link href='/dashboard' className='w-fit'>
            <Button
              variant='outline'
              size='sm'
              className='gap-1.5 border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white'>
              <ArrowLeft className='h-3.5 w-3.5' /> Dashboard
            </Button>
          </Link>
          <div className='flex items-center gap-3'>
            <div className='h-11 w-11 rounded-xl bg-gold-400 flex items-center justify-center shadow-sm'>
              <Shield className='h-5 w-5 text-sage-950' />
            </div>
            <div>
              <h1 className='text-2xl font-bold text-white'>Admin Panel</h1>
              <p className='text-sm text-sage-100/90'>
                Heritage Cooperative · Admin Dashboard
              </p>
            </div>
          </div>
        </motion.div>

        {/* Summary stats */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className='grid grid-cols-2 md:grid-cols-4 gap-4'>
          {[
            {
              label: "Total Members",
              value: counts == null ? null : counts.total,
              icon: Users,
              tone: "bg-sage-100 text-sage-700 dark:bg-sage-900/40 dark:text-sage-300",
            },
            {
              label: "Onboarded",
              value: counts == null ? null : counts.onboarded,
              icon: CheckCircle2,
              tone: "bg-gold-100 text-gold-700 dark:bg-gold-900/40 dark:text-gold-300",
            },
            {
              label: "Active Packages",
              value: counts == null ? null : counts.withPackage,
              icon: TrendingUp,
              tone: "bg-sage-100 text-sage-700 dark:bg-sage-900/40 dark:text-sage-300",
            },
            ...(isFinance
              ? [
                  {
                    label: "Total Contributed",
                    value: totalSavedData == null ? null : fmt(totalSavedData),
                    icon: Wallet,
                    tone: "bg-gold-100 text-gold-700 dark:bg-gold-900/40 dark:text-gold-300",
                  },
                ]
              : []),
          ].map((s) => (
            <div
              key={s.label}
              className='rounded-2xl bg-card border border-border p-5 shadow-sm'>
              <div className='flex items-center gap-2.5 mb-3'>
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${s.tone}`}>
                  <s.icon className='h-4 w-4' />
                </div>
                <span className='text-xs text-muted-foreground'>{s.label}</span>
              </div>
              {s.value === null ? (
                <StatSpinner />
              ) : (
                <p className='text-2xl font-bold'>{s.value}</p>
              )}
            </div>
          ))}
        </motion.div>

        {/* Tabs */}
        <Tabs defaultValue={availableTabs[0].value} className='flex-col'>
          <TabsList
            className='grid w-full sm:inline-flex sm:w-fit'
            style={{
              gridTemplateColumns: `repeat(${availableTabs.length}, minmax(0, 1fr))`,
            }}>
            {availableTabs.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className='sm:flex-none data-[state=active]:bg-sage-600 data-[state=active]:text-white dark:data-[state=active]:bg-sage-600 dark:data-[state=active]:text-white'>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {isContent && (
            <TabsContent value='content' className='mt-4 space-y-6'>
              <ContentAdminPanel />
              <PackagesAdminPanel />
            </TabsContent>
          )}

          {isAssist && (
            <TabsContent value='assist' className='mt-4 space-y-6'>
              <MembersSection role={role} />
            </TabsContent>
          )}

          {isFinance && (
            <TabsContent value='finance' className='mt-4 space-y-6'>
              <FinanceReports />
            </TabsContent>
          )}

          {isSuperAdmin && (
            <TabsContent value='admins' className='mt-4 space-y-6'>
              <AdminsPanel />
            </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
}
