-- Admin page (/admin): accounts + transactional save functions.
-- Run once in the Supabase SQL editor (or `supabase db push`).
-- Only the server (secret key = service_role) can touch anything here.

-- ------------------------------------------------------------------ admins
-- Plain-text password on purpose (simple internal tool).
create table if not exists public.admins (
  id bigint generated always as identity primary key,
  username text not null unique,
  password text not null
);

-- RLS on with no policy: anon / authenticated can never read it.
alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;

-- Create the first account, e.g.:
-- insert into public.admins (username, password) values ('admin', 'change-me');

-- ------------------------------------------------- admin_save_artifact(p)
-- p: { id?, name, short_description, description, main_image_url,
--      supporting_image_urls[], author, contributor, artifact_date, location,
--      coordinates[], colors[], status, category_ids[]?, collection_ids[]? }
-- No id -> insert. Relations are synced only when their key is present.
-- Everything runs in one transaction. Returns the artifact id.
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
      location, coordinates, colors, status
    ) values (
      r.name, r.short_description, r.description, r.main_image_url,
      r.supporting_image_urls, r.author, r.contributor, r.artifact_date,
      r.location, r.coordinates, r.colors, r.status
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
-- p: { id?, name, description }. No id -> insert. Returns the collection id.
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

-- Only the server may call these
revoke execute on function public.admin_save_artifact(jsonb) from public, anon, authenticated;
revoke execute on function public.admin_save_collection(jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_artifact(jsonb) to service_role;
grant execute on function public.admin_save_collection(jsonb) to service_role;
