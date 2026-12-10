-- Reference books, page by page: text for searching, image url for checking.
-- Run once in the Supabase SQL editor (or `supabase db push`).
-- Design and measurements: README.md, "Reference books"

create extension if not exists unaccent with schema extensions;

-- ------------------------------------------------------------------- books
create table if not exists public.books (
  id bigint generated always as identity primary key,
  name text not null,
  translated_name text,
  author text,
  publish_date text, -- text: "1904", "1914 - 1944"
  url text unique,
  language text not null check (language in ('fr', 'vi')), -- main language of the text
  unique (id, language)
);

-- -------------------------------------------------------- book_search_text(t)
-- One spelling for indexing and for queries:
--   colonial "Phu'o'ng" = "Phương" = "phuong" (but not the French "qu'on")
--   every Chinese / Nôm character is a word of its own
create or replace function public.book_search_text(t text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select regexp_replace(
    lower(extensions.unaccent('extensions.unaccent'::regdictionary,
      regexp_replace(normalize(t, NFC), '(o|(?<!q)u)[''’]', '\1', 'gi'))),
    '([\u3400-\u9fff\uf900-\ufaff\U00020000-\U0003134f])', ' \1 ', 'g')
$$;

-- French: stop words and stems ("funéraires" = "funéraire"). Vietnamese words do
-- not inflect: 'simple', without accents (book_search_text removes them).
create or replace function public.book_search_config(language text)
returns regconfig
language sql immutable parallel safe
set search_path = ''
as $$
  select case language when 'fr' then 'pg_catalog.french'::regconfig else 'pg_catalog.simple'::regconfig end
$$;

-- -------------------------------------------------------------- book_pages
create table if not exists public.book_pages (
  book_id bigint not null,
  language text not null,     -- always the language of the book: the index needs it here
  page_no integer not null,   -- order of the image in the scan
  page_label text,            -- number printed on the page
  image_url text not null,
  content text not null default '',
  -- ocr: came with the scan; tesseract: read again by scripts/import-book.mjs
  source text not null default 'ocr' check (source in ('ocr', 'tesseract', 'llm', 'human')),
  -- ok: usable; review: do not quote without reading the image;
  -- no_text: blank page, plate or drawing
  status text not null default 'review' check (status in ('ok', 'review', 'no_text')),
  -- Chinese / Nôm characters are printed on the page; the OCR does not read them.
  -- Found automatically on pages of text, often missed in drawings (see status)
  has_han boolean not null default false,
  search tsvector generated always as (
    to_tsvector(public.book_search_config(language), public.book_search_text(content))
  ) stored,
  primary key (book_id, page_no),
  foreign key (book_id, language) references public.books (id, language) on update cascade on delete cascade
);

create index if not exists book_pages_search_idx on public.book_pages using gin (search);

-- ------------------------------------------------------------------ access
-- Same rule as the artifacts: everyone reads, only the secret key writes.
alter table public.books enable row level security;
alter table public.book_pages enable row level security;
revoke insert, update, delete, truncate on public.books, public.book_pages from anon, authenticated;
grant select on public.books, public.book_pages to anon, authenticated;
drop policy if exists "Public read" on public.books;
create policy "Public read" on public.books for select to anon, authenticated using (true);
drop policy if exists "Public read" on public.book_pages;
create policy "Public read" on public.book_pages for select to anon, authenticated using (true);

-- ------------------------------------ search_book_pages(queries, book, max)
-- Ranked like a web search engine: a page may match any of the words, rare
-- words count more (IDF). Words found in over a fifth of the pages only count
-- when the query has no other word.
-- Give several wordings, in the languages of the books:
--   select * from search_book_pages(array['rites funéraires', 'tang lễ', '喪禮']);
create or replace function public.search_book_pages(queries text[], in_book bigint default null, max_rows integer default 5)
returns table (
  book_id bigint, book_name text, page_no integer, page_label text,
  image_url text, content text, source text, status text, has_han boolean, score real
)
language sql stable
set search_path = ''
as $$
  with terms as (
    -- phraseto: a run of Chinese characters or "brûle-parfums" is one term
    -- Every word is searched in both languages, each with its own rules
    select distinct l as language, phraseto_tsquery(public.book_search_config(l), public.book_search_text(w)) as term
    from unnest(queries[1:8]) as q, regexp_split_to_table(left(q, 200), '\s+') as w, unnest(array['fr', 'vi']) as l
  ),
  -- Through books: counting on the primary key alone, without reading the pages
  total as (
    select b.language, count(*)::real as n
    from public.books b join public.book_pages p on p.book_id = b.id
    group by b.language
  ),
  hits as materialized (
    select t.language, t.term, p.book_id, p.page_no
    from (select * from terms where numnode(term) > 0 limit 80) t
    -- offset 0: one index lookup per word; otherwise Postgres may read every page
    cross join lateral (
      select b.book_id, b.page_no from public.book_pages b
      where b.search @@ t.term and b.language = t.language offset 0
    ) p
  ),
  found as materialized (
    select h.language, h.term, ln(1 + total.n / count(*)) as idf, count(*) > total.n / 5 as is_common
    from hits h join total using (language)
    group by h.language, h.term, total.n
  ),
  weighted as (
    select language, term, idf from found
    where not is_common or not exists (select from found where not is_common)
  ),
  -- ts_rank has to read the whole page, so it only runs on the 200 best pages
  candidates as materialized (
    select h.book_id, h.page_no
    from hits h join weighted w using (language, term)
    where in_book is null or h.book_id = in_book
    group by h.book_id, h.page_no
    order by sum(w.idf) desc, h.book_id, h.page_no
    limit 200
  ),
  best as (
    select c.book_id, c.page_no, sum(w.idf * ts_rank(p.search, w.term))::real as score
    from candidates c
    join public.book_pages p using (book_id, page_no)
    join weighted w using (language)
    group by c.book_id, c.page_no
    order by score desc, c.book_id, c.page_no
    limit least(greatest(max_rows, 1), 20)
  )
  select p.book_id, b.name, p.page_no, p.page_label, p.image_url, p.content, p.source, p.status, p.has_han, best.score
  from best
  join public.book_pages p using (book_id, page_no)
  join public.books b on b.id = p.book_id
  order by best.score desc, p.book_id, p.page_no
$$;
grant execute on function public.search_book_pages(text[], bigint, integer) to anon, authenticated;
