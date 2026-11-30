import { NextRequest, NextResponse } from "next/server";

import { jsonError, NO_STORE, requireAdmin } from "@/lib/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * "Generate GPS": coordinates for an artifact from its name + location, via
 * OpenStreetMap Nominatim (free, no key). Same query order and Vietnam
 * bounding box as appscripts-samples/GPSFiller.gs. Computes only, saves nothing.
 *
 * Nominatim policy: at most 1 request per second and an identifying
 * User-Agent. Requests are serialized through `queue` below.
 */
const ENDPOINT = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "artifact-archive-admin/1.0 (geocoding for a heritage archive)";
const MIN_INTERVAL_MS = 1100;

const inVietnam = (lat: number, lng: number) => lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110.5;

let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;

/** Runs one Nominatim lookup after the previous one, >= 1.1 s apart. */
function lookup(q: string): Promise<{ lat: number; lng: number; place: string } | null> {
  const run = async () => {
    const wait = lastCall + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();

    const url = `${ENDPOINT}?${new URLSearchParams({
      q,
      format: "jsonv2",
      limit: "1",
      countrycodes: "vn",
      "accept-language": "vi",
    })}`;
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Nominatim ${res.status}`);
    const [hit] = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    if (!hit) return null;
    const lat = Number(hit.lat);
    const lng = Number(hit.lon);
    return inVietnam(lat, lng) ? { lat, lng, place: hit.display_name } : null;
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const body = (await request.json().catch(() => ({}))) as { name?: unknown; location?: unknown };
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";
  if (!location) return jsonError("The artifact has no location", 400);

  const queries = [
    ...(name ? [`${name}, ${location}, Việt Nam`, `${name}, ${location}`, `${name}, Việt Nam`] : []),
    `${location}, Việt Nam`,
  ];

  for (const query of queries) {
    try {
      const hit = await lookup(query);
      if (hit) {
        return NextResponse.json(
          {
            coordinates: [Number(hit.lat.toFixed(6)), Number(hit.lng.toFixed(6))],
            place: hit.place,
            query,
          },
          { headers: NO_STORE },
        );
      }
    } catch (err) {
      return jsonError(`Geocoding failed: ${(err as Error).message}`, 502);
    }
  }
  return NextResponse.json({ coordinates: null }, { headers: NO_STORE });
}
