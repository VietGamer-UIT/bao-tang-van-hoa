/**
 * A search filter set: what the /search page can apply, and what the MCP
 * server (lib/mcp) links to. Client-safe: no server imports.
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

/** Limits shared by the URL parser and lib/filterValidation.ts. */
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
