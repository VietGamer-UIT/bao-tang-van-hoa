"use client";

import {
  hasKeywords,
  keywordsHash,
  keywordsSource,
  KEYWORD_LOCALES,
  type AdminArtifact,
  type KeywordMap,
} from "@/lib/adminTypes";
import { CATEGORY_ID } from "@/lib/consts/categories";

/**
 * The three admin tools, shared by the artifact dialog (fills the form only)
 * and the batch sidebar (saves right away).
 */
type FetchJson = <T>(url: string, init?: RequestInit) => Promise<T>;

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

// ------------------------------------------------------------- colors
export async function generateColors(fetchJson: FetchJson, imageUrl: string): Promise<string[]> {
  const { colors } = await fetchJson<{ colors: string[] }>("/api/admin/tools/colors", post({ url: imageUrl }));
  return colors;
}

// ---------------------------------------------------------------- GPS
export type GeocodeResult = { coordinates: [number, number]; place: string; query: string } | null;

/** GPS applies only to architecture artifacts that have a location. */
export function canGeocode(categoryIds: number[], location: string | null) {
  return categoryIds.includes(CATEGORY_ID.kt) && !!(location || "").trim();
}

export async function generateGps(
  fetchJson: FetchJson,
  name: string | null,
  location: string | null,
): Promise<GeocodeResult> {
  const r = await fetchJson<{ coordinates: [number, number] | null; place?: string; query?: string }>(
    "/api/admin/tools/geocode",
    post({ name, location }),
  );
  return r.coordinates ? { coordinates: r.coordinates, place: r.place || "", query: r.query || "" } : null;
}

// ----------------------------------------------------------- tokenize
let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (v: KeywordMap) => void; reject: (e: Error) => void }>();
const statusListeners = new Set<(text: string) => void>();
let lastStatus = "";

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker("/admin/translate-worker.js", { type: "module" });
  worker.onmessage = ({ data }) => {
    if (data.type === "status") {
      lastStatus = data.text;
      statusListeners.forEach((fn) => fn(data.text));
      return;
    }
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    if (data.type === "result") p.resolve(data.out);
    else p.reject(new Error(data.message));
  };
  worker.onerror = (e) => {
    const err = new Error(e.message || "Translation worker failed to start");
    pending.forEach((p) => p.reject(err));
    pending.clear();
    worker = null;
  };
  return worker;
}

/** Model download / readiness messages. Returns an unsubscribe function. */
export function onTranslatorStatus(fn: (text: string) => void) {
  statusListeners.add(fn);
  if (lastStatus) fn(lastStatus);
  return () => {
    statusListeners.delete(fn);
  };
}

type TokenizeInput = {
  name: string | null;
  short_description: string | null;
  description: string | null;
  main_image_url: string | null;
  category_ids: number[];
};

const filled = (s: string | null) => !!(s || "").trim();

/**
 * Tokenize applies only to complete artifacts: image, name, at least one
 * category, description and short description. Returns the missing fields.
 */
export function tokenizeMissing(a: TokenizeInput): string[] {
  const missing: string[] = [];
  if (!filled(a.main_image_url)) missing.push("image");
  if (!filled(a.name)) missing.push("name");
  if (a.category_ids.length === 0) missing.push("category");
  if (!filled(a.description)) missing.push("description");
  if (!filled(a.short_description)) missing.push("short description");
  return missing;
}

export const canTokenize = (a: TokenizeInput) => tokenizeMissing(a).length === 0;

/** Translations of "name. short description" plus the hash they were made from. */
export async function generateKeywords(
  name: string | null,
  shortDescription: string | null,
): Promise<{ keywords_i18n: KeywordMap; keywords_hash: string }> {
  if (!filled(name) || !filled(shortDescription)) throw new Error("Tokenize needs a name and a short description");
  const text = keywordsSource(name, shortDescription);
  if (!lastStatus) {
    lastStatus = "Loading model (first run downloads ~900 MB)…";
    statusListeners.forEach((fn) => fn(lastStatus));
  }
  const id = nextId++;
  const out = await new Promise<KeywordMap>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, text });
  });
  const keywords_i18n: KeywordMap = {};
  for (const l of KEYWORD_LOCALES) if (out[l]) keywords_i18n[l] = out[l];
  return { keywords_i18n, keywords_hash: keywordsHash(name, shortDescription) };
}

export const keywordsStale = (a: Pick<AdminArtifact, "name" | "short_description" | "keywords_i18n" | "keywords_hash">) =>
  hasKeywords(a.keywords_i18n) && a.keywords_hash !== keywordsHash(a.name, a.short_description);
