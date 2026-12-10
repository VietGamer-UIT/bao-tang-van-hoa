/**
 * Packaging for the MCP tools list_references and build_concept_brief: which
 * references go with a topic, and how artifact texts become citable facts.
 * Plain text handling, no LLM: every fact is copied verbatim from one artifact.
 */

import type { Artifact } from "@/contexts/artifact";
import { museums, refBooks, refFanpages, refGroups, refRes, type Ref } from "@/lib/references";
import { STOPWORDS, foldAccents, tokenize } from "@/lib/search";

// ------------------------------------------------------------- references
export type TypedRef = Ref & { type: "book" | "resource" | "museum" | "group" | "fanpage" };

/** Books first: a list cut at its limit keeps the strongest sources. */
export const REFERENCES: TypedRef[] = [
  ...refBooks.map((r) => ({ type: "book" as const, ...r })),
  ...refRes.map((r) => ({ type: "resource" as const, ...r })),
  ...museums.map((r) => ({ type: "museum" as const, ...r })),
  ...refGroups.map((r) => ({ type: "group" as const, ...r })),
  ...refFanpages.map((r) => ({ type: "fanpage" as const, ...r })),
];

/**
 * References sharing a two-word phrase with the text, best first (Vietnamese
 * words are mostly two syllables, so single ones match too much). A one-word
 * text is matched as that word. As in lib/search.ts, accents count only if the
 * text has some, and only then are function words skipped ("trong" = "trống").
 */
export function matchReferences(text: string): TypedRef[] {
  const typed = tokenize(text);
  const accented = typed.some((w) => foldAccents(w) !== w);
  const words = accented ? typed.filter((w) => !STOPWORDS.has(w)) : typed;
  const phrases = words.length > 1 ? words.slice(1).map((w, i) => `${words[i]} ${w}`) : words;
  return REFERENCES.map((ref) => {
    const joined = ` ${tokenize([ref.name, ref.sptName, ref.desc].join(" ")).join(" ")} `;
    const haystack = accented ? joined : foldAccents(joined);
    return { ref, score: phrases.filter((p) => haystack.includes(` ${p} `)).length };
  })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ ref }) => ref);
}

/** Whether a text (an artifact's source line, a collection name) names the reference. */
export function namesReference(text: string, ref: Ref): boolean {
  // "Ngàn năm áo mũ (Trần Quang Đức, 2013)" is cited as "Ngàn năm áo mũ"
  const titles = [ref.name.split(" (")[0], ref.sptName].filter((t): t is string => Boolean(t));
  const haystack = text.normalize("NFC").toLowerCase();
  return titles.some((t) => haystack.includes(t.normalize("NFC").toLowerCase()));
}

const MAX_BRIEF_REFERENCES = 10;

/** References the artifacts themselves name as their source, then topic matches. */
export function relatedReferences(topic: string, artifacts: Artifact[]): TypedRef[] {
  const texts = artifacts.map((a) => [a.short_description, a.description, a.author].join("\n")).join("\n");
  const cited = REFERENCES.filter((ref) => namesReference(texts, ref));
  // "Việt Nam" says nothing here: the whole archive is about it
  const byTopic = matchReferences(topic.replace(/vi[eệ]t\s+nam/gi, " "));
  return [...new Set([...cited, ...byTopic])].slice(0, MAX_BRIEF_REFERENCES);
}

// ------------------------------------------------------------------ facts
export const MAX_FACTS_PER_ARTIFACT = 8;
const MIN_SENTENCE_LENGTH = 20;
const MIN_FRAGMENT_LENGTH = 40;
const MAX_FACT_LENGTH = 600;

const sentences = new Intl.Segmenter("vi", { granularity: "sentence" });
// "...:" announces what follows; "II." or "TP." is a numeral or an abbreviation
const UNFINISHED = /(:|(^|\s)\p{Lu}{1,3}\.)$/u;

export type Fact = { text: string; source_artifact_id: string };

/** The short description, then the description sentence by sentence. */
export function artifactFacts(a: Artifact): Fact[] {
  const texts: string[] = [];
  let current = "";
  for (const { segment } of sentences.segment(a.description)) {
    current += segment;
    const text = current.trim();
    // Verses, list items and numbering mean nothing alone: keep them together
    const min = /[.!?]$/.test(text) ? MIN_SENTENCE_LENGTH : MIN_FRAGMENT_LENGTH;
    if (text.length < min || UNFINISHED.test(text)) continue;
    texts.push(text);
    current = "";
  }
  if (current.trim()) texts.push(current.trim());
  return [a.short_description.trim(), ...texts]
    .filter(Boolean)
    .slice(0, MAX_FACTS_PER_ARTIFACT)
    .map((t) => ({
      text: t.length > MAX_FACT_LENGTH ? `${t.slice(0, MAX_FACT_LENGTH).trimEnd()}…` : t,
      source_artifact_id: a.id,
    }));
}

// ------------------------------------------------------------------ rules
export const USAGE_RULES = [
  "Use only the historical details given in facts. If a detail is missing, leave it out or look it up with get_artifact; never invent it.",
  "Label fictional characters and events clearly as fictional.",
  "Never attribute invented words or actions to real historical figures.",
  "When publishing, link the artifact pages of Hàm Anh Các that were used, as [name](url).",
  "Check every historical detail again against its source before publishing.",
];

export const VIDEO_FORMAT =
  "hook → a strange but true rule or custom → a character caught by that rule → escalation → action → twist → ending + \"Chuyện thật\" (the true story), citing the artifacts";
