"use client";

import { useEffect, useState, useCallback, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

import type { SearchPage } from "@/contexts/artifact";
import { Locale } from "@/lib/lang";

import SearchPanelHeader from "@/app/[locale]/search/SearchHeader";
import SearchBody from "@/app/[locale]/search/SearchBody";
import SearchResult from "@/app/[locale]/search/SearchResult";

type AppliedFilters = {
  q: string;
  cats: number[];
  excludeCats: number[];
  colors: string[];
  excludeColors: string[];
};

export default function Search({
  locale,
  dict,
  initQuery,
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
    cats: initCats,
    excludeCats: initExcludeCats,
    colors: parsedInitColors,
    excludeColors: initExcludeColors,
  }));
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

  // Helper để đồng bộ URL tìm kiếm
  const syncUrl = useCallback(
    (
      q: string,
      c: number[],
      exc: number[],
      cols: string[],
      excCols: string[],
      p: number = 1,
    ) => {
      const search = new URLSearchParams();
      if (q.trim()) search.set("query", q.trim());
      c.filter(Boolean).forEach((cat) => search.append("cats", String(cat)));
      exc.filter(Boolean).forEach((cat) => search.append("excludeCats", String(cat)));
      cols.filter(Boolean).forEach((col) => search.append("colors", col));
      excCols.filter(Boolean).forEach((col) => search.append("excludeColors", col));
      if (p > 1) {
        search.set("page", p.toString());
      }

      const urlStr = search.toString() ? `?${search.toString()}` : `/${locale}/search`;
      startTransition(() => {
        router.replace(urlStr, { scroll: false });
      });
    },
    [locale, router],
  );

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
    setCats([]);
    setExcludeCats([]);
    setColors([]);
    setExcludeColors([]);
    const empty: AppliedFilters = { q: "", cats: [], excludeCats: [], colors: [], excludeColors: [] };
    setApplied(empty);
    setCurrentPage(1);
    syncUrl("", [], [], [], [], 1);
  }

  // Tìm kiếm CHỈ chạy khi nhấn Enter trong ô tìm kiếm hoặc bấm nút tìm kiếm
  // (icon bên phải ô tìm kiếm / nút ở cuối bộ lọc). Không có debounce, không tự lọc.
  function handleSearchSubmit() {
    const q = query.trim();
    setQuery(q);
    setApplied({ q, cats, excludeCats, colors, excludeColors });
    setCurrentPage(1);
    syncUrl(q, cats, excludeCats, colors, excludeColors, 1);
  }

  // Phân trang dùng bộ lọc ĐÃ ÁP DỤNG, không dùng các lựa chọn chưa bấm tìm kiếm
  const handlePageChange = useCallback(
    (newPage: number) => {
      setCurrentPage(newPage);
      syncUrl(
        applied.q,
        applied.cats,
        applied.excludeCats,
        applied.colors,
        applied.excludeColors,
        newPage,
      );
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

        {/* Animated Filter Body */}
        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div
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
      <SearchResult
        locale={locale}
        dict={dict}
        result={result}
        isPending={isPending}
        currentPage={currentPage}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
