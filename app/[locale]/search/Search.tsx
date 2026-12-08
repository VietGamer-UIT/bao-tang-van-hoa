"use client";

import { useEffect, useState, useCallback, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

import type { SearchPage } from "@/contexts/artifact";
import { Locale } from "@/lib/lang";

import SearchPanelHeader from "@/app/[locale]/search/SearchHeader";
import SearchBody from "@/app/[locale]/search/SearchBody";
import SearchResult from "@/app/[locale]/search/SearchResult";
import AiSearchPanel from "@/app/[locale]/search/AiSearchPanel";
import AiSearchResults, { type AiState } from "@/app/[locale]/search/AiSearchResults";
import { type FilterSet, filterSetToParams } from "@/lib/searchFilters";

export type SearchMode = "quick" | "ai";
const MODE_KEY = "search_mode";

type AppliedFilters = {
  q: string;
  keywords: string[];
  cats: number[];
  excludeCats: number[];
  colors: string[];
  excludeColors: string[];
};

export default function Search({
  locale,
  dict,
  initQuery,
  initKeywords = [],
  initCats,
  initExcludeCats = [],
  initColors = [],
  initExcludeColors = [],
  initColor = "",
  initPage = 1,
  result,
}: {
  locale: Locale;
  dict: any;
  initQuery: string;
  initKeywords?: string[];
  initCats: number[];
  initExcludeCats?: number[];
  initColors?: string[];
  initExcludeColors?: string[];
  initColor?: string;
  initPage?: number;
  /** One page of results, filtered + ranked + paged on the server */
  result: SearchPage;
}) {
  const router = useRouter();
  // URL changes re-render the server page with the new result page
  const [isPending, startTransition] = useTransition();

  // Khởi tạo colors từ initColors hoặc fallback initColor
  const parsedInitColors =
    initColors.length > 0
      ? initColors
      : initColor
      ? [initColor]
      : [];

  // Filters state
  // query / cats / colors...: lựa chọn đang chỉnh trên UI (chưa áp dụng)
  // applied: bộ lọc đã áp dụng, chỉ đổi khi nhấn Enter / nút tìm kiếm
  const [query, setQuery] = useState<string>(initQuery);
  const [applied, setApplied] = useState<AppliedFilters>(() => ({
    q: initQuery,
    keywords: initKeywords,
    cats: initCats,
    excludeCats: initExcludeCats,
    colors: parsedInitColors,
    excludeColors: initExcludeColors,
  }));
  // OR keywords from an AI filter set (?kw=); shown as removable chips
  const [keywords, setKeywords] = useState<string[]>(initKeywords);
  const [cats, setCats] = useState<number[]>(initCats);
  const [excludeCats, setExcludeCats] = useState<number[]>(initExcludeCats);
  const [colors, setColors] = useState<string[]>(parsedInitColors);
  const [excludeColors, setExcludeColors] = useState<string[]>(initExcludeColors);
  const [currentPage, setCurrentPage] = useState<number>(initPage);

  useEffect(() => {
    setCurrentPage(initPage);
  }, [initPage]);

  // Hide / Show search panel
  const [showFilters, setShowFilters] = useState(true);

  // Search mode: "quick" (keywords + filters) or "ai" (Gemma suggests filter
  // sets). Remembered in localStorage; the AI mode is never put in the URL,
  // so crawlers and reloads never call the model.
  const [mode, setModeState] = useState<SearchMode>("quick");
  const [aiQuery, setAiQuery] = useState("");
  const [ai, setAi] = useState<AiState>({ status: "idle" });

  useEffect(() => {
    // Opening a filter set link (?kw=...) always shows its results
    if (initKeywords.length > 0) return;
    if (localStorage.getItem(MODE_KEY) === "ai") setModeState("ai");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setMode(next: SearchMode) {
    setModeState(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {}
  }

  // Helper để đồng bộ URL tìm kiếm
  const syncUrl = useCallback(
    (f: AppliedFilters, p: number = 1) => {
      const params = filterSetToParams(
        {
          query: f.q,
          keywords: f.keywords,
          cats: f.cats,
          excludeCats: f.excludeCats,
          colors: f.colors,
          excludeColors: f.excludeColors,
        },
        p,
      );
      const urlStr = params ? `?${params}` : `/${locale}/search`;
      startTransition(() => {
        router.replace(urlStr, { scroll: false });
      });
    },
    [locale, router],
  );

  /** Applies a whole filter set (AI suggestion) and shows its results. */
  function applyFilterSet(f: FilterSet) {
    const next: AppliedFilters = {
      q: f.query,
      keywords: f.keywords,
      cats: f.cats,
      excludeCats: f.excludeCats,
      colors: f.colors,
      excludeColors: f.excludeColors,
    };
    setQuery(f.query);
    setKeywords(f.keywords);
    setCats(f.cats);
    setExcludeCats(f.excludeCats);
    setColors(f.colors);
    setExcludeColors(f.excludeColors);
    setApplied(next);
    setCurrentPage(1);
    setMode("quick");
    syncUrl(next, 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleAiSubmit() {
    const q = aiQuery.trim();
    if (!q || ai.status === "loading") return;
    setAi({ status: "loading", prompt: q });
    try {
      const res = await fetch("/api/ai-search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ q, locale }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        setAi({ status: "error", prompt: q, error: json.error || "ai_unavailable" });
        return;
      }
      setAi({ status: "done", prompt: q, result: json });
    } catch {
      setAi({ status: "error", prompt: q, error: "ai_unavailable" });
    }
  }

  /** AI failed or the visitor prefers it: same text in the quick search. */
  function handleTryQuick() {
    const q = (ai.prompt || aiQuery).trim();
    applyFilterSet({ query: q, keywords: [], cats: [], excludeCats: [], colors: [], excludeColors: [] });
  }

  // Toggle category mode: none -> include -> exclude -> none -> include
  function handleToggleCategory(id: number) {
    if (cats.includes(id)) {
      // include -> exclude
      setCats((prev) => prev.filter((c) => c !== id));
      setExcludeCats((prev) => [...prev.filter((c) => c !== id), id]);
    } else if (excludeCats.includes(id)) {
      // exclude -> none
      setExcludeCats((prev) => prev.filter((c) => c !== id));
    } else {
      // none -> include
      setCats((prev) => [...prev.filter((c) => c !== id), id]);
    }
  }

  // Toggle color mode: none -> include -> exclude -> none -> include
  function handleToggleColor(
    hex: string,
    forceMode?: "include" | "exclude" | "none",
  ) {
    const normalized = hex.toLowerCase();
    const isIncluded = colors.some((c) => c.toLowerCase() === normalized);
    const isExcluded = excludeColors.some((c) => c.toLowerCase() === normalized);

    if (forceMode === "include") {
      setExcludeColors((prev) =>
        prev.filter((c) => c.toLowerCase() !== normalized),
      );
      if (!isIncluded) {
        setColors((prev) => [
          ...prev.filter((c) => c.toLowerCase() !== normalized),
          hex,
        ]);
      }
      return;
    }

    if (isIncluded) {
      // include -> exclude
      setColors((prev) => prev.filter((c) => c.toLowerCase() !== normalized));
      setExcludeColors((prev) => [
        ...prev.filter((c) => c.toLowerCase() !== normalized),
        hex,
      ]);
    } else if (isExcluded) {
      // exclude -> none
      setExcludeColors((prev) =>
        prev.filter((c) => c.toLowerCase() !== normalized),
      );
    } else {
      // none -> include
      setColors((prev) => [
        ...prev.filter((c) => c.toLowerCase() !== normalized),
        hex,
      ]);
    }
  }

  function handleClearColors() {
    setColors([]);
    setExcludeColors([]);
  }

  // Reset filters (áp dụng ngay để trả về trạng thái ban đầu)
  function handleResetFilters() {
    setQuery("");
    setKeywords([]);
    setCats([]);
    setExcludeCats([]);
    setColors([]);
    setExcludeColors([]);
    const empty: AppliedFilters = { q: "", keywords: [], cats: [], excludeCats: [], colors: [], excludeColors: [] };
    setApplied(empty);
    setCurrentPage(1);
    syncUrl(empty, 1);
  }

  // Tìm kiếm CHỈ chạy khi nhấn Enter trong ô tìm kiếm hoặc bấm nút tìm kiếm
  // (icon bên phải ô tìm kiếm / nút ở cuối bộ lọc). Không có debounce, không tự lọc.
  function handleSearchSubmit() {
    const q = query.trim();
    setQuery(q);
    const next: AppliedFilters = { q, keywords, cats, excludeCats, colors, excludeColors };
    setApplied(next);
    setCurrentPage(1);
    syncUrl(next, 1);
  }

  // Phân trang dùng bộ lọc ĐÃ ÁP DỤNG, không dùng các lựa chọn chưa bấm tìm kiếm
  const handlePageChange = useCallback(
    (newPage: number) => {
      setCurrentPage(newPage);
      syncUrl(applied, newPage);
    },
    [applied, syncUrl],
  );

  return (
    <div className="w-full flex-shrink-0">
      <div className="bg-white dark:bg-stone-900 p-6 border border-stone-200 dark:border-stone-800 transition-colors duration-300">
        {/* Header */}
        <SearchPanelHeader
          locale={locale as Locale}
          dict={dict}
          showFilters={showFilters}
          setShowFilters={setShowFilters}
          onResetFilters={handleResetFilters}
        />

        {/* Search mode */}
        <div
          role="tablist"
          aria-label={dict.search_mode_label}
          className="mt-4 grid grid-cols-2 border-2 border-stone-200 dark:border-stone-700 rounded-sm text-[10px] md:text-xs font-bold uppercase tracking-widest"
        >
          {(["quick", "ai"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              title={m === "quick" ? dict.search_mode_quick_desc : dict.search_mode_ai_desc}
              className={`btn py-2 px-3 transition-colors cursor-pointer ${
                mode === m
                  ? "bg-stone-900 dark:bg-stone-700 text-white"
                  : "text-stone-500 dark:text-stone-400 hover:text-viet-red"
              }`}
            >
              {m === "quick" ? dict.search_mode_quick : `✦ ${dict.search_mode_ai}`}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[10px] text-stone-400 dark:text-stone-500 italic">
          {mode === "quick" ? dict.search_mode_quick_desc : dict.search_mode_ai_desc}
        </p>

        {/* Animated Filter Body */}
        <AnimatePresence initial={false}>
          {mode === "ai" && (
            <motion.div
              key="ai-panel"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <AiSearchPanel
                dict={dict}
                value={aiQuery}
                setValue={setAiQuery}
                loading={ai.status === "loading"}
                onSubmit={handleAiSubmit}
              />
            </motion.div>
          )}
          {mode === "quick" && showFilters && (
            <motion.div
              key="quick-panel"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <SearchBody
                locale={locale as Locale}
                dict={dict}
                query={query}
                setQuery={setQuery}
                keywords={keywords}
                onRemoveKeyword={(k) => setKeywords((prev) => prev.filter((x) => x !== k))}
                cats={cats}
                excludeCats={excludeCats}
                onToggleCategory={handleToggleCategory}
                colors={colors}
                excludeColors={excludeColors}
                onToggleColor={handleToggleColor}
                onClearColors={handleClearColors}
                handleSearchSubmit={handleSearchSubmit}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {mode === "ai" ? (
        <AiSearchResults
          locale={locale}
          dict={dict}
          state={ai}
          onApply={applyFilterSet}
          onTryQuick={handleTryQuick}
        />
      ) : (
        <SearchResult
          locale={locale}
          dict={dict}
          result={result}
          isPending={isPending}
          currentPage={currentPage}
          onPageChange={handlePageChange}
        />
      )}
    </div>
  );
}
