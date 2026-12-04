"use client";

import { useRef } from "react";
import { motion, AnimatePresence, type Variants } from "framer-motion";

import type { Locale } from "@/lib/lang";

import ArtifactCard from "@/components/ArtifactCard";
import type { SearchPage } from "@/contexts/artifact";

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.03,
    },
  },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
  },
};

const SKELETON_COUNT = 12;

/** Placeholder card with the same shape as ArtifactCard */
function SkeletonCard() {
  return (
    <div className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col h-full rounded-xs animate-pulse">
      <div className="aspect-square bg-stone-200 dark:bg-stone-800" />
      <div className="p-3 flex-1 border-t border-stone-100 dark:border-stone-800 flex flex-col gap-2">
        <div className="h-3 w-4/5 bg-stone-200 dark:bg-stone-800 rounded-xs" />
        <div className="h-3 w-3/5 bg-stone-200 dark:bg-stone-800 rounded-xs" />
        <div className="mt-auto h-2 w-2/5 bg-stone-100 dark:bg-stone-800/60 rounded-xs" />
      </div>
    </div>
  );
}

export default function SearchResult({
  locale,
  dict,
  result,
  isPending = false,
  currentPage,
  onPageChange,
}: {
  locale: Locale;
  dict: any;
  /** The current page only; the server already filtered and paged */
  result: SearchPage;
  /** True while the server renders the next page / filter */
  isPending?: boolean;
  currentPage: number;
  onPageChange: (page: number) => void;
}) {
  const resultsRef = useRef<HTMLDivElement>(null);

  const { totalPages, items: paginatedArtifacts, total } = result;

  // Highlight the requested page right away; the cards follow when it arrives
  const activePage =
    totalPages > 0
      ? Math.min(Math.max(1, currentPage), totalPages)
      : Math.max(1, currentPage);

  const getPageNumbers = () => {
    if (totalPages <= 3) {
      const p: (number | string)[] = [];
      for (let i = 1; i <= totalPages; i++) p.push(i);
      return p;
    }
    let start = activePage - 1;
    let end = activePage + 1;
    if (start < 1) {
      start = 1;
      end = 3;
    } else if (end > totalPages) {
      end = totalPages;
      start = totalPages - 2;
    }
    const p: (number | string)[] = [];
    if (start > 1) p.push("...");
    for (let i = start; i <= end; i++) p.push(i);
    if (end < totalPages) p.push("...");
    return p;
  };

  // Chuyển trang khi người dùng chủ động bấm phân trang: đổi trang & cuộn mượt đến đầu kết quả
  const handlePageChange = (page: number) => {
    if (page < 1 || (totalPages > 0 && page > totalPages)) return;
    onPageChange(page);

    if (resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div ref={resultsRef} className="flex-1 scroll-mt-20">
      <div className="relative flex flex-col sm:flex-row justify-between items-start sm:items-end mb-8 border-b-2 border-stone-200 dark:border-stone-800 pb-4 gap-4">
        <span
          className="text-stone-500 font-medium italic text-sm flex items-center gap-2"
          role="status"
          aria-live="polite"
        >
          {isPending ? (
            <>
              <span
                className="size-3.5 rounded-full border-2 border-viet-red/30 border-t-viet-red animate-spin"
                aria-hidden="true"
              />
              {dict.searching || "..."}
            </>
          ) : (
            <>
              {dict.found} {total} {dict.artifacts}
            </>
          )}
        </span>

        {/* Indeterminate progress bar on the divider while the server searches */}
        {isPending && (
          <div className="absolute left-0 right-0 -bottom-0.5 h-0.5 overflow-hidden">
            <motion.div
              className="h-full w-1/3 bg-viet-red"
              initial={{ x: "-100%" }}
              animate={{ x: "300%" }}
              transition={{ duration: 1.1, ease: "easeInOut", repeat: Infinity }}
            />
          </div>
        )}
      </div>

      {/* No cards to dim yet (e.g. leaving an empty result): show skeletons */}
      {isPending && paginatedArtifacts.length === 0 ? (
        <div
          aria-busy="true"
          className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-4"
        >
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : (
      <AnimatePresence mode="wait">
        <motion.div
          key={`${result.page}-${paginatedArtifacts[0]?.id ?? "empty"}`}
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          aria-busy={isPending}
          className={`grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-4 transition-[opacity,filter] duration-300 ${isPending ? "opacity-50 blur-[2px] grayscale-[40%] pointer-events-none select-none animate-pulse" : ""}`}
        >
          {paginatedArtifacts.map((item) => (
            <motion.div key={item.id} variants={itemVariants} className="h-full">
              <ArtifactCard item={item} locale={locale} />
            </motion.div>
          ))}
        </motion.div>
      </AnimatePresence>
      )}

      {totalPages > 1 && (
        <div className="mt-12 flex justify-center items-center space-x-1">
          <button
            onClick={() => handlePageChange(1)}
            disabled={activePage === 1}
            className="btn size-8 border font-extrabold text-[10px] bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-stone-200 dark:border-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="First Page"
          >
            &laquo;
          </button>

          {getPageNumbers().map((p, idx) => {
            if (p === "...") {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-2 text-stone-400 dark:text-stone-600 font-extrabold select-none text-[10px]"
                >
                  ...
                </span>
              );
            }
            const pageNum = p as number;
            return (
              <button
                key={pageNum}
                onClick={() => handlePageChange(pageNum)}
                className={`btn size-8 border font-extrabold text-[10px] transition-colors ${
                  activePage === pageNum
                    ? "bg-viet-red text-white border-viet-red"
                    : "bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-stone-200 dark:border-stone-700"
                }`}
              >
                {pageNum}
              </button>
            );
          })}

          <button
            onClick={() => handlePageChange(totalPages)}
            disabled={activePage === totalPages}
            className="btn size-8 border font-extrabold text-[10px] bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-stone-200 dark:border-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Last Page"
          >
            &raquo;
          </button>
        </div>
      )}
    </div>
  );
}
