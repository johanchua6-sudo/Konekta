create extension if not exists "pgcrypto";

-- 1. Core Tenant & Auth Tables
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  plan_tier text not null default 'pro' check (plan_tier in ('starter', 'pro', 'enterprise')),
  subscription_status text not null default 'trialing' check (subscription_status in ('trialing', 'active', 'past_due', 'canceled')),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.tenant_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  invited_email text,
  role text not null default 'agent' check (role in ('owner', 'admin', 'agent', 'viewer')),
  status text not null default 'active' check (status in ('active', 'invited')),
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

-- 2. Tenant-Scoped Operational Tables
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  type text not null check (type in ('whatsapp', 'instagram', 'meta_leads', 'email', 'webchat')),
  name text not null,
  credentials_json jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  full_name text not null,
  phone text,
  email text,
  source_channel text not null default 'whatsapp',
  tags text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_contacts_tenant_phone on public.contacts(tenant_id, phone);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  channel_type text not null check (channel_type in ('whatsapp', 'instagram', 'meta_leads', 'email', 'webchat')),
  status text not null default 'open' check (status in ('open', 'pending', 'resolved')),
  assigned_to uuid references public.profiles(id) on delete set null,
  sla_deadline timestamptz default (now() + interval '30 minutes'),
  unread_count int not null default 0,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_conversations_tenant_recent on public.conversations(tenant_id, last_message_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_type text not null check (sender_type in ('contact', 'agent', 'ai_bot')),
  sender_id uuid,
  content text not null,
  external_msg_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conv_created on public.messages(conversation_id, created_at asc);

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  title text not null,
  value numeric(15, 2) not null default 0,
  currency text not null default 'IDR',
  stage text not null default 'new_lead' check (stage in ('new_lead', 'qualified', 'proposal', 'negotiation', 'closed_won', 'closed_lost')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  channel_type text not null default 'whatsapp' check (channel_type in ('whatsapp', 'instagram', 'meta_leads', 'email', 'webchat')),
  template_body text not null,
  target_tag text not null default 'ALL',
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sent')),
  sent_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Auth Signup Trigger & Helper Functions
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'User'), '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, public.profiles.full_name);

  update public.tenant_members
  set user_id = new.id,
      status = 'active'
  where lower(invited_email) = lower(new.email)
    and user_id is null;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.get_user_tenant_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public
as $$
  select tenant_id
  from public.tenant_members
  where user_id = auth.uid()
    and status = 'active';
$$;

create or replace function public.has_tenant_role(target_tenant uuid, allowed_roles text[])
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.tenant_members
    where tenant_id = target_tenant
      and user_id = auth.uid()
      and status = 'active'
      and role = any(allowed_roles)
  );
$$;

-- 4. Row-Level Security (Idempotent)
alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.tenant_members enable row level security;

drop policy if exists "tenants_select_member" on public.tenants;
create policy "tenants_select_member" on public.tenants
  for select using (id in (select public.get_user_tenant_ids()));

drop policy if exists "tenants_insert_authed" on public.tenants;
create policy "tenants_insert_authed" on public.tenants
  for insert with check (auth.uid() is not null);

drop policy if exists "tenants_update_admin" on public.tenants;
create policy "tenants_update_admin" on public.tenants
  for update using (public.has_tenant_role(id, array['owner','admin']))
  with check (public.has_tenant_role(id, array['owner','admin']));

drop policy if exists "tenants_delete_owner" on public.tenants;
create policy "tenants_delete_owner" on public.tenants
  for delete using (public.has_tenant_role(id, array['owner']));

drop policy if exists "profiles_select_visible" on public.profiles;
create policy "profiles_select_visible" on public.profiles
  for select using (
    id = auth.uid()
    or id in (
      select user_id from public.tenant_members
      where tenant_id in (select public.get_user_tenant_ids()) and user_id is not null
    )
  );

drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles
  for insert with check (id = auth.uid());

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "profiles_delete_self" on public.profiles;
create policy "profiles_delete_self" on public.profiles
  for delete using (id = auth.uid());

drop policy if exists "members_select_tenant" on public.tenant_members;
create policy "members_select_tenant" on public.tenant_members
  for select using (tenant_id in (select public.get_user_tenant_ids()));

drop policy if exists "members_insert_admin" on public.tenant_members;
create policy "members_insert_admin" on public.tenant_members
  for insert with check (public.has_tenant_role(tenant_id, array['owner','admin']));

drop policy if exists "members_update_admin" on public.tenant_members;
create policy "members_update_admin" on public.tenant_members
  for update using (public.has_tenant_role(tenant_id, array['owner','admin']))
  with check (public.has_tenant_role(tenant_id, array['owner','admin']));

drop policy if exists "members_delete_admin" on public.tenant_members;
create policy "members_delete_admin" on public.tenant_members
  for delete using (public.has_tenant_role(tenant_id, array['owner','admin']));

do $$
declare
  tbl text;
begin
  foreach tbl in array array['channels','contacts','conversations','messages','deals','broadcasts','audit_logs']
  loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists %I on public.%I;', tbl || '_rls_select', tbl);
    execute format('drop policy if exists %I on public.%I;', tbl || '_rls_insert', tbl);
    execute format('drop policy if exists %I on public.%I;', tbl || '_rls_update', tbl);
    execute format('drop policy if exists %I on public.%I;', tbl || '_rls_delete', tbl);

    execute format(
      'create policy %I on public.%I for select using (tenant_id in (select public.get_user_tenant_ids()));',
      tbl || '_rls_select', tbl
    );
    execute format(
      'create policy %I on public.%I for insert with check (tenant_id in (select public.get_user_tenant_ids()) and public.has_tenant_role(tenant_id, array[''owner'',''admin'',''agent'']));',
      tbl || '_rls_insert', tbl
    );
    execute format(
      'create policy %I on public.%I for update using (tenant_id in (select public.get_user_tenant_ids()) and public.has_tenant_role(tenant_id, array[''owner'',''admin'',''agent''])) with check (tenant_id in (select public.get_user_tenant_ids()));',
      tbl || '_rls_update', tbl
    );
    execute format(
      'create policy %I on public.%I for delete using (tenant_id in (select public.get_user_tenant_ids()) and public.has_tenant_role(tenant_id, array[''owner'',''admin'']));',
      tbl || '_rls_delete', tbl
    );
  end loop;
end $$;

-- 5. Enable Realtime safely (Idempotent)
do $$
declare
  rt_tbl text;
begin
  foreach rt_tbl in array array['messages', 'conversations', 'deals']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = rt_tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I;', rt_tbl);
    end if;
  end loop;
end $$;
