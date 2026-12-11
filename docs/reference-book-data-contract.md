# Reference-book data contract

## Purpose and language classification

This document defines the required export fields and their destination database columns for reference books. It is a **data contract**, not a universal importer specification. Each book may have a different digitization source, page structure, file naming convention or transcription quality. Build source-specific extraction for the selected title, then map its output to this contract.

The primary text language of each book must be exactly:

- `fr`: French
- `vi`: Vietnamese

The current collection is expected to be approximately 60% French and 40% Vietnamese. This is an estimate about the collection, not a schema constraint or a per-book ratio. Han-script characters may appear in supplementary notes or annotations. They do not make a French or Vietnamese book a Han-language book and must not determine the `language` field.

## 1. Book-level record: `public.books`

One row represents one book.

| Database column | Required | Export rule |
| --- | --- | --- |
| `name` | Yes | Published title as printed/source-provided. Preserve the source title; do not replace it with an invented translation. |
| `translated_name` | No | A known translated/display title. Leave null when no reliable translation is available. |
| `author` | No | Author/editor as supplied by the source. Preserve the source form; leave null when unknown. |
| `publish_date` | No | Publication date/year as text. Preserve ranges and uncertainty instead of inventing an exact date. |
| `url` | Recommended | Stable source or catalogue URL. The schema allows null; use a canonical URL when available. |
| `language` | Yes | Primary text language, exactly `fr` or `vi`. Ignore occasional quotations, notes and annotations when classifying the book. |

Postgres generates `id`. Do not export or assign it manually. Insert/upsert the parent book first and use its returned ID as `book_id` for the page rows.

## 2. Page-level record: `public.book_pages`

One row represents one scanned page/leaf. Preserve the scan's stable order. Include blank leaves, plates or illustrations when they occupy a position in the scan, so later page references do not shift.

| Database column | Required | Export rule |
| --- | --- | --- |
| `book_id` | Yes on insert | Generated ID of the parent `books` row. |
| `language` | Yes | Must exactly match the parent book's primary language (`fr` or `vi`). A composite foreign key enforces this relationship. |
| `page_no` | Yes | Stable zero-based order in the scanned sequence. It is a storage identity, not necessarily the printed page number. Keep it stable across re-imports. |
| `page_label` | No | Printed page number/label, such as Roman numerals. Keep as text and separate from `page_no`. |
| `image_url` | Yes | Stable URL for the corresponding page image. Store the URL, not the image binary. |
| `content` | Yes | UTF-8 transcription normalized to Unicode NFC. Use an empty string when no transcription is available. Do not fabricate, translate, modernize or merge text across pages. |
| `source` | Yes | Provenance of the stored text: one of `ocr`, `tesseract`, `llm` or `human`. Select the value that describes how the current transcription was produced. |
| `status` | Yes | One of `ok`, `review` or `no_text`; apply the rules below. |
| `has_han` | Yes | Boolean visual annotation indicating whether Han-script characters are present on the page. It is independent of the book's primary language and of OCR/transcription success. |

The generated `search` vector is maintained by Postgres. Do not export or insert it.

### Status rules

- `ok`: the transcription is usable and has been checked against the corresponding page image. An OCR confidence score or automated text heuristic alone is not enough to mark a page `ok`.
- `review`: text exists or may exist, but the transcription is incomplete, uncertain or not sufficiently verified. Inspect the image before quoting the text.
- `no_text`: the page is genuinely blank or contains no readable body text (for example, an illustration or plate). An OCR failure, corrupted output or illegible text is not proof that a page has no text; use `review` in those cases.

### Han-script annotation rules

- Set `has_han = true` when Han-script characters are visibly present on the page, including supplementary notes or annotations.
- This flag is only a visual hint. It does not mean the Han-script text has been transcribed, indexed, translated or correctly interpreted.
- Do not infer `books.language` from `has_han`. A French or Vietnamese book remains `fr` or `vi` when Han characters occur only as supplementary material.
- The schema has no “not checked” state. Before visual inspection, `false` means only “not recorded as present”; it must not be represented as a visually confirmed absence.

## 3. Per-book ingestion and validation

For each selected title:

1. **Inspect the source.** Identify the canonical book record, image URL pattern, page ordering, printed labels, OCR/transcription availability and source-specific quirks.
2. **Prepare the book row.** Export known metadata only and set the primary language to `fr` or `vi`.
3. **Prepare page rows.** Map each scanned leaf to a stable `page_no`; store its printed label separately; preserve its matching image URL; normalize transcription text to NFC; record the correct provenance.
4. **Review quality.** Distinguish genuine no-text pages from OCR failures. Keep uncertain or unverified text at `review`. Visually inspect pages before assigning `ok`; annotate Han-script presence separately.
5. **Validate before writing.** Check required fields, unique `page_no` values within the book, parent/page language consistency, allowed enum values, and correct treatment of blank/illustration pages.
6. **Insert or update.** Use `(book_id, page_no)` as the idempotent page identity. Re-running ingestion must not create duplicate page rows or silently reorder existing pages.
7. **Protect verified text.** Automated extraction must not overwrite `human` transcriptions. Replacing reviewed/manual content requires an explicit review decision.
8. **Verify retrieval.** Test representative queries in the book's primary language against the loaded pages and inspect returned image URLs.

Do not assume all books are available from Archive.org or that different providers expose equivalent metadata, OCR or page labels. Implement only the source-specific extraction required for the selected title.

## 4. Rights and access

The migration grants `anon` and `authenticated` read access and revokes their direct write privileges. Writes must run through a trusted administrative process using server-side credentials. Never expose a Supabase service/secret key in browser code or a public repository.

Before storing full-page transcriptions, check the rights and terms applicable to the specific book and digitized source. Public availability of an image or OCR file does not automatically grant permission to republish its full text. When rights are unclear, do not load full text until the issue is resolved.

## 5. Explicitly out of scope

This contract does not ship:

- a universal Archive.org or multi-source importer;
- a generic OCR/Tesseract orchestration tool;
- generic translation or Han-script OCR/transcription;
- an MCP tool or AI agent for searching reference books;
- website pages or UI for browsing the reference-book tables.

Those are separate, source- or product-specific phases and must be scoped independently.
