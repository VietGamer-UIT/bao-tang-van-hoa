/**
 * Minimal MCP server over Streamable HTTP, stateless, JSON responses only.
 *
 * The transport allows a server to answer each POSTed JSON-RPC request with
 * a plain application/json body (no SSE stream, no session id). That is all a
 * read-only lookup server needs, so no SDK: one POST = one (or a batch of)
 * JSON-RPC message(s) = one JSON answer. GET (server-initiated stream) and
 * DELETE (session end) are answered 405, as the spec allows.
 *
 * Spec: https://modelcontextprotocol.io/specification (lifecycle, tools,
 * resources, prompts, transports).
 */

import { categoryList, colorList } from "@/lib/filterValidation";
import { MINUTE, clientIp, createRateLimiter } from "@/lib/rateLimit";
import { PROMPTS, promptList, promptText } from "./prompts";
import { SERVER_INSTRUCTIONS, SITE_NAME, TOOLS, ToolError } from "./tools";

/** Newest first; a client asking for one of these gets it echoed back. */
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER_INFO = { name: "ham-anh-cac", title: SITE_NAME, version: "1.1.0" };
const MAX_BODY_BYTES = 64 * 1024;

type JsonRpcId = string | number | null;
type JsonRpcMessage = { jsonrpc?: string; id?: JsonRpcId; method?: string; params?: Record<string, unknown> };
type JsonRpcResponse =
  | { jsonrpc: "2.0"; id: JsonRpcId; result: unknown }
  | { jsonrpc: "2.0"; id: JsonRpcId; error: { code: number; message: string } };

class RpcError extends Error {
  constructor(
    public code: number,
    message: string,
  ) {
    super(message);
  }
}

const envInt = (name: string, fallback: number) => {
  const n = parseInt(process.env[name] || "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

// Counts tool calls, resource and prompt reads per IP (listing is free)
const takeRateLimit = createRateLimiter([{ windowMs: MINUTE, max: envInt("MCP_IP_PER_MINUTE", 60) }]);

const RESOURCES = [
  {
    uri: "hac://guide",
    name: "guide",
    title: `How to use ${SITE_NAME}`,
    mimeType: "text/markdown",
    read: () => SERVER_INSTRUCTIONS,
  },
  {
    uri: "hac://categories",
    name: "categories",
    title: "Category ids and preset colors",
    mimeType: "text/markdown",
    read: () => `# Categories (id=Vietnamese name)\n\n${categoryList()}\n\n# Preset colors\n\n${colorList()}\n`,
  },
];

const TOOL_BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

async function callTool(params: Record<string, unknown> | undefined) {
  const name = typeof params?.name === "string" ? params.name : "";
  const tool = TOOL_BY_NAME.get(name);
  if (!tool) throw new RpcError(-32602, `Unknown tool: ${name}`);
  const args = params?.arguments && typeof params.arguments === "object" ? (params.arguments as Record<string, unknown>) : {};
  try {
    const data = await tool.run(args);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  } catch (err) {
    // Input / not-found problems go back to the model so it can correct itself
    if (err instanceof ToolError) return { content: [{ type: "text", text: err.message }], isError: true };
    console.error(`[mcp] ${name} failed:`, err);
    return { content: [{ type: "text", text: "Internal error while reading the archive. Try again later." }], isError: true };
  }
}

async function dispatch(msg: JsonRpcMessage, ip: string): Promise<unknown> {
  const params = msg.params;
  switch (msg.method) {
    case "initialize": {
      const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      return {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false }, resources: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: SERVER_INSTRUCTIONS,
      };
    }
    case "ping":
      return {};
    case "tools/list":
      return {
        tools: TOOLS.map(({ name, title, description, inputSchema }) => ({
          name,
          title,
          description,
          inputSchema,
          annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        })),
      };
    case "tools/call":
      if (!takeRateLimit(ip)) throw new RpcError(-32000, "Rate limited: too many calls from this address, wait a minute.");
      return callTool(params);
    case "resources/list":
      return { resources: RESOURCES.map(({ uri, name, title, mimeType }) => ({ uri, name, title, mimeType })) };
    case "resources/templates/list":
      return { resourceTemplates: [] };
    case "resources/read": {
      if (!takeRateLimit(ip)) throw new RpcError(-32000, "Rate limited: too many calls from this address, wait a minute.");
      const r = RESOURCES.find((x) => x.uri === params?.uri);
      if (!r) throw new RpcError(-32002, `Resource not found: ${String(params?.uri)}`);
      return { contents: [{ uri: r.uri, mimeType: r.mimeType, text: r.read() }] };
    }
    case "prompts/list":
      return { prompts: promptList() };
    case "prompts/get": {
      if (!takeRateLimit(ip)) throw new RpcError(-32000, "Rate limited: too many calls from this address, wait a minute.");
      const prompt = PROMPTS.find((p) => p.name === params?.name);
      if (!prompt) throw new RpcError(-32602, `Unknown prompt: ${String(params?.name)}`);
      const args = params?.arguments && typeof params.arguments === "object" ? (params.arguments as Record<string, unknown>) : {};
      const text = promptText(prompt, args);
      if (!text) throw new RpcError(-32602, '"topic" is required.');
      return { description: prompt.description, messages: [{ role: "user", content: { type: "text", text } }] };
    }
    default:
      throw new RpcError(-32601, `Method not found: ${msg.method}`);
  }
}

async function answer(msg: unknown, ip: string): Promise<JsonRpcResponse | null> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } };
  }
  const m = msg as JsonRpcMessage;
  // Notifications (no id) and responses to us (no method) get no answer
  if (m.id === undefined || typeof m.method !== "string") return null;
  try {
    return { jsonrpc: "2.0", id: m.id, result: await dispatch(m, ip) };
  } catch (err) {
    const e = err instanceof RpcError ? err : new RpcError(-32603, "Internal error");
    if (!(err instanceof RpcError)) console.error("[mcp]", err);
    return { jsonrpc: "2.0", id: m.id, error: { code: e.code, message: e.message } };
  }
}

export const CORS_HEADERS: Record<string, string> = {
  // Public, read-only, no cookies: any origin (browser-based MCP clients) may call it
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "Access-Control-Expose-Headers": "mcp-session-id",
  "Access-Control-Max-Age": "86400",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

export async function handleMcpPost(request: Request): Promise<Response> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }, 413);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }

  const ip = clientIp(request.headers);
  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > 20) {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid batch" } }, 400);
    }
    const out = (await Promise.all(body.map((m) => answer(m, ip)))).filter((r): r is JsonRpcResponse => r !== null);
    return out.length > 0 ? json(out) : new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  const out = await answer(body, ip);
  if (!out) return new Response(null, { status: 202, headers: CORS_HEADERS });
  const limited = "error" in out && out.error.code === -32000;
  return json(out, limited ? 429 : 200);
}

/** GET (SSE stream) and DELETE (session end): not offered by a stateless server. */
export function methodNotAllowed(): Response {
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Method not allowed. POST JSON-RPC messages to this endpoint." } }),
    { status: 405, headers: { ...CORS_HEADERS, Allow: "POST, OPTIONS", "Content-Type": "application/json" } },
  );
}
