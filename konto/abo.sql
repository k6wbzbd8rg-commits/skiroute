-- SkiRoute: Gratis-Plätze und Abos. Nach datenbank.sql im „SQL Editor“ einfügen und „Run“ drücken.
-- Kann gefahrlos mehrmals laufen. Die App fragt nur über die zwei Funktionen unten, direkt kommt niemand an die Tabellen.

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
  app     text not null check (app in ('ski', 'tour', 'both')),
  until   timestamptz not null,
  primary key (user_id, app)
);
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
as $$ declare u uuid := auth.uid(); n int; begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  if not exists (select 1 from public.founders where user_id = u) and exists (select 1 from public.tours where user_id = u and public.abo_real(data, deleted)) then
    perform pg_advisory_xact_lock(hashtext('founders')); -- nacheinander, damit keine Nummer doppelt oder über 1.000 vergeben wird
    select coalesce(max(no), 0) + 1 into n from public.founders;
    if n <= 1000 then insert into public.founders (no, user_id) values (n, u) on conflict do nothing; end if;
  end if;
  return json_build_object('max', 1000, 'left', (select 1000 - count(*) from public.founders), 'no', (select no from public.founders where user_id = u),
    'subs', (select coalesce(json_agg(json_build_object('app', app, 'until', floor(extract(epoch from until) * 1000))), '[]') from public.subs where user_id = u));
end $$;

revoke all on function public.abo_real(jsonb, boolean), public.abo_left(), public.abo_state() from public, anon, authenticated;
grant execute on function public.abo_left() to anon, authenticated;
grant execute on function public.abo_state() to authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then grant select, insert, update, delete on public.subs to service_role; end if; end $$;

notify pgrst, 'reload schema';
