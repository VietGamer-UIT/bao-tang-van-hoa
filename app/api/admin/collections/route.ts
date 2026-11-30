import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { jsonError, NO_STORE, requireAdmin } from "@/lib/adminAuth";
import { ARTIFACTS_TAG, COLLECTIONS_TAG } from "@/lib/serverArtifacts";
import type { AdminCollection } from "@/lib/adminTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every collection, newest first. */
export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const { data, error } = await getSupabaseAdmin()
    .from("collections")
    .select("id, updated_at, name, description")
    .order("id", { ascending: false })
    .returns<AdminCollection[]>();
  if (error) return jsonError(error.message);

  return NextResponse.json({ items: data || [] }, { headers: NO_STORE });
}

/** Create (no id) or update one collection. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  let body: Partial<AdminCollection> & { force?: boolean };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid request body", 400);
  }

  const id = body.id == null ? null : Number(body.id);
  if (id !== null && !(Number.isInteger(id) && id > 0)) return jsonError("Invalid id", 400);
  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc("admin_save_collection", {
    p: {
      id,
      name: clean(body.name),
      description: clean(body.description),
      // Optimistic locking: the version the admin loaded, or force to overwrite
      expected_updated_at: clean(body.updated_at),
      force: body.force === true,
    },
  });
  if (error) return jsonError(error.message, error.code === "PT409" ? 409 : 500);
  const savedId = Number(data);

  revalidateTag(COLLECTIONS_TAG, { expire: 0 });
  revalidateTag(ARTIFACTS_TAG, { expire: 0 });

  const { data: row } = await supabase.from("collections").select("updated_at").eq("id", savedId).single();
  return NextResponse.json({ id: savedId, updated_at: row?.updated_at ?? null }, { headers: NO_STORE });
}
