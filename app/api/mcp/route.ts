/**
 * Public MCP server: lets the visitor's own AI agent (Claude, ChatGPT,
 * Cursor...) search and read the archive. Add this URL as a connector:
 *   https://btvh.vercel.app/api/mcp
 * Read-only, no login. See lib/mcp/.
 */

import { CORS_HEADERS, handleMcpPost, methodNotAllowed } from "@/lib/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  return handleMcpPost(request);
}

export function GET() {
  return methodNotAllowed();
}

export function DELETE() {
  return methodNotAllowed();
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
