import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { fetchArtifactsServer } from "@/lib/serverArtifacts";
import { getSourceImgUrl, PROXY_WIDTHS } from "@/lib/imgProcessor";
import { fetchImageWithRetry } from "@/lib/imageFetch";

export const runtime = "nodejs";

// Successful images are cached on the CDN for a long time; failures are never cached
const CACHE_OK = "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800";

let allowedHostsCache: { hosts: Set<string>; timestamp: number } | null = null;

/** Only proxy hosts that artifact images in the database actually use. */
async function getAllowedHosts(): Promise<Set<string>> {
  if (allowedHostsCache && Date.now() - allowedHostsCache.timestamp < 3600 * 1000) {
    return allowedHostsCache.hosts;
  }
  const hosts = new Set<string>(["lh3.googleusercontent.com"]);
  const artifacts = await fetchArtifactsServer();
  for (const a of artifacts) {
    try {
      hosts.add(new URL(getSourceImgUrl(a.main_image)).hostname);
    } catch {
      // not an absolute URL
    }
  }
  if (artifacts.length > 0) {
    allowedHostsCache = { hosts, timestamp: Date.now() };
  }
  return hosts;
}

function fail(status: number, message: string) {
  return new NextResponse(message, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const rawUrl = searchParams.get("url") || "";
  const width = Number(searchParams.get("w"));

  if (!(PROXY_WIDTHS as readonly number[]).includes(width)) {
    return fail(400, "Invalid width");
  }

  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return fail(400, "Invalid url");
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") {
    return fail(400, "Invalid protocol");
  }

  const allowedHosts = await getAllowedHosts();
  if (!allowedHosts.has(target.hostname)) {
    return fail(403, "Host not allowed");
  }

  const source = await fetchImageWithRetry(target.toString());
  if (!source) return fail(502, "Upstream image unavailable");

  try {
    const output = await sharp(source.buf, { failOn: "none" })
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();

    return new NextResponse(new Uint8Array(output), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": CACHE_OK,
      },
    });
  } catch {
    // Could not decode/resize (e.g. unusual format): serve the original bytes
    return new NextResponse(new Uint8Array(source.buf), {
      headers: {
        "Content-Type": source.type,
        "Cache-Control": CACHE_OK,
      },
    });
  }
}
