"use client";

import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { useState } from "react";
import { format } from "date-fns";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Download, CalendarIcon } from "lucide-react";
import { fmt } from "@/lib/format";
import { StatSpinner } from "./shared";

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(","));
  }
  return lines.join("\n");
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  const csv = toCsv(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function toIsoDate(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function ReportPreviewDialog<T extends Record<string, unknown>>({
  title,
  rows,
  getDate,
  columns,
  filenamePrefix,
}: {
  title: string;
  rows: T[];
  getDate: (row: T) => Date | undefined;
  columns: { key: string; label: string; render?: (row: T) => React.ReactNode }[];
  filenamePrefix: string;
}) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const startDate = range?.from ? toIsoDate(range.from) : "";
  const endDate = range?.to ? toIsoDate(range.to) : "";
  const startMs = range?.from ? new Date(range.from.setHours(0, 0, 0, 0)).getTime() : undefined;
  const endMs = range?.to ? new Date(range.to.setHours(23, 59, 59, 999)).getTime() : undefined;

  const filteredRows = rows.filter((row) => {
    if (startMs === undefined && endMs === undefined) return true;
    const d = getDate(row);
    if (!d) return false;
    const t = d.getTime();
    return (startMs === undefined || t >= startMs) && (endMs === undefined || t <= endMs);
  });

  const rangeLabel = startDate || endDate ? `${startDate || "…"} to ${endDate || "…"}` : "All time";
  const filename = `${filenamePrefix}-${startDate || "all"}-to-${endDate || "all"}.csv`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 w-full sm:w-auto"
          disabled={rows.length === 0}
        >
          Preview {title}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Field className="w-full sm:w-auto">
          <FieldLabel htmlFor={`${filenamePrefix}-range`} className="sr-only">
            Date range
          </FieldLabel>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                id={`${filenamePrefix}-range`}
                className="justify-start px-2.5 font-normal w-full sm:w-auto"
              >
                <CalendarIcon className="mr-1.5 h-4 w-4" />
                {range?.from ? (
                  range.to ? (
                    <>
                      {format(range.from, "LLL dd, y")} - {format(range.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(range.from, "LLL dd, y")
                  )
                ) : (
                  <span>Pick a date range</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="range"
                defaultMonth={range?.from}
                selected={range}
                onSelect={setRange}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>
        </Field>
        <p className="text-xs text-muted-foreground">
          {rangeLabel} · {filteredRows.length} record{filteredRows.length === 1 ? "" : "s"}
        </p>
        <div className="overflow-auto flex-1 rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 sticky top-0">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className="text-left font-medium px-3 py-2 whitespace-nowrap">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, i) => (
                <tr key={i} className="border-t border-border">
                  {columns.map((c) => (
                    <td key={c.key} className="px-3 py-2 whitespace-nowrap">
                      {c.render ? c.render(row) : String(row[c.key] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          size="sm"
          className="gap-1.5 self-end"
          onClick={() => downloadCsv(filename, filteredRows)}
          disabled={filteredRows.length === 0}
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function FinanceReports() {
  const summary = useQuery(api.reports.getFinancialSummary, {});

  return (
    <div className="rounded-2xl bg-card border border-border shadow-sm overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-border">
        <h2 className="font-semibold">Financial Reports</h2>
        <p className="text-sm text-muted-foreground">
          All-time contribution & loan totals. Pick a date range inside each preview to filter what gets exported.
        </p>
      </div>

      {!summary ? (
        <div className="flex items-center justify-center py-16">
          <StatSpinner />
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Total Contributed", value: fmt(summary.totalContributed) },
              { label: "Contributions", value: String(summary.contributionCount) },
              { label: "Total Registration Fees", value: fmt(summary.totalRegistrationFees) },
              { label: "Registrations", value: String(summary.registrationCount) },
              { label: "Total Disbursed", value: fmt(summary.totalDisbursed) },
              {
                label: "Loans (pending/ approved/ disbursed/ cleared)",
                value: `${summary.loansByStatus.pending ?? 0}/${summary.loansByStatus.approved ?? 0}/${summary.loansByStatus.disbursed ?? 0}/${summary.loansByStatus.cleared ?? 0}`,
              },
            ].map((s) => (
              <div key={s.label} className="rounded-xl bg-muted/40 p-4">
                <p className="text-xs text-muted-foreground mb-1">{s.label}</p>
                <p className="text-lg font-bold">{s.value}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row flex-wrap gap-2">
            <ReportPreviewDialog
              title="Contributions"
              rows={summary.contributions.map((c) => ({
                memberName: c.memberName,
                userId: c.userId,
                amount: c.amount,
                daysCount: c.daysCount,
                status: c.status,
                paymentMethod: c.paymentMethod ?? "online",
                date: new Date(c._creationTime).toISOString(),
              }))}
              getDate={(r) => (r.date ? new Date(r.date as string) : undefined)}
              columns={[
                { key: "memberName", label: "Member" },
                { key: "amount", label: "Amount", render: (r) => fmt(r.amount as number) },
                { key: "daysCount", label: "Days" },
                { key: "status", label: "Status" },
                { key: "paymentMethod", label: "Method" },
                {
                  key: "date",
                  label: "Date",
                  render: (r) => new Date(r.date as string).toLocaleDateString("en-NG"),
                },
              ]}
              filenamePrefix="contributions"
            />
            <ReportPreviewDialog
              title="Registrations"
              rows={summary.registrations.map((r) => ({
                memberName: r.memberName,
                userId: r.userId,
                amount: r.amount,
                paymentMethod: r.paymentMethod ?? "online",
                recordedBy: r.recordedBy ?? "",
                date: r.paidAt ? new Date(r.paidAt).toISOString() : "",
              }))}
              getDate={(r) => (r.date ? new Date(r.date as string) : undefined)}
              columns={[
                { key: "memberName", label: "Member" },
                { key: "amount", label: "Amount", render: (r) => fmt(r.amount as number) },
                { key: "paymentMethod", label: "Method" },
                { key: "recordedBy", label: "Recorded By" },
                {
                  key: "date",
                  label: "Date",
                  render: (r) => (r.date ? new Date(r.date as string).toLocaleDateString("en-NG") : "—"),
                },
              ]}
              filenamePrefix="registrations"
            />
            <ReportPreviewDialog
              title="Loans"
              rows={summary.loans.map((l) => ({
                memberName: l.memberName,
                userId: l.userId,
                amount: l.amount,
                packageId: l.packageId,
                status: l.status,
                appliedAt: new Date(l.appliedAt).toISOString(),
              }))}
              getDate={(r) => (r.appliedAt ? new Date(r.appliedAt as string) : undefined)}
              columns={[
                { key: "memberName", label: "Member" },
                { key: "amount", label: "Amount", render: (r) => fmt(r.amount as number) },
                { key: "packageId", label: "Package" },
                { key: "status", label: "Status" },
                {
                  key: "appliedAt",
                  label: "Applied",
                  render: (r) => new Date(r.appliedAt as string).toLocaleDateString("en-NG"),
                },
              ]}
              filenamePrefix="loans"
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Shared members table + detail sheet (assist-admin & finance-admin) ───
