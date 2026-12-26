create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null check (pg_column_size(data) < 20000)
);
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('fact','summary')),
  content text not null check (char_length(content) between 1 and 500),
  created_at timestamptz not null default now()
);
create index on public.memories (user_id, created_at desc);
alter table public.profiles enable row level security;
alter table public.memories enable row level security;
create policy own_profile on public.profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_memories on public.memories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.profiles, public.memories to authenticated;
