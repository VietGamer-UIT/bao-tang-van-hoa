"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { collectionSeverity, fieldSeverity, type AdminCollection } from "@/lib/adminTypes";

import { confirmOverwrite, isConflict, useAdminFetch } from "../_components/AdminGate";
import { useEditor } from "../_components/useEditor";
import {
  AdminTable,
  EditDialog,
  Field,
  normalize,
  Pager,
  Toolbar,
  usePaging,
  type Column,
} from "../_components/ui";

// updated_at: the version loaded, sent back for the conflict check
type Form = { id: number | null; updated_at?: string | null; name: string; description: string };

const toForm = (c: AdminCollection): Form => ({
  id: c.id,
  updated_at: c.updated_at ?? null,
  name: c.name || "",
  description: c.description || "",
});

export default function CollectionsAdminPage() {
  const fetchJson = useAdminFetch();
  const [items, setItems] = useState<AdminCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState("");
  const [busy, setBusy] = useState(false);
  const editor = useEditor<Form>("collection");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { items } = await fetchJson<{ items: AdminCollection[] }>("/api/admin/collections");
      setItems(items);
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
    return items.filter((c) => {
      if (severity && (collectionSeverity(c) || "none") !== severity) return false;
      return !q || String(c.id) === q || normalize(c.name).includes(q);
    });
  }, [items, query, severity]);
  const { rows: pageRows, reset: resetPage, ...pager } = usePaging(filtered);

  const columns: Column<AdminCollection>[] = [
    { header: "ID", className: "w-14 tabular-nums text-slate-500", cell: (c) => c.id },
    {
      header: "Name",
      className: "w-1/3",
      cell: (c) => c.name || <span className="italic text-red-600">(no name)</span>,
    },
    {
      header: "Description",
      cell: (c) => <span className="line-clamp-1 text-slate-600">{c.description}</span>,
    },
  ];

  async function submit(force = false) {
    const d = editor.draft;
    if (!d) return;
    const payload: AdminCollection = {
      id: d.id,
      updated_at: d.updated_at ?? null,
      name: d.name.trim() || null,
      description: d.description.trim() || null,
    };
    setBusy(true);
    try {
      const { id, updated_at } = await fetchJson<{ id: number; updated_at: string | null }>(
        "/api/admin/collections",
        { method: "POST", body: JSON.stringify({ ...payload, force }) },
      );
      const saved = { ...payload, id, updated_at };
      setItems((prev) =>
        payload.id === null ? [saved, ...prev] : prev.map((c) => (c.id === id ? saved : c)),
      );
      editor.finish();
      toast.success(payload.id === null ? `Created collection #${id}` : `Saved collection #${id}`);
    } catch (err) {
      if (isConflict(err) && payload.id !== null) {
        // Someone else saved this collection since it was opened: refresh the table
        load();
        setBusy(false);
        if (confirmOverwrite(`Collection #${payload.id}`)) await submit(true);
        return;
      }
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const d = editor.draft;

  return (
    <>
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
        onCreate={() => editor.open("new", { id: null, name: "", description: "" })}
      />

      <Pager {...pager} />
      <AdminTable
        key={`${pager.page}-${pager.size}`}
        rows={pageRows}
        columns={columns}
        rowKey={(c) => c.id ?? "new"}
        severity={collectionSeverity}
        onRowClick={(c) => editor.open(String(c.id), toForm(c))}
        loading={loading}
      />
      <Pager {...pager} />

      {d && (
        <EditDialog
          title={d.id === null ? "New collection" : `Collection #${d.id}`}
          dirty={editor.dirty}
          busy={busy}
          onClose={editor.close}
          onSubmit={() => submit()}
        >
          <div className="grid gap-3">
            <Field label="Name" severity={fieldSeverity("name", d.name)}>
              {(c) => <input className={c} value={d.name} onChange={(e) => editor.update({ name: e.target.value })} />}
            </Field>
            <Field label="Description" severity={fieldSeverity("description", d.description)}>
              {(c) => (
                <textarea
                  rows={10}
                  className={c}
                  value={d.description}
                  onChange={(e) => editor.update({ description: e.target.value })}
                />
              )}
            </Field>
          </div>
        </EditDialog>
      )}
    </>
  );
}
