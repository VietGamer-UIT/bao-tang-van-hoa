/** Shared (client + server) types for the admin page. Raw DB shapes. */

export const ARTIFACT_STATUSES = ["ACTIVE", "PENDING", "HIDDEN"] as const;
export type ArtifactStatus = (typeof ARTIFACT_STATUSES)[number];

export interface AdminArtifact {
  id: number | null; // null = not created yet
  created_at?: string;
  /** Row version for optimistic locking (sent back unchanged on save) */
  updated_at?: string | null;
  name: string | null;
  short_description: string | null;
  description: string | null;
  main_image_url: string | null;
  supporting_image_urls: string[] | null;
  author: string | null;
  contributor: string | null;
  artifact_date: string | null;
  location: string | null;
  coordinates: number[] | null;
  colors: string[] | null;
  status: ArtifactStatus;
  category_ids: number[];
  collection_ids: number[];
  keywords_i18n: KeywordMap;
  keywords_hash: string | null;
}

// ------------------------------------------------------ search keywords
/** Languages the "Tokenize" tool translates the Vietnamese text into. */
export const KEYWORD_LOCALES = ["en", "fr", "zh", "ja", "ko"] as const;
export type KeywordLocale = (typeof KEYWORD_LOCALES)[number];
export type KeywordMap = Partial<Record<KeywordLocale, string>>;

/** The Vietnamese text that gets translated: "name. short description". */
export function keywordsSource(name: string | null, shortDescription: string | null): string {
  const parts = [name, shortDescription].map((s) => (s || "").trim()).filter(Boolean);
  return parts.join(". ");
}

/** FNV-1a of the source text: keywords whose hash differs are stale. */
export function keywordsHash(name: string | null, shortDescription: string | null): string {
  const text = keywordsSource(name, shortDescription);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Keeps known languages with non-empty text (trimmed, max 500 chars). */
export function cleanKeywords(v: unknown): KeywordMap {
  const out: KeywordMap = {};
  if (!v || typeof v !== "object") return out;
  for (const k of KEYWORD_LOCALES) {
    const s = (v as Record<string, unknown>)[k];
    if (typeof s === "string" && s.trim()) out[k] = s.trim().slice(0, 500);
  }
  return out;
}

export const hasKeywords = (k: KeywordMap | null | undefined) =>
  !!k && KEYWORD_LOCALES.some((l) => !!k[l]);

export interface AdminCollection {
  id: number | null;
  updated_at?: string | null;
  name: string | null;
  description: string | null;
}

export type Severity = "red" | "orange" | "pink" | null;

const isEmpty = (v: unknown) =>
  v === null ||
  v === undefined ||
  (typeof v === "string" && v.trim() === "") ||
  (Array.isArray(v) && v.length === 0);

/** Row colour: red > orange > pink (highest missing level wins). */
export function artifactSeverity(a: AdminArtifact): Severity {
  if (isEmpty(a.name) || isEmpty(a.main_image_url) || a.category_ids.length === 0) return "red";
  if (isEmpty(a.short_description) || isEmpty(a.description)) return "orange";
  const others = [
    a.author,
    a.contributor,
    a.artifact_date,
    a.location,
    a.coordinates,
    a.colors,
    a.supporting_image_urls,
  ];
  return others.some(isEmpty) ? "pink" : null;
}

export function collectionSeverity(c: AdminCollection): Severity {
  if (isEmpty(c.name)) return "red";
  if (isEmpty(c.description)) return "orange";
  return null;
}

export function fieldSeverity(field: string, value: unknown): Severity {
  if (!isEmpty(value)) return null;
  if (["name", "main_image_url", "category_ids"].includes(field)) return "red";
  if (["short_description", "description"].includes(field)) return "orange";
  return "pink";
}
