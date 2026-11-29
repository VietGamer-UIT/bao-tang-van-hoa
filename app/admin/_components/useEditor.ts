"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Edit state for one dialog: original vs draft.
 * - Changes stay local until Submit (the page calls `finish()` on success).
 * - While dirty, the draft is mirrored to localStorage (free, no Supabase
 *   traffic) so a crashed/closed tab can restore it.
 * - While dirty, leaving the page shows the browser's "Leave site?" prompt.
 */
type Editing<T> = { key: string; original: T; draft: T };

const storageKey = (prefix: string, key: string) => `admin-draft:${prefix}:${key}`;

function readDraft<T>(k: string): T | null {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeDraft(k: string, value: unknown | null) {
  try {
    if (value === null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(value));
  } catch {}
}

export function useEditor<T>(prefix: string) {
  const [editing, setEditing] = useState<Editing<T> | null>(null);

  const dirty = useMemo(
    () => !!editing && JSON.stringify(editing.draft) !== JSON.stringify(editing.original),
    [editing],
  );

  const open = useCallback(
    (key: string, original: T) => {
      const saved = readDraft<T>(storageKey(prefix, key));
      const restore =
        saved !== null &&
        JSON.stringify(saved) !== JSON.stringify(original) &&
        window.confirm("An unsaved draft exists for this item. Restore it?");
      if (!restore) writeDraft(storageKey(prefix, key), null);
      setEditing({ key, original, draft: restore ? saved : original });
    },
    [prefix],
  );

  const update = useCallback((patch: Partial<T>) => {
    setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e));
  }, []);

  /** Close after a successful Submit. */
  const finish = useCallback(() => {
    if (editing) writeDraft(storageKey(prefix, editing.key), null);
    setEditing(null);
  }, [editing, prefix]);

  /** Close by the user (Cancel / Esc / ×). */
  const close = useCallback(() => {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    finish();
  }, [dirty, finish]);

  // Mirror the draft to localStorage (debounced)
  useEffect(() => {
    if (!editing) return;
    const k = storageKey(prefix, editing.key);
    const t = setTimeout(() => writeDraft(k, dirty ? editing.draft : null), 500);
    return () => clearTimeout(t);
  }, [editing, dirty, prefix]);

  // Browser "Leave site?" prompt while there are unsubmitted changes
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  return { editing, draft: editing?.draft ?? null, dirty, open, update, close, finish };
}
