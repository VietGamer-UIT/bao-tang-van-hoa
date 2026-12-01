"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { CATEGORY_GROUPS } from "@/lib/consts/categories";
import {
  ARTIFACT_STATUSES,
  artifactSeverity,
  fieldSeverity,
  hasKeywords,
  keywordsHash,
  KEYWORD_LOCALES,
  type AdminArtifact,
  type KeywordMap,
  type AdminCollection,
  type ArtifactStatus,
} from "@/lib/adminTypes";

import { confirmOverwrite, isConflict, useAdminFetch } from "../_components/AdminGate";
import { useEditor } from "../_components/useEditor";
import BatchTools from "../_components/BatchTools";
import {
  canGeocode,
  generateColors,
  generateGps,
  canTokenize,
  tokenizeMissing,
  generateKeywords,
  onTranslatorStatus,
} from "../_components/tools";
import {
  AdminTable,
  EditDialog,
  Field,
  normalize,
  Pager,
  Thumb,
  Toolbar,
  usePaging,
  type Column,
} from "../_components/ui";

// Form state: arrays / coordinates edited as plain text
type Form = {
  id: number | null;
  created_at?: string;
  updated_at?: string | null; // version loaded, sent back for the conflict check
  name: string;
  short_description: string;
  description: string;
  main_image_url: string;
  supporting_image_urls: string; // one per line
  author: string;
  contributor: string;
  artifact_date: string;
  location: string;
  coordinates: string; // "lat, lng"
  colors: string; // space separated
  status: ArtifactStatus;
  category_ids: number[];
  collection_ids: number[];
  keywords: KeywordMap;
  keywords_hash: string | null;
};

const EMPTY: Form = {
  id: null,
  name: "",
  short_description: "",
  description: "",
  main_image_url: "",
  supporting_image_urls: "",
  author: "",
  contributor: "",
  artifact_date: "",
  location: "",
  coordinates: "",
  colors: "",
  status: "PENDING",
  category_ids: [],
  collection_ids: [],
  keywords: {},
  keywords_hash: null,
};

function toForm(a: AdminArtifact): Form {
  return {
    id: a.id,
    created_at: a.created_at,
    updated_at: a.updated_at ?? null,
    name: a.name || "",
    short_description: a.short_description || "",
    description: a.description || "",
    main_image_url: a.main_image_url || "",
    supporting_image_urls: (a.supporting_image_urls || []).join("\n"),
    author: a.author || "",
    contributor: a.contributor || "",
    artifact_date: a.artifact_date || "",
    location: a.location || "",
    coordinates: (a.coordinates || []).join(", "),
    colors: (a.colors || []).join(" "),
    status: a.status,
    category_ids: [...a.category_ids].sort((x, y) => x - y),
    collection_ids: [...a.collection_ids].sort((x, y) => x - y),
    keywords: { ...a.keywords_i18n },
    keywords_hash: a.keywords_hash,
  };
}

const str = (s: string) => s.trim() || null;
const list = (s: string, sep: RegExp) => {
  const items = s.split(sep).map((x) => x.trim()).filter(Boolean);
  return items.length ? items : null;
};

/** Throws a readable message when the form can't be saved. */
function fromForm(f: Form): AdminArtifact {
  let coordinates: number[] | null = null;
  if (f.coordinates.trim()) {
    coordinates = f.coordinates.split(/[,;\s]+/).filter(Boolean).map(Number);
    if (coordinates.length !== 2 || coordinates.some((n) => !Number.isFinite(n))) {
      throw new Error('Coordinates must be "lat, lng", e.g. 10.7629, 106.738');
    }
  }
  return {
    id: f.id,
    created_at: f.created_at,
    updated_at: f.updated_at ?? null,
    name: str(f.name),
    short_description: str(f.short_description),
    description: str(f.description),
    main_image_url: str(f.main_image_url),
    supporting_image_urls: list(f.supporting_image_urls, /\n/),
    author: str(f.author),
    contributor: str(f.contributor),
    artifact_date: str(f.artifact_date),
    location: str(f.location),
    coordinates,
    colors: list(f.colors, /\s+/),
    status: f.status,
    category_ids: f.category_ids,
    collection_ids: f.collection_ids,
    keywords_i18n: Object.fromEntries(
      Object.entries(f.keywords || {})
        .map(([k, v]) => [k, (v || "").trim()])
        .filter(([, v]) => v),
    ),
    keywords_hash: f.keywords_hash ?? null,
  };
}

/** What the coordinates were geocoded from: the location of an architecture artifact. */
const geoSource = (f: Form) => (canGeocode(f.category_ids, f.location) ? f.location.trim() : null);

/**
 * Data derived from other fields goes stale when its source is edited:
 *   - colors come from the main image: changing the image clears them,
 *   - coordinates of an architecture artifact come from its location:
 *     changing the location or removing the architecture category clears them.
 * Values regenerated after the edit are kept, and putting the source back
 * restores the original values.
 */
function invalidateDerived(original: Form, draft: Form, patch: Partial<Form>) {
  const next = { ...draft, ...patch };
  const out: Partial<Form> = { ...patch };
  const cleared: string[] = [];

  if ("main_image_url" in patch) {
    const changed = next.main_image_url.trim() !== original.main_image_url.trim();
    if (changed && original.colors && draft.colors === original.colors) {
      out.colors = "";
      cleared.push("colors");
    } else if (!changed && !draft.colors) out.colors = original.colors;
  }

  const origGeo = geoSource(original);
  if (origGeo !== null && ("location" in patch || "category_ids" in patch)) {
    const changed = geoSource(next) !== origGeo;
    if (changed && original.coordinates && draft.coordinates === original.coordinates) {
      out.coordinates = "";
      cleared.push("coordinates");
    } else if (!changed && !draft.coordinates) out.coordinates = original.coordinates;
  }

  return { patch: out, cleared };
}

const STATUS_BADGE: Record<ArtifactStatus, string> = {
  ACTIVE: "bg-green-100 text-green-800",
  PENDING: "bg-amber-100 text-amber-800",
  HIDDEN: "bg-slate-200 text-slate-700",
};

export default function ArtifactsAdminPage() {
  const fetchJson = useAdminFetch();
  const [items, setItems] = useState<AdminArtifact[]>([]);
  const [collections, setCollections] = useState<AdminCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const editor = useEditor<Form>("artifact");
  // Dialog tools: they only fill the form, Submit saves
  const [tool, setTool] = useState<"colors" | "gps" | "tokenize" | null>(null);
  const [gpsPlace, setGpsPlace] = useState("");
  const editingKey = editor.editing?.key;
  useEffect(() => setGpsPlace(""), [editingKey]);

  async function runTool(id: "colors" | "gps" | "tokenize", fn: () => Promise<void>) {
    setTool(id);
    try {
      await fn();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setTool(null);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, c] = await Promise.all([
        fetchJson<{ items: AdminArtifact[] }>("/api/admin/artifacts"),
        fetchJson<{ items: AdminCollection[] }>("/api/admin/collections"),
      ]);
      setItems(a.items);
      setCollections(c.items);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [fetchJson]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return items.filter((a) => {
      if (status && a.status !== status) return false;
      if (severity && (artifactSeverity(a) || "none") !== severity) return false;
      if (!q) return true;
      return String(a.id) === q || normalize(a.name).includes(q);
    });
  }, [items, query, severity, status]);
  const { rows: pageRows, reset: resetPage, ...pager } = usePaging(filtered);

  const columns: Column<AdminArtifact>[] = [
    { header: "ID", className: "w-14 tabular-nums text-slate-500", cell: (a) => a.id },
    { header: "Image", className: "w-12", cell: (a) => <Thumb url={a.main_image_url} /> },
    {
      header: "Name",
      cell: (a) => a.name || <span className="italic text-red-600">(no name)</span>,
    },
    {
      header: "Status",
      className: "w-20",
      cell: (a) => (
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${STATUS_BADGE[a.status]}`}>
          {a.status}
        </span>
      ),
    },
  ];

  /** Reloads one artifact from the database into the table. */
  const refreshRow = useCallback(
    async (id: number) => {
      try {
        const { items: rows } = await fetchJson<{ items: AdminArtifact[] }>(`/api/admin/artifacts?id=${id}`);
        if (rows[0]) setItems((prev) => prev.map((a) => (a.id === id ? rows[0] : a)));
      } catch {
        // the table just stays as it was
      }
    },
    [fetchJson],
  );

  async function submit(force = false) {
    if (!editor.draft) return;
    let payload: AdminArtifact;
    try {
      payload = fromForm(editor.draft);
    } catch (err) {
      toast.error((err as Error).message);
      return;
    }
    setBusy(true);
    try {
      const { id, updated_at } = await fetchJson<{ id: number; updated_at: string | null }>(
        "/api/admin/artifacts",
        { method: "POST", body: JSON.stringify({ ...payload, force }) },
      );
      const saved = { ...payload, id, updated_at };
      setItems((prev) =>
        payload.id === null ? [saved, ...prev] : prev.map((a) => (a.id === id ? saved : a)),
      );
      editor.finish();
      toast.success(payload.id === null ? `Created artifact #${id}` : `Saved artifact #${id}`);
    } catch (err) {
      if (isConflict(err) && payload.id !== null) {
        // Someone else saved this artifact since it was opened
        refreshRow(payload.id);
        setBusy(false);
        if (confirmOverwrite(`Artifact #${payload.id}`)) await submit(true);
        return;
      }
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const d = editor.draft;
  const original = editor.editing?.original;
  const set = (patch: Partial<Form>) => {
    if (d && original) {
      const { patch: full, cleared } = invalidateDerived(original, d, patch);
      if (cleared.length) toast.info(`Cleared ${cleared.join(" and ")}: regenerate if needed`);
      editor.update(full);
    } else editor.update(patch);
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row">
      <div className="min-w-0 flex-1">
      <Toolbar
        query={query}
        onQuery={(v) => {
          setQuery(v);
          resetPage();
        }}
        severity={severity}
        onSeverity={(v) => {
          setSeverity(v);
          resetPage();
        }}
        count={filtered.length}
        total={items.length}
        onCreate={() => editor.open("new", EMPTY)}
      >
        <select
          className="rounded border border-slate-300 bg-white px-1.5 py-1"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            resetPage();
          }}
        >
          <option value="">Any status</option>
          {ARTIFACT_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Toolbar>

      <Pager {...pager} />
      <AdminTable
        key={`${pager.page}-${pager.size}`}
        rows={pageRows}
        columns={columns}
        rowKey={(a) => a.id ?? "new"}
        severity={artifactSeverity}
        onRowClick={(a) => editor.open(String(a.id), toForm(a))}
        loading={loading}
      />
      <Pager {...pager} />
      </div>

      <aside className="shrink-0 lg:w-72">
        <BatchTools
          items={items}
          onSaved={(id, patch) => setItems((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))}
        />
      </aside>

      {d && (
        <EditDialog
          title={d.id === null ? "New artifact" : `Artifact #${d.id}`}
          dirty={editor.dirty}
          busy={busy}
          onClose={editor.close}
          onSubmit={() => submit()}
          sidebar={
            <RelationSidebar
              categoryIds={d.category_ids}
              collectionIds={d.collection_ids}
              collections={collections}
              onCategories={(category_ids) => set({ category_ids })}
              onCollections={(collection_ids) => set({ collection_ids })}
            />
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" severity={fieldSeverity("name", d.name)} wide>
              {(c) => <input className={c} value={d.name} onChange={(e) => set({ name: e.target.value })} />}
            </Field>

            <Field label="Status">
              {(c) => (
                <select
                  className={c}
                  value={d.status}
                  onChange={(e) => set({ status: e.target.value as ArtifactStatus })}
                >
                  {ARTIFACT_STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              )}
            </Field>
            <div className="text-[11px] text-slate-500 sm:self-end">
              {d.created_at ? `Created ${new Date(d.created_at).toLocaleString("en-GB")}` : "Not created yet"}
            </div>

            <Field label="Main image URL" severity={fieldSeverity("main_image_url", d.main_image_url)} wide>
              {(c) => (
                <div className="flex items-start gap-2">
                  <input
                    className={c}
                    value={d.main_image_url}
                    onChange={(e) => set({ main_image_url: e.target.value })}
                  />
                  <Thumb url={d.main_image_url} size={56} />
                </div>
              )}
            </Field>

            <Field label="Short description" severity={fieldSeverity("short_description", d.short_description)} wide>
              {(c) => (
                <textarea
                  rows={2}
                  className={c}
                  value={d.short_description}
                  onChange={(e) => set({ short_description: e.target.value })}
                />
              )}
            </Field>

            <Field label="Description" severity={fieldSeverity("description", d.description)} wide>
              {(c) => (
                <textarea
                  rows={7}
                  className={c}
                  value={d.description}
                  onChange={(e) => set({ description: e.target.value })}
                />
              )}
            </Field>

            <Field
              label="Supporting images / sources"
              hint="one URL per line"
              severity={fieldSeverity("supporting_image_urls", d.supporting_image_urls)}
              wide
            >
              {(c) => (
                <textarea
                  rows={3}
                  className={`${c} font-mono`}
                  value={d.supporting_image_urls}
                  onChange={(e) => set({ supporting_image_urls: e.target.value })}
                />
              )}
            </Field>

            {(
              [
                ["author", "Author"],
                ["contributor", "Contributor"],
                ["artifact_date", "Artifact date"],
                ["location", "Location"],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label} severity={fieldSeverity(key, d[key])}>
                {(c) => <input className={c} value={d[key]} onChange={(e) => set({ [key]: e.target.value })} />}
              </Field>
            ))}

            <Field label="Coordinates" hint="lat, lng" severity={fieldSeverity("coordinates", d.coordinates)}>
              {(c) => (
                <>
                  <div className="flex items-center gap-1">
                    <input
                      className={c}
                      placeholder="10.7629, 106.738"
                      value={d.coordinates}
                      onChange={(e) => set({ coordinates: e.target.value })}
                    />
                    <ToolButton
                      label="Generate GPS"
                      busy={tool === "gps"}
                      disabled={!!tool || !canGeocode(d.category_ids, d.location)}
                      title={
                        canGeocode(d.category_ids, d.location)
                          ? "Look up coordinates from name + location (OpenStreetMap)"
                          : "Only for Architecture artifacts with a location"
                      }
                      onClick={() =>
                        runTool("gps", async () => {
                          const r = await generateGps(fetchJson, d.name, d.location);
                          if (!r) throw new Error("No place found in Vietnam for this name / location");
                          set({ coordinates: r.coordinates.join(", ") });
                          setGpsPlace(r.place);
                        })
                      }
                    />
                  </div>
                  {gpsPlace && <div className="mt-0.5 text-[11px] text-slate-500">Matched: {gpsPlace}</div>}
                </>
              )}
            </Field>

            <Field label="Colors" hint="space separated, e.g. #B91C1C #FACC15" severity={fieldSeverity("colors", d.colors)}>
              {(c) => (
                <div className="flex items-center gap-1">
                  <input className={c} value={d.colors} onChange={(e) => set({ colors: e.target.value })} />
                  {(list(d.colors, /\s+/) || []).map((col, i) => (
                    <span key={i} className="h-5 w-5 shrink-0 rounded border border-slate-300" style={{ background: col }} />
                  ))}
                  <ToolButton
                    label="Generate colors"
                    busy={tool === "colors"}
                    disabled={!!tool || !d.main_image_url.trim()}
                    title="5 dominant colours of the main image"
                    onClick={() =>
                      runTool("colors", async () => {
                        set({ colors: (await generateColors(fetchJson, d.main_image_url)).join(" ") });
                      })
                    }
                  />
                </div>
              )}
            </Field>

            <KeywordsSection
              keywords={d.keywords || {}}
              stale={hasKeywords(d.keywords) && d.keywords_hash !== keywordsHash(d.name, d.short_description)}
              busy={tool === "tokenize"}
              missing={tokenizeMissing(d)}
              disabled={!!tool || !canTokenize(d)}
              onChange={(keywords) => set({ keywords })}
              onTokenize={() =>
                runTool("tokenize", async () => {
                  const k = await generateKeywords(d.name, d.short_description);
                  set({ keywords: k.keywords_i18n, keywords_hash: k.keywords_hash });
                })
              }
            />
          </div>
        </EditDialog>
      )}
    </div>
  );
}

// ------------------------------------------------------------ sidebar
function RelationSidebar({
  categoryIds,
  collectionIds,
  collections,
  onCategories,
  onCollections,
}: {
  categoryIds: number[];
  collectionIds: number[];
  collections: AdminCollection[];
  onCategories: (ids: number[]) => void;
  onCollections: (ids: number[]) => void;
}) {
  const [q, setQ] = useState("");
  const toggle = (ids: number[], id: number) =>
    (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]).sort((x, y) => x - y);

  const shownCollections = useMemo(() => {
    const nq = normalize(q.trim());
    return collections
      .filter((c) => c.id !== null && (!nq || normalize(c.name).includes(nq) || String(c.id) === nq))
      .sort((a, b) => Number(collectionIds.includes(b.id!)) - Number(collectionIds.includes(a.id!)));
  }, [collections, collectionIds, q]);

  return (
    <div className="space-y-4 text-xs">
      <section>
        <h3 className={`mb-1.5 font-semibold ${categoryIds.length === 0 ? "text-red-600" : ""}`}>
          Categories ({categoryIds.length})
        </h3>
        {CATEGORY_GROUPS.map((g) => (
          <div key={g.id} className="mb-2">
            <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">{g.title.en}</div>
            <div className="flex flex-wrap gap-1">
              {g.options.map((cat) => {
                const on = categoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    title={cat.name.vi}
                    onClick={() => onCategories(toggle(categoryIds, cat.id))}
                    className={`rounded-full border px-2 py-0.5 ${
                      on ? "border-slate-800 bg-slate-800 text-white" : "border-slate-300 bg-white hover:bg-slate-100"
                    }`}
                  >
                    {cat.name.en}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <section>
        <h3 className="mb-1.5 font-semibold">Collections ({collectionIds.length})</h3>
        <input
          className="mb-1.5 w-full rounded border border-slate-300 bg-white px-2 py-1 outline-none"
          placeholder="Filter collections…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="space-y-0.5">
          {shownCollections.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-start gap-1.5 rounded px-1 py-0.5 hover:bg-slate-100">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={collectionIds.includes(c.id!)}
                onChange={() => onCollections(toggle(collectionIds, c.id!))}
              />
              <span>
                <span className="text-slate-400">#{c.id}</span> {c.name || "(no name)"}
              </span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}

// ------------------------------------------------------- dialog tools
function ToolButton({
  label,
  busy,
  disabled,
  title,
  onClick,
}: {
  label: string;
  busy: boolean;
  disabled: boolean;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={(e) => {
        e.preventDefault(); // it sits inside a <label>
        onClick();
      }}
      className="shrink-0 whitespace-nowrap rounded border border-slate-300 bg-white px-2 py-1 text-[11px] hover:bg-slate-100 disabled:opacity-40"
    >
      {busy ? "Working…" : label}
    </button>
  );
}

const KEYWORD_LABELS: Record<(typeof KEYWORD_LOCALES)[number], string> = {
  en: "English",
  fr: "Français",
  zh: "中文",
  ja: "日本語",
  ko: "한국어",
};

function KeywordsSection({
  keywords,
  stale,
  busy,
  missing,
  disabled,
  onChange,
  onTokenize,
}: {
  keywords: KeywordMap;
  stale: boolean;
  busy: boolean;
  /** Fields the artifact still needs before it can be tokenized */
  missing: string[];
  disabled: boolean;
  onChange: (k: KeywordMap) => void;
  onTokenize: () => void;
}) {
  const [status, setStatus] = useState("");
  useEffect(() => onTranslatorStatus(setStatus), []);

  return (
    <div className="rounded border border-slate-200 p-2 sm:col-span-2">
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium text-slate-600">Search keywords</span>
        <span className="text-[11px] text-slate-400">(translations of name + short description, for cross-language search)</span>
        {stale && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
            stale: name / short description changed
          </span>
        )}
        <span className="ml-auto flex items-center gap-2">
          {busy && status && <span className="text-[11px] text-slate-500">{status}</span>}
          <ToolButton
            label="Tokenize"
            busy={busy}
            disabled={disabled}
            title={
              missing.length > 0
                ? `Missing: ${missing.join(", ")}`
                : "Translate name + short description into en / fr / zh / ja / ko (runs in this browser)"
            }
            onClick={onTokenize}
          />
        </span>
      </div>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {KEYWORD_LOCALES.map((l) => (
          <label key={l} className="flex items-center gap-1.5">
            <span className="w-14 shrink-0 text-[11px] text-slate-500">{KEYWORD_LABELS[l]}</span>
            <input
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-slate-600"
              value={keywords[l] || ""}
              onChange={(e) => onChange({ ...keywords, [l]: e.target.value })}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
