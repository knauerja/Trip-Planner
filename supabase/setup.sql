-- =====================================================================
-- Trip Planner: database setup for Supabase
--
-- Run this whole file in Supabase: SQL Editor > New query > paste > Run.
-- It is safe to run again after updates: it keeps your data and replaces
-- the functions with the new versions.
--
-- HOW TRIPS STAY PRIVATE
-- * The tables are locked. The public key the web page uses cannot read,
--   list or change them directly, at all.
-- * The page can only call the seven functions at the bottom of this file.
--   Every one of them (except create_trip) needs the trip's secret, and
--   none of them lists trips. Without the link, there is nothing to find.
-- * The database stores only a fingerprint (SHA-256 hash) of each secret,
--   so even someone who saw the database could not rebuild the links.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tables ----------

-- One row per trip.
create table if not exists public.trips (
  id               uuid primary key default gen_random_uuid(),
  secret_hash      bytea not null unique,      -- fingerprint of the link secret
  pin_hash         text,                       -- bcrypt hash of the edit PIN, if one is set
  pin_fails        int not null default 0,     -- wrong PIN tries in a row
  pin_locked_until timestamptz,                -- too many wrong tries: wait until then
  version          bigint not null default 1,  -- goes up on every change, so pages know to refresh
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Everything inside a trip: settings, expenses, payments, dinners, packing and
-- grocery items, travel, food ideas, things to do, and household details.
-- Each record is stored as JSON, the same shape the page uses.
create table if not exists public.docs (
  trip_id    uuid not null references public.trips(id) on delete cascade,
  collection text not null,
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (trip_id, collection, id)
);

-- Recent trip creations, used only to slow down spam. Keeps a hash of the
-- address, never the address itself, and forgets everything after a day.
create table if not exists public.trip_creations (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);
create index if not exists trip_creations_time on public.trip_creations (created_at);

-- ---------- Lock the tables ----------
-- Row level security on, with no policies, means no rows for anyone using
-- the public key. Revoking privileges is a second lock on the same door.
alter table public.trips          enable row level security;
alter table public.docs           enable row level security;
alter table public.trip_creations enable row level security;
revoke all on table public.trips, public.docs, public.trip_creations from public, anon, authenticated;

-- ---------- Private helpers (not reachable from the web) ----------
create schema if not exists tp_private;
revoke all on schema tp_private from public, anon, authenticated;

-- Find a trip from its secret. Returns null for anything that isn't a real secret.
create or replace function tp_private.trip_id(p_secret text)
returns uuid language sql stable security definer set search_path = '' as $$
  select t.id from public.trips t
  where p_secret ~ '^[A-Za-z0-9_-]{22,64}$'
    and t.secret_hash = extensions.digest(p_secret, 'sha256');
$$;

-- Check an edit PIN. Returns:
--   'none'    no PIN is set on this trip
--   'ok'      right PIN
--   'missing' a PIN is set but none was given (normal for view-only visitors)
--   'wrong'   wrong PIN (counts toward the lockout)
--   'locked'  too many wrong tries; wait 15 minutes
create or replace function tp_private.pin_check(p_trip uuid, p_pin text)
returns text language plpgsql security definer set search_path = '' as $$
declare t public.trips;
begin
  select * into t from public.trips where id = p_trip;
  if t.pin_hash is null then return 'none'; end if;
  if p_pin is null or p_pin = '' then return 'missing'; end if;
  if t.pin_locked_until is not null and t.pin_locked_until > now() then return 'locked'; end if;
  if extensions.crypt(p_pin, t.pin_hash) = t.pin_hash then
    if t.pin_fails <> 0 then update public.trips set pin_fails = 0 where id = p_trip; end if;
    return 'ok';
  end if;
  if t.pin_fails + 1 >= 5 then
    update public.trips set pin_fails = 0, pin_locked_until = now() + interval '15 minutes' where id = p_trip;
  else
    update public.trips set pin_fails = t.pin_fails + 1 where id = p_trip;
  end if;
  return 'wrong';
end $$;

-- Is this a record the page is allowed to save?
create or replace function tp_private.valid_doc(p_collection text, p_id text, p_data jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p_collection in ('settings','expenses','payments','dinners','items','travel','food','ideas','profiles')
     and p_id ~ '^[A-Za-z0-9_-]{1,64}$'
     and (p_collection <> 'settings' or p_id = 'settings')
     and jsonb_typeof(p_data) = 'object'
     and pg_column_size(p_data) <= 20000;
$$;

revoke all on all functions in schema tp_private from public, anon, authenticated;

-- ---------- The seven functions the web page can call ----------

-- Start a trip. Returns {"secret": "..."} or {"error": "..."}.
-- p_docs (optional) is a list of {c, i, d} records to start with, used by
-- "Start a new trip from this one".
create or replace function public.create_trip(p_settings jsonb, p_docs jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  ip text;
  v_ip_hash text;
  secret text;
  tid uuid;
  d jsonb;
begin
  -- Slow down spam: at most 10 new trips an hour from one address, 300 an hour overall.
  ip := coalesce(headers->>'cf-connecting-ip',
                 nullif(trim(split_part(coalesce(headers->>'x-forwarded-for', ''), ',', 1)), ''),
                 'unknown');
  v_ip_hash := encode(extensions.digest(ip, 'sha256'), 'hex');
  delete from public.trip_creations where created_at < now() - interval '1 day';
  if (select count(*) from public.trip_creations t
      where t.ip_hash = v_ip_hash and created_at > now() - interval '1 hour') >= 10
     or (select count(*) from public.trip_creations where created_at > now() - interval '1 hour') >= 300 then
    return jsonb_build_object('error', 'too_many_trips');
  end if;

  if not tp_private.valid_doc('settings', 'settings', p_settings)
     or jsonb_typeof(coalesce(p_docs, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_docs, '[]'::jsonb)) > 3000 then
    return jsonb_build_object('error', 'bad_input');
  end if;

  -- 128 random bits, written as 22 URL-safe characters.
  secret := translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_');
  insert into public.trips (secret_hash) values (extensions.digest(secret, 'sha256')) returning id into tid;
  insert into public.docs (trip_id, collection, id, data) values (tid, 'settings', 'settings', p_settings);
  for d in select * from jsonb_array_elements(coalesce(p_docs, '[]'::jsonb)) loop
    if d->>'c' = 'settings' or not tp_private.valid_doc(d->>'c', d->>'i', d->'d') then
      raise exception 'bad_input';
    end if;
    insert into public.docs (trip_id, collection, id, data) values (tid, d->>'c', d->>'i', d->'d')
      on conflict do nothing;
  end loop;
  insert into public.trip_creations (ip_hash) values (v_ip_hash);
  return jsonb_build_object('secret', secret);
end $$;

-- Read a trip. Returns null if there's no trip with this secret.
-- p_since: the version the page already has; if nothing changed, the reply is tiny.
-- p_pin:   the edit PIN, if the person has entered it.
-- With a PIN on the trip and no right PIN, the house info and address are left out.
create or replace function public.get_trip(p_secret text, p_since bigint default 0, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tid uuid := tp_private.trip_id(p_secret);
  ver bigint;
  pin text;
  hide boolean;
  v_docs jsonb;
begin
  if tid is null then return null; end if;
  select version into ver from public.trips where id = tid;
  pin := tp_private.pin_check(tid, p_pin);
  if p_since = ver then
    return jsonb_build_object('version', ver, 'pin', pin, 'unchanged', true);
  end if;
  hide := pin not in ('none', 'ok');
  select coalesce(jsonb_agg(jsonb_build_object(
           'c', d.collection, 'i', d.id,
           'd', case when d.collection = 'settings' and hide then d.data - 'houseInfo' - 'address' else d.data end)), '[]'::jsonb)
    into v_docs
    from public.docs d where d.trip_id = tid;
  return jsonb_build_object('version', ver, 'pin', pin, 'docs', v_docs);
end $$;

-- Save one record. Returns {"version": n} or {"error": "..."}.
create or replace function public.put_doc(p_secret text, p_collection text, p_id text, p_data jsonb, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tid uuid := tp_private.trip_id(p_secret);
  pin text;
  ver bigint;
begin
  if tid is null then return jsonb_build_object('error', 'not_found'); end if;
  pin := tp_private.pin_check(tid, p_pin);
  if pin not in ('none', 'ok') then return jsonb_build_object('error', 'pin_' || pin); end if;
  if not tp_private.valid_doc(p_collection, p_id, p_data) then
    return jsonb_build_object('error', 'bad_input');
  end if;
  if not exists (select 1 from public.docs where trip_id = tid and collection = p_collection and id = p_id)
     and (select count(*) from public.docs where trip_id = tid) >= 3000 then
    return jsonb_build_object('error', 'trip_full');
  end if;
  insert into public.docs (trip_id, collection, id, data) values (tid, p_collection, p_id, p_data)
    on conflict (trip_id, collection, id) do update set data = excluded.data, updated_at = now();
  update public.trips set version = version + 1, updated_at = now() where id = tid returning version into ver;
  return jsonb_build_object('version', ver);
end $$;

-- Delete one record. Returns {"version": n} or {"error": "..."}.
create or replace function public.delete_doc(p_secret text, p_collection text, p_id text, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tid uuid := tp_private.trip_id(p_secret);
  pin text;
  ver bigint;
begin
  if tid is null then return jsonb_build_object('error', 'not_found'); end if;
  pin := tp_private.pin_check(tid, p_pin);
  if pin not in ('none', 'ok') then return jsonb_build_object('error', 'pin_' || pin); end if;
  if p_collection = 'settings' then return jsonb_build_object('error', 'bad_input'); end if;
  delete from public.docs where trip_id = tid and collection = p_collection and id = p_id;
  update public.trips set version = version + 1, updated_at = now() where id = tid returning version into ver;
  return jsonb_build_object('version', ver);
end $$;

-- Change some fields of one record and leave the rest alone. Two people
-- editing different parts of the same thing (say, one checks off a grocery
-- item while another fixes its name) no longer undo each other.
-- Returns {"version": n} or {"error": "..."}; "gone" means someone deleted it.
create or replace function public.patch_doc(p_secret text, p_collection text, p_id text, p_patch jsonb, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tid uuid := tp_private.trip_id(p_secret);
  pin text;
  old_data jsonb;
  new_data jsonb;
  ver bigint;
begin
  if tid is null then return jsonb_build_object('error', 'not_found'); end if;
  pin := tp_private.pin_check(tid, p_pin);
  if pin not in ('none', 'ok') then return jsonb_build_object('error', 'pin_' || pin); end if;
  if jsonb_typeof(p_patch) is distinct from 'object' then return jsonb_build_object('error', 'bad_input'); end if;
  select data into old_data from public.docs
   where trip_id = tid and collection = p_collection and id = p_id for update;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  new_data := old_data || p_patch;
  if not tp_private.valid_doc(p_collection, p_id, new_data) then
    return jsonb_build_object('error', 'bad_input');
  end if;
  update public.docs set data = new_data, updated_at = now()
   where trip_id = tid and collection = p_collection and id = p_id;
  update public.trips set version = version + 1, updated_at = now() where id = tid returning version into ver;
  return jsonb_build_object('version', ver);
end $$;

-- Add or remove one household in a list: who's bringing a packing item
-- (items.who) or who gave an idea a +1 (ideas.votes). Done inside the
-- database, so two people tapping at the same moment both count.
-- Returns {"version": n} or {"error": "..."}.
create or replace function public.toggle_in_list(p_secret text, p_collection text, p_id text, p_field text, p_value text, p_add boolean, p_pin text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tid uuid := tp_private.trip_id(p_secret);
  pin text;
  old_data jsonb;
  list jsonb;
  ver bigint;
begin
  if tid is null then return jsonb_build_object('error', 'not_found'); end if;
  pin := tp_private.pin_check(tid, p_pin);
  if pin not in ('none', 'ok') then return jsonb_build_object('error', 'pin_' || pin); end if;
  if not ((p_collection = 'items' and p_field = 'who') or (p_collection = 'ideas' and p_field = 'votes'))
     or p_value is null or p_value !~ '^[A-Za-z0-9_-]{1,64}$' or p_add is null then
    return jsonb_build_object('error', 'bad_input');
  end if;
  select data into old_data from public.docs
   where trip_id = tid and collection = p_collection and id = p_id for update;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  list := case when jsonb_typeof(old_data -> p_field) = 'array' then old_data -> p_field else '[]'::jsonb end;
  select coalesce(jsonb_agg(x.e order by x.n), '[]'::jsonb) into list
    from jsonb_array_elements(list) with ordinality as x(e, n)
   where x.e <> to_jsonb(p_value);
  if p_add then list := list || jsonb_build_array(p_value); end if;
  update public.docs set data = jsonb_set(old_data, array[p_field], list), updated_at = now()
   where trip_id = tid and collection = p_collection and id = p_id;
  update public.trips set version = version + 1, updated_at = now() where id = tid returning version into ver;
  return jsonb_build_object('version', ver);
end $$;

-- Turn the edit PIN on, change it, or turn it off (p_new empty).
-- If a PIN is already set, the current one is needed. Returns {"ok": true} or {"error": "..."}.
create or replace function public.set_pin(p_secret text, p_current text, p_new text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tid uuid := tp_private.trip_id(p_secret);
  pin text;
begin
  if tid is null then return jsonb_build_object('error', 'not_found'); end if;
  pin := tp_private.pin_check(tid, p_current);
  if pin not in ('none', 'ok') then return jsonb_build_object('error', 'pin_' || pin); end if;
  if p_new is not null and p_new <> '' and length(p_new) not between 4 and 32 then
    return jsonb_build_object('error', 'bad_input');
  end if;
  update public.trips
     set pin_hash = case when coalesce(p_new, '') = '' then null else extensions.crypt(p_new, extensions.gen_salt('bf', 8)) end,
         pin_fails = 0, pin_locked_until = null,
         version = version + 1, updated_at = now()
   where id = tid;
  return jsonb_build_object('ok', true);
end $$;

-- Only these seven can be called with the public key.
revoke all on function public.create_trip(jsonb, jsonb)                 from public, anon, authenticated;
revoke all on function public.get_trip(text, bigint, text)              from public, anon, authenticated;
revoke all on function public.put_doc(text, text, text, jsonb, text)    from public, anon, authenticated;
revoke all on function public.delete_doc(text, text, text, text)        from public, anon, authenticated;
revoke all on function public.set_pin(text, text, text)                 from public, anon, authenticated;
revoke all on function public.patch_doc(text, text, text, jsonb, text)  from public, anon, authenticated;
revoke all on function public.toggle_in_list(text, text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.create_trip(jsonb, jsonb)              to anon, authenticated;
grant execute on function public.get_trip(text, bigint, text)           to anon, authenticated;
grant execute on function public.put_doc(text, text, text, jsonb, text) to anon, authenticated;
grant execute on function public.delete_doc(text, text, text, text)     to anon, authenticated;
grant execute on function public.set_pin(text, text, text)              to anon, authenticated;
grant execute on function public.patch_doc(text, text, text, jsonb, text) to anon, authenticated;
grant execute on function public.toggle_in_list(text, text, text, text, text, boolean, text) to anon, authenticated;
