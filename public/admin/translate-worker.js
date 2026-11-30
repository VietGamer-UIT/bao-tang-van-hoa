// Admin "Tokenize" tool: Vietnamese -> en / fr / zh / ja / ko, in the browser.
// Loaded as a module worker by app/admin/_components/tools.ts. Not bundled by
// Next: Transformers.js comes from the CDN, the model from Hugging Face, and
// both are cached by the browser after the first run (~900 MB, admin only).
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

env.allowLocalModels = false;

const MODEL = "Xenova/nllb-200-distilled-600M";
const TARGETS = { en: "eng_Latn", fr: "fra_Latn", zh: "zho_Hans", ja: "jpn_Jpan", ko: "kor_Hang" };

let translator = null;

function load() {
  if (!translator) {
    const files = {};
    translator = pipeline("translation", MODEL, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (p) => {
        if (p.status !== "progress" || !p.total) return;
        files[p.file] = { loaded: p.loaded, total: p.total };
        const all = Object.values(files);
        const loaded = all.reduce((s, f) => s + f.loaded, 0);
        const total = all.reduce((s, f) => s + f.total, 0);
        self.postMessage({ type: "status", text: `Downloading model… ${Math.round((loaded / total) * 100)}% of ${Math.round(total / 1e6)} MB` });
      },
    }).then((t) => {
      self.postMessage({ type: "status", text: `Model ready (${self.crossOriginIsolated ? "multi-threaded" : "single-threaded"})` });
      return t;
    });
    translator.catch(() => (translator = null)); // allow a retry
  }
  return translator;
}

self.onmessage = async ({ data }) => {
  const { id, text } = data;
  try {
    const t = await load();
    const out = {};
    for (const [lang, code] of Object.entries(TARGETS)) {
      const [r] = await t(text, { src_lang: "vie_Latn", tgt_lang: code, max_new_tokens: 200 });
      out[lang] = (r?.translation_text || "").trim();
    }
    self.postMessage({ type: "result", id, out });
  } catch (err) {
    self.postMessage({ type: "error", id, message: String(err?.message || err) });
  }
};
