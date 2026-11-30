import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";

import { jsonError, NO_STORE, requireAdmin } from "@/lib/adminAuth";
import { getSourceImgUrl } from "@/lib/imgProcessor";
import { fetchImageWithRetry } from "@/lib/imageFetch";
import { extractPalette } from "@/lib/colorPalette";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SIZE = 64;

/**
 * "Generate colors": 5 dominant HEX colours of an image URL (Drive links and
 * iframes are resolved like on the site). Computes only, saves nothing.
 * Runs on the server so it works for any host, including PENDING artifacts
 * that the public /api/img proxy does not allow yet.
 */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const { url } = (await request.json().catch(() => ({}))) as { url?: unknown };
  const source = getSourceImgUrl(typeof url === "string" ? url : "", 400);
  if (!/^https?:\/\//i.test(source)) return jsonError("No usable image URL", 400);

  const image = await fetchImageWithRetry(source);
  if (!image) return jsonError("Could not download the image", 502);

  let pixels: Buffer;
  try {
    pixels = await sharp(image.buf, { failOn: "none" })
      .rotate()
      .resize(SIZE, SIZE, { fit: "fill" }) // stretched, like the Apps Script canvas
      .ensureAlpha()
      .raw()
      .toBuffer();
  } catch {
    return jsonError("Could not decode the image", 422);
  }

  const colors = extractPalette(pixels, SIZE);
  if (colors.length === 0) return jsonError("No colours found (fully transparent image?)", 422);
  return NextResponse.json({ colors }, { headers: NO_STORE });
}
