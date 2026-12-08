/**
 * Turns a link of this site (pasted by the visitor into their agent) into
 * what it points at, so the MCP tool `open_url` can return the same data as
 * the page. Mirrors the parsing of app/[locale]/search/page.tsx.
 */

import { locales, type Locale } from "@/lib/lang";
import { parseCategoryParams } from "@/lib/consts/categories";
import { type FilterSet, parseKeywordParams } from "@/lib/searchFilters";

export type SiteTarget =
  | { kind: "artifact"; locale: Locale; id: string }
  | { kind: "collection"; locale: Locale; id: string }
  | { kind: "collections"; locale: Locale }
  | { kind: "search"; locale: Locale; filters: FilterSet; page: number }
  | { kind: "map"; locale: Locale }
  | { kind: "home"; locale: Locale }
  | { kind: "unknown"; locale: Locale; path: string };

const isLocale = (s: string | undefined): s is Locale => !!s && locales.includes(s);

/** Splits "a,b" and "-x" (exclude) values the way the search page does. */
function splitSigned(values: string[]): { include: string[]; exclude: string[] } {
  const include: string[] = [];
  const exclude: string[] = [];
  for (const raw of values) {
    for (const v of raw.split(",")) {
      const s = v.trim();
      if (!s) continue;
      if (s.startsWith("-")) exclude.push(s.slice(1));
      else include.push(s);
    }
  }
  return { include, exclude };
}

const withHash = (c: string) => (c.startsWith("#") ? c : `#${c}`);

/** Accepts absolute links (any host: preview deploys, localhost) or paths. */
export function parseSiteUrl(raw: string): SiteTarget | null {
  let url: URL;
  try {
    url = new URL(raw.trim(), "https://placeholder.invalid");
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const locale: Locale = isLocale(parts[0]) ? parts[0] : "vi";
  const rest = isLocale(parts[0]) ? parts.slice(1) : parts;
  const sp = url.searchParams;

  switch (rest[0]) {
    case undefined:
      return { kind: "home", locale };
    case "artifact":
      return rest[1] ? { kind: "artifact", locale, id: rest[1] } : { kind: "unknown", locale, path: url.pathname };
    case "collection":
      return rest[1] ? { kind: "collection", locale, id: rest[1] } : { kind: "collections", locale };
    case "map":
      return { kind: "map", locale };
    case "search": {
      const cats = splitSigned(sp.getAll("cats"));
      const colors = splitSigned([...sp.getAll("colors"), ...sp.getAll("color")]);
      const includeCats = parseCategoryParams(cats.include);
      const excludeCats = parseCategoryParams([...cats.exclude, ...sp.getAll("excludeCats")]).filter(
        (id) => !includeCats.includes(id),
      );
      const page = parseInt(sp.get("page") || "1", 10);
      return {
        kind: "search",
        locale,
        page: Number.isFinite(page) && page > 0 ? page : 1,
        filters: {
          query: sp.get("query") || sp.get("q") || "",
          keywords: parseKeywordParams(sp.getAll("kw")),
          cats: includeCats,
          excludeCats,
          colors: colors.include.map(withHash),
          excludeColors: [...colors.exclude, ...sp.getAll("excludeColors")].map(withHash),
        },
      };
    }
    default:
      return { kind: "unknown", locale, path: url.pathname };
  }
}

/** Artifact or collection id given either as an id or as a link of this site. */
export function idFromInput(input: string, kind: "artifact" | "collection"): string {
  const s = input.trim();
  if (s.includes("/")) {
    const t = parseSiteUrl(s);
    if (t && t.kind === kind) return t.id;
    return "";
  }
  return s.slice(0, 64);
}
