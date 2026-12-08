"use client";

import type { Locale } from "@/lib/lang";
import { CATEGORY_GROUPS } from "@/lib/consts/categories";
import CategorySelector, {
  type CategoryFilterMode,
} from "@/components/CategorySelector";
import ColorSelector, {
  type ColorFilterMode,
} from "@/components/ColorSelector";
import { PRESET_COLORS } from "@/lib/consts/colors";


export default function SearchBody({
  locale,
  dict,
  query,
  setQuery,
  keywords = [],
  onRemoveKeyword,
  cats,
  excludeCats,
  onToggleCategory,
  colors,
  excludeColors,
  onToggleColor,
  onClearColors,
  handleSearchSubmit,
}: {
  locale: Locale;
  dict: any;
  query: string;
  setQuery: React.Dispatch<React.SetStateAction<string>>;
  /** OR keywords of an applied AI filter set (?kw=) */
  keywords?: string[];
  onRemoveKeyword?: (keyword: string) => void;
  cats: number[];
  excludeCats: number[];
  onToggleCategory: (id: number) => void;
  colors: string[];
  excludeColors: string[];
  onToggleColor: (hex: string, forceMode?: ColorFilterMode) => void;
  onClearColors: () => void;
  handleSearchSubmit: () => void;
}) {
  // Tìm màu tùy chỉnh đang được kích hoạt (nếu không nằm trong PRESET_COLORS)
  const activeCustomColor =
    [...colors, ...excludeColors].find(
      (hex) =>
        !PRESET_COLORS.some((c) => c.hex.toLowerCase() === hex.toLowerCase()),
    ) || "";

  const hasActiveColors = colors.length > 0 || excludeColors.length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSearchSubmit();
      }}
    >
      {/* Search Box */}
      <div className="mt-3 flex-1 w-full relative flex items-center">
        <input
          type="text"
          placeholder={dict.nav_placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Nhấn Enter: tìm kiếm ngay lập tức.
            // Bỏ qua khi bộ gõ (IME) đang ghép ký tự để không tìm giữa chừng.
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault(); // tránh form submit lần nữa
            handleSearchSubmit();
          }}
          className="w-full bg-white dark:bg-stone-800 border-2 border-stone-200 dark:border-stone-700 rounded-sm px-4 py-1.5 focus:outline-none focus:border-viet-red transition-colors text-sm shadow-sm font-medium"
        />
        <button
          type="submit"
          className="btn absolute right-3 text-stone-400 hover:text-viet-red flex items-center"
          aria-label="Search"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="lucide lucide-search-icon lucide-search"
          >
            <path d="m21 21-4.34-4.34" />
            <circle cx="11" cy="11" r="8" />
          </svg>
        </button>
      </div>

      {/* OR keywords from an AI filter set: removed one by one, applied on search */}
      {keywords.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] md:text-[10px] uppercase tracking-widest text-stone-400 dark:text-stone-500 mr-1">
            {dict.filter_keywords}
          </span>
          {keywords.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onRemoveKeyword?.(k)}
              title={dict.saved_filter_remove}
              className="text-[11px] px-2 py-0.5 rounded-sm bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:text-viet-red flex items-center gap-1"
            >
              {k} <span aria-hidden>✕</span>
            </button>
          ))}
        </div>
      )}

      {/* Color Filter */}
      <div className="mt-4 pt-3 pb-1 border-t border-stone-100 dark:border-stone-800">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-[9px] md:text-[10px] font-extralight uppercase tracking-widest text-stone-400 dark:text-stone-500 flex items-center">
            <span className="w-1 h-1 bg-viet-red mr-2"></span>
            {dict.filter_color || "Lọc theo màu sắc chủ đạo"}
          </h4>
          {hasActiveColors && (
            <button
              type="button"
              onClick={onClearColors}
              className="text-[10px] text-stone-400 hover:text-viet-red transition-colors flex items-center gap-1 font-semibold"
            >
              <span>✕</span>
              <span>{dict.clear_color || "Bỏ chọn màu"}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRESET_COLORS.map((c) => {
            const isIncluded = colors.some(
              (col) => col.toLowerCase() === c.hex.toLowerCase(),
            );
            const isExcluded = excludeColors.some(
              (col) => col.toLowerCase() === c.hex.toLowerCase(),
            );
            const mode: ColorFilterMode = isIncluded
              ? "include"
              : isExcluded
              ? "exclude"
              : "none";

            return (
              <ColorSelector
                key={c.hex}
                hex={c.hex}
                name={c.name[locale] || c.name.vi}
                mode={mode}
                onToggle={onToggleColor}
                locale={locale}
                dict={dict}
              />
            );
          })}

          {/* Custom Color Selector (nếu đã chọn) */}
          {activeCustomColor && (
            <ColorSelector
              hex={activeCustomColor}
              name={dict.custom_color || "Màu tùy chỉnh"}
              mode={
                colors.some(
                  (col) => col.toLowerCase() === activeCustomColor.toLowerCase(),
                )
                  ? "include"
                  : excludeColors.some(
                      (col) =>
                        col.toLowerCase() === activeCustomColor.toLowerCase(),
                    )
                  ? "exclude"
                  : "none"
              }
              onToggle={onToggleColor}
              locale={locale}
              dict={dict}
            />
          )}

          {/* Custom Color Picker Button */}
          <label
            title={dict.custom_color || "Chọn màu tùy chỉnh"}
            className="w-6.5 h-6.5 rounded-full border border-dashed border-stone-400 dark:border-stone-500 hover:border-viet-red cursor-pointer flex items-center justify-center relative transition-transform hover:scale-105"
          >
            <input
              type="color"
              value={activeCustomColor || "#b91c1c"}
              onChange={(e) => onToggleColor(e.target.value, "include")}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
            <span className="text-xs text-stone-500 dark:text-stone-400 font-bold leading-none select-none">
              +
            </span>
          </label>
        </div>
      </div>

      {/* Categories */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {CATEGORY_GROUPS.map((group) => (
          <div key={group.id} className="mt-3">
            <h4 className="text-[9px] md:text-[10px] font-extralight uppercase tracking-widest text-stone-400 dark:text-stone-500 mb-3 border-b border-stone-100 dark:border-stone-800 pb-2 flex items-center flex-shrink-0">
              <span className="w-1 h-1 bg-viet-red mr-2"></span>
              {group.title[locale] || group.title.en || group.title.vi}
            </h4>
            <div className="grid grid-cols-1 gap-0.5 pr-2">
              {group.options.map((opt) => {
                const mode: CategoryFilterMode = cats.includes(opt.id)
                  ? "include"
                  : excludeCats.includes(opt.id)
                  ? "exclude"
                  : "none";

                return (
                  <CategorySelector
                    key={opt.id}
                    id={opt.id}
                    label={opt.name[locale] || opt.name.en || opt.name.vi}
                    mode={mode}
                    onToggle={onToggleCategory}
                    locale={locale}
                    dict={dict}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <button
        type="submit"
        className="btn mt-3 w-full bg-stone-900 dark:bg-stone-700 text-white py-3 hover:bg-viet-red dark:hover:bg-viet-red transition-all transform font-extrabold uppercase tracking-widest text-[10px]"
      >
        {dict.filter_btn}
      </button>
    </form>
  );
}
