-- Public TRON deposit addresses only. Never store mnemonics or private keys.
create table if not exists public.tron_wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  address text not null unique,
  hex_address text,
  derivation_index integer not null unique,
  derivation_path text not null,
  network text not null default 'mainnet',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tron_wallets_address_t_chk check (address like 'T%'),
  constraint tron_wallets_index_nonneg_chk check (derivation_index >= 0)
);

create index if not exists tron_wallets_address_idx on public.tron_wallets (address);

alter table public.tron_wallets enable row level security;

create policy "Users can view their own tron wallet"
  on public.tron_wallets for select
  using (auth.uid() = user_id);

-- Inserts/updates go through the server (service role bypasses RLS).
-- Authenticated clients must not write derivation metadata.

comment on table public.tron_wallets is
  'Custodial TRON deposit addresses derived from a server HD seed. No private keys.';
