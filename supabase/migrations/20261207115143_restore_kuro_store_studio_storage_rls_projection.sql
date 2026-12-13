create table if not exists public.kuro_store_studio_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner','editor')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.kuro_store_studio_members enable row level security;
revoke all on table public.kuro_store_studio_members from public, anon, authenticated;
grant all on table public.kuro_store_studio_members to service_role;

-- Restore the compatibility projection required by Supabase Storage RLS.
-- Shop Studio membership remains authoritative in Store D1.
insert into public.kuro_store_studio_members(user_id, role, is_active)
select p.id, 'owner', true
from public.profiles p
join auth.users u on u.id = p.id
where lower(p.username) = 'kuro'
  and coalesce(u.is_anonymous, false) = false
on conflict (user_id) do update
set role = 'owner', is_active = true, updated_at = now();

create or replace function private.kuro_store_is_studio_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    exists (
      select 1
      from public.kuro_store_studio_members m
      where m.user_id = auth.uid()
        and m.is_active = true
    )
    and not exists (
      select 1
      from public.account_suspensions s
      where s.user_id = auth.uid()
        and s.revoked_at is null
        and s.starts_at <= now()
        and s.ends_at > now()
    );
$function$;

revoke all on function private.kuro_store_is_studio_member() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.kuro_store_is_studio_member() to authenticated;
