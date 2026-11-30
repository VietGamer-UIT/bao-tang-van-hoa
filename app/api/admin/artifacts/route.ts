import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { jsonError, NO_STORE, requireAdmin } from "@/lib/adminAuth";
import { ARTIFACTS_TAG, COLLECTIONS_TAG } from "@/lib/serverArtifacts";
import { ARTIFACT_STATUSES, cleanKeywords, type AdminArtifact } from "@/lib/adminTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE = 1000; // PostgREST max-rows
const SELECT = `
  id, created_at, updated_at, name, short_description, description, main_image_url,
  supporting_image_urls, author, contributor, artifact_date, location,
  coordinates, colors, status, keywords_i18n, keywords_hash,
  artifact_category ( category_id ),
  artifact_collection ( collection_id )
`;

type Row = Omit<AdminArtifact, "category_ids" | "collection_ids"> & {
  artifact_category: { category_id: number }[] | null;
  artifact_collection: { collection_id: number }[] | null;
};

/** Every artifact (all statuses) with its relations, newest first; ?id= for one. */
export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const onlyId = Number(request.nextUrl.searchParams.get("id"));
  const supabase = getSupabaseAdmin();
  const items: AdminArtifact[] = [];
  for (let from = 0; from < 100 * PAGE; from += PAGE) {
    let q = supabase.from("artifacts").select(SELECT);
    if (Number.isInteger(onlyId) && onlyId > 0) q = q.eq("id", onlyId);
    const { data, error } = await q
      .order("id", { ascending: false })
      .range(from, from + PAGE - 1)
      .returns<Row[]>();
    if (error) return jsonError(error.message);

    for (const { artifact_category, artifact_collection, ...rest } of data || []) {
      items.push({
        ...rest,
        coordinates: rest.coordinates?.map(Number) ?? null,
        keywords_i18n: cleanKeywords(rest.keywords_i18n),
        category_ids: (artifact_category || []).map((c) => c.category_id),
        collection_ids: (artifact_collection || []).map((c) => c.collection_id),
      });
    }
    if (!data || data.length < PAGE) break;
  }

  return NextResponse.json({ items }, { headers: NO_STORE });
}

// ------------------------------------------------------------------ save
const text = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : null;
};
const textList = (v: unknown): string[] | null => {
  const list = Array.isArray(v) ? v.map(text).filter((s): s is string => !!s) : [];
  return list.length ? list : null;
};
const idList = (v: unknown): number[] =>
  Array.from(
    new Set((Array.isArray(v) ? v : []).map(Number).filter((n) => Number.isInteger(n) && n > 0)),
  );

/** Create (no id) or update one artifact together with its relations. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  let body: Partial<AdminArtifact> & { force?: boolean };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid request body", 400);
  }

  if (!ARTIFACT_STATUSES.includes(body.status as never)) {
    return jsonError(`Status must be one of ${ARTIFACT_STATUSES.join(", ")}`, 400);
  }

  let coordinates: number[] | null = null;
  if (Array.isArray(body.coordinates) && body.coordinates.length > 0) {
    coordinates = body.coordinates.map(Number);
    if (coordinates.length !== 2 || coordinates.some((n) => !Number.isFinite(n))) {
      return jsonError("Coordinates must be two numbers: lat, lng", 400);
    }
  }

  const id = body.id == null ? null : Number(body.id);
  if (id !== null && !(Number.isInteger(id) && id > 0)) return jsonError("Invalid id", 400);

  const payload = {
    id,
    name: text(body.name),
    short_description: text(body.short_description),
    description: text(body.description),
    main_image_url: text(body.main_image_url),
    supporting_image_urls: textList(body.supporting_image_urls),
    author: text(body.author),
    contributor: text(body.contributor),
    artifact_date: text(body.artifact_date),
    location: text(body.location),
    coordinates,
    colors: textList(body.colors),
    status: body.status,
    category_ids: idList(body.category_ids),
    collection_ids: idList(body.collection_ids),
    keywords_i18n: cleanKeywords(body.keywords_i18n),
    keywords_hash: text(body.keywords_hash),
    // Optimistic locking: the version the admin loaded, or force to overwrite
    expected_updated_at: text(body.updated_at),
    force: body.force === true,
  };

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc("admin_save_artifact", { p: payload });
  if (error) return jsonError(error.message, error.code === "PT409" ? 409 : 500);
  const savedId = Number(data);

  // Public pages pick up the change on their next request
  revalidateTag(ARTIFACTS_TAG, { expire: 0 });
  revalidateTag(COLLECTIONS_TAG, { expire: 0 });

  const { data: row } = await supabase.from("artifacts").select("updated_at").eq("id", savedId).single();
  return NextResponse.json({ id: savedId, updated_at: row?.updated_at ?? null }, { headers: NO_STORE });
}
