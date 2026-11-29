import { NextRequest, NextResponse } from "next/server";

import { NO_STORE, requireAdmin } from "@/lib/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lets the admin page check whether its stored token is still valid. */
export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
