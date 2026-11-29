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
    .select("id, name, description")
    .order("id", { ascending: false })
    .returns<AdminCollection[]>();
  if (error) return jsonError(error.message);

  return NextResponse.json({ items: data || [] }, { headers: NO_STORE });
}

/** Create (no id) or update one collection. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  let body: Partial<AdminCollection>;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid request body", 400);
  }

  const id = body.id == null ? null : Number(body.id);
  if (id !== null && !(Number.isInteger(id) && id > 0)) return jsonError("Invalid id", 400);
  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

  const { data, error } = await getSupabaseAdmin().rpc("admin_save_collection", {
    p: { id, name: clean(body.name), description: clean(body.description) },
  });
  if (error) return jsonError(error.message);

  revalidateTag(COLLECTIONS_TAG, { expire: 0 });
  revalidateTag(ARTIFACTS_TAG, { expire: 0 });

  return NextResponse.json({ id: Number(data) }, { headers: NO_STORE });
}
