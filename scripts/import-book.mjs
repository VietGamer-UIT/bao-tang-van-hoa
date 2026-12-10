/**
 * Imports a book of archive.org, page by page, into books / book_pages.
 *
 *   node scripts/import-book.mjs <archive.org id> --lang fr            report only
 *   node --env-file=.env scripts/import-book.mjs <id> --lang fr --save  + write
 *     --translated "Tang lễ của người An Nam"   Vietnamese title
 *     --text pages.json   [{ "page_no": 210, "content": "...", "source": "llm" }]:
 *                         better transcriptions, replacing the OCR of those pages
 *
 * --save needs SUPABASE_URL and SUPABASE_SECRET_KEY. Running it again updates
 * the same rows. Pages already transcribed (llm / human) are never overwritten
 * by the OCR. Design: README.md, "Reference books"
 */

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { parseArgs } from "node:util";

// ------------------------------------------------------------------ checks
/** Frequent words: about 40% of real prose, almost none of a misread page. */
const COMMON_WORDS = {
  fr: "de la le les et des du un une que qui dans est en sur par pour au aux ce cette ces se sa son ses il ils elle on ne pas plus ou où avec sont à été comme leur leurs d l qu",
  en: "the of and a an to in is are was were be it its that this which by with for from as at on or not they their he his have has had but all",
  vi: "và của là các những một có được trong cho với không người này đó khi thì mà ở ra từ đến như cũng về theo lại nên vào để",
};
const ACCENTED = { fr: /[éèêëàâùûîïôçœ]/gi, vi: /[ăâđêôơưáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵ]/gi };
const NOISE = /[\^~|\\<>{}■•#%*_=§]/g;

const share = (part, whole) => (part ? part.length : 0) / Math.max(1, whole);

/** "no_text" (blank, plate, drawing), "ok", or the reasons why a page must be read again. */
export function checkPage(text, lang) {
  const words = text.toLowerCase().match(/\p{L}+/gu) || [];
  if (words.length < 20) return { status: "no_text", reasons: [] };
  const common = new Set(COMMON_WORDS[lang].split(" "));
  const reasons = [];
  if (share(words.filter((w) => common.has(w)), words.length) < 0.25) reasons.push("not prose");
  if (ACCENTED[lang] && share(text.match(ACCENTED[lang]), (text.match(/\p{L}/gu) || []).length) < 0.01) {
    reasons.push("accents lost");
  }
  if (share(text.match(NOISE), text.replace(/\s/g, "").length) > 0.005) reasons.push("symbols");
  return { status: reasons.length > 0 ? "review" : "ok", reasons };
}

// ------------------------------------------------------------- archive.org
async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

const first = (v) => (Array.isArray(v) ? v[0] : v);

async function readArchiveBook(id) {
  const base = `https://archive.org/download/${id}`;
  const [meta, text, index, numbers] = await Promise.all([
    download(`https://archive.org/metadata/${id}`).then(JSON.parse),
    download(`${base}/${id}_hocr_searchtext.txt.gz`).then((b) => gunzipSync(b).toString("utf8")),
    download(`${base}/${id}_hocr_pageindex.json.gz`).then((b) => JSON.parse(gunzipSync(b))),
    download(`${base}/${id}_page_numbers.json`).then(JSON.parse),
  ]);
  const labels = new Map(numbers.pages.map((p) => [p.leafNum, p.pageNumber]));
  return {
    book: {
      name: first(meta.metadata.title),
      author: first(meta.metadata.creator) || null,
      publish_date: first(meta.metadata.date) || null,
      url: `https://archive.org/details/${id}`,
    },
    // Leaves without a label entry are hidden by archive.org (covers, test cards).
    // Their url uses the leaf number: /page/n40 counts visible pages only.
    pages: index
      .map(([start, end], leaf) => ({
        page_no: leaf,
        page_label: labels.get(leaf) || null,
        image_url: `${base}/page/leaf${leaf}_w1200.jpg`,
        content: text.slice(start, end).replace(/[^\S\n]+/g, " ").trim(),
        source: "ocr",
      }))
      .filter((p) => labels.has(p.page_no)),
  };
}

// ---------------------------------------------------------------- database
async function save(book, pages) {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
  if (!url || !key) throw new Error("--save needs SUPABASE_URL and SUPABASE_SECRET_KEY");
  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(url, key, { auth: { persistSession: false } });

  const { data, error } = await db.from("books").upsert(book, { onConflict: "url" }).select("id").single();
  if (error) throw new Error(`books: ${error.message}`);
  const done = await db.from("book_pages").select("page_no").eq("book_id", data.id).neq("source", "ocr");
  if (done.error) throw new Error(`book_pages: ${done.error.message}`);
  const transcribed = new Set(done.data.map((p) => p.page_no));
  const rows = pages
    .filter((p) => p.source !== "ocr" || !transcribed.has(p.page_no))
    .map((p) => ({ ...p, book_id: data.id }));
  for (let i = 0; i < rows.length; i += 100) {
    const res = await db.from("book_pages").upsert(rows.slice(i, i + 100), { onConflict: "book_id,page_no" });
    if (res.error) throw new Error(`book_pages ${i}: ${res.error.message}`);
  }
  console.log(`Saved book ${data.id}: ${rows.length} pages written, ${pages.length - rows.length} kept.`);
}

// -------------------------------------------------------------------- main
async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      lang: { type: "string" },
      translated: { type: "string" },
      text: { type: "string" },
      save: { type: "boolean" },
    },
  });
  const id = positionals[0];
  if (!/^[\w.-]+$/.test(id || "") || !COMMON_WORDS[values.lang]) {
    throw new Error(`Usage: node scripts/import-book.mjs <archive.org id> --lang ${Object.keys(COMMON_WORDS).join("|")}`);
  }
  const { book, pages } = await readArchiveBook(id);
  if (values.translated) book.translated_name = values.translated;

  const better = new Map((values.text ? JSON.parse(readFileSync(values.text, "utf8")) : []).map((p) => [p.page_no, p]));
  const counts = {};
  const review = [];
  for (const page of pages) {
    const t = better.get(page.page_no);
    if (t) Object.assign(page, { content: t.content.normalize("NFC"), source: t.source || "llm" });
    const { status, reasons } = checkPage(page.content, values.lang);
    // A transcription was made from the image: symbols and lists are expected there
    page.status = t && status === "review" && !reasons.includes("accents lost") ? "ok" : status;
    for (const key of [page.status, ...(page.status === "review" ? reasons : [])]) counts[key] = (counts[key] || 0) + 1;
    if (page.status === "review") review.push(page.page_no);
  }
  console.log(`${book.name} (${book.author}, ${book.publish_date}): ${pages.length} pages`);
  console.table(counts);
  console.log("To read again:", review.join(" ") || "none");
  if (values.save) await save(book, pages);
}

if (process.argv[1]?.endsWith("import-book.mjs")) await main();
