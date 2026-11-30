// Server-only: download a source image (used by /api/img and the admin tools).

const MAX_ATTEMPTS = 3;
const ATTEMPT_TIMEOUT_MS = 15000;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

/** Fetch the source image, retrying on network errors, non-image or empty bodies. */
export async function fetchImageWithRetry(
  url: string,
): Promise<{ buf: Buffer; type: string } | null> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
        headers: { Accept: "image/avif,image/webp,image/*,*/*;q=0.8" },
        cache: "no-store",
      });
      const type = res.headers.get("content-type") || "";
      if (res.ok && type.startsWith("image/")) {
        const buf = Buffer.from(await res.arrayBuffer());
        // Some sources (e.g. Paris Musées) sometimes answer 200 with an empty body
        if (buf.length > 0 && buf.length <= MAX_SOURCE_BYTES) return { buf, type };
      }
      // A 4xx other than 408/429 will not get better by retrying
      if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
        return null;
      }
    } catch {
      // network error or timeout: retry
    }
    if (attempt < MAX_ATTEMPTS) {
      await new Promise((r) => setTimeout(r, 300 * attempt));
    }
  }
  return null;
}
