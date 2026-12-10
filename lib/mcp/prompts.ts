/**
 * Prompts of the public MCP server: ready-made requests the visitor picks in
 * their own agent. Both start from build_concept_brief, so that the work is
 * written from real artifacts and cites them.
 */

import { locales } from "@/lib/lang";
import { cleanText } from "@/lib/filterValidation";
import { VIDEO_FORMAT } from "./conceptBrief";

export const MAX_TOPIC_LENGTH = 200;

type PromptDef = {
  name: string;
  title: string;
  description: string;
  purpose: "game" | "video";
  steps: string[];
};

const PROMPT_ARGUMENTS = [
  {
    name: "topic",
    description: 'Subject in Vietnamese, with accents, 2-4 words work best (e.g. "trống đồng")',
    required: true,
  },
  { name: "locale", description: `Language of the result: ${locales.join(", ")} (default vi)`, required: false },
];

export const PROMPTS: PromptDef[] = [
  {
    name: "create_culture_game",
    title: "Create a culture game",
    description: "Design a game about Vietnamese culture from real artifacts of the archive.",
    purpose: "game",
    steps: [
      "Design the game: pitch, core loop, 3-5 mechanics, setting, characters, and a first level or quest.",
      "Derive every mechanic and setting detail from a fact, and name its artifact next to it as [name](url).",
      'End with a "Chuyện thật" (true story) section listing the facts used, and a separate list of what is fictional.',
    ],
  },
  {
    name: "create_short_video",
    title: "Create a short video",
    description: "Write a short video script about Vietnamese culture from real artifacts of the archive.",
    purpose: "video",
    steps: [
      `Write a 100-120 second script in this order: ${VIDEO_FORMAT}.`,
      "The rule or custom must come from a fact. If the facts contain none, say so and suggest another topic instead of making one up.",
      "For each beat give the visuals and the voice-over.",
      'In "Chuyện thật", tell what is real, link each artifact as [name](url), and say which characters are fictional.',
    ],
  },
];

/** The message of a prompt, or undefined when the required topic is missing. */
export function promptText(prompt: PromptDef, args: Record<string, unknown>): string | undefined {
  const topic = cleanText(args.topic, MAX_TOPIC_LENGTH);
  if (!topic) return undefined;
  const locale = typeof args.locale === "string" && locales.includes(args.locale) ? args.locale : "vi";
  const call = JSON.stringify({ topic, purpose: prompt.purpose, locale });
  const steps = [
    `Call build_concept_brief with ${call} before writing anything.`,
    "Drop the artifacts that are not really about the topic. If no useful fact is left, call the tool again with another Vietnamese wording; if that fails too, stop and say so.",
    "Create only from the returned facts and follow every item of usage_rules.",
    ...prompt.steps,
  ];
  return `${prompt.description}\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\nWrite the result in the language "${locale}".`;
}

export const promptList = () =>
  PROMPTS.map(({ name, title, description }) => ({ name, title, description, arguments: PROMPT_ARGUMENTS }));
