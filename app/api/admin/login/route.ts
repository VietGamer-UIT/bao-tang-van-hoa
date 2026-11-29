import { NextRequest, NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { createAdminToken, jsonError, NO_STORE, safeEqual } from "@/lib/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let username = "";
  let password = "";
  try {
    const body = await request.json();
    username = String(body?.username ?? "").trim();
    password = String(body?.password ?? "");
  } catch {
    return jsonError("Invalid request body", 400);
  }
  if (!username || !password) return jsonError("Username and password are required", 400);

  const { data, error } = await getSupabaseAdmin()
    .from("admins")
    .select("id, password")
    .eq("username", username)
    .maybeSingle();

  if (error) {
    console.error("Admin login:", error.message);
    return jsonError("Login failed");
  }

  if (!data || !safeEqual(password, data.password)) {
    // Slow down guessing a little
    await new Promise((r) => setTimeout(r, 600));
    return jsonError("Invalid username or password", 401);
  }

  return NextResponse.json(
    { token: createAdminToken(data.id), username },
    { headers: NO_STORE },
  );
}
