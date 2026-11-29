/** Shared (client + server) types for the admin page. Raw DB shapes. */

export const ARTIFACT_STATUSES = ["ACTIVE", "PENDING", "HIDDEN"] as const;
export type ArtifactStatus = (typeof ARTIFACT_STATUSES)[number];

export interface AdminArtifact {
  id: number | null; // null = not created yet
  created_at?: string;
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
}

export interface AdminCollection {
  id: number | null;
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
