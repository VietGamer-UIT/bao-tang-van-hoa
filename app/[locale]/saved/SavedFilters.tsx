"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import type { Locale } from "@/lib/lang";
import FilterChips from "@/components/FilterChips";
import {
  type SavedFilter,
  filterSetUrl,
  getSavedFilters,
  removeSavedFilter,
} from "@/lib/searchFilters";

/** Filter sets saved from the AI search (localStorage "saved_filters"). */
export default function SavedFilters({ locale, dict }: { locale: Locale; dict: any }) {
  const [list, setList] = useState<SavedFilter[]>();

  useEffect(() => {
    const read = () => setList(getSavedFilters());
    read();
    window.addEventListener("saved-filters-change", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("saved-filters-change", read);
      window.removeEventListener("storage", read);
    };
  }, []);

  if (!list) return <div className="skeleton h-20 w-full rounded"></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-2">
        <span className="w-1.5 h-1.5 bg-viet-red"></span>
        <h3 className="text-base md:text-lg font-bold text-stone-900 dark:text-stone-100 uppercase tracking-tight">
          {dict.saved_filters_title}
        </h3>
        <span className="text-stone-500 font-medium italic text-xs">
          ({list.length} {dict.filter_sets})
        </span>
      </div>

      {list.length === 0 ? (
        <p className="text-stone-400 dark:text-stone-500 italic text-sm">{dict.saved_filters_empty}</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((s) => (
            <div
              key={s.id}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-sm p-4 flex flex-col gap-3"
            >
              <div>
                <h4 className="font-semibold dark:text-stone-100 leading-tight">{s.label}</h4>
                {s.prompt && (
                  <p title={s.prompt} className="mt-1 text-[10px] text-stone-400 italic line-clamp-2">
                    ✦ {s.prompt}
                  </p>
                )}
              </div>
              <FilterChips filters={s.filters} locale={locale} dict={dict} />
              <div className="mt-auto flex gap-2">
                <Link
                  href={filterSetUrl(locale, s.filters)}
                  className="btn flex-1 text-center bg-stone-900 dark:bg-stone-700 text-white py-2 hover:bg-viet-red dark:hover:bg-viet-red transition-colors font-bold uppercase tracking-widest text-[10px]"
                >
                  {dict.ai_view}
                </Link>
                <button
                  type="button"
                  onClick={() => removeSavedFilter({ id: s.id })}
                  className="btn px-3 py-2 border-2 border-stone-200 dark:border-stone-700 text-stone-500 hover:text-viet-red hover:border-viet-red transition-colors font-bold uppercase tracking-widest text-[10px]"
                >
                  {dict.saved_filter_remove}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
