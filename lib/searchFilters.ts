/**
 * A search filter set: what the /search page can apply and what the AI search
 * returns (one set per function call of the model). Client-safe: no server
 * imports, used by the search page, the AI search results and /saved.
 *
 * Saved filter sets live in localStorage ("saved_filters"), like the saved
 * artifacts ("saved_artifacts"). Only the filter itself is stored, never a
 * result count: counts change as artifacts are added, so they are computed
 * again when the set is opened.
 */

export type FilterSet = {
  /** Free text query (all words must match, see lib/search.ts) */
  query: string;
  /** OR keywords (?kw=): an artifact matches if it matches ANY of them */
  keywords: string[];
  cats: number[];
  excludeCats: number[];
  colors: string[];
  excludeColors: string[];
};

export const EMPTY_FILTER_SET: FilterSet = {
  query: "",
  keywords: [],
  cats: [],
  excludeCats: [],
  colors: [],
  excludeColors: [],
};

/** Limits shared by the URL parser and the AI search validation. */
export const MAX_KEYWORDS = 8;
export const MAX_KEYWORD_LENGTH = 40;

/** Query string of the /search page for a filter set (without "?"). */
export function filterSetToParams(f: Partial<FilterSet>, page = 1): string {
  const search = new URLSearchParams();
  if (f.query?.trim()) search.set("query", f.query.trim());
  (f.keywords || []).filter(Boolean).forEach((k) => search.append("kw", k));
  (f.cats || []).filter(Boolean).forEach((c) => search.append("cats", String(c)));
  (f.excludeCats || []).filter(Boolean).forEach((c) => search.append("excludeCats", String(c)));
  (f.colors || []).filter(Boolean).forEach((c) => search.append("colors", c));
  (f.excludeColors || []).filter(Boolean).forEach((c) => search.append("excludeColors", c));
  if (page > 1) search.set("page", String(page));
  return search.toString();
}

export function filterSetUrl(locale: string, f: Partial<FilterSet>): string {
  const params = filterSetToParams(f);
  return `/${locale}/search${params ? `?${params}` : ""}`;
}

/** ?kw= values from the URL: trimmed, deduplicated, capped. */
export function parseKeywordParams(raw: string | string[] | undefined): string[] {
  const values = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const out: string[] = [];
  for (const v of values) {
    const k = v.trim().slice(0, MAX_KEYWORD_LENGTH);
    if (k && !out.includes(k)) out.push(k);
    if (out.length >= MAX_KEYWORDS) break;
  }
  return out;
}

// ------------------------------------------------------------ saved filters
export type SavedFilter = {
  id: string;
  label: string;
  filters: FilterSet;
  /** The question the set came from, if it came from the AI search */
  prompt?: string;
  savedAt: string;
};

const SAVED_KEY = "saved_filters";
const MAX_SAVED = 100;

/** Same filters, whatever the order of the values. */
export function filterSetKey(f: FilterSet): string {
  const sorted = (a: (string | number)[]) => [...a].map(String).sort().join(",");
  return [
    f.query.trim().toLowerCase(),
    sorted(f.keywords.map((k) => k.toLowerCase())),
    sorted(f.cats),
    sorted(f.excludeCats),
    sorted(f.colors.map((c) => c.toLowerCase())),
    sorted(f.excludeColors.map((c) => c.toLowerCase())),
  ].join("|");
}

function isFilterSet(v: unknown): v is FilterSet {
  if (!v || typeof v !== "object") return false;
  const f = v as Record<string, unknown>;
  return (
    typeof f.query === "string" &&
    ["keywords", "cats", "excludeCats", "colors", "excludeColors"].every((k) => Array.isArray(f[k]))
  );
}

export function getSavedFilters(): SavedFilter[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is SavedFilter =>
        s && typeof s.id === "string" && typeof s.label === "string" && isFilterSet(s.filters),
    );
  } catch {
    return [];
  }
}

function writeSavedFilters(list: SavedFilter[]) {
  localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, MAX_SAVED)));
  // Lets other components on the page (and other tabs) refresh
  window.dispatchEvent(new Event("saved-filters-change"));
}

export function isFilterSaved(f: FilterSet): boolean {
  const key = filterSetKey(f);
  return getSavedFilters().some((s) => filterSetKey(s.filters) === key);
}

/** Saves a set (newest first); an identical set is replaced, not duplicated. */
export function saveFilter(label: string, filters: FilterSet, prompt?: string): void {
  const key = filterSetKey(filters);
  const rest = getSavedFilters().filter((s) => filterSetKey(s.filters) !== key);
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  writeSavedFilters([
    { id, label: label.trim() || "—", filters, prompt, savedAt: new Date().toISOString() },
    ...rest,
  ]);
}

export function removeSavedFilter(match: { id?: string; filters?: FilterSet }): void {
  const key = match.filters ? filterSetKey(match.filters) : undefined;
  writeSavedFilters(
    getSavedFilters().filter((s) => s.id !== match.id && (key === undefined || filterSetKey(s.filters) !== key)),
  );
}
