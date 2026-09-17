-- Casino profiles linked to auth.users (Google OAuth via Supabase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text,
  avatar_url text,
  balance numeric not null default 1000,
  games_played integer not null default 0,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profiles are viewable by owner"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Profiles are insertable by owner"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Profiles are updatable by owner"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Optional: presence / room sync channel table for realtime room membership
create table if not exists public.room_sessions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  room_id text,
  game_type text,
  player_name text,
  updated_at timestamptz not null default now()
);

alter table public.room_sessions enable row level security;

create policy "Room sessions by owner"
  on public.room_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Enable realtime on room_sessions (run in dashboard if needed):
-- alter publication supabase_realtime add table public.room_sessions;
