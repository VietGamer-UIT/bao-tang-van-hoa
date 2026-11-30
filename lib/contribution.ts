// Public "contribute an artifact" form (/[locale]/supporting).
// Shared by the browser form and POST /api/contribute so both validate the
// same way. Error values are dictionary keys (lib/messages/*.json).

export const CONTRIBUTE_COOLDOWN_MS = 5 * 60 * 1000;
export const CONTRIBUTE_STORAGE_KEY = "contribute_last_submit_at";

export const LIMITS = {
  name: 200,
  url: 2000,
  description: 5000,
  references: 20,
  contributorName: 120,
  contact: 200,
} as const;

export type ContributionInput = {
  name: string;
  imageUrl: string;
  description: string;
  references: string[];
  contributorName: string;
  contact: string;
};

export type ContributionErrors = Partial<
  Record<"name" | "imageUrl" | "description" | "references" | "contributorName" | "contact", string>
>;

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function isDriveUrl(value: string): boolean {
  return /^https?:\/\/(drive|docs)\.google\.com\//i.test(value.trim());
}

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Trim every field and drop empty reference rows. */
export function normalizeContribution(raw: Partial<Record<keyof ContributionInput, unknown>>): ContributionInput {
  return {
    name: clean(raw.name),
    imageUrl: clean(raw.imageUrl),
    description: clean(raw.description),
    references: (Array.isArray(raw.references) ? raw.references : [])
      .map(clean)
      .filter(Boolean),
    contributorName: clean(raw.contributorName),
    contact: clean(raw.contact),
  };
}

/** Returns dictionary keys of the errors, empty object when valid. */
export function validateContribution(c: ContributionInput): ContributionErrors {
  const e: ContributionErrors = {};

  if (!c.name) e.name = "contribute_err_required";
  else if (c.name.length > LIMITS.name) e.name = "contribute_err_too_long";

  if (!c.imageUrl) e.imageUrl = "contribute_err_required";
  else if (!isHttpUrl(c.imageUrl) || c.imageUrl.length > LIMITS.url) e.imageUrl = "contribute_err_url";

  if (!c.description) e.description = "contribute_err_required";
  else if (c.description.length > LIMITS.description) e.description = "contribute_err_too_long";

  if (c.references.length === 0) e.references = "contribute_err_references_required";
  else if (c.references.length > LIMITS.references) e.references = "contribute_err_too_many";
  else if (c.references.some((r) => !isHttpUrl(r) || r.length > LIMITS.url)) e.references = "contribute_err_url";

  if (c.contributorName.length > LIMITS.contributorName) e.contributorName = "contribute_err_too_long";
  if (c.contact.length > LIMITS.contact) e.contact = "contribute_err_too_long";

  return e;
}

/**
 * Value of the `contributor` column: "{name} ({contact})".
 * Name blank = anonymous, contact blank = not public.
 */
export function formatContributor(name: string, contact: string): string | null {
  if (name && contact) return `${name} (${contact})`;
  if (name) return name;
  if (contact) return `(${contact})`;
  return null;
}
