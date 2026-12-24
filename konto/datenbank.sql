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

-- Tabellen sofort für die App sichtbar machen
notify pgrst, 'reload schema';
