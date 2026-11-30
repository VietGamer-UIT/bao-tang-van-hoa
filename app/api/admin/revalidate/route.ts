import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

import { NO_STORE, requireAdmin } from "@/lib/adminAuth";
import { ARTIFACTS_TAG } from "@/lib/serverArtifacts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Called once when a batch tool finishes, so public pages pick up its writes. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  revalidateTag(ARTIFACTS_TAG, { expire: 0 });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
