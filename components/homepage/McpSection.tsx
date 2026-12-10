"use client";

import { useState } from "react";
import { motion } from "framer-motion";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://btvh.vercel.app";
const MCP_URL = `${SITE_URL}/api/mcp`;
const CLI_COMMAND = `claude mcp add --transport http ham-anh-cac ${MCP_URL}`;

type Dict = Record<string, string | undefined>;

/** Tools of /api/mcp (lib/mcp/tools.ts); descriptions: mcp_tool_<name> in lib/messages. */
const MCP_TOOLS = [
  "open_url",
  "search_artifacts",
  "get_artifact",
  "list_collections",
  "get_collection",
  "list_categories",
  "get_map_artifacts",
  "get_site_stats",
  "list_references",
  "build_concept_brief",
];

function CopyButton({ text, dict, className = "" }: { text: string; dict: Dict; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (insecure context): the text stays selectable
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`shrink-0 px-4 py-2 rounded-sm text-xs font-extrabold uppercase tracking-widest transition-colors ${
        copied ? "bg-emerald-700 text-white" : "bg-viet-red text-white hover:opacity-90"
      } ${className}`}
      aria-live="polite"
    >
      {copied ? dict.mcp_copied || "Đã copy" : dict.mcp_copy || "Copy"}
    </button>
  );
}

export default function McpSection({ dict }: { dict: Dict }) {
  const clients = [
    { title: dict.mcp_claude_title || "Claude", step: dict.mcp_claude_step },
    { title: dict.mcp_chatgpt_title || "ChatGPT", step: dict.mcp_chatgpt_step },
    { title: dict.mcp_dev_title || "Claude Code / Cursor", step: dict.mcp_dev_step, command: CLI_COMMAND },
  ];
  const examples = [dict.mcp_example_1, dict.mcp_example_2, dict.mcp_example_3].filter((x): x is string => Boolean(x));
  const tools = MCP_TOOLS.map((name) => ({ name, desc: dict[`mcp_tool_${name}`] })).filter(
    (t): t is { name: string; desc: string } => Boolean(t.desc),
  );

  return (
    <section className="max-w-7xl mx-auto px-4">
      <motion.div
        className="mb-8 border-b-2 border-stone-200 dark:border-stone-800 pb-4"
        initial={{ opacity: 0, y: 15 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
      >
        <h3 className="text-3xl font-extrabold text-stone-900 dark:text-stone-100 uppercase tracking-tight">
          {dict.mcp_title || "Hỏi AI của bạn về Hàm Anh Các"}
        </h3>
        <p className="mt-2 text-stone-600 dark:text-stone-400 max-w-3xl">{dict.mcp_desc}</p>
      </motion.div>

      <motion.div
        className="space-y-6"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* The one thing to copy */}
        <div className="border-2 border-stone-200 dark:border-stone-800 rounded-sm p-4 md:p-5 bg-white/60 dark:bg-stone-900/60">
          <p className="text-xs font-extrabold uppercase tracking-widest text-stone-500 dark:text-stone-400 mb-2">
            {dict.mcp_url_label || "Địa chỉ MCP"}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <code className="flex-1 min-w-0 break-all font-mono text-sm md:text-base text-stone-900 dark:text-stone-100 bg-stone-100 dark:bg-stone-800 px-3 py-2 rounded-sm select-all">
              {MCP_URL}
            </code>
            <CopyButton text={MCP_URL} dict={dict} />
          </div>
        </div>

        {/* How to add it, per client */}
        <ol className="grid gap-4 md:grid-cols-3">
          {clients.map((c, i) => (
            <li
              key={c.title}
              className="border-2 border-stone-200 dark:border-stone-800 rounded-sm p-4 flex flex-col gap-2"
            >
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 shrink-0 rounded-full bg-viet-red text-white text-xs font-extrabold flex items-center justify-center">
                  {i + 1}
                </span>
                <h4 className="font-extrabold text-stone-900 dark:text-stone-100">{c.title}</h4>
              </div>
              <p className="text-sm text-stone-600 dark:text-stone-400">{c.step}</p>
              {c.command && (
                <div className="mt-auto flex flex-col gap-2">
                  <code className="font-mono text-xs break-all bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 px-2 py-1.5 rounded-sm select-all">
                    {c.command}
                  </code>
                  <CopyButton text={c.command} dict={dict} className="self-start" />
                </div>
              )}
            </li>
          ))}
        </ol>

        {/* What the agent can do */}
        {tools.length > 0 && (
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-stone-500 dark:text-stone-400 mb-2">
              {dict.mcp_tools_title || "Công cụ AI có thể dùng"}
            </p>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {tools.map((t) => (
                <li
                  key={t.name}
                  className="border border-stone-200 dark:border-stone-800 rounded-sm px-3 py-2"
                >
                  <code className="font-mono text-xs font-bold text-viet-red">{t.name}</code>
                  <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">{t.desc}</p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* What to ask once connected */}
        {examples.length > 0 && (
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-stone-500 dark:text-stone-400 mb-2">
              {dict.mcp_examples_title || "Thử hỏi"}
            </p>
            <ul className="flex flex-wrap gap-2">
              {examples.map((ex) => (
                <li
                  key={ex}
                  className="text-sm italic text-stone-700 dark:text-stone-300 border border-stone-300 dark:border-stone-700 rounded-full px-3 py-1"
                >
                  “{ex}”
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-stone-500 dark:text-stone-500">{dict.mcp_note}</p>
      </motion.div>
    </section>
  );
}
