import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

/**
 * Minimal admin session: a signed token "<adminId>.<expiresAt>.<signature>".
 * The browser keeps it in sessionStorage (gone when the tab closes) and sends
 * it as "Authorization: Bearer <token>". Server-only.
 */
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

export const NO_STORE = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
};

function getSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("ADMIN_SESSION_SECRET is missing or shorter than 16 characters");
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createAdminToken(adminId: number): string {
  const payload = `${adminId}.${Date.now() + TOKEN_TTL_MS}`;
  return `${payload}.${sign(payload)}`;
}

/** Returns the admin id, or null when the token is missing / forged / expired. */
export function verifyAdminToken(token: string): number | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [id, exp, signature] = parts;
  if (!safeEqual(signature, sign(`${id}.${exp}`))) return null;
  if (!(Number(exp) > Date.now())) return null;
  const adminId = Number(id);
  return Number.isInteger(adminId) ? adminId : null;
}

/** Guard for admin route handlers: a 401 response, or null when authorized. */
export function requireAdmin(request: NextRequest): NextResponse | null {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    if (token && verifyAdminToken(token) !== null) return null;
  } catch (err) {
    console.error("Admin auth:", (err as Error).message);
    return jsonError("Admin is not configured on the server", 500);
  }
  return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
}

export function jsonError(message: string, status = 500) {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}
