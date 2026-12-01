"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";

import { hasKeywords, type AdminArtifact } from "@/lib/adminTypes";

import { isConflict, useAdminFetch } from "./AdminGate";
import { Thumb } from "./ui";
import {
  canGeocode,
  generateColors,
  generateGps,
  canTokenize,
  generateKeywords,
  keywordsStale,
  onTranslatorStatus,
} from "./tools";

/**
 * Sidebar of the artifacts page: fills the missing data of every artifact
 * that lacks it. Each result is saved right away (no Submit), one artifact at
 * a time, so stopping keeps what is done and a new run skips it.
 */
type ToolId = "colors" | "gps" | "tokenize";
type Patch = Partial<
  Pick<AdminArtifact, "colors" | "coordinates" | "keywords_i18n" | "keywords_hash" | "updated_at">
>;

const isEmpty = (v: unknown[] | null | undefined) => !v || v.length === 0;

const TOOLS: Record<
  ToolId,
  {
    title: string;
    scope: string;
    needs: (a: AdminArtifact) => boolean;
  }
> = {
  colors: {
    title: "Generate colors",
    scope: "Has an image, no colors",
    needs: (a) => !!a.main_image_url?.trim() && isEmpty(a.colors),
  },
  gps: {
    title: "Generate GPS",
    scope: "Architecture + has a location, no coordinates",
    needs: (a) => canGeocode(a.category_ids, a.location) && isEmpty(a.coordinates),
  },
  tokenize: {
    title: "Tokenize",
    scope: "Has image, name, category, description + short description; no keywords, or name / short description changed",
    needs: (a) => canTokenize(a) && (!hasKeywords(a.keywords_i18n) || keywordsStale(a)),
  },
};

export default function BatchTools({
  items,
  onSaved,
}: {
  items: AdminArtifact[];
  onSaved: (id: number, patch: Patch) => void;
}) {
  const fetchJson = useAdminFetch();
  const [running, setRunning] = useState<ToolId | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0, ok: 0 });
  const [current, setCurrent] = useState<AdminArtifact | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [modelStatus, setModelStatus] = useState("");
  const stop = useRef(false);
  const logBox = useRef<HTMLDivElement>(null);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        (Object.keys(TOOLS) as ToolId[]).map((t) => [t, items.filter(TOOLS[t].needs).length]),
      ) as Record<ToolId, number>,
    [items],
  );

  useEffect(() => onTranslatorStatus(setModelStatus), []);
  useEffect(() => {
    logBox.current?.scrollTo(0, logBox.current.scrollHeight);
  }, [log]);

  // Leaving the page would cut the batch short
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  async function compute(tool: ToolId, a: AdminArtifact): Promise<{ patch: Patch; note: string } | null> {
    if (tool === "colors") {
      const colors = await generateColors(fetchJson, a.main_image_url || "");
      return { patch: { colors }, note: colors.join(" ") };
    }
    if (tool === "gps") {
      const r = await generateGps(fetchJson, a.name, a.location);
      return r ? { patch: { coordinates: r.coordinates }, note: `${r.coordinates.join(", ")} ← ${r.place}` } : null;
    }
    const k = await generateKeywords(a.name, a.short_description);
    return { patch: k, note: k.keywords_i18n.en || "" };
  }

  async function run(tool: ToolId) {
    const list = items.filter(TOOLS[tool].needs);
    if (list.length === 0) return;
    stop.current = false;
    setRunning(tool);
    setLog([`▶ ${TOOLS[tool].title}: ${list.length} artifacts`]);
    setProgress({ done: 0, total: list.length, ok: 0 });
    const add = (line: string) => setLog((l) => [...l.slice(-300), line]);

    let ok = 0;
    for (let i = 0; i < list.length; i++) {
      if (stop.current) {
        add("■ Stopped");
        break;
      }
      const a = list[i];
      setCurrent(a);
      try {
        const result = await compute(tool, a);
        if (!result) {
          add(`#${a.id} ${a.name}: no result`);
        } else {
          // updated_at = the version this list loaded: skipped if someone changed the row since
          const { updated_at } = await fetchJson<{ updated_at: string }>("/api/admin/artifacts/fields", {
            method: "PATCH",
            body: JSON.stringify({ id: a.id, updated_at: a.updated_at, ...result.patch }),
          });
          onSaved(a.id!, { ...result.patch, updated_at });
          ok++;
          add(`#${a.id} ${a.name}: ${result.note}`);
        }
      } catch (err) {
        add(`#${a.id} ${a.name}: ${isConflict(err) ? "skipped, " : "✗ "}${(err as Error).message}`);
      }
      setProgress({ done: i + 1, total: list.length, ok });
    }

    if (ok > 0) {
      try {
        await fetchJson("/api/admin/revalidate", { method: "POST" });
      } catch (err) {
        toast.error(`Saved, but refreshing the public cache failed: ${(err as Error).message}`);
      }
    }
    add(`✔ Done: ${ok} saved`);
    toast.success(`${TOOLS[tool].title}: ${ok} saved`);
    setCurrent(null);
    setRunning(null);
  }

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="space-y-2 text-xs">
      <h3 className="font-semibold">Batch tools</h3>
      <p className="text-[11px] text-slate-500">Fills artifacts that lack the data. Results are saved immediately.</p>

      {(Object.keys(TOOLS) as ToolId[]).map((t) => (
        <div key={t} className="rounded border border-slate-200 bg-white p-2">
          <div className="flex items-center gap-2">
            <span className="font-medium">{TOOLS[t].title}</span>
            <span className="ml-auto tabular-nums text-slate-500">{counts[t]} to do</span>
          </div>
          <div className="mb-1.5 text-[11px] text-slate-400">{TOOLS[t].scope}</div>
          {running === t ? (
            <button
              onClick={() => (stop.current = true)}
              className="w-full rounded bg-red-600 py-1 font-medium text-white"
            >
              Stop
            </button>
          ) : (
            <button
              onClick={() => run(t)}
              disabled={!!running || counts[t] === 0}
              className="w-full rounded bg-slate-800 py-1 font-medium text-white disabled:opacity-40"
            >
              Run
            </button>
          )}
          {t === "tokenize" && modelStatus && <div className="mt-1 text-[11px] text-slate-500">{modelStatus}</div>}
        </div>
      ))}

      {(running || log.length > 0) && (
        <div className="space-y-1.5 rounded border border-slate-200 bg-white p-2">
          <div className="h-2 overflow-hidden rounded bg-slate-200">
            <div className="h-full bg-slate-800 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="text-slate-600">
            {progress.done} / {progress.total} · {progress.ok} saved
          </div>
          {current && (
            <div className="flex items-center gap-2">
              <Thumb url={current.main_image_url} size={36} />
              <span className="line-clamp-2">
                #{current.id} {current.name}
              </span>
            </div>
          )}
          <div
            ref={logBox}
            className="max-h-56 overflow-y-auto rounded bg-slate-900 p-1.5 font-mono text-[10px] leading-snug text-slate-200"
          >
            {log.map((l, i) => (
              <div key={i} className="break-words">
                {l}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
