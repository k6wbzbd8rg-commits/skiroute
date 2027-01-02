-- SkiRoute: Gratis-Plätze und Abos. Nach datenbank.sql im „SQL Editor“ einfügen und „Run“ drücken.
-- Kann gefahrlos mehrmals laufen. Die App fragt nur über die Funktionen unten, direkt kommt niemand an die Tabellen.

-- Die ersten 1.000 Konten mit einer echten, selbst aufgenommenen Tour bekommen beide Apps dauerhaft kostenlos.
-- Löscht jemand sein Konto, bleibt nur die Nummer ohne Person stehen: Der Platz wird nicht neu vergeben.
create table if not exists public.founders (
  no      int primary key check (no between 1 and 1000),
  user_id uuid unique references auth.users (id) on delete set null,
  at      timestamptz not null default now()
);
-- Bezahlte Abos. Schreiben darf hier nur der Server, der die Käufe bei Apple und Google prüft, nie die App.
create table if not exists public.subs (
  user_id uuid not null references auth.users (id) on delete cascade,
  app     text not null check (app in ('ski', 'tour', 'both', 'family')),
  until   timestamptz not null,
  primary key (user_id, app)
);
-- Familienabo: gilt für beide Apps und 5 Personen, also für den Käufer und 4 weitere, die über seinen Link beitreten.
-- Jeder nutzt sein eigenes Konto, Touren und Standorte werden dadurch nicht geteilt.
create table if not exists public.families (
  owner uuid primary key references auth.users (id) on delete cascade,
  code  text not null unique default replace(gen_random_uuid()::text, '-', '')
);
create table if not exists public.family (
  user_id uuid primary key references auth.users (id) on delete cascade,
  owner   uuid not null references public.families (owner) on delete cascade,
  id      uuid not null unique default gen_random_uuid(), -- damit der Käufer jemanden entfernen kann, ohne dessen Kontonummer zu sehen
  name    text not null default '' check (length(name) <= 40),
  at      timestamptz not null default now(),
  check (user_id <> owner)
);
create index if not exists family_owner on public.family (owner);
alter table public.families enable row level security;
alter table public.family enable row level security;
revoke all on public.families, public.family from public, anon, authenticated;
alter table public.founders enable row level security;
alter table public.subs enable row level security;
revoke all on public.founders, public.subs from public, anon, authenticated;

-- Echte Tour: nicht gelöscht und keine Probefahrt
create or replace function public.abo_real(d jsonb, gone boolean) returns boolean language sql immutable set search_path = ''
as $$ select not gone and jsonb_typeof(d -> 'pts') = 'array' and coalesce(d ->> 'sim', 'false') <> 'true' $$;

-- Wer schon vorher dabei war, bekommt die Plätze in der Reihenfolge der ersten gesicherten Tour
insert into public.founders (no, user_id)
select row_number() over (order by x.first, x.user_id), x.user_id
from (select user_id, min(created_at) as first from public.tours where public.abo_real(data, deleted) group by user_id order by 2, 1 limit 1000) x
where not exists (select 1 from public.founders);

-- Freie Plätze, auch ohne Anmeldung abrufbar
create or replace function public.abo_left() returns json language sql stable security definer set search_path = ''
as $$ select json_build_object('max', 1000, 'left', 1000 - count(*)) from public.founders $$;

-- Eigener Stand. Vergibt dabei einen Platz, wenn noch einer frei und die erste echte Tour gesichert ist.
create or replace function public.abo_state() returns json language plpgsql security definer set search_path = ''
as $$ declare u uuid := auth.uid(); n int; o uuid; begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  if not exists (select 1 from public.founders where user_id = u) and exists (select 1 from public.tours where user_id = u and public.abo_real(data, deleted)) then
    perform pg_advisory_xact_lock(hashtext('founders')); -- nacheinander, damit keine Nummer doppelt oder über 1.000 vergeben wird
    select coalesce(max(no), 0) + 1 into n from public.founders;
    if n <= 1000 then insert into public.founders (no, user_id) values (n, u) on conflict do nothing; end if;
  end if;
  if exists (select 1 from public.subs where user_id = u and app = 'family' and until > now()) then insert into public.families (owner) values (u) on conflict do nothing; end if;
  select owner into o from public.family where user_id = u;
  return json_build_object('max', 1000, 'left', (select 1000 - count(*) from public.founders), 'no', (select no from public.founders where user_id = u),
    'subs', (select coalesce(json_agg(json_build_object('app', app, 'until', floor(extract(epoch from until) * 1000))), '[]') from public.subs where user_id = u or (user_id = o and app = 'family')),
    'in', o is not null,
    'family', (select json_build_object('code', f.code, 'people', (select coalesce(json_agg(json_build_object('id', m.id, 'name', m.name) order by m.at), '[]') from public.family m where m.owner = u))
      from public.families f where f.owner = u));
end $$;

-- Einem Familienabo beitreten. Antwort: ok, own (eigener Link), full (schon 5 Personen) oder bad (Link gilt nicht mehr)
create or replace function public.abo_join(p_code text, p_name text) returns text language plpgsql security definer set search_path = ''
as $$ declare u uuid := auth.uid(); o uuid; begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  select f.owner into o from public.families f join public.subs s on s.user_id = f.owner and s.app = 'family' and s.until > now() where f.code = p_code for update of f; -- nacheinander, damit es nie mehr als 5 werden
  if o is null then return 'bad'; end if;
  if o = u then return 'own'; end if;
  if exists (select 1 from public.family where user_id = u and owner = o) then return 'ok'; end if;
  if (select count(*) from public.family where owner = o) >= 4 then return 'full'; end if;
  insert into public.family (user_id, owner, name) values (u, o, left(trim(coalesce(p_name, '')), 40))
    on conflict (user_id) do update set owner = excluded.owner, name = excluded.name, id = gen_random_uuid(), at = now();
  return 'ok';
end $$;
-- Ohne Angabe: selbst austreten. Mit Angabe: Der Käufer entfernt jemanden, und der alte Link gilt nicht mehr.
create or replace function public.abo_leave(p_id uuid default null) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := auth.uid(); begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  if p_id is null then delete from public.family where user_id = u; return; end if;
  delete from public.family where id = p_id and owner = u;
  if found then update public.families set code = replace(gen_random_uuid()::text, '-', '') where owner = u; end if;
end $$;

revoke all on function public.abo_real(jsonb, boolean), public.abo_left(), public.abo_state(), public.abo_join(text, text), public.abo_leave(uuid) from public, anon, authenticated;
grant execute on function public.abo_left() to anon, authenticated;
grant execute on function public.abo_state(), public.abo_join(text, text), public.abo_leave(uuid) to authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then grant select, insert, update, delete on public.subs to service_role; end if; end $$;

notify pgrst, 'reload schema';
