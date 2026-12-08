"use client";

import type { Locale } from "@/lib/lang";
import { getCategoryName } from "@/lib/consts/categories";
import { PRESET_COLORS } from "@/lib/consts/colors";
import type { FilterSet } from "@/lib/searchFilters";

/** Read-only summary of a filter set: categories, keywords, colors. */
export default function FilterChips({
  filters,
  locale,
  dict,
}: {
  filters: FilterSet;
  locale: Locale;
  dict: any;
}) {
  const colorName = (hex: string) =>
    PRESET_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name[locale] || hex;

  const chip = "text-[10px] px-1.5 py-0.5 rounded-sm leading-tight";
  return (
    <div className="flex flex-wrap gap-1">
      {filters.query && (
        <span className={`${chip} bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200`}>
          “{filters.query}”
        </span>
      )}
      {filters.cats.map((id) => (
        <span key={`c${id}`} className={`${chip} bg-viet-red/10 text-viet-red font-semibold`}>
          {getCategoryName(id, locale)}
        </span>
      ))}
      {filters.excludeCats.map((id) => (
        <span
          key={`x${id}`}
          title={dict.filter_state_exclude}
          className={`${chip} bg-stone-100 dark:bg-stone-800 text-stone-500 line-through`}
        >
          {getCategoryName(id, locale)}
        </span>
      ))}
      {filters.keywords.map((k) => (
        <span
          key={`k${k}`}
          title={dict.filter_keywords}
          className={`${chip} border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 italic`}
        >
          {k}
        </span>
      ))}
      {[...filters.colors, ...filters.excludeColors].map((hex) => {
        const excluded = filters.excludeColors.includes(hex);
        return (
          <span
            key={`h${hex}`}
            title={`${excluded ? `${dict.filter_state_exclude}: ` : ""}${colorName(hex)}`}
            className={`${chip} flex items-center gap-1 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 ${excluded ? "line-through" : ""}`}
          >
            <span className="w-2.5 h-2.5 rounded-full border border-stone-300" style={{ backgroundColor: hex }} />
            {colorName(hex)}
          </span>
        );
      })}
    </div>
  );
}
