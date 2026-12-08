"use client";

import { api } from "@/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Users, ChevronRight, Search, X } from "lucide-react";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { StatSpinner } from "./shared";
import { UserDetail } from "./UserDetail";

const PAGE_SIZE = 25;

export function MembersSection({ role }: { role: string | undefined }) {
  const { isAuthenticated } = useConvexAuth();
  const [searchInput, setSearchInput] = useState("");
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState<{ id: Id<"users">; name: string } | null>(null);

  // Wait until the admin stops typing before querying.
  useEffect(() => {
    const t = setTimeout(() => setTerm(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const searching = term.length > 0;
  const counts = useQuery(api.admin.getMemberCounts, isAuthenticated ? {} : "skip");
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.listMembers,
    isAuthenticated && !searching ? {} : "skip",
    { initialNumItems: PAGE_SIZE },
  );
  const searchResults = useQuery(api.admin.searchMembers, isAuthenticated && searching ? { term } : "skip");

  const members: Doc<"users">[] | undefined = searching
    ? searchResults
    : status === "LoadingFirstPage"
      ? undefined
      : results;

  return (
    <>
      <div className="rounded-2xl bg-card border border-border shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">All Members</h2>
            <p className="text-sm text-muted-foreground">
              {counts ? `${counts.total.toLocaleString("en-NG")} registered users` : "…"}
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email or HC- ref"
              className="pl-8 pr-8"
              aria-label="Search members"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {!members ? (
          <div className="flex items-center justify-center py-16">
            <StatSpinner />
          </div>
        ) : members.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">{searching ? `No members match "${term}".` : "No members yet."}</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {members.map((u) => (
              <div key={u._id} className="flex items-center gap-2 px-4 sm:px-6 py-4">
                <motion.button
                  type="button"
                  whileHover={{ backgroundColor: "var(--muted)" }}
                  onClick={() => setSelected({ id: u._id, name: u.name || "Member" })}
                  className="w-full min-w-0 flex flex-col sm:flex-row gap-y-2 justify-between text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-full bg-sage-100 dark:bg-sage-900/40 flex items-center justify-center shrink-0">
                      <span className="text-sm font-bold text-sage-700 dark:text-sage-400">
                        {(u.name || u.email || "?").charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{u.name || "—"}</p>
                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {u.registeredByAdmin && (
                      <Badge variant="outline" className="text-xs">Walk-in</Badge>
                    )}
                    {u.selectedPackage && (
                      <Badge variant="outline" className="text-xs capitalize border-sage-300 text-sage-700 dark:border-sage-700 dark:text-sage-400">
                        {u.selectedPackage}
                      </Badge>
                    )}
                    {u.isOnboarded ? (
                      <Badge className="text-xs bg-sage-100 text-sage-700 dark:bg-sage-900/30 dark:text-sage-400 border-transparent">
                        Onboarded
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs text-muted-foreground">Pending</Badge>
                    )}
                  </div>
                </motion.button>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
            ))}
          </div>
        )}

        {!searching && members && members.length > 0 && (
          <div className="px-4 sm:px-6 py-4 border-t border-border flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>
              Showing {members.length.toLocaleString("en-NG")}
              {counts ? ` of ${counts.total.toLocaleString("en-NG")}` : ""}
            </span>
            {status !== "Exhausted" && (
              <Button
                variant="outline"
                size="sm"
                disabled={status !== "CanLoadMore"}
                onClick={() => loadMore(PAGE_SIZE)}
              >
                {status === "LoadingMore" ? "Loading…" : "Load more"}
              </Button>
            )}
          </div>
        )}
        {searching && members && members.length > 0 && (
          <p className="px-4 sm:px-6 py-3 border-t border-border text-xs text-muted-foreground">
            Showing the closest {members.length} match{members.length === 1 ? "" : "es"}. Type more of the name or email to narrow it down.
          </p>
        )}
      </div>

      <Sheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <SheetContent
          side="right"
          className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg overflow-y-auto px-4 pt-4 pb-6"
        >
          <SheetHeader className="mb-4">
            <SheetTitle>{selected?.name ?? "Member"} — Detail</SheetTitle>
          </SheetHeader>
          {selected && <UserDetail userId={selected.id} role={role} />}
        </SheetContent>
      </Sheet>
    </>
  );
}
