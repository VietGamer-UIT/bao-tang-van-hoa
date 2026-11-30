-- Multilingual search keywords, generated in the admin page ("Tokenize").
-- Run once in the Supabase SQL editor (or `supabase db push`).
--
-- keywords_i18n: { "en": "...", "fr": "...", "zh": "...", "ja": "...", "ko": "..." }
--   Machine translations of "name. short_description", editable by hand.
--   Indexed by lib/search.ts so a query in any language can match an artifact
--   whose content is only in Vietnamese.
-- keywords_hash: hash of the name / short description the keywords were made
--   from (lib/adminTypes.ts keywordsHash). A mismatch marks them stale.

alter table public.artifacts
  add column if not exists keywords_i18n jsonb not null default '{}'::jsonb,
  add column if not exists keywords_hash text;

alter table public.artifacts
  drop constraint if exists artifacts_keywords_i18n_is_object;
alter table public.artifacts
  add constraint artifacts_keywords_i18n_is_object
  check (jsonb_typeof(keywords_i18n) = 'object');

-- ------------------------------------------------- admin_save_artifact(p)
-- Same as in 20261129000000_admin.sql, plus keywords_i18n / keywords_hash
-- (saved only when the keys are present in p).
create or replace function public.admin_save_artifact(p jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.artifacts;
  v_id bigint := nullif(p->>'id', '')::bigint;
  v_ids bigint[];
begin
  -- Casts every field (text[], numeric[], enum status...) to the column type
  r := jsonb_populate_record(null::public.artifacts, p);

  if v_id is null then
    insert into public.artifacts (
      name, short_description, description, main_image_url,
      supporting_image_urls, author, contributor, artifact_date,
      location, coordinates, colors, status, keywords_i18n, keywords_hash
    ) values (
      r.name, r.short_description, r.description, r.main_image_url,
      r.supporting_image_urls, r.author, r.contributor, r.artifact_date,
      r.location, r.coordinates, r.colors, r.status,
      coalesce(r.keywords_i18n, '{}'::jsonb), r.keywords_hash
    )
    returning id into v_id;
  else
    update public.artifacts set
      name = r.name,
      short_description = r.short_description,
      description = r.description,
      main_image_url = r.main_image_url,
      supporting_image_urls = r.supporting_image_urls,
      author = r.author,
      contributor = r.contributor,
      artifact_date = r.artifact_date,
      location = r.location,
      coordinates = r.coordinates,
      colors = r.colors,
      status = r.status
    where id = v_id;
    if not found then
      raise exception 'Artifact % not found', v_id;
    end if;

    if p ? 'keywords_i18n' then
      update public.artifacts set
        keywords_i18n = coalesce(r.keywords_i18n, '{}'::jsonb),
        keywords_hash = r.keywords_hash
      where id = v_id;
    end if;
  end if;

  if p ? 'category_ids' then
    v_ids := array(select distinct jsonb_array_elements_text(p->'category_ids')::bigint);
    delete from public.artifact_category
      where artifact_id = v_id and category_id <> all (v_ids);
    insert into public.artifact_category (artifact_id, category_id)
      select v_id, c from unnest(v_ids) as c
      where not exists (
        select 1 from public.artifact_category ac
        where ac.artifact_id = v_id and ac.category_id = c
      );
  end if;

  if p ? 'collection_ids' then
    v_ids := array(select distinct jsonb_array_elements_text(p->'collection_ids')::bigint);
    delete from public.artifact_collection
      where artifact_id = v_id and collection_id <> all (v_ids);
    insert into public.artifact_collection (artifact_id, collection_id)
      select v_id, c from unnest(v_ids) as c
      where not exists (
        select 1 from public.artifact_collection ac
        where ac.artifact_id = v_id and ac.collection_id = c
      );
  end if;

  return v_id;
end;
$$;

revoke execute on function public.admin_save_artifact(jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_artifact(jsonb) to service_role;
