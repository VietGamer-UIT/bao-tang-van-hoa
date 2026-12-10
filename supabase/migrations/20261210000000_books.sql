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
  url text unique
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

-- -------------------------------------------------------------- book_pages
create table if not exists public.book_pages (
  book_id bigint not null references public.books (id) on delete cascade,
  page_no integer not null,   -- order of the image in the scan
  page_label text,            -- number printed on the page
  image_url text not null,
  content text not null default '',
  source text not null default 'ocr' check (source in ('ocr', 'llm', 'human')),
  -- ok: usable; review: do not quote without reading the image;
  -- no_text: blank page, plate or drawing
  status text not null default 'review' check (status in ('ok', 'review', 'no_text')),
  search tsvector generated always as (to_tsvector('simple', public.book_search_text(content))) stored,
  primary key (book_id, page_no)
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
-- words count more (IDF), words found in over a fifth of the pages are ignored.
-- Give several wordings, in the languages of the books:
--   select * from search_book_pages(array['rites funéraires', 'tang lễ', '喪禮']);
create or replace function public.search_book_pages(queries text[], in_book bigint default null, max_rows integer default 5)
returns table (
  book_id bigint, book_name text, page_no integer, page_label text,
  image_url text, content text, source text, status text, score real
)
language sql stable
set search_path = ''
as $$
  with terms as (
    -- phraseto: a run of Chinese characters or "brûle-parfums" is one term
    select distinct phraseto_tsquery('simple', public.book_search_text(w)) as term
    from unnest(queries[1:8]) as q, regexp_split_to_table(left(q, 200), '\s+') as w
  ),
  total as (select count(*)::real as n from public.book_pages),
  hits as materialized (
    select t.term, p.book_id, p.page_no
    from (select term from terms where numnode(term) > 0 limit 40) t
    join public.book_pages p on p.search @@ t.term
  ),
  weighted as (
    select h.term, ln(total.n / count(*)) as idf
    from hits h, total
    group by h.term, total.n
    having count(*) <= total.n / 5 or total.n < 50
  ),
  -- ts_rank has to read the whole page, so it only runs on the 200 best pages
  candidates as materialized (
    select h.book_id, h.page_no
    from hits h join weighted w using (term)
    where in_book is null or h.book_id = in_book
    group by h.book_id, h.page_no
    order by sum(w.idf) desc, h.book_id, h.page_no
    limit 200
  ),
  best as (
    select c.book_id, c.page_no, sum(w.idf * ts_rank(p.search, w.term))::real as score
    from candidates c
    join public.book_pages p using (book_id, page_no)
    cross join weighted w
    group by c.book_id, c.page_no
    order by score desc, c.book_id, c.page_no
    limit least(greatest(max_rows, 1), 20)
  )
  select p.book_id, b.name, p.page_no, p.page_label, p.image_url, p.content, p.source, p.status, best.score
  from best
  join public.book_pages p using (book_id, page_no)
  join public.books b on b.id = p.book_id
  order by best.score desc, p.book_id, p.page_no
$$;
grant execute on function public.search_book_pages(text[], bigint, integer) to anon, authenticated;
