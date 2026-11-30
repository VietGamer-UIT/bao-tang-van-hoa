-- Optimistic locking for the admin page: no silent overwrite when two admins
-- (or an admin and a batch tool) edit the same row.
--
-- updated_at changes on EVERY update of the row (trigger), whatever the path:
-- dialog Submit, batch tools, Supabase dashboard.
-- The admin sends back the updated_at it loaded ("expected_updated_at"). If the
-- row changed since, the save functions raise SQLSTATE PT409, which PostgREST
-- turns into HTTP 409. "force": true skips the check (admin chose to overwrite).

alter table public.artifacts
  add column if not exists updated_at timestamptz not null default now();
alter table public.collections
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists artifacts_set_updated_at on public.artifacts;
create trigger artifacts_set_updated_at
  before update on public.artifacts
  for each row execute function public.set_updated_at();

drop trigger if exists collections_set_updated_at on public.collections;
create trigger collections_set_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

-- ------------------------------------------------- admin_save_artifact(p)
-- As in 20261130000000_keywords_i18n.sql, plus the version check:
-- p.expected_updated_at (text, optional), p.force (boolean, optional).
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

  -- Lock the row and make sure nobody changed it since the admin loaded it
  if v_id is not null
     and nullif(p->>'expected_updated_at', '') is not null
     and not coalesce((p->>'force')::boolean, false) then
    perform 1 from public.artifacts
      where id = v_id and updated_at = (p->>'expected_updated_at')::timestamptz
      for update;
    if not found and exists (select 1 from public.artifacts where id = v_id) then
      raise exception 'Artifact % was changed by someone else after you opened it', v_id
        using errcode = 'PT409';
    end if;
  end if;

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
      status = r.status,
      keywords_i18n = case when p ? 'keywords_i18n'
                           then coalesce(r.keywords_i18n, '{}'::jsonb) else keywords_i18n end,
      keywords_hash = case when p ? 'keywords_i18n' then r.keywords_hash else keywords_hash end
    where id = v_id;
    if not found then
      raise exception 'Artifact % not found', v_id;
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

-- ----------------------------------------------- admin_save_collection(p)
create or replace function public.admin_save_collection(p jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.collections;
  v_id bigint := nullif(p->>'id', '')::bigint;
begin
  r := jsonb_populate_record(null::public.collections, p);

  if v_id is not null
     and nullif(p->>'expected_updated_at', '') is not null
     and not coalesce((p->>'force')::boolean, false) then
    perform 1 from public.collections
      where id = v_id and updated_at = (p->>'expected_updated_at')::timestamptz
      for update;
    if not found and exists (select 1 from public.collections where id = v_id) then
      raise exception 'Collection % was changed by someone else after you opened it', v_id
        using errcode = 'PT409';
    end if;
  end if;

  if v_id is null then
    insert into public.collections (name, description)
    values (r.name, r.description)
    returning id into v_id;
  else
    update public.collections set
      name = r.name,
      description = r.description
    where id = v_id;
    if not found then
      raise exception 'Collection % not found', v_id;
    end if;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.admin_save_artifact(jsonb) from public, anon, authenticated;
revoke execute on function public.admin_save_collection(jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_artifact(jsonb) to service_role;
grant execute on function public.admin_save_collection(jsonb) to service_role;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
