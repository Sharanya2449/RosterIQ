-- Run in the Supabase SQL editor. Each authenticated user owns one workspace.
-- The versioned JSON state preserves relational IDs and atomic roster snapshots.
create table if not exists public.roster_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.roster_workspaces enable row level security;
create policy "Read own roster" on public.roster_workspaces for select to authenticated using (auth.uid() = owner_id);
create policy "Insert own roster" on public.roster_workspaces for insert to authenticated with check (auth.uid() = owner_id);
create policy "Update own roster" on public.roster_workspaces for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Delete own roster" on public.roster_workspaces for delete to authenticated using (auth.uid() = owner_id);
grant select, insert, update, delete on public.roster_workspaces to authenticated;
