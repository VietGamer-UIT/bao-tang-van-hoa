/**
 * POST /api/ai-search  { q: string, locale?: Locale }
 *   200 { sets: AiFilterSet[], refined, cached }
 *   400 { error: "bad_request" }
 *   429 { error: "rate_limited" }            our per-IP / per-instance limit
 *   503 { error: "ai_busy" | "ai_quota" | "ai_unavailable" | "not_configured" }
 *
 * POST only, called from the browser when the visitor submits in "Hỏi AI"
 * mode: crawlers and page reloads never reach the model (see lib/aiSearch.ts).
 */

import { NextRequest, NextResponse } from "next/server";

import { locales, type Locale } from "@/lib/lang";
import { AI_QUERY_MAX, AiSearchError, aiSearch } from "@/lib/aiSearch";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STATUS: Record<AiSearchError["code"], number> = {
  bad_request: 400,
  rate_limited: 429,
  not_configured: 503,
  ai_quota: 503,
  ai_busy: 503,
  ai_unavailable: 503,
};

function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function POST(request: NextRequest) {
  let body: { q?: unknown; locale?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const q = typeof body.q === "string" ? body.q : "";
  if (!q.trim() || q.length > AI_QUERY_MAX * 2) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const locale = (
    typeof body.locale === "string" && locales.includes(body.locale) ? body.locale : "vi"
  ) as Locale;

  try {
    const result = await aiSearch(q, locale, clientIp(request));
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof AiSearchError) {
      if (err.code === "ai_unavailable" || err.code === "ai_quota" || err.code === "ai_busy") {
        console.error(`[ai-search] ${err.code}: ${err.message}`);
      }
      return NextResponse.json({ error: err.code }, { status: STATUS[err.code] });
    }
    console.error("[ai-search] unexpected error:", err);
    return NextResponse.json({ error: "ai_unavailable" }, { status: 503 });
  }
}
