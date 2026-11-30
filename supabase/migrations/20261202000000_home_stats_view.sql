-- Home page statistics, computed in the database (not by fetching every row).
-- Run once in the Supabase SQL editor (or `supabase db push`).
--
-- An artifact is PUBLIC (counted, listed, searchable) when:
--   1. status = 'ACTIVE'
--   2. name has at least one non-blank character
--   3. main_image_url has at least one non-blank character
--   4. it belongs to at least one category
-- This must stay in sync with fetchArtifactPage() in lib/serverArtifacts.ts.
--
-- security_invoker: the views run with the caller's privileges and RLS, so
-- they never expose more than the underlying tables already do.

-- ------------------------------------------------------- public_artifacts_v
create or replace view public.public_artifacts_v
with (security_invoker = true) as
select a.id
from public.artifacts a
where a.status = 'ACTIVE'
  -- '\S' = any non-whitespace character; false for NULL, '' and '   '
  and a.name ~ '\S'
  and a.main_image_url ~ '\S'
  and exists (
    select 1 from public.artifact_category ac where ac.artifact_id = a.id
  );

-- ----------------------------------------------------------- home_stats_v
-- Exactly one row:
--   total           number of public artifacts
--   category_counts { "<category_id>": <number of public artifacts>, ... }
create or replace view public.home_stats_v
with (security_invoker = true) as
select
  (select count(*) from public.public_artifacts_v) as total,
  coalesce(
    (
      select jsonb_object_agg(c.category_id, c.artifact_count)
      from (
        select ac.category_id, count(distinct ac.artifact_id) as artifact_count
        from public.artifact_category ac
        join public.public_artifacts_v p on p.id = ac.artifact_id
        group by ac.category_id
      ) c
    ),
    '{}'::jsonb
  ) as category_counts;

-- Read-only for the site (publishable key = anon). With security_invoker the
-- caller also needs SELECT on public_artifacts_v, which home_stats_v reads.
revoke all on public.public_artifacts_v, public.home_stats_v from anon, authenticated;
grant select on public.public_artifacts_v, public.home_stats_v to anon, authenticated;
