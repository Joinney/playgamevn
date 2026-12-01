-- ============================================================================
-- Sanctuary Cove Fishing 3D — Supabase Schema (Profiles, Wardrobe, Avatar & Leaderboard)
-- Run this once in your Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

create table if not exists public.player_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Cần Thủ',
  avatar_url text,
  wardrobe jsonb not null default '{"hairIndex":6,"topIndex":0,"bottomIndex":0,"shoesIndex":0}'::jsonb,
  equipped_colorway text not null default 'classic',
  equipped_lure text not null default 'cork',
  total_caught integer not null default 0,
  records jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.player_profiles enable row level security;

-- Table-level grants required for Supabase anon/authenticated roles (RLS still enforces ownership!)
grant usage on schema public to anon, authenticated;
grant select on table public.player_profiles to anon;
grant select, insert, update on table public.player_profiles to authenticated;

-- Public read so leaderboard & other players can view display names, avatars & catch counts
drop policy if exists "Public profiles are viewable by everyone" on public.player_profiles;
create policy "Public profiles are viewable by everyone"
  on public.player_profiles for select
  using (true);

-- Only the signed-in owner can create/update their own profile, wardrobe & fish records
drop policy if exists "Users can insert their own profile" on public.player_profiles;
create policy "Users can insert their own profile"
  on public.player_profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.player_profiles;
create policy "Users can update their own profile"
  on public.player_profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Optional public Storage bucket for uploaded player avatars
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "Avatar images are publicly accessible" on storage.objects;
create policy "Avatar images are publicly accessible"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Users can upload their own avatar" on storage.objects;
create policy "Users can upload their own avatar"
  on storage.objects for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can update their own avatar" on storage.objects;
create policy "Users can update their own avatar"
  on storage.objects for update
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
