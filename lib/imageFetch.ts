// Server-only: download a source image (used by /api/img and the admin tools).

// Attempts in a row that bring no new bytes before giving up. Generous because
// Paris Musées alternates 503s with partial bodies; the total budget below
// still bounds the wait.
const MAX_STALLED_ATTEMPTS = 8;
// Concurrent downloads per upstream host: a page asks for a dozen images at
// once, and flooding a fragile host is what makes it answer 503.
const MAX_PER_HOST = 3;
// Hard cap on requests per image, even while making progress
const MAX_REQUESTS = 40;
const ATTEMPT_TIMEOUT_MS = 15000;
// Overall budget per image, time spent queued for a host slot included, so a
// dying upstream cannot hang the request
const TOTAL_BUDGET_MS = 25000;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------- per-host concurrency gate
const hostSlots = new Map<string, { active: number; queue: (() => void)[] }>();

async function withHostSlot<T>(url: string, fn: () => Promise<T>): Promise<T> {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    // invalid URL: fetch() will reject it below
  }
  let slot = hostSlots.get(host);
  if (!slot) hostSlots.set(host, (slot = { active: 0, queue: [] }));
  if (slot.active >= MAX_PER_HOST) {
    await new Promise<void>((resolve) => slot.queue.push(resolve));
  }
  slot.active++;
  try {
    return await fn();
  } finally {
    slot.active--;
    const next = slot.queue.shift();
    if (next) next();
    else if (slot.active === 0) hostSlots.delete(host);
  }
}

/**
 * Fetch the source image, retrying on network errors, non-image or empty bodies.
 *
 * Some sources (e.g. Paris Musées) drop the connection part-way through large
 * files. Bytes already received are kept and the next attempt asks only for
 * the rest with an HTTP Range request, so a download that advances ~100KB per
 * connection still completes instead of restarting from zero every time.
 */
export function fetchImageWithRetry(
  url: string,
): Promise<{ buf: Buffer; type: string } | null> {
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  return withHostSlot(url, () =>
    Date.now() >= deadline ? Promise.resolve(null) : download(url, deadline),
  );
}

async function download(
  url: string,
  deadline: number,
): Promise<{ buf: Buffer; type: string } | null> {
  let chunks: Uint8Array[] = [];
  let received = 0;
  let total: number | null = null; // full size, when the server tells us
  let type = "";
  let stalled = 0;

  for (let request = 1; request <= MAX_REQUESTS; request++) {
    const before = received;
    const headers: Record<string, string> = {
      Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
    };
    const resuming = received > 0 && total !== null;
    if (resuming) headers.Range = `bytes=${received}-`;

    try {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(Math.min(ATTEMPT_TIMEOUT_MS, remaining)),
        headers,
        cache: "no-store",
      });

      if (resuming && res.status === 206) {
        // Only append if the server resumed exactly where we stopped
        const start = Number(/bytes (\d+)-/.exec(res.headers.get("content-range") || "")?.[1]);
        if (start !== received) {
          await res.body?.cancel();
          chunks = [];
          received = 0;
          total = null;
          continue;
        }
      } else if (res.ok) {
        // Full response (first attempt, or server ignored Range): start over
        const resType = res.headers.get("content-type") || "";
        if (!resType.startsWith("image/")) {
          await res.body?.cancel();
          throw new Error(`not an image: ${resType}`);
        }
        type = resType;
        chunks = [];
        received = 0;
        const len = Number(res.headers.get("content-length"));
        total = Number.isFinite(len) && len > 0 ? len : null;
        if (total !== null && total > MAX_SOURCE_BYTES) {
          await res.body?.cancel();
          return null;
        }
      } else {
        await res.body?.cancel();
        // A 4xx other than 408/416/429 will not get better by retrying
        if (
          res.status >= 400 && res.status < 500 &&
          res.status !== 408 && res.status !== 416 && res.status !== 429
        ) {
          return null;
        }
        if (res.status === 416) {
          chunks = [];
          received = 0;
          total = null;
        }
        throw new Error(`HTTP ${res.status}`);
      }

      // Read chunk by chunk so a dropped connection keeps what already arrived
      const reader = res.body?.getReader();
      if (reader) {
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.length;
            if (received > MAX_SOURCE_BYTES) {
              await reader.cancel();
              return null;
            }
          }
        } catch {
          // connection dropped mid-body: keep the partial bytes, resume below
        }
      }

      const complete = total !== null ? received === total : received > 0;
      if (complete) {
        return { buf: Buffer.concat(chunks), type };
      }
      // Size unknown and body cut off: cannot resume safely, start over
      if (total === null) {
        chunks = [];
        received = 0;
      }
    } catch {
      // network error, timeout, 5xx, non-image: retry
    }

    stalled = received > before ? 0 : stalled + 1;
    if (stalled >= MAX_STALLED_ATTEMPTS || Date.now() >= deadline) break;
    // No wait while bytes keep coming; back off when stuck
    if (stalled > 0) await sleep(Math.min(400 * stalled, 2500));
  }
  return null;
}
