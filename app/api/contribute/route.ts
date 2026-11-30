import { NextRequest, NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  formatContributor,
  normalizeContribution,
  validateContribution,
} from "@/lib/contribution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Public artifact contribution (form at /[locale]/supporting).
 *
 * The public site only has read access to Supabase, so the insert goes through
 * the server-only admin client. Callers can only create a PENDING artifact with
 * the whitelisted fields below: it stays invisible until an admin approves it.
 * The 5-minute cooldown between submissions is enforced in the browser.
 */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400, headers: NO_STORE });
  }

  // Honeypot: hidden field only bots fill in. Pretend success, store nothing.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  const input = normalizeContribution(body);
  const errors = validateContribution(input);
  if (Object.keys(errors).length > 0) {
    return NextResponse.json({ ok: false, errors }, { status: 422, headers: NO_STORE });
  }

  const { error } = await getSupabaseAdmin()
    .from("artifacts")
    .insert({
      name: input.name,
      main_image_url: input.imageUrl,
      description: input.description,
      supporting_image_urls: input.references,
      contributor: formatContributor(input.contributorName, input.contact),
      status: "PENDING",
    });

  if (error) {
    console.error("Contribution insert failed:", error.message);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE });
}
