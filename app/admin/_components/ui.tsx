"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Severity } from "@/lib/adminTypes";
import { getImgUrl, getSourceImgUrl } from "@/lib/imgProcessor";
import SkeletonImage from "@/components/SkeletonImage";

/**
 * Small square image with the site's shimmering skeleton while loading.
 * Clicking it opens the image in a popup (without triggering the row click).
 */
export function Thumb({ url, size = 32 }: { url: string | null; size?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div
        style={{ width: size, height: size }}
        className={`shrink-0 overflow-hidden rounded bg-slate-200 ${url ? "cursor-zoom-in hover:ring-2 hover:ring-slate-500" : ""}`}
        onClick={(e) => {
          if (!url) return;
          e.preventDefault(); // e.g. inside a <label>
          e.stopPropagation(); // do not open the row's edit dialog
          setOpen(true);
        }}
      >
        {url && (
          <SkeletonImage
            src={getImgUrl(url, size * 2)}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
            fallbackClassName="object-contain! p-1 opacity-50"
          />
        )}
      </div>
      {open && url && <ImagePopup url={url} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Full-screen image preview. Closes on backdrop click, × or Escape. */
export function ImagePopup({ url, onClose }: { url: string; onClose: () => void }) {
  const src = getSourceImgUrl(url, 1600);

  useEffect(() => {
    // Capture phase on window + stop: Escape closes only the popup, not the
    // edit dialog underneath (which listens on window in the bubble phase)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return createPortal(
    // React events bubble through portals to the table row: stop them here
    <div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-2 bg-black/80 p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="absolute right-3 top-2 px-2 text-3xl leading-none text-white/80 hover:text-white"
        aria-label="Close"
      >
        ×
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="max-h-[85vh] max-w-full rounded object-contain shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="max-w-full truncate text-xs text-white/70 underline hover:text-white"
      >
        {url}
      </a>
    </div>,
    document.body,
  );
}

// -------------------------------------------------------------- paging
export const PAGE_SIZES = [50, 100, 200];

/** Client-side paging; call `reset()` whenever filters change. */
export function usePaging<T>(rows: T[], initialSize = 100) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(initialSize);
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pageCount - 1);
  return {
    rows: rows.slice(current * size, (current + 1) * size),
    page: current,
    pageCount,
    size,
    total: rows.length,
    setPage,
    setSize: (s: number) => {
      setSize(s);
      setPage(0);
    },
    reset: () => setPage(0),
  };
}

export function Pager({
  page,
  pageCount,
  size,
  total,
  setPage,
  setSize,
}: Omit<ReturnType<typeof usePaging>, "rows" | "reset">) {
  const btn = "rounded border border-slate-300 bg-white px-2 py-0.5 disabled:opacity-40 hover:bg-slate-100";
  const from = total === 0 ? 0 : page * size + 1;
  const to = Math.min(total, (page + 1) * size);
  return (
    <div className="my-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
      <button className={btn} disabled={page === 0} onClick={() => setPage(0)}>«</button>
      <button className={btn} disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button>
      <span className="px-1">
        Page{" "}
        <input
          type="number"
          min={1}
          max={pageCount}
          value={page + 1}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isInteger(n)) setPage(Math.min(Math.max(n, 1), pageCount) - 1);
          }}
          className="w-12 rounded border border-slate-300 px-1 py-0.5 text-center"
        />{" "}
        / {pageCount}
      </span>
      <button className={btn} disabled={page >= pageCount - 1} onClick={() => setPage(page + 1)}>›</button>
      <button className={btn} disabled={page >= pageCount - 1} onClick={() => setPage(pageCount - 1)}>»</button>
      <select
        className="ml-1 rounded border border-slate-300 bg-white px-1 py-0.5"
        value={size}
        onChange={(e) => setSize(Number(e.target.value))}
      >
        {PAGE_SIZES.map((s) => (
          <option key={s} value={s}>
            {s} / page
          </option>
        ))}
      </select>
      <span className="ml-1 text-slate-500">
        {from}–{to} of {total}
      </span>
    </div>
  );
}

/** Lowercase, no Vietnamese diacritics — for client-side search. */
export function normalize(s: string | null | undefined) {
  return (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

const ROW_CLASS: Record<Exclude<Severity, null> | "none", string> = {
  red: "bg-red-100 hover:bg-red-200",
  orange: "bg-orange-100 hover:bg-orange-200",
  pink: "bg-pink-50 hover:bg-pink-100",
  none: "bg-white hover:bg-slate-100",
};

export const FIELD_CLASS: Record<Exclude<Severity, null> | "none", string> = {
  red: "border-red-400 bg-red-50",
  orange: "border-orange-400 bg-orange-50",
  pink: "border-pink-300 bg-pink-50",
  none: "border-slate-300 bg-white",
};

export const inputClass = "w-full rounded border px-2 py-1 text-xs outline-none focus:border-slate-600";

// ------------------------------------------------------------- toolbar
export function Toolbar({
  query,
  onQuery,
  severity,
  onSeverity,
  count,
  total,
  onCreate,
  children,
}: {
  query: string;
  onQuery: (v: string) => void;
  severity: string;
  onSeverity: (v: string) => void;
  count: number;
  total: number;
  onCreate: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
      <input
        className="w-64 rounded border border-slate-300 bg-white px-2 py-1 outline-none focus:border-slate-600"
        placeholder="Search id or name…"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
      />
      {children}
      <select
        className="rounded border border-slate-300 bg-white px-1.5 py-1"
        value={severity}
        onChange={(e) => onSeverity(e.target.value)}
      >
        <option value="">Any completeness</option>
        <option value="red">Missing required</option>
        <option value="orange">Missing description</option>
        <option value="pink">Missing other fields</option>
        <option value="none">Complete</option>
      </select>
      <span className="text-slate-500">
        {count} / {total}
      </span>
      <span className="flex items-center gap-2 text-slate-500">
        <Swatch c="bg-red-200" /> required
        <Swatch c="bg-orange-200" /> description
        <Swatch c="bg-pink-100" /> other
      </span>
      <button
        onClick={onCreate}
        className="ml-auto rounded bg-slate-800 px-2.5 py-1 font-medium text-white"
      >
        + New
      </button>
    </div>
  );
}

const Swatch = ({ c }: { c: string }) => <span className={`inline-block h-2.5 w-2.5 rounded-sm ${c}`} />;

// --------------------------------------------------------------- table
export interface Column<T> {
  header: string;
  className?: string;
  cell: (row: T) => React.ReactNode;
}

export function AdminTable<T>({
  rows,
  columns,
  rowKey,
  severity,
  onRowClick,
  loading,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  severity: (row: T) => Severity;
  onRowClick: (row: T) => void;
  loading?: boolean;
}) {
  return (
    // Own scroll box: the sticky header is relative to it (top-0), so it never drifts
    <div className="max-h-[calc(100vh-150px)] min-h-40 overflow-auto rounded border border-slate-200">
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10 bg-slate-100 text-left text-slate-600 shadow-[0_1px_0_#e2e8f0]">
          <tr>
            {columns.map((c) => (
              <th key={c.header} className={`px-2 py-1 font-medium ${c.className || ""}`}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={() => onRowClick(row)}
              className={`cursor-pointer border-t border-slate-200 ${ROW_CLASS[severity(row) || "none"]}`}
            >
              {columns.map((c) => (
                <td key={c.header} className={`px-2 py-0.5 align-middle ${c.className || ""}`}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-2 py-6 text-center text-slate-500">
                {loading ? "Loading…" : "No items"}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// -------------------------------------------------------------- dialog
export function EditDialog({
  title,
  dirty,
  busy,
  onClose,
  onSubmit,
  sidebar,
  children,
}: {
  title: string;
  dirty: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: () => void;
  sidebar?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 sm:p-4">
      <div className="flex h-full max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg bg-white shadow-xl">
        <div className="flex items-center border-b border-slate-200 px-4 py-2">
          <h2 className="font-semibold">{title}</h2>
          {dirty && <span className="ml-2 text-xs text-amber-600">● unsaved changes</span>}
          <button onClick={onClose} disabled={busy} className="ml-auto px-2 text-lg leading-none text-slate-500">
            ×
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
          {sidebar && (
            <aside className="min-h-0 overflow-y-auto border-t border-slate-200 bg-slate-50 p-3 md:w-80 md:border-l md:border-t-0">
              {sidebar}
            </aside>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-2">
          <button onClick={onClose} disabled={busy} className="rounded px-3 py-1 text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
          <button
            onClick={onSubmit}
            disabled={!dirty || busy}
            className="rounded bg-slate-800 px-4 py-1 font-medium text-white disabled:opacity-40"
          >
            {busy ? "Saving…" : "Submit"}
          </button>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------- field
export function Field({
  label,
  severity,
  hint,
  children,
  wide,
}: {
  label: string;
  severity?: Severity;
  hint?: string;
  children: (className: string) => React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-0.5 block text-[11px] font-medium text-slate-600">
        {label}
        {hint && <span className="ml-1 font-normal text-slate-400">({hint})</span>}
      </span>
      {children(`${inputClass} ${FIELD_CLASS[severity || "none"]}`)}
    </label>
  );
}
