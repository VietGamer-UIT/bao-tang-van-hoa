/**
 * Tools of the public MCP server (/api/mcp). Read-only: everything comes from
 * the cached public data in lib/serverArtifacts.ts (publishable Supabase key,
 * ACTIVE artifacts only). The visitor's own agent does the reasoning; these
 * functions only look things up and always return links to cite.
 */

import type { Artifact, ArtifactSummary, CollectionSummary, CollectionWithArtifacts } from "@/contexts/artifact";
import { locales, type Locale } from "@/lib/lang";
import { CATEGORY_GROUPS, getCategoryNames } from "@/lib/consts/categories";
import { PRESET_COLORS } from "@/lib/consts/colors";
import { filterSetUrl, type FilterSet } from "@/lib/searchFilters";
import { cleanCats, cleanColors, cleanKeywords, cleanText } from "@/lib/filterValidation";
import { parseExplicitCoords } from "@/lib/geoCoords";
import {
  fetchArtifactsServer,
  getArtifactByIdServer,
  getCollectionByIdServer,
  getCollectionSummariesServer,
  getHomeStatsServer,
  getMapArtifactsServer,
  getRelatedArtifactsServer,
  searchArtifactsServer,
} from "@/lib/serverArtifacts";
import {
  MAX_FACTS_PER_ARTIFACT,
  REFERENCES,
  USAGE_RULES,
  VIDEO_FORMAT,
  artifactFacts,
  matchReferences,
  namesReference,
  relatedReferences,
} from "./conceptBrief";
import { idFromInput, parseSiteUrl } from "./parseSiteUrl";
import { MAX_TOPIC_LENGTH } from "./prompts";

export const SITE_NAME = "Hàm Anh Các (含英閣)";
export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || "https://btvh.vercel.app";

/** Raised for bad input or a missing item: returned to the agent as a tool error. */
export class ToolError extends Error {}

type Args = Record<string, unknown>;
type JsonSchema = Record<string, unknown>;

export type ToolDef = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  run: (args: Args) => Promise<unknown>;
};

// ------------------------------------------------------------------ helpers
const MAX_LIMIT = 50;

function localeArg(v: unknown, link?: unknown): Locale {
  if (typeof v === "string" && locales.includes(v)) return v as Locale;
  // No locale given: keep the language of a pasted link
  if (typeof link === "string" && link.includes("/")) return parseSiteUrl(link)?.locale ?? "vi";
  return "vi";
}

function intArg(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : fallback;
}

function stringArg(v: unknown, name: string, max = 300): string {
  const s = cleanText(v, max);
  if (!s) throw new ToolError(`"${name}" is required.`);
  return s;
}

const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max).trimEnd()}…` : s);

const artifactUrl = (locale: Locale, id: string) => `${siteUrl()}/${locale}/artifact/${id}`;
const collectionUrl = (locale: Locale, id: string) => `${siteUrl()}/${locale}/collection/${id}`;

function summaryOut(a: ArtifactSummary, locale: Locale) {
  return {
    id: a.id,
    name: a.name,
    short_description: a.short_description || "",
    artifact_date: a.artifact_date || "",
    category_names: getCategoryNames(a.categories || [], locale),
    image: a.main_image || "",
    url: artifactUrl(locale, a.id),
  };
}

function httpLinks(list: string[] | undefined): string[] {
  return (list || []).filter((s) => s.startsWith("http://") || s.startsWith("https://"));
}

function artifactOut(a: Artifact, locale: Locale) {
  const sources = httpLinks(a.sources);
  return {
    id: a.id,
    name: a.name,
    short_description: a.short_description || "",
    description: a.description || "",
    artifact_date: a.artifact_date || "",
    location: a.location || "",
    coordinates: parseExplicitCoords(a.coordinates) ?? undefined,
    categories: a.categories || [],
    category_names: getCategoryNames(a.categories || [], locale),
    colors: (a.colors || "").split(/\s+/).filter(Boolean),
    author: a.author || "",
    contributor: a.contributor || "",
    published: a.public_date || "",
    image: a.main_image || "",
    supporting_images: httpLinks(a.supporting_images),
    source_url: a.source_url || sources[0] || undefined,
    sources: sources.length > 0 ? sources : undefined,
    url: artifactUrl(locale, a.id),
  };
}

const LOCALE_PROP = {
  type: "string",
  enum: locales,
  default: "vi",
  description:
    "Language of category names and of the returned page links. Artifact texts are always Vietnamese.",
};

// -------------------------------------------------------------- the tools
async function searchArtifacts(args: Args, pageOverride?: number, filtersOverride?: FilterSet) {
  const locale = localeArg(args.locale);
  const cats = cleanCats(args.categories);
  const colors = cleanColors(args.colors);
  const filters: FilterSet = filtersOverride ?? {
    query: cleanText(args.query, 200),
    keywords: cleanKeywords(args.keywords),
    cats,
    excludeCats: cleanCats(args.exclude_categories).filter((id) => !cats.includes(id)),
    colors,
    excludeColors: cleanColors(args.exclude_colors).filter((c) => !colors.includes(c)),
  };
  const limit = intArg(args.limit, 20, 1, MAX_LIMIT);
  const page = pageOverride ?? intArg(args.page, 1, 1, 10_000);
  const result = await searchArtifactsServer(filters, page, locale, limit);
  return {
    total: result.total,
    page: result.page,
    total_pages: result.totalPages,
    applied_filters: {
      query: filters.query || undefined,
      keywords: filters.keywords.length ? filters.keywords : undefined,
      categories: filters.cats.length ? getCategoryNames(filters.cats, locale) : undefined,
      exclude_categories: filters.excludeCats.length ? getCategoryNames(filters.excludeCats, locale) : undefined,
      colors: filters.colors.length ? filters.colors : undefined,
      exclude_colors: filters.excludeColors.length ? filters.excludeColors : undefined,
    },
    search_url: `${siteUrl()}${filterSetUrl(locale, filters)}`,
    items: result.items.map((a) => summaryOut(a, locale)),
    hint:
      result.total === 0
        ? "No match. Use fewer categories (they are AND-ed), drop colors, or try other Vietnamese keywords/synonyms."
        : result.page < result.totalPages
          ? "More results: call again with page + 1, or call get_artifact for full details."
          : undefined,
  };
}

async function getArtifact(args: Args) {
  const locale = localeArg(args.locale, args.id_or_url);
  const id = idFromInput(stringArg(args.id_or_url, "id_or_url", 500), "artifact");
  const a = id ? await getArtifactByIdServer(id) : undefined;
  if (!a) throw new ToolError(`No public artifact with id "${id || args.id_or_url}". Use search_artifacts to find ids.`);
  const out: Record<string, unknown> = artifactOut(a, locale);
  if (args.include_related !== false) {
    const rel = await getRelatedArtifactsServer(a);
    out.collections = Object.entries(rel.collectionNames).map(([cid, name]) => ({
      id: cid,
      name,
      url: collectionUrl(locale, cid),
    }));
    out.same_collection = rel.sameCollection.slice(0, 6).map((x) => summaryOut(x, locale));
    out.similar = rel.similar.slice(0, 6).map((x) => summaryOut(x, locale));
  }
  return out;
}

async function listCollections(args: Args) {
  const locale = localeArg(args.locale);
  const cols = await getCollectionSummariesServer();
  return {
    total: cols.length,
    items: cols.map((c) => ({
      id: c.id,
      name: c.name,
      description: truncate(c.description || "", 300),
      artifact_count: c.count,
      url: collectionUrl(locale, c.id),
    })),
  };
}

async function getCollection(args: Args) {
  const locale = localeArg(args.locale, args.id_or_url);
  const id = idFromInput(stringArg(args.id_or_url, "id_or_url", 500), "collection");
  const col = id ? await getCollectionByIdServer(id) : undefined;
  if (!col) throw new ToolError(`No collection with id "${id || args.id_or_url}". Use list_collections to find ids.`);
  const limit = intArg(args.limit, 20, 1, MAX_LIMIT);
  const totalPages = Math.max(1, Math.ceil(col.artifacts.length / limit));
  const page = Math.min(intArg(args.page, 1, 1, 10_000), totalPages);
  return {
    id: col.id,
    name: col.name,
    description: col.description || "",
    url: collectionUrl(locale, col.id),
    artifact_count: col.artifacts.length,
    page,
    total_pages: totalPages,
    items: col.artifacts.slice((page - 1) * limit, page * limit).map((a) => summaryOut(a, locale)),
  };
}

async function listCategories(args: Args) {
  const locale = localeArg(args.locale);
  const stats = await getHomeStatsServer();
  return {
    note: "categories filters are AND-ed: an artifact must have every id given. Use 1-2 at a time.",
    groups: CATEGORY_GROUPS.map((g) => ({
      group: g.title[locale] || g.title.vi,
      categories: g.options.map((o) => ({
        id: o.id,
        name: o.name[locale] || o.name.vi,
        name_vi: o.name.vi,
        artifact_count: stats.categoryCounts[o.id] ?? 0,
      })),
    })),
    preset_colors: PRESET_COLORS.map((c) => ({ hex: c.hex, name: c.name[locale] || c.name.en || c.name.vi })),
  };
}

async function getMapArtifacts(args: Args) {
  const locale = localeArg(args.locale);
  const b = (args.bbox && typeof args.bbox === "object" ? args.bbox : null) as Record<string, unknown> | null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const [s, w, n, e] = b ? [num(b.south), num(b.west), num(b.north), num(b.east)] : [];
  const all = await getMapArtifactsServer();
  const inBox = all.filter(
    ({ coords: [lat, lng] }) =>
      (s === undefined || lat >= s) &&
      (n === undefined || lat <= n) &&
      (w === undefined || lng >= w) &&
      (e === undefined || lng <= e),
  );
  const limit = intArg(args.limit, 50, 1, 200);
  return {
    total: inBox.length,
    map_url: `${siteUrl()}/${locale}/map`,
    items: inBox.slice(0, limit).map((a) => ({
      id: a.id,
      name: a.name,
      short_description: a.short_description || "",
      artifact_date: a.artifact_date || "",
      location: a.location || "",
      lat: a.coords[0],
      lng: a.coords[1],
      url: artifactUrl(locale, a.id),
    })),
  };
}

async function getSiteStats(args: Args) {
  const locale = localeArg(args.locale);
  const [stats, cols] = await Promise.all([getHomeStatsServer(), getCollectionSummariesServer()]);
  const top = Object.entries(stats.categoryCounts)
    .map(([id, count]) => ({ id: Number(id), count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15)
    .map(({ id, count }) => ({ id, name: getCategoryNames([id], locale), artifact_count: count }));
  return {
    site: SITE_NAME,
    url: `${siteUrl()}/${locale}`,
    artifact_count: stats.total,
    collection_count: cols.length,
    top_categories: top,
  };
}

async function openUrl(args: Args) {
  const raw = stringArg(args.url, "url", 2000);
  const t = parseSiteUrl(raw);
  if (!t) throw new ToolError("Not a valid link. Give a link of this site, e.g. " + `${siteUrl()}/vi/artifact/1`);
  const base = { locale: t.locale };
  switch (t.kind) {
    case "artifact":
      return { page_type: "artifact", ...(await getArtifact({ ...base, id_or_url: t.id })) };
    case "collection":
      return { page_type: "collection", ...(await getCollection({ ...base, id_or_url: t.id })) };
    case "collections":
      return { page_type: "collection_list", ...(await listCollections(base)) };
    case "search":
      return { page_type: "search", ...(await searchArtifacts({ ...base, limit: 20 }, t.page, t.filters)) };
    case "map":
      return { page_type: "map", ...(await getMapArtifacts(base)) };
    case "home":
      return { page_type: "home", ...(await getSiteStats(base)) };
    default:
      throw new ToolError(
        `This page (${t.path}) has no structured data. Supported links: /{locale}/artifact/{id}, /{locale}/collection/{id}, /{locale}/collection, /{locale}/search?..., /{locale}/map, /{locale}.`,
      );
  }
}

const MAX_REFERENCES = 20;

const collectionRef = (c: CollectionSummary, locale: Locale) => ({
  id: c.id,
  name: c.name,
  artifact_count: c.count,
  url: collectionUrl(locale, c.id),
});

async function listReferences(args: Args) {
  const locale = localeArg(args.locale);
  const query = cleanText(args.query, 200);
  const found = query ? matchReferences(query) : REFERENCES;
  const limit = intArg(args.limit, MAX_REFERENCES, 1, MAX_REFERENCES);
  const totalPages = Math.max(1, Math.ceil(found.length / limit));
  const page = Math.min(intArg(args.page, 1, 1, 10_000), totalPages);
  const cols = await getCollectionSummariesServer();
  return {
    total: found.length,
    page,
    total_pages: totalPages,
    items: found.slice((page - 1) * limit, page * limit).map((ref) => {
      const own = cols.filter((c) => namesReference(c.name, ref));
      return { ...ref, collections: own.length > 0 ? own.map((c) => collectionRef(c, locale)) : undefined };
    }),
    hint:
      found.length === 0
        ? "No match. Try other Vietnamese keywords, a title or an author, or leave query empty."
        : page < totalPages
          ? "More results: call again with page + 1."
          : undefined,
  };
}

const MAX_BRIEF_ARTIFACTS = 12;
const PURPOSES = ["game", "video", "other"];

async function buildConceptBrief(args: Args) {
  const locale = localeArg(args.locale, args.collection);
  let col: CollectionWithArtifacts | undefined;
  if (args.collection != null && args.collection !== "") {
    const id = idFromInput(stringArg(args.collection, "collection", 500), "collection");
    col = id ? await getCollectionByIdServer(id) : undefined;
    if (!col) throw new ToolError(`No collection with id "${id || args.collection}". Use list_collections to find ids.`);
  }
  // A collection alone is a topic: its name, with all of its artifacts
  const query = col && !cleanText(args.topic, MAX_TOPIC_LENGTH) ? "" : stringArg(args.topic, "topic", MAX_TOPIC_LENGTH);
  // Without a word to search, every artifact would match
  if (query && !/[\p{L}\p{N}]/u.test(query)) throw new ToolError('"topic" must contain words, e.g. "trống đồng".');
  const purpose = args.purpose ?? "other";
  if (typeof purpose !== "string" || !PURPOSES.includes(purpose)) {
    throw new ToolError(`"purpose" must be one of: ${PURPOSES.join(", ")}.`);
  }
  const limit = intArg(args.limit, MAX_BRIEF_ARTIFACTS, 1, MAX_BRIEF_ARTIFACTS);
  const filters = { query, cats: cleanCats(args.categories), excludeCats: [], colors: [], excludeColors: [] };
  const [found, all, cols] = await Promise.all([
    searchArtifactsServer(filters, 1, locale, Number.MAX_SAFE_INTEGER),
    fetchArtifactsServer(),
    getCollectionSummariesServer(),
  ]);
  const inCollection = col && new Set(col.artifacts.map((a) => a.id));
  const matches = found.items.filter((x) => !inCollection || inCollection.has(x.id));
  const byId = new Map(all.map((a) => [a.id, a]));
  const artifacts = matches
    .slice(0, limit)
    .map((x) => byId.get(x.id))
    .filter((a): a is Artifact => Boolean(a));
  const topic = query || col?.name || "";
  const colIds = new Set(artifacts.flatMap((a) => a.collections || []));
  return {
    topic,
    purpose,
    total: matches.length,
    artifacts: artifacts.map((a) => ({
      id: a.id,
      name: a.name,
      short_description: a.short_description || "",
      artifact_date: a.artifact_date || "",
      location: a.location || "",
      categories: getCategoryNames(a.categories || [], locale),
      url: artifactUrl(locale, a.id),
      main_image_url: a.main_image || "",
    })),
    collections: cols.filter((c) => colIds.has(c.id)).map((c) => collectionRef(c, locale)),
    references: relatedReferences(topic, artifacts),
    facts: artifacts.flatMap(artifactFacts),
    usage_rules: USAGE_RULES,
    hint:
      artifacts.length === 0
        ? "No artifact found, so there is nothing to build on: do not invent. Try a shorter topic, other Vietnamese keywords or fewer filters."
        : `Artifacts are matched by keyword: drop those that are not about the topic. facts holds at most ${MAX_FACTS_PER_ARTIFACT} per artifact; get_artifact gives the full description.` +
          (purpose === "video" ? ` Video format: ${VIDEO_FORMAT}.` : ""),
  };
}

// ------------------------------------------------------------ definitions
const idOrUrl = (what: string) => ({
  type: "string",
  description: `${what} id, or a full link to its page on ${siteUrl()}`,
});

export const TOOLS: ToolDef[] = [
  {
    name: "open_url",
    title: "Open a page of the site",
    description:
      `Return the data behind a link of ${SITE_NAME} (${siteUrl()}) that the user pasted: an artifact page, a collection, the collection list, a search page with its filters, the map or the home page. Use this first whenever the user gives a link of this site.`,
    inputSchema: {
      type: "object",
      properties: { url: { type: "string", description: "A link of this site" } },
      required: ["url"],
    },
    run: openUrl,
  },
  {
    name: "search_artifacts",
    title: "Search artifacts",
    description: `Search the archive of Vietnamese cultural artifacts (objects, statues, ceramics, architecture, paintings, documents, costumes...). Names and descriptions are in Vietnamese.
Filters combine with AND:
- query: free text, every word must match (accent-insensitive, typo tolerant). Leave empty when filtering only by category.
- keywords: Vietnamese words or 2-word phrases WITH accents (e.g. "rồng", "trống đồng", "gốm"); an artifact matches ANY of them. Add synonyms. Use for subjects without a category.
- categories: ids from list_categories; the artifact must have ALL of them, so use 1-2. Prefer categories for eras, dynasties, religions, genres and regions.
- exclude_categories, colors, exclude_colors (preset hex from list_categories).
Returns summaries with a page url for each artifact; call get_artifact for the full description. Cite artifacts as [name](url).`,
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", maxLength: 200 },
        keywords: { type: "array", items: { type: "string", maxLength: 40 }, maxItems: 8 },
        categories: { type: "array", items: { type: "integer" }, maxItems: 4 },
        exclude_categories: { type: "array", items: { type: "integer" }, maxItems: 4 },
        colors: { type: "array", items: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" }, maxItems: 3 },
        exclude_colors: { type: "array", items: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" }, maxItems: 3 },
        page: { type: "integer", minimum: 1, default: 1 },
        limit: { type: "integer", minimum: 1, maximum: MAX_LIMIT, default: 20 },
        locale: LOCALE_PROP,
      },
    },
    run: (args) => searchArtifacts(args),
  },
  {
    name: "get_artifact",
    title: "Get an artifact",
    description:
      "Full record of one artifact: description, era, location, coordinates, categories, author, sources, images, its collections and similar artifacts. Cite it as [name](url).",
    inputSchema: {
      type: "object",
      properties: {
        id_or_url: idOrUrl("Artifact"),
        include_related: { type: "boolean", default: true, description: "Add its collections and similar artifacts" },
        locale: LOCALE_PROP,
      },
      required: ["id_or_url"],
    },
    run: getArtifact,
  },
  {
    name: "list_collections",
    title: "List collections",
    description: "Every themed collection of the archive, with its artifact count and link.",
    inputSchema: { type: "object", properties: { locale: LOCALE_PROP } },
    run: listCollections,
  },
  {
    name: "get_collection",
    title: "Get a collection",
    description: "A collection's description and its artifacts (A-Z, paged).",
    inputSchema: {
      type: "object",
      properties: {
        id_or_url: idOrUrl("Collection"),
        page: { type: "integer", minimum: 1, default: 1 },
        limit: { type: "integer", minimum: 1, maximum: MAX_LIMIT, default: 20 },
        locale: LOCALE_PROP,
      },
      required: ["id_or_url"],
    },
    run: getCollection,
  },
  {
    name: "list_categories",
    title: "List categories and colors",
    description:
      "The category ids (customs & religion, genre, era/dynasty, region) with artifact counts, and the preset colors. Call it before filtering search_artifacts by category or color.",
    inputSchema: { type: "object", properties: { locale: LOCALE_PROP } },
    run: listCategories,
  },
  {
    name: "get_map_artifacts",
    title: "Artifacts on the map",
    description: "Architecture and heritage sites that have coordinates, optionally inside a bounding box.",
    inputSchema: {
      type: "object",
      properties: {
        bbox: {
          type: "object",
          properties: {
            south: { type: "number" },
            west: { type: "number" },
            north: { type: "number" },
            east: { type: "number" },
          },
        },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        locale: LOCALE_PROP,
      },
    },
    run: getMapArtifacts,
  },
  {
    name: "get_site_stats",
    title: "Archive overview",
    description: "How many artifacts and collections the archive holds, and its largest categories.",
    inputSchema: { type: "object", properties: { locale: LOCALE_PROP } },
    run: getSiteStats,
  },
  {
    name: "list_references",
    title: "List references",
    description:
      "Old books, digital resources, museums and research communities the archive draws on (title, Vietnamese title, one-line description, link). Metadata only, not the text of the documents; when pages of a book are in the archive, its collections are given: read them with get_collection.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          maxLength: 200,
          description: "Vietnamese keywords, a title or an author. Leave empty to list books first.",
        },
        page: { type: "integer", minimum: 1, default: 1 },
        limit: { type: "integer", minimum: 1, maximum: MAX_REFERENCES, default: MAX_REFERENCES },
        locale: LOCALE_PROP,
      },
    },
    run: listReferences,
  },
  {
    name: "build_concept_brief",
    title: "Build a concept brief",
    description:
      "Sourced material for a creative work (game, short video, story) about Vietnamese culture: matching artifacts, related references, facts copied from the artifact texts with their source id, and usage rules. Call it before writing such a work, then use only its facts and follow usage_rules. Give a topic, a collection, or both (the topic is then searched inside the collection).",
    inputSchema: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          maxLength: MAX_TOPIC_LENGTH,
          description: 'Subject in Vietnamese, with accents, 2-4 words work best (e.g. "trống đồng", "tranh Hàng Trống")',
        },
        collection: idOrUrl("Collection"),
        categories: {
          type: "array",
          items: { type: "integer" },
          maxItems: 4,
          description: "Ids from list_categories (era, region, genre...); an artifact must have all of them",
        },
        purpose: { type: "string", enum: PURPOSES, default: "other" },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MAX_BRIEF_ARTIFACTS,
          default: MAX_BRIEF_ARTIFACTS,
          description: "Number of artifacts",
        },
        locale: LOCALE_PROP,
      },
    },
    run: buildConceptBrief,
  },
];

export const SERVER_INSTRUCTIONS = `${SITE_NAME} (${siteUrl()}) is an online archive of Vietnamese cultural heritage: artifacts, antiques, statues, ceramics, architecture, paintings, documents and costumes across Vietnamese history, grouped into themed collections.
- When the user pastes a link of this site, call open_url with it.
- To find artifacts, call search_artifacts; call list_categories first when filtering by era, dynasty, religion, genre, region or color.
- Before creating a game, a video or a story from the archive, call build_concept_brief and write only from the facts it returns.
- Artifact names and descriptions are Vietnamese: search with Vietnamese words (with accents), then answer in the user's language.
- All data is read-only and public. Always cite artifacts with their page link, as [name](url), and name the source: ${SITE_NAME}.`;
