/**
 * Imports a book of archive.org, page by page, into books / book_pages.
 *
 *   node scripts/import-book.mjs <archive.org id> --lang fr|vi          report only
 *   node --env-file=.env scripts/import-book.mjs <id> --lang fr --save  + write
 *     --translated "Tang lễ của người An Nam"   Vietnamese title
 *     --text pages.json   [{ "page_no": 210, "content": "...", "source": "human" }]:
 *                         better transcriptions, replacing the OCR of those pages
 *
 * Pages whose OCR fails the checks are read again by Tesseract, on this
 * computer and free of charge. It needs the languages fra, vie and chi_tra:
 *   https://tesseract-ocr.github.io/tessdoc/Installation.html
 * Not in the PATH: set TESSERACT to the program, TESSDATA_PREFIX to the languages.
 *
 * --save needs SUPABASE_URL and SUPABASE_SECRET_KEY. Running it again updates
 * the same rows. Pages already transcribed (llm / human) are never overwritten
 * by the OCR. Design: README.md, "Reference books"
 */

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { gunzipSync } from "node:zlib";
import { parseArgs } from "node:util";

// ------------------------------------------------------------------ checks
/** Frequent words: about 40% of real prose, almost none of a misread page. */
const COMMON_WORDS = {
  fr: "de la le les et des du un une que qui dans est en sur par pour au aux ce cette ces se sa son ses il ils elle on ne pas plus ou où avec sont à été comme leur leurs d l qu",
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
  if (share(text.match(ACCENTED[lang]), (text.match(/\p{L}/gu) || []).length) < 0.01) {
    reasons.push("accents lost");
  }
  if (share(text.match(NOISE), text.replace(/\s/g, "").length) > 0.005) reasons.push("symbols");
  return { status: reasons.length > 0 ? "review" : "ok", reasons };
}

// ------------------------------------------------------------- archive.org
async function download(url, tries = 3) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return Buffer.from(await res.arrayBuffer());
  } catch (e) {
    if (tries <= 1) throw e;
    await new Promise((resolve) => setTimeout(resolve, 5000)); // archive.org is often busy
    return download(url, tries - 1);
  }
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

// --------------------------------------------------------------- Tesseract
/** Runs Tesseract on an image (Buffer). One thread each: pages run in parallel. */
function tesseract(args, image) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.TESSERACT || "tesseract", args, {
      env: { ...process.env, OMP_THREAD_LIMIT: "1" },
    });
    const out = [];
    let err = "";
    child.stdout.on("data", (d) => out.push(d));
    child.stderr.on("data", (d) => (err += d));
    child.stdin.on("error", () => {}); // reported by "close"
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(Buffer.concat(out).toString("utf8")) : reject(new Error(`tesseract: ${err.trim()}`)),
    );
    child.stdin.end(image);
  });
}

async function checkTesseract() {
  const langs = await tesseract(["--list-langs"]).catch((e) => e.message);
  const missing = ["fra", "vie", "chi_tra"].filter((l) => !new RegExp(`^${l}\\s*$`, "m").test(langs));
  if (missing.length > 0) {
    throw new Error(`Tesseract with the languages fra, vie and chi_tra is needed (missing: ${missing.join(", ")}). See the top of this file.`);
  }
}

/** Words of Tesseract's TSV output: text, confidence, position and line. */
const readWords = (tsv) =>
  tsv
    .split("\n")
    .map((row) => row.trimEnd().split("\t"))
    .filter((c) => c[0] === "5" && c[11]?.trim())
    .map(([, , block, par, line, , x, y, w, h, confidence, text]) => ({
      text, x: +x, y: +y, w: +w, h: +h, confidence: +confidence, par: `${block}.${par}`, line: `${block}.${par}.${line}`,
    }));

/** The words as plain text: one line per printed line, a blank line between paragraphs. */
const toText = (words) =>
  words
    .map((w, i) => {
      const last = words[i - 1];
      return (!last ? "" : last.line === w.line ? " " : last.par === w.par ? "\n" : "\n\n") + w.text;
    })
    .join("")
    .normalize("NFC");

/**
 * True when Tesseract sees a Chinese character where it does not read Latin
 * letters. Dashes and capitals are often taken for 一, 人, 了...: not counted.
 */
export function hasHan(hanWords, latinWords) {
  const latin = latinWords.filter((w) => w.confidence >= 70 && /[\p{L}\p{N}]/u.test(w.text));
  return hanWords.some((w) => {
    if (w.confidence < 70 || !/(?![一二三人入了])\p{Script=Han}/u.test(w.text)) return false;
    const [x, y] = [w.x + w.w / 2, w.y + w.h / 2];
    return !latin.some((l) => x > l.x && x < l.x + l.w && y > l.y && y < l.y + l.h);
  });
}

/** Looks for Chinese characters on the image, and reads a weak page again. */
async function scanPage(page, lang) {
  const image = await download(page.image_url);
  const [latin, han] = (
    await Promise.all(
      ["fra+vie", "chi_tra"].map((l) => tesseract(["stdin", "stdout", "-l", l, "-c", "tessedit_create_tsv=1"], image)),
    )
  ).map(readWords);
  page.has_han = hasHan(han, latin) || /\p{Script=Han}/u.test(page.content);

  const old = checkPage(page.content, lang);
  if (page.source !== "ocr" || old.status !== "review") return;
  const content = toText(latin);
  // Tesseract is not always better: on a tie it wins, the first OCR failed
  if (checkPage(content, lang).reasons.length <= old.reasons.length) Object.assign(page, { content, source: "tesseract" });
}

// ---------------------------------------------------------------- database
async function save(book, pages) {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
  if (!url || !key) throw new Error("--save needs SUPABASE_URL and SUPABASE_SECRET_KEY");
  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(url, key, { auth: { persistSession: false } });

  const { data, error } = await db.from("books").upsert(book, { onConflict: "url" }).select("id").single();
  if (error) throw new Error(`books: ${error.message}`);
  const done = await db.from("book_pages").select("page_no").eq("book_id", data.id).in("source", ["llm", "human"]);
  if (done.error) throw new Error(`book_pages: ${done.error.message}`);
  const transcribed = new Set(done.data.map((p) => p.page_no));
  const rows = pages
    .filter((p) => ["llm", "human"].includes(p.source) || !transcribed.has(p.page_no))
    .map((p) => ({ ...p, book_id: data.id, language: book.language }));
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
  await checkTesseract();
  const { book, pages } = await readArchiveBook(id);
  book.language = values.lang;
  if (values.translated) book.translated_name = values.translated;

  const better = new Map((values.text ? JSON.parse(readFileSync(values.text, "utf8")) : []).map((p) => [p.page_no, p]));
  for (const page of pages) {
    const t = better.get(page.page_no);
    if (t) Object.assign(page, { content: t.content.normalize("NFC"), source: t.source || "llm" });
  }
  const queue = [...pages];
  let done = 0;
  const worker = async () => {
    for (let page = queue.shift(); page; page = queue.shift()) {
      await scanPage(page, values.lang);
      if (++done % 50 === 0) console.log(`${done} of ${pages.length} pages read`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, Math.ceil(availableParallelism() / 2)) }, worker));

  const counts = {};
  const count = (key) => (counts[key] = (counts[key] || 0) + 1);
  const review = [];
  for (const page of pages) {
    const { status, reasons } = checkPage(page.content, values.lang);
    // A transcription was made from the image: symbols and lists are expected there
    page.status = better.has(page.page_no) && status === "review" && !reasons.includes("accents lost") ? "ok" : status;
    count(page.status);
    if (page.source === "tesseract") count("read again by Tesseract");
    if (page.has_han) count("with Chinese characters");
    if (page.status === "review") review.push(page.page_no);
  }
  console.log(`${book.name} (${book.author}, ${book.publish_date}): ${pages.length} pages`);
  console.table(counts);
  console.log("Still weak, read the image:", review.join(" ") || "none");
  if (values.save) await save(book, pages);
}

if (process.argv[1]?.endsWith("import-book.mjs")) await main();
