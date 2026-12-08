"use client";

import { useEffect, useState, useCallback, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

import type { SearchPage } from "@/contexts/artifact";
import { Locale } from "@/lib/lang";

import SearchPanelHeader from "@/app/[locale]/search/SearchHeader";
import SearchBody from "@/app/[locale]/search/SearchBody";
import SearchResult from "@/app/[locale]/search/SearchResult";
import { filterSetToParams } from "@/lib/searchFilters";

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
  // OR keywords (?kw=, e.g. from a search link given by the MCP server); shown as removable chips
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
