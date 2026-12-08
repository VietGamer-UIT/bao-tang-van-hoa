/**
 * Validation of filter arguments that come from outside the search page: the
 * AI search (Gemini function calls, lib/aiSearch.ts) and the MCP server
 * (tools called by the visitor's own agent, lib/mcp). Same rules for both.
 */

import { ALL_CATEGORIES, CATEGORY_GROUPS } from "@/lib/consts/categories";
import { PRESET_COLORS } from "@/lib/consts/colors";
import { MAX_KEYWORDS, MAX_KEYWORD_LENGTH } from "@/lib/searchFilters";

export const MAX_FILTER_CATS = 4;
export const MAX_FILTER_COLORS = 3;

const CATEGORY_IDS = new Set(ALL_CATEGORIES.map((c) => c.id));
const PRESET_HEX = new Map(PRESET_COLORS.map((c) => [c.hex.toLowerCase(), c.hex]));

// Control characters, bidi overrides and angle brackets never belong in a
// label or a keyword (the UI renders them as text anyway).
export const UNSAFE_CHARS = /[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩<>]/g;

export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.normalize("NFC").replace(UNSAFE_CHARS, "").replace(/\s+/g, " ").trim().slice(0, max).trim();
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

/** Known category ids only, deduplicated, at most `max`. */
export function cleanCats(v: unknown, max = MAX_FILTER_CATS): number[] {
  const out: number[] = [];
  for (const x of asArray(v)) {
    const id = typeof x === "number" ? x : typeof x === "string" ? Number(x) : NaN;
    if (Number.isInteger(id) && CATEGORY_IDS.has(id) && !out.includes(id)) out.push(id);
  }
  return out.slice(0, max);
}

/** #rrggbb colors (preset spelling when it is a preset), at most `max`. */
export function cleanColors(v: unknown, max = MAX_FILTER_COLORS): string[] {
  const out: string[] = [];
  for (const x of asArray(v)) {
    if (typeof x !== "string" || !/^#[0-9a-f]{6}$/i.test(x.trim())) continue;
    const hex = PRESET_HEX.get(x.trim().toLowerCase()) || x.trim().toUpperCase();
    if (!out.includes(hex)) out.push(hex);
  }
  return out.slice(0, max);
}

/** Short words / phrases (at most 4 words each), deduplicated, capped. */
export function cleanKeywords(v: unknown): string[] {
  const out: string[] = [];
  for (const x of asArray(v)) {
    const k = cleanText(x, MAX_KEYWORD_LENGTH);
    // A keyword is a word or a short phrase, not a sentence
    if (!k || k.split(" ").length > 4) continue;
    if (!out.some((o) => o.toLowerCase() === k.toLowerCase())) out.push(k);
    if (out.length >= MAX_KEYWORDS) break;
  }
  return out;
}

/** "Group: id=name; id=name" lines, Vietnamese names. */
export function categoryList(): string {
  return CATEGORY_GROUPS.map(
    (g) => `${g.title.en}: ` + g.options.map((o) => `${o.id}=${o.name.vi}`).join("; "),
  ).join("\n");
}

export function colorList(): string {
  return PRESET_COLORS.map((c) => `${c.hex}=${c.name.vi} (${c.name.en})`).join("; ");
}
