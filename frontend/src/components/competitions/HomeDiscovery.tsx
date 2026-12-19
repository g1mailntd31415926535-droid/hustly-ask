"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Flame,
  Inbox,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  COMPETITION_TYPES,
  HACK_HUSTLY_ID,
  HOST_TYPE_OPTIONS,
  PARENT_CATEGORIES,
  STATUS_OPTIONS,
} from "@/lib/constants";
import { useCompetitions, useIssues } from "@/hooks/use-api";
import { useAssistantStore } from "@/store/assistant-store";
import { useToast } from "@/components/providers/ToastProvider";
import { formatDateVN, getDeadlineBadge } from "@/lib/date";
import {
  cn,
  formatViewCount,
  getCompetitionUiMeta,
  normalizeCompetitionForDisplay,
} from "@/lib/utils";
import { CompetitionCard } from "./CompetitionCard";
import { CompetitionImage } from "./CompetitionImage";
import { HustlyMark } from "@/components/layout/HustlyLogo";

const PAGE_SIZE = 10;

export function HomeDiscovery() {
  const [searchInput, setSearchInput] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [page, setPage] = useState(1);

  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedHostTypes, setSelectedHostTypes] = useState<string[]>([]);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [suggestInput, setSuggestInput] = useState("");

  const setContextCompetition = useAssistantStore(
    (s) => s.setContextCompetition
  );
  const openAssistant = useAssistantStore((s) => s.openAssistant);
  const { pushToast } = useToast();

  // Clear competition-specific context when on Home page so assistant enables general search/selection
  useEffect(() => {
    setContextCompetition(null, null);
  }, [setContextCompetition]);

  const hasFacetFilters =
    selectedStatuses.length > 0 ||
    selectedTypes.length > 0 ||
    selectedCategories.length > 0 ||
    selectedHostTypes.length > 0;

  // Main paginated query strictly following GET /competitions?q=&page=&page_size=
  const listQuery = useCompetitions({
    q: submittedQuery,
    page: hasFacetFilters ? 1 : page,
    page_size: hasFacetFilters ? 250 : PAGE_SIZE,
  });

  // Catalog query for accurate sidebar counts across all 204 competitions, Trending Now, and Upcoming Deadlines
  const catalogQuery = useCompetitions({
    q: "",
    page: 1,
    page_size: 250,
  });

  const { data: issues = [] } = useIssues();

  const allCatalog = useMemo(
    () => (catalogQuery.data?.items ?? []).map(normalizeCompetitionForDisplay),
    [catalogQuery.data]
  );

  // Compute real facet counts (fixing the "0" bug observed in production Hustlyspace)
  const facetCounts = useMemo(() => {
    const status: Record<string, number> = {};
    const type: Record<string, number> = {};
    const category: Record<string, number> = {};
    const hostType: Record<string, number> = {};

    for (const c of allCatalog) {
      status[c.status] = (status[c.status] || 0) + 1;
      type[c.type] = (type[c.type] || 0) + 1;
      const meta = getCompetitionUiMeta(c);
      hostType[meta.host_type] = (hostType[meta.host_type] || 0) + 1;
      const cats = new Set([...meta.parent_categories, ...c.categories]);
      for (const pCat of PARENT_CATEGORIES) {
        if (cats.has(pCat)) {
          category[pCat] = (category[pCat] || 0) + 1;
        }
      }
    }
    return { status, type, category, hostType };
  }, [allCatalog]);

  // Apply sidebar facet filters cleanly when active
  const displayedResult = useMemo(() => {
    const rawItems = (listQuery.data?.items ?? []).map(
      normalizeCompetitionForDisplay
    );
    if (!hasFacetFilters) {
      return {
        items: rawItems,
        total: listQuery.data?.total ?? 0,
      };
    }

    const filtered = rawItems.filter((c) => {
      const meta = getCompetitionUiMeta(c);
      if (
        selectedStatuses.length > 0 &&
        !selectedStatuses.includes(c.status)
      ) {
        return false;
      }
      if (selectedTypes.length > 0 && !selectedTypes.includes(c.type)) {
        return false;
      }
      if (
        selectedHostTypes.length > 0 &&
        !selectedHostTypes.includes(meta.host_type)
      ) {
        return false;
      }
      if (selectedCategories.length > 0) {
        const compCats = new Set([...meta.parent_categories, ...c.categories]);
        const match = selectedCategories.some((sc) => compCats.has(sc));
        if (!match) return false;
      }
      return true;
    });

    const start = (page - 1) * PAGE_SIZE;
    return {
      items: filtered.slice(start, start + PAGE_SIZE),
      total: filtered.length,
    };
  }, [
    listQuery.data,
    hasFacetFilters,
    selectedStatuses,
    selectedTypes,
    selectedCategories,
    selectedHostTypes,
    page,
  ]);

  const totalPages = Math.max(1, Math.ceil(displayedResult.total / PAGE_SIZE));
  const rangeStart =
    displayedResult.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, displayedResult.total);

  // Trending Now sidebar list
  const trendingList = useMemo(() => {
    return [...allCatalog]
      .sort(
        (a, b) =>
          getCompetitionUiMeta(b).view_count -
          getCompetitionUiMeta(a).view_count
      )
      .slice(0, 4);
  }, [allCatalog]);

  // Upcoming Deadlines sidebar list
  const upcomingDeadlines = useMemo(() => {
    const now = Date.now();
    return allCatalog
      .filter((c) => {
        if (!c.registration_deadline) return false;
        return new Date(c.registration_deadline).getTime() > now;
      })
      .sort(
        (a, b) =>
          new Date(a.registration_deadline!).getTime() -
          new Date(b.registration_deadline!).getTime()
      )
      .slice(0, 4);
  }, [allCatalog]);

  const toggleItem = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => {
    setPage(1);
    setter(
      list.includes(value) ? list.filter((i) => i !== value) : [...list, value]
    );
  };

  const clearAllFilters = () => {
    setSelectedStatuses([]);
    setSelectedTypes([]);
    setSelectedCategories([]);
    setSelectedHostTypes([]);
    setSearchInput("");
    setSubmittedQuery("");
    setPage(1);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSubmittedQuery(searchInput.trim());
  };

  const handleSuggestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestInput.trim()) return;
    pushToast({
      tone: "success",
      title: "Đã ghi nhận đề xuất cuộc thi",
      description: `Cảm ơn bạn! Chúng mình sẽ kiểm duyệt và bổ sung "${suggestInput.trim()}" trong 24h.`,
    });
    setSuggestInput("");
  };

  const pendingIssuesCount = issues.filter(
    (i) => i.status === "pending" || i.status === "under_review"
  ).length;
  const resolvedIssuesCount = issues.filter(
    (i) => i.status === "resolved"
  ).length;

  const visibleCategories = showAllCategories
    ? PARENT_CATEGORIES
    : PARENT_CATEGORIES.slice(0, 4);

  const FilterPanelContent = (
    <div className="rounded-2xl border border-border bg-card/70 p-4 backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-border pb-3.5">
        <h2 className="text-sm font-semibold text-zinc-200">Filters</h2>
        {(hasFacetFilters || submittedQuery) && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-medium text-blue-400 hover:text-blue-300"
          >
            Reset
          </button>
        )}
      </div>

      <div className="divide-y divide-white/[0.07]">
        {/* STATUS */}
        <div className="py-3">
          <button
            type="button"
            onClick={() =>
              setCollapsed((prev) => ({ ...prev, status: !prev.status }))
            }
            className="mb-2 flex w-full items-center justify-between px-1 text-left"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Status
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-zinc-500 transition-transform",
                collapsed.status && "-rotate-90"
              )}
            />
          </button>
          {!collapsed.status && (
            <div className="space-y-1">
              {STATUS_OPTIONS.map((st) => {
                const checked = selectedStatuses.includes(st);
                return (
                  <label
                    key={st}
                    className="group flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/[0.04]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleItem(selectedStatuses, setSelectedStatuses, st)
                      }
                      className="h-4 w-4 rounded border border-[#3c3f46] bg-[#2a2d35] accent-blue-500"
                    />
                    <span
                      className={cn(
                        "flex-1 truncate text-xs transition-colors",
                        checked
                          ? "font-semibold text-white"
                          : "text-zinc-400 group-hover:text-zinc-200"
                      )}
                    >
                      {st}
                    </span>
                    <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-400">
                      {facetCounts.status[st] || 0}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* COMPETITION TYPE */}
        <div className="py-3">
          <button
            type="button"
            onClick={() =>
              setCollapsed((prev) => ({ ...prev, type: !prev.type }))
            }
            className="mb-2 flex w-full items-center justify-between px-1 text-left"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Competition Type
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-zinc-500 transition-transform",
                collapsed.type && "-rotate-90"
              )}
            />
          </button>
          {!collapsed.type && (
            <div className="space-y-1">
              {COMPETITION_TYPES.map((tp) => {
                const checked = selectedTypes.includes(tp);
                return (
                  <label
                    key={tp}
                    className="group flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/[0.04]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleItem(selectedTypes, setSelectedTypes, tp)
                      }
                      className="h-4 w-4 rounded border border-[#3c3f46] bg-[#2a2d35] accent-blue-500"
                    />
                    <span
                      className={cn(
                        "flex-1 truncate text-xs transition-colors",
                        checked
                          ? "font-semibold text-white"
                          : "text-zinc-400 group-hover:text-zinc-200"
                      )}
                    >
                      {tp}
                    </span>
                    <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-400">
                      {facetCounts.type[tp] || 0}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* CATEGORIES */}
        <div className="py-3">
          <button
            type="button"
            onClick={() =>
              setCollapsed((prev) => ({ ...prev, categories: !prev.categories }))
            }
            className="mb-2 flex w-full items-center justify-between px-1 text-left"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Categories
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-zinc-500 transition-transform",
                collapsed.categories && "-rotate-90"
              )}
            />
          </button>
          {!collapsed.categories && (
            <div className="space-y-1">
              {visibleCategories.map((cat) => {
                const checked = selectedCategories.includes(cat);
                return (
                  <label
                    key={cat}
                    className="group flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/[0.04]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleItem(
                          selectedCategories,
                          setSelectedCategories,
                          cat
                        )
                      }
                      className="h-4 w-4 shrink-0 rounded border border-[#3c3f46] bg-[#2a2d35] accent-blue-500"
                    />
                    <span
                      className={cn(
                        "flex-1 truncate text-xs transition-colors",
                        checked
                          ? "font-semibold text-white"
                          : "text-zinc-400 group-hover:text-zinc-200"
                      )}
                    >
                      {cat}
                    </span>
                    <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-400">
                      {facetCounts.category[cat] || 0}
                    </span>
                  </label>
                );
              })}
              <button
                type="button"
                onClick={() => setShowAllCategories((v) => !v)}
                className="mt-1 px-1.5 text-xs font-semibold text-zinc-300 transition-colors hover:text-white"
              >
                {showAllCategories
                  ? "Show less"
                  : `Show more (${PARENT_CATEGORIES.length - 4})`}
              </button>
            </div>
          )}
        </div>

        {/* HOST TYPE */}
        <div className="pt-3">
          <button
            type="button"
            onClick={() =>
              setCollapsed((prev) => ({ ...prev, host: !prev.host }))
            }
            className="mb-2 flex w-full items-center justify-between px-1 text-left"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Host Type
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-zinc-500 transition-transform",
                collapsed.host && "-rotate-90"
              )}
            />
          </button>
          {!collapsed.host && (
            <div className="space-y-1">
              {HOST_TYPE_OPTIONS.map((ht) => {
                const checked = selectedHostTypes.includes(ht);
                return (
                  <label
                    key={ht}
                    className="group flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/[0.04]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleItem(
                          selectedHostTypes,
                          setSelectedHostTypes,
                          ht
                        )
                      }
                      className="h-4 w-4 shrink-0 rounded border border-[#3c3f46] bg-[#2a2d35] accent-blue-500"
                    />
                    <span
                      className={cn(
                        "flex-1 truncate text-xs transition-colors",
                        checked
                          ? "font-semibold text-white"
                          : "text-zinc-400 group-hover:text-zinc-200"
                      )}
                    >
                      {ht}
                    </span>
                    <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-400">
                      {facetCounts.hostType[ht] || 0}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="hustly-home-wash min-h-[calc(100dvh-100px)]">
      <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-6 md:px-6">
        {/* Top Search Bar — pixel-matched to 10_.png */}
        <form
          onSubmit={handleSearchSubmit}
          className="mb-6 flex items-center gap-2 sm:gap-3"
        >
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            aria-label="Mở bộ lọc"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-zinc-300 transition-colors hover:border-white/25 hover:text-white lg:hidden"
          >
            <Filter className="h-4 w-4" />
          </button>

          <div className="relative flex flex-1 items-center rounded-xl border border-border bg-card/90 transition-colors focus-within:border-white/30">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (e.target.value === "") {
                  setSubmittedQuery("");
                  setPage(1);
                }
              }}
              placeholder="Search by hackathon title or keyword"
              aria-label="Search competitions"
              className="h-11 w-full bg-transparent px-4 text-sm text-white outline-none placeholder:text-zinc-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setSubmittedQuery("");
                  setPage(1);
                }}
                aria-label="Xóa từ khóa"
                className="mr-2 rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-[#14161a] transition-opacity hover:opacity-90"
          >
            <Search className="h-4 w-4 sm:hidden" />
            <span className="hidden sm:inline">Search</span>
          </button>
        </form>

        {/* Mobile Filters Slide-Over */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
              onClick={() => setMobileFiltersOpen(false)}
            />
            <div className="relative z-10 h-full w-[300px] max-w-[85vw] overflow-y-auto bg-[#14161a] p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold text-white">Bộ lọc</span>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Đóng bộ lọc"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {FilterPanelContent}
            </div>
          </div>
        )}

        {/* Exact 3-Column Hustlyspace Grid */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[225px_minmax(0,1fr)_265px] xl:grid-cols-[240px_minmax(0,1fr)_290px]">
          {/* Left Sticky Filters */}
          <aside className="sticky top-[116px] hidden lg:block">
            {FilterPanelContent}
          </aside>

          {/* Center Main Feed */}
          <div className="min-w-0">
            {/* "Can't find your competition?" Card matching 10_.png */}
            <form
              onSubmit={handleSuggestSubmit}
              className="mb-5 flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="flex min-w-0 items-center gap-3 sm:flex-[4]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-pink-500 to-orange-400 text-white shadow-sm">
                  <Search className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold leading-tight text-white">
                    Can&apos;t find your competition?
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Send us the link — we&apos;ll add it within 24h.
                  </p>
                </div>
              </div>
              <div className="flex h-11 min-w-0 items-center gap-2 rounded-full border border-border bg-[#121418] pl-4 pr-1 sm:flex-[5]">
                <input
                  type="text"
                  value={suggestInput}
                  onChange={(e) => setSuggestInput(e.target.value)}
                  placeholder="Paste a link or competition name"
                  aria-label="Paste a link or competition name"
                  className="min-w-0 flex-1 bg-transparent text-xs text-white outline-none placeholder:text-zinc-500 sm:text-sm"
                />
                <button
                  type="submit"
                  className="h-9 shrink-0 rounded-full bg-white px-5 text-xs font-bold text-[#14161a] transition-opacity hover:opacity-90 sm:text-sm"
                >
                  Submit
                </button>
              </div>
            </form>

            {/* Count + Active Filters Row */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-zinc-400">
                {listQuery.isLoading ? (
                  "Đang tải danh sách cuộc thi..."
                ) : (
                  <>
                    Showing{" "}
                    <span className="font-semibold text-zinc-200">
                      {rangeStart}–{rangeEnd}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-zinc-200">
                      {displayedResult.total}
                    </span>{" "}
                    competitions
                  </>
                )}
              </p>

              <Link
                href={`/competitions/${HACK_HUSTLY_ID}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
              >
                <Sparkles className="h-3 w-3" />
                <span>Trải nghiệm Demo trên HACK@HUSTLY →</span>
              </Link>
            </div>

            {/* Competition Cards Feed */}
            {listQuery.isError ? (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
                <p className="text-sm font-semibold text-rose-200">
                  Không thể tải danh sách cuộc thi
                </p>
                <p className="mt-1 text-xs text-rose-300/80">
                  Vui lòng kiểm tra kết nối API và thử lại.
                </p>
                <button
                  type="button"
                  onClick={() => listQuery.refetch()}
                  className="mt-3 rounded-lg bg-white px-4 py-1.5 text-xs font-bold text-[#14161a]"
                >
                  Thử lại
                </button>
              </div>
            ) : listQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[146px] animate-pulse rounded-2xl border border-border bg-card/70"
                  />
                ))}
              </div>
            ) : displayedResult.items.length === 0 ? (
              <div className="rounded-2xl border border-border bg-card p-10 text-center">
                <p className="text-sm font-semibold text-white">
                  Không tìm thấy cuộc thi phù hợp
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Thử đổi từ khóa hoặc xóa bớt bộ lọc để xem toàn bộ cuộc thi.
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-4 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#14161a]"
                >
                  Xóa tất cả bộ lọc
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {displayedResult.items.map((comp) => (
                  <CompetitionCard key={comp.id} competition={comp} />
                ))}
              </div>
            )}

            {/* Pagination Controls */}
            {displayedResult.total > PAGE_SIZE && (
              <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/70 px-4 py-3">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                    (num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setPage(num);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className={cn(
                          "h-8 w-8 rounded-lg text-xs font-semibold transition-colors",
                          num === page
                            ? "bg-white text-[#14161a]"
                            : "text-zinc-400 hover:bg-white/10 hover:text-white"
                        )}
                      >
                        {num}
                      </button>
                    )
                  )}
                </div>

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Right Sidebar: Trending Now + Upcoming Deadlines + Hustly Ask Hub */}
          <aside className="sticky top-[116px] space-y-4">
            {/* Trending Now Card matching 10_.png */}
            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="mb-3 flex items-center gap-2">
                <Flame className="h-4 w-4 text-orange-400" />
                <h2 className="text-sm font-bold text-white">Trending Now</h2>
              </div>
              <div className="space-y-1.5">
                {trendingList.map((comp) => {
                  const meta = getCompetitionUiMeta(comp);
                  return (
                    <Link
                      key={comp.id}
                      href={`/competitions/${comp.id}`}
                      className="group flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-white/[0.05]"
                    >
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-white/10">
                        <CompetitionImage
                          id={comp.id}
                          name={comp.name}
                          src={comp.logo_url || comp.cover_url}
                          type={comp.type}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white transition-colors group-hover:text-blue-400">
                          {comp.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                          {formatViewCount(meta.view_count)} views
                          <span className="mx-1">·</span>
                          {Math.max(1, meta.team_count)} in team matching
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  clearAllFilters();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
              >
                <span>See more</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>

            {/* Upcoming Deadlines Card matching 10_.png */}
            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="mb-3 flex items-center gap-2">
                <Clock className="h-4 w-4 text-rose-400" />
                <h2 className="text-sm font-bold text-white">
                  Upcoming Deadlines
                </h2>
              </div>
              <div className="space-y-2">
                {upcomingDeadlines.map((comp) => {
                  const dl = getDeadlineBadge(
                    comp.registration_deadline,
                    comp.status
                  );
                  return (
                    <Link
                      key={comp.id}
                      href={`/competitions/${comp.id}`}
                      className="group flex items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-white/[0.05]"
                    >
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-white/10">
                        <CompetitionImage
                          id={comp.id}
                          name={comp.name}
                          src={comp.logo_url || comp.cover_url}
                          type={comp.type}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white group-hover:text-blue-400">
                          {comp.name}
                        </p>
                        <div className="mt-0.5 flex items-center justify-between gap-1.5">
                          <span className="truncate text-[10px] text-zinc-400">
                            Closes {formatDateVN(comp.registration_deadline)}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                              dl.tone === "amber" || dl.tone === "red"
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-emerald-500/15 text-emerald-300"
                            )}
                          >
                            {dl.label.replace(" to apply", "")}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedStatuses(["Open"]);
                  setPage(1);
                }}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
              >
                <span>See more</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>

            {/* Hustly Ask Verification Summary Card — native Hustlyspace minimal craft */}
            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2">
                <HustlyMark className="h-4 w-5 text-white" />
                <h2 className="text-sm font-bold text-white">Hustly Ask</h2>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                Tra cứu thông tin cuộc thi, đối chiếu mâu thuẫn giữa Booklet và
                website, gửi xác minh trực tiếp tới BTC.
              </p>

              <div className="mt-3 grid grid-cols-2 divide-x divide-white/[0.08] border-y border-white/[0.08] py-2.5">
                <div className="pr-3">
                  <p className="text-lg font-extrabold tabular-nums text-amber-300">
                    {pendingIssuesCount}
                  </p>
                  <p className="text-[11px] text-zinc-400">Chờ BTC xác minh</p>
                </div>
                <div className="pl-3">
                  <p className="text-lg font-extrabold tabular-nums text-emerald-300">
                    {resolvedIssuesCount}
                  </p>
                  <p className="text-[11px] text-zinc-400">Đã xác minh</p>
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openAssistant({
                      competitionId: HACK_HUSTLY_ID,
                      competitionName: "HACK@HUSTLY",
                    })
                  }
                  className="inline-flex w-full items-center justify-center rounded-xl bg-white py-2 text-xs font-bold text-[#14161a] transition-opacity hover:opacity-90"
                >
                  Hỏi về HACK@HUSTLY
                </button>
                <Link
                  href="/organizer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.03] py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/10"
                >
                  <Inbox className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Mở Organizer AI Inbox</span>
                </Link>
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
