-- SkiRoute: Tabellen für Konten. Im Supabase-Dashboard unter „SQL Editor“ einfügen und „Run“ drücken.
-- Kann gefahrlos mehrmals laufen, vorhandene Daten bleiben erhalten.

create table if not exists public.tours (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  data       jsonb not null check (octet_length(data::text) < 3000000),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
-- rev: ändert sich mit jeder Änderung. deleted: Tour gelöscht, der Inhalt ist dann leer, andere Geräte erfahren davon.
alter table public.tours add column if not exists rev text not null default '';
alter table public.tours add column if not exists deleted boolean not null default false;

-- Profil und Meldungen: eine Zeile je Konto
create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null check (octet_length(data::text) < 500000),
  rev        text not null,
  updated_at timestamptz not null default now()
);

-- Jeder sieht und ändert nur die eigenen Zeilen, ohne Anmeldung gar nichts
alter table public.tours enable row level security;
alter table public.settings enable row level security;

revoke all on public.tours, public.settings from anon, authenticated;
grant select, insert, update on public.tours to authenticated;
grant select, insert, update on public.settings to authenticated;

drop policy if exists "eigene Touren lesen" on public.tours;
create policy "eigene Touren lesen" on public.tours for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "eigene Touren anlegen" on public.tours;
create policy "eigene Touren anlegen" on public.tours for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "eigene Touren ändern" on public.tours;
create policy "eigene Touren ändern" on public.tours for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "eigenes Profil lesen" on public.settings;
create policy "eigenes Profil lesen" on public.settings for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "eigenes Profil anlegen" on public.settings;
create policy "eigenes Profil anlegen" on public.settings for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "eigenes Profil ändern" on public.settings;
create policy "eigenes Profil ändern" on public.settings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Konto löschen: entfernt den Nutzer, Touren und Profil verschwinden automatisch mit
create or replace function public.delete_account() returns void
language sql security definer set search_path = ''
as $$ delete from auth.users where id = (select auth.uid()); $$;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Freunde und Wettbewerbe (social.js)
-- Niemand liest diese Tabellen direkt. Alles läuft über die Funktionen darunter, sie geben nur Summen heraus,
-- nie einzelne Tage, Touren oder E-Mail-Adressen. Eine Zeile in people gibt es erst, wenn jemand selbst zugestimmt hat.

-- pid: Kennung, die andere sehen dürfen. name sehen Freunde, nick steht in den öffentlichen Listen.
create table if not exists public.people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pid     uuid not null unique generated always as (md5(user_id::text)::uuid) stored,
  name    text not null check (char_length(name) between 1 and 40),
  nick    text check (char_length(nick) between 2 and 20),
  fid     text not null default '' check (fid ~ '^\w{0,24}$'),
  code    text not null unique default replace(gen_random_uuid()::text, '-', ''),
  season  int not null default 0,
  days    int not null default 0,
  down    int not null default 0,
  up      int not null default 0,
  at      timestamptz not null default now()
);
-- a hat b gefragt. state: ask = offen, yes = befreundet, no = abgelehnt (a erfährt das nicht und kann nicht erneut fragen)
create table if not exists public.friends (
  a uuid not null references public.people (user_id) on delete cascade,
  b uuid not null references public.people (user_id) on delete cascade,
  state text not null check (state in ('ask', 'yes', 'no')),
  at timestamptz not null default now(),
  primary key (a, b), check (a <> b)
);
create unique index if not exists friends_pair on public.friends (least(a, b), greatest(a, b));
-- Blockieren und Melden hängen am Konto, nicht an people: Wer das Teilen aus- und wieder einschaltet, wird sie nicht los.
create table if not exists public.blocks (
  who uuid not null references auth.users (id) on delete cascade,
  whom uuid not null references auth.users (id) on delete cascade,
  nick text not null default '', at timestamptz not null default now(), primary key (who, whom)
);
create table if not exists public.reports (
  who uuid not null references auth.users (id) on delete cascade,
  whom uuid not null references auth.users (id) on delete cascade,
  why text not null check (why in ('name', 'cheat')), nick text not null default '', at timestamptz not null default now(), primary key (who, whom, why)
);
create table if not exists public.members (
  user_id uuid not null references public.people (user_id) on delete cascade,
  resort text not null check (resort ~ '^[a-z0-9-]{1,80}$'), season int not null, at timestamptz not null default now(),
  primary key (user_id, resort, season)
);
create index if not exists members_resort on public.members (resort, season);
create table if not exists public.scores (
  user_id uuid not null, resort text not null, season int not null, day date not null,
  down int not null check (down between 1 and 15000), -- mehr Höhenmeter schafft niemand an einem Tag
  primary key (user_id, resort, season, day),
  foreign key (user_id, resort, season) references public.members on delete cascade
);
create table if not exists public.cheers (
  who uuid not null references public.people (user_id) on delete cascade,
  whom uuid not null references public.people (user_id) on delete cascade,
  day date not null default current_date, kind text not null check (kind in ('bravo', 'race', 'ride')), primary key (who, whom, day)
);

-- Live-Standort: je Person höchstens eine Zeile mit dem letzten Punkt, kein Verlauf. live_with: Wen habe ich ausgewählt?
create table if not exists public.live (
  user_id uuid primary key references public.people (user_id) on delete cascade,
  until timestamptz not null, lon double precision, lat double precision, at timestamptz
);
create table if not exists public.live_with (
  who uuid not null references public.live (user_id) on delete cascade,
  whom uuid not null references public.people (user_id) on delete cascade, primary key (who, whom)
);

do $$ declare n text; begin
  foreach n in array array['people', 'friends', 'blocks', 'reports', 'members', 'scores', 'cheers', 'live', 'live_with'] loop
    execute format('alter table public.%I enable row level security', n);
    execute format('revoke all on public.%I from anon, authenticated', n);
  end loop;
end $$;

-- Interne Helfer, für niemanden von außen aufrufbar
create or replace function public.sr_season() returns int language sql stable set search_path = ''
as $$ select extract(year from (now() at time zone 'Europe/Berlin') - interval '8 months')::int $$; -- Saison ab September
create or replace function public.sr_me() returns uuid language plpgsql stable security definer set search_path = ''
as $$ declare u uuid := auth.uid(); begin
  if u is null or not exists (select 1 from public.people where user_id = u) then raise exception 'not_sharing' using errcode = 'P0001'; end if;
  return u;
end $$;
create or replace function public.sr_blocked(x uuid, y uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.blocks where (who = x and whom = y) or (who = y and whom = x)) $$;
-- Ab drei Meldungen wegen des Namens ist er für alle verborgen, bis die Zeilen in reports gelöscht sind
create or replace function public.sr_nick(u uuid) returns text language sql stable security definer set search_path = ''
as $$ select case when (select count(*) from public.reports where whom = u and why = 'name') >= 3 then '' else coalesce((select nick from public.people where user_id = u), '') end $$;
-- Ansprechen darf man nur Freunde und Leute, die wie man selbst in dieser Saison öffentlich mitmachen
create or replace function public.sr_reach(me uuid, p uuid) returns uuid language plpgsql stable security definer set search_path = ''
as $$ declare o uuid; s int := public.sr_season(); begin
  select user_id into o from public.people where pid = p and user_id <> me;
  if o is null or public.sr_blocked(me, o) then return null; end if;
  if exists (select 1 from public.friends where state = 'yes' and ((a = me and b = o) or (a = o and b = me))) then return o; end if;
  if exists (select 1 from public.members where user_id = me and season = s) and exists (select 1 from public.members where user_id = o and season = s) then return o; end if;
  return null;
end $$;

-- Teilen einschalten und eigene Saison-Summen aktualisieren
create or replace function public.social_put(p_name text, p_fid text, p_season int, p_days int, p_down int, p_up int) returns void
language plpgsql security definer set search_path = '' as $$ declare d int := least(greatest(coalesce(p_days, 0), 0), 366); begin
  if auth.uid() is null then raise exception 'signed_out' using errcode = '42501'; end if;
  if p_season <> public.sr_season() then return; end if;
  insert into public.people as p (user_id, name, fid, season, days, down, up)
  values (auth.uid(), left(coalesce(nullif(btrim(p_name), ''), '?'), 40), p_fid, p_season, d, least(greatest(p_down, 0), d * 15000), least(greatest(p_up, 0), d * 10000))
  on conflict (user_id) do update set name = excluded.name, fid = excluded.fid, season = excluded.season, days = excluded.days, down = excluded.down, up = excluded.up, at = now();
end $$;
-- Teilen beenden: Summen, Freundschaften, Teilnahmen und Grüße sind weg, Touren und Konto bleiben
create or replace function public.social_off() returns void language sql security definer set search_path = ''
as $$ delete from public.people where user_id = auth.uid() $$;

create or replace function public.social_state() returns json language plpgsql stable security definer set search_path = ''
as $$ declare u uuid := auth.uid(); s int := public.sr_season(); begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  return json_build_object(
    'season', s,
    'me', (select json_build_object('nick', coalesce(nick, ''), 'code', code) from public.people where user_id = u),
    'friends', (select coalesce(json_agg(json_build_object('pid', p.pid, 'fid', p.fid, 'name', p.name, 'season', p.season, 'days', p.days, 'down', p.down, 'up', p.up, 'at', floor(extract(epoch from p.at) * 1000),
        'live', exists (select 1 from public.live l join public.live_with w on w.who = l.user_id where l.user_id = p.user_id and w.whom = u and l.until > now())) order by p.name), '[]')
      from public.friends f join public.people p on p.user_id = case when f.a = u then f.b else f.a end where u in (f.a, f.b) and f.state = 'yes' and not public.sr_blocked(u, p.user_id)),
    'asks', (select coalesce(json_agg(json_build_object('pid', p.pid, 'nick', public.sr_nick(p.user_id)) order by f.at), '[]')
      from public.friends f join public.people p on p.user_id = f.a where f.b = u and f.state = 'ask' and not public.sr_blocked(u, p.user_id)),
    'comps', (select coalesce(json_agg(x order by x.at), '[]') from (
      select m.resort, m.at, (select count(*) from public.members n where n.resort = m.resort and n.season = s) as n,
        1 + (select count(*) from (select sum(c.down) t from public.scores c where c.resort = m.resort and c.season = s group by c.user_id) q
             where q.t > coalesce((select sum(c.down) from public.scores c where c.user_id = u and c.resort = m.resort and c.season = s), 0)) as pos
      from public.members m where m.user_id = u and m.season = s) x),
    'cheers', (select coalesce(json_agg(json_build_object('pid', p.pid, 'kind', c.kind, 'day', c.day, 'nick',
        case when exists (select 1 from public.friends f where f.state = 'yes' and ((f.a = u and f.b = c.who) or (f.a = c.who and f.b = u))) then p.name else public.sr_nick(c.who) end) order by c.day desc), '[]')
      from public.cheers c join public.people p on p.user_id = c.who where c.whom = u and c.day > current_date - 7 and not public.sr_blocked(u, c.who)),
    'blocked', (select coalesce(json_agg(json_build_object('pid', md5(whom::text)::uuid, 'nick', nick) order by at), '[]') from public.blocks where who = u));
end $$;

-- Freunde. Wer den Einladungslink öffnet und zustimmt, ist sofort befreundet: Verschickt hat ihn ja die andere Person selbst.
create or replace function public.friend_code(p_code text) returns boolean language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); o uuid; begin
  select user_id into o from public.people where code = p_code;
  if o is null or o = u or public.sr_blocked(u, o) then return false; end if;
  delete from public.friends where (a = u and b = o) or (a = o and b = u);
  insert into public.friends (a, b, state) values (o, u, 'yes') on conflict do nothing;
  return true;
end $$;
create or replace function public.friend_ask(p_pid uuid) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); o uuid := public.sr_reach(u, p_pid); begin
  if o is null then return; end if;
  update public.friends set state = 'yes', at = now() where a = o and b = u and state = 'ask'; if found then return; end if;
  delete from public.friends where a = o and b = u and state = 'no'; -- selbst abgelehnt und umentschieden
  if (select count(*) from public.friends where a = u and state in ('ask', 'no') and at > now() - interval '1 day') >= 20 then raise exception 'too_many' using errcode = 'SR429'; end if;
  insert into public.friends (a, b, state) values (u, o, 'ask') on conflict do nothing;
end $$;
create or replace function public.friend_yes(p_pid uuid) returns void language sql security definer set search_path = ''
as $$ update public.friends set state = 'yes', at = now() where b = auth.uid() and state = 'ask' and a = (select user_id from public.people where pid = p_pid) $$;
create or replace function public.friend_drop(p_pid uuid) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); o uuid; begin
  select user_id into o from public.people where pid = p_pid;
  update public.friends set state = 'no' where a = o and b = u and state = 'ask'; if found then return; end if;
  delete from public.friends where state = 'yes' and ((a = u and b = o) or (a = o and b = u));
  delete from public.live_with where (who = u and whom = o) or (who = o and whom = u);
end $$;

-- Wettbewerb je Skigebiet und Saison
create or replace function public.comp_join(p_resort text, p_nick text) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); n text := btrim(regexp_replace(p_nick, '\s+', ' ', 'g')); begin
  if n is null or char_length(n) not between 2 and 20 or n ~ '[@/<>]|www\.' then raise exception 'bad_nick' using errcode = 'SR400'; end if;
  if (select count(*) from public.members where user_id = u and season = public.sr_season()) >= 50 then raise exception 'too_many' using errcode = 'SR429'; end if;
  update public.people set nick = n where user_id = u;
  insert into public.members (user_id, resort, season) values (u, p_resort, public.sr_season()) on conflict do nothing;
end $$;
create or replace function public.comp_leave(p_resort text) returns void language sql security definer set search_path = ''
as $$ delete from public.members where user_id = auth.uid() and resort = p_resort and season = public.sr_season() $$;
-- Ersetzt den ganzen eigenen Stand, damit auch gekürzte und gelöschte Touren stimmen. p_rows: [{"d": "2026-12-30", "h": 5400}]
create or replace function public.comp_put(p_resort text, p_rows jsonb) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); s int := public.sr_season(); begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 366 then raise exception 'bad_rows' using errcode = 'P0001'; end if;
  perform 1 from public.members where user_id = u and resort = p_resort and season = s for update; if not found then return; end if;
  delete from public.scores where user_id = u and resort = p_resort and season = s;
  insert into public.scores (user_id, resort, season, day, down)
  select u, p_resort, s, r.d, least(sum(r.h), 15000)::int from jsonb_to_recordset(p_rows) as r(d date, h int)
  where r.h > 0 and r.d >= make_date(s, 9, 1) and r.d <= current_date + 1 group by r.d;
end $$;
create or replace function public.comp_list(p_resort text) returns json language plpgsql stable security definer set search_path = ''
as $$ declare u uuid := auth.uid(); s int := public.sr_season(); begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  return (with sums as (
      select m.user_id, coalesce(sum(c.down), 0)::int as down, count(c.day)::int as days from public.members m
      left join public.scores c on c.user_id = m.user_id and c.resort = m.resort and c.season = m.season
      where m.resort = p_resort and m.season = s group by m.user_id),
    ranked as (select *, rank() over (order by down desc) as pos from sums),
    top as (select * from ranked order by pos, user_id limit 100),
    shown as (select * from top union select * from ranked where user_id = u)
    select json_build_object('n', (select count(*) from sums), 'rows', coalesce((select json_agg(json_build_object(
      'pid', p.pid, 'nick', case when x.user_id = u then coalesce(p.nick, '') else public.sr_nick(x.user_id) end, 'pos', x.pos, 'down', x.down, 'days', x.days, 'me', x.user_id = u,
      'rel', (select case when f.state = 'yes' then 'yes' when f.a = u then 'sent' when f.state = 'ask' then 'ask' end from public.friends f where (f.a = u and f.b = x.user_id) or (f.a = x.user_id and f.b = u))) order by x.pos, p.nick)
      from shown x join public.people p using (user_id) where not public.sr_blocked(u, x.user_id)), '[]')));
end $$;

-- Anfeuern (nur feste Grüße, höchstens einer je Person und Tag), Blockieren, Melden
create or replace function public.cheer(p_pid uuid, p_kind text) returns boolean language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); o uuid := public.sr_reach(u, p_pid); begin
  if o is null or (select count(*) from public.cheers where who = u and day = current_date) >= 50 then return false; end if;
  insert into public.cheers (who, whom, kind) values (u, o, p_kind) on conflict do nothing; return found;
end $$;
create or replace function public.block(p_pid uuid) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); o uuid; begin
  select user_id into o from public.people where pid = p_pid and user_id <> u; if o is null then return; end if;
  insert into public.blocks (who, whom, nick) values (u, o, public.sr_nick(o)) on conflict do nothing;
  delete from public.friends where (a = u and b = o) or (a = o and b = u);
  delete from public.cheers where (who = u and whom = o) or (who = o and whom = u);
  delete from public.live_with where (who = u and whom = o) or (who = o and whom = u);
end $$;
create or replace function public.unblock(p_pid uuid) returns void language sql security definer set search_path = ''
as $$ delete from public.blocks where who = auth.uid() and md5(whom::text)::uuid = p_pid $$;
create or replace function public.report(p_pid uuid, p_why text) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); o uuid := public.sr_reach(u, p_pid); begin
  if o is null then return; end if;
  insert into public.reports (who, whom, why, nick) select u, o, p_why, coalesce(nick, name) from public.people where user_id = o on conflict do nothing;
end $$;

-- Live-Standort teilen: nur mit ausgewählten Freunden, höchstens 8 Stunden. p_pids: ["pid", ...]. Liefert das Ende in Millisekunden.
create or replace function public.live_start(p_pids jsonb, p_hours int) returns bigint language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); e timestamptz := now() + make_interval(hours => least(greatest(p_hours, 1), 8)); begin
  delete from public.live where user_id = u or until < now();
  insert into public.live (user_id, until) values (u, e);
  insert into public.live_with (who, whom) select u, p.user_id from public.people p
  where p.pid::text in (select jsonb_array_elements_text(p_pids)) and exists (select 1 from public.friends f where f.state = 'yes' and ((f.a = u and f.b = p.user_id) or (f.a = p.user_id and f.b = u)));
  return floor(extract(epoch from e) * 1000);
end $$;
create or replace function public.live_stop() returns void language sql security definer set search_path = ''
as $$ delete from public.live where user_id = auth.uid() $$;
-- Eigenen Punkt ablegen und die anderen holen. Sehen kann man sich nur gegenseitig: beide befreundet, beide haben einander
-- ausgewählt, beide Punkte jünger als 5 Minuten, höchstens 15 km auseinander. null: Teilen ist beendet.
create or replace function public.live_put(p_lon double precision, p_lat double precision) returns json language plpgsql security definer set search_path = ''
as $$ declare u uuid := public.sr_me(); begin
  if p_lon not between -180 and 180 or p_lat not between -90 and 90 then raise exception 'bad_place' using errcode = 'P0001'; end if;
  update public.live set lon = p_lon, lat = p_lat, at = now() where user_id = u and until > now(); if not found then return null; end if;
  update public.live set lon = null, lat = null, at = null where at < now() - interval '15 minutes' and user_id <> u; -- liegen gebliebene Punkte löschen
  return (select coalesce(json_agg(json_build_object('pid', x.pid, 'name', x.name, 'lon', x.lon, 'lat', x.lat, 'age', floor(x.age), 'm', round(x.m)) order by x.m), '[]') from (
    select p.pid, p.name, l.lon, l.lat, extract(epoch from now() - l.at) as age,
      2 * 6371000 * asin(least(1, sqrt(power(sin(radians(l.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(l.lat)) * power(sin(radians(l.lon - p_lon) / 2), 2)))) as m
    from public.live_with w join public.live_with v on v.who = w.whom and v.whom = u join public.live l on l.user_id = w.whom join public.people p on p.user_id = l.user_id
    where w.who = u and l.until > now() and l.at > now() - interval '5 minutes' and not public.sr_blocked(u, l.user_id)
      and exists (select 1 from public.friends f where f.state = 'yes' and ((f.a = u and f.b = l.user_id) or (f.a = l.user_id and f.b = u)))) x where x.m <= 15000);
end $$;

-- ---------------------------------------------------------------------------
-- Gefahrenmeldungen für alle (melden.js)
-- Öffentlich sind nur Art, Ort, Uhrzeit und wie viele Leute die Stelle bestätigt haben, nie, von wem die Meldung stammt.
-- Freien Text gibt es nicht. Lesen geht ohne Konto, melden und bestätigen nur mit.

create table if not exists public.hazards (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind    text not null check (kind in ('whumpf', 'freshav', 'cracks', 'drift', 'crevasse', 'avalanche', 'fall', 'rockfall', 'cornice', 'ice', 'bare', 'block', 'closed', 'lift')),
  lon     double precision not null check (lon between 3.5 and 18.5),
  lat     double precision not null check (lat between 42.8 and 49.2),
  at      timestamptz not null,               -- zuerst gesehen
  seen    timestamptz not null                -- zuletzt von derselben Person gesehen
);
create index if not exists hazards_place on public.hazards (lat, lon);
-- there = noch da, gone = nicht mehr da, false = Falschmeldung
create table if not exists public.hazard_votes (
  hazard uuid not null references public.hazards (id) on delete cascade,
  who    uuid not null references auth.users (id) on delete cascade,
  vote   text not null check (vote in ('there', 'gone', 'false')), at timestamptz not null default now(),
  primary key (hazard, who)
);
alter table public.hazards enable row level security;
alter table public.hazard_votes enable row level security;
revoke all on public.hazards, public.hazard_votes from anon, authenticated;

-- So lange gilt eine Meldung ohne neue Bestätigung. Dieselben Werte stehen in safety.js (hzKeep).
create or replace function public.sr_hz_keep(k text) returns interval language sql immutable set search_path = ''
as $$ select case when k in ('whumpf', 'freshav', 'cracks', 'drift') then interval '2 days' when k = 'lift' then interval '6 hours' when k in ('ice', 'bare', 'block', 'closed') then interval '1 day' else interval '180 days' end $$;
create or replace function public.sr_hz_m(lon1 double precision, lat1 double precision, lon2 double precision, lat2 double precision) returns double precision language sql immutable set search_path = ''
as $$ select 2 * 6371000 * asin(least(1, sqrt(power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)))) $$;
-- Gültige Meldungen. Weg ist eine, wenn nach der letzten Bestätigung zwei Leute „nicht mehr da“ sagen, oder drei sie für falsch halten.
-- Eine Spalte verschwindet nicht durch „nicht mehr da“: Neuschnee deckt sie nur zu.
create or replace function public.sr_hz_live(p_w double precision, p_s double precision, p_e double precision, p_n double precision)
returns table (id uuid, user_id uuid, kind text, lon double precision, lat double precision, at timestamptz, last timestamptz, n int, gone int)
language sql stable security definer set search_path = '' as $$
  select * from (
    select h.id, h.user_id, h.kind, h.lon, h.lat, h.at, l.last, 1 + l.there, (select count(*) from public.hazard_votes v where v.hazard = h.id and v.vote = 'gone' and v.at > l.last)::int as gone
    from public.hazards h cross join lateral (select greatest(h.seen, max(v.at) filter (where v.vote = 'there')) as last, (count(*) filter (where v.vote = 'there'))::int as there, count(*) filter (where v.vote = 'false') as wrong
      from public.hazard_votes v where v.hazard = h.id) l
    where h.lon between p_w and p_e and h.lat between p_s and p_n and l.last > now() - public.sr_hz_keep(h.kind) and l.wrong < 3) x
  where x.gone < 2 or x.kind = 'crevasse' $$;

-- Melden. Steht dieselbe Gefahr schon bis 60 m daneben, wird sie bestätigt statt doppelt angelegt. Deshalb darf die App eine Meldung
-- gefahrlos noch einmal schicken, wenn die Antwort im Funkloch verloren ging. p_at: gesehen um (Millisekunden), höchstens 24 Stunden her.
create or replace function public.hazard_put(p_kind text, p_lon double precision, p_lat double precision, p_at bigint) returns uuid language plpgsql security definer set search_path = ''
as $$ declare u uuid := auth.uid(); x uuid; own uuid; t timestamptz := least(greatest(to_timestamp(p_at / 1000.0), now() - interval '24 hours'), now()); begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('hazard:' || p_kind));
  delete from public.hazards h where greatest(h.seen, (select max(v.at) from public.hazard_votes v where v.hazard = h.id and v.vote = 'there')) < now() - public.sr_hz_keep(h.kind); -- Abgelaufenes löschen
  select l.id, l.user_id into x, own from public.sr_hz_live(p_lon - 0.002, p_lat - 0.001, p_lon + 0.002, p_lat + 0.001) l
    where l.kind = p_kind and public.sr_hz_m(l.lon, l.lat, p_lon, p_lat) <= 60 order by (l.user_id = u) desc, public.sr_hz_m(l.lon, l.lat, p_lon, p_lat) limit 1;
  if x is not null and own = u then update public.hazards set seen = greatest(seen, t) where id = x; return x; end if;
  if x is not null then
    insert into public.hazard_votes as v (hazard, who, vote, at) values (x, u, 'there', t) on conflict (hazard, who) do update set vote = 'there', at = greatest(v.at, excluded.at); return x;
  end if;
  if (select count(*) from public.hazards where user_id = u and at > now() - interval '1 day') >= 20 then raise exception 'too_many' using errcode = 'SR429'; end if;
  if (select count(*) from public.hazards h where h.user_id = u and (select count(*) from public.hazard_votes v where v.hazard = h.id and v.vote = 'false') >= 3) >= 3 then raise exception 'not_trusted' using errcode = 'SR403'; end if;
  insert into public.hazards (user_id, kind, lon, lat, at, seen) values (u, p_kind, round(p_lon::numeric, 5), round(p_lat::numeric, 5), t, t) returning id into x; return x;
end $$;
-- Bestätigen, „nicht mehr da“ oder Falschmeldung. Je Person zählt nur die letzte Angabe. Die eigene Meldung kann man nur zurückziehen.
create or replace function public.hazard_vote(p_id uuid, p_vote text) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := auth.uid(); begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  if (select count(*) from public.hazard_votes where who = u and at > now() - interval '1 day') >= 100 then raise exception 'too_many' using errcode = 'SR429'; end if;
  insert into public.hazard_votes (hazard, who, vote) select id, u, p_vote from public.hazards where id = p_id and user_id <> u and not (kind = 'crevasse' and p_vote = 'gone')
  on conflict (hazard, who) do update set vote = excluded.vote, at = now();
end $$;
-- Zurückziehen. Hat jemand anderes die Gefahr bestätigt, bleibt sie stehen und gehört dieser Person. Eine fremde Meldung verliert nur die eigene Angabe.
create or replace function public.hazard_drop(p_id uuid) returns void language plpgsql security definer set search_path = ''
as $$ declare u uuid := auth.uid(); o uuid; s timestamptz; begin
  if u is null then raise exception 'signed_out' using errcode = '42501'; end if;
  delete from public.hazard_votes where hazard = p_id and who = u;
  perform 1 from public.hazards where id = p_id and user_id = u for update; if not found then return; end if;
  select who, at into o, s from public.hazard_votes where hazard = p_id and vote = 'there' order by at desc limit 1;
  if o is null then delete from public.hazards where id = p_id; return; end if;
  update public.hazards set user_id = o, seen = s where id = p_id; delete from public.hazard_votes where hazard = p_id and who = o;
end $$;
-- Meldungen in einem Ausschnitt, höchstens 4 mal 4 Grad. t und l: zuerst und zuletzt gesehen (Millisekunden), n: Leute, g: „nicht mehr da“
create or replace function public.hazards_near(p_w double precision, p_s double precision, p_e double precision, p_n double precision) returns json language plpgsql stable security definer set search_path = ''
as $$ declare u uuid := auth.uid(); begin
  if p_e - p_w > 4.01 or p_n - p_s > 4.01 then raise exception 'too_big' using errcode = 'SR400'; end if;
  return (select coalesce(json_agg(json_build_object('id', l.id, 'k', l.kind, 'c', json_build_array(l.lon, l.lat), 't', floor(extract(epoch from l.at) * 1000), 'l', floor(extract(epoch from l.last) * 1000), 'n', l.n, 'g', l.gone,
    'me', case when l.user_id = u then 'own' else (select v.vote from public.hazard_votes v where v.hazard = l.id and v.who = u) end)), '[]') from public.sr_hz_live(p_w, p_s, p_e, p_n) l);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('sr_season', 'sr_me', 'sr_blocked', 'sr_nick', 'sr_reach',
    'social_put', 'social_off', 'social_state', 'friend_code', 'friend_ask', 'friend_yes', 'friend_drop', 'comp_join', 'comp_leave', 'comp_put', 'comp_list', 'cheer', 'block', 'unblock', 'report', 'live_start', 'live_stop', 'live_put',
    'sr_hz_keep', 'sr_hz_m', 'sr_hz_live', 'hazard_put', 'hazard_vote', 'hazard_drop', 'hazards_near') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not like 'sr\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname = 'hazards_near' then execute format('grant execute on function %s to anon', f.sig); end if; -- Warnungen sieht jeder
  end loop;
end $$;

-- Tabellen sofort für die App sichtbar machen
notify pgrst, 'reload schema';
