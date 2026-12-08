"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

import type { Locale } from "@/lib/lang";
// Type only (erased at build time): lib/aiSearch.ts itself stays on the server
import type { AiSearchResult } from "@/lib/aiSearch";
import { getImgUrl } from "@/lib/imgProcessor";
import SkeletonImage from "@/components/SkeletonImage";
import FilterChips from "@/components/FilterChips";
import {
  type FilterSet,
  filterSetKey,
  getSavedFilters,
  removeSavedFilter,
  saveFilter,
} from "@/lib/searchFilters";

export type AiState =
  | { status: "idle"; prompt?: string }
  | { status: "loading"; prompt: string }
  | { status: "done"; prompt: string; result: AiSearchResult }
  | { status: "error"; prompt: string; error: string };

/** Keys of the saved filter sets, kept in sync with localStorage. */
function useSavedKeys(): Set<string> {
  const [keys, setKeys] = useState<Set<string>>(new Set());
  useEffect(() => {
    const read = () => setKeys(new Set(getSavedFilters().map((s) => filterSetKey(s.filters))));
    read();
    window.addEventListener("saved-filters-change", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("saved-filters-change", read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return keys;
}

export default function AiSearchResults({
  locale,
  dict,
  state,
  onApply,
  onTryQuick,
}: {
  locale: Locale;
  dict: any;
  state: AiState;
  onApply: (filters: FilterSet) => void;
  onTryQuick: () => void;
}) {
  const savedKeys = useSavedKeys();

  if (state.status === "idle") return null;

  if (state.status === "loading") {
    return (
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy>
        <p className="md:col-span-2 text-sm text-stone-500 italic">{dict.ai_loading}</p>
        {[0, 1].map((i) => (
          <div key={i} className="skeleton h-48 w-full rounded-sm" />
        ))}
      </div>
    );
  }

  if (state.status === "error" || state.result.sets.length === 0) {
    const message =
      state.status === "error" ? dict[`ai_err_${state.error}`] || dict.ai_err_ai_unavailable : dict.ai_empty;
    return (
      <div className="mt-8 py-12 px-6 text-center space-y-4 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-sm">
        <p className="text-stone-500 dark:text-stone-400 italic">{message}</p>
        <button
          type="button"
          onClick={onTryQuick}
          className="btn inline-block bg-viet-red text-white px-6 py-2.5 rounded-sm text-[10px] font-bold uppercase tracking-widest"
        >
          {dict.ai_try_quick}
        </button>
      </div>
    );
  }

  const { sets, refined } = state.result;
  return (
    <div className="mt-8 space-y-4">
      <div className="flex items-center space-x-2">
        <span className="w-1.5 h-1.5 bg-viet-red"></span>
        <h3 className="text-base md:text-lg font-bold text-stone-900 dark:text-stone-100 uppercase tracking-tight">
          {dict.ai_result_title}
        </h3>
        <span className="text-stone-500 font-medium italic text-xs">
          ({sets.length} {dict.filter_sets})
        </span>
      </div>
      {refined && <p className="text-xs text-stone-500 italic">{dict.ai_refined}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sets.map((set, index) => {
          const saved = savedKeys.has(filterSetKey(set.filters));
          return (
            <motion.div
              key={filterSetKey(set.filters)}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: Math.min(index, 5) * 0.06 }}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-sm p-4 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <h4 className="font-semibold dark:text-stone-100 leading-tight">{set.label}</h4>
                <span className="shrink-0 text-xs font-bold text-viet-red tabular-nums">
                  {set.count} {dict.artifacts}
                </span>
              </div>

              <FilterChips filters={set.filters} locale={locale} dict={dict} />

              {set.preview.length > 0 && (
                <div className="grid grid-cols-4 gap-1.5">
                  {set.preview.map((a) => (
                    <a
                      key={a.id}
                      href={`/${locale}/artifact/${a.id}`}
                      title={a.name}
                      className="aspect-square overflow-hidden bg-stone-100 dark:bg-stone-800 rounded-xs"
                    >
                      <SkeletonImage
                        src={getImgUrl(a.main_image, 200)}
                        alt={a.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover hover:scale-110 transition-transform duration-500"
                      />
                    </a>
                  ))}
                </div>
              )}

              <div className="mt-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => onApply(set.filters)}
                  className="btn flex-1 bg-stone-900 dark:bg-stone-700 text-white py-2 hover:bg-viet-red dark:hover:bg-viet-red transition-colors font-bold uppercase tracking-widest text-[10px]"
                >
                  {dict.ai_view}
                </button>
                <button
                  type="button"
                  aria-pressed={saved}
                  onClick={() =>
                    saved
                      ? removeSavedFilter({ filters: set.filters })
                      : saveFilter(set.label, set.filters, state.prompt)
                  }
                  className={`btn px-3 py-2 border-2 transition-colors font-bold uppercase tracking-widest text-[10px] ${
                    saved
                      ? "border-viet-red text-viet-red"
                      : "border-stone-200 dark:border-stone-700 text-stone-500 hover:text-viet-red hover:border-viet-red"
                  }`}
                >
                  {saved ? `✓ ${dict.ai_saved}` : dict.ai_save}
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
