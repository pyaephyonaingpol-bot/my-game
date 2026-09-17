-- Enable Realtime for room membership sync (Supabase dashboard may also need
-- Database → Replication → supabase_realtime publication for these tables).
alter publication supabase_realtime add table public.room_sessions;
alter publication supabase_realtime add table public.profiles;

-- Heartbeat / last-seen for presence diagnostics
alter table public.room_sessions
  add column if not exists last_seen_at timestamptz not null default now();

create index if not exists room_sessions_room_id_idx on public.room_sessions (room_id)
  where room_id is not null;
