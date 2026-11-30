import type { Artifact } from "@/contexts/artifact";

/**
 * Server-only: multilingual search keywords per artifact (artifacts.keywords_i18n,
 * all languages joined). Kept outside the Artifact object on purpose, so they
 * are never serialized to the browser, the API or the exports. Filled by
 * fetchArtifactsServer, read by the search index (lib/search.ts).
 */
export const artifactKeywords = new WeakMap<Artifact, string>();
