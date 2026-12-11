-- Only apply to the dedicated PRASARA Creative Studio Supabase project.
begin;

create schema studio_private;
revoke all on schema studio_private from public, anon, authenticated;
grant usage on schema studio_private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Pengguna' check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('personal','team')),
  created_at timestamptz not null default now()
);
create unique index workspaces_personal_owner_uniq on public.workspaces(owner_id) where kind = 'personal';
create index workspaces_owner_idx on public.workspaces(owner_id);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','editor','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members(user_id, workspace_id);
create unique index workspace_members_single_owner_idx on public.workspace_members(workspace_id) where role = 'owner';

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 5000),
  status text not null default 'draft' check (status in ('draft','in_progress','completed','archived')),
  editor_state jsonb not null default '{}'::jsonb check (jsonb_typeof(editor_state) = 'object' and octet_length(editor_state::text) <= 262144),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null
);
create index projects_workspace_recent_idx on public.projects(workspace_id, updated_at desc);
create index projects_creator_idx on public.projects(created_by);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 180),
  object_path text not null unique check (object_path = workspace_id::text || '/' || id::text),
  mime_type text not null check (mime_type in (
    'image/jpeg','image/png','image/webp','image/gif','image/avif',
    'video/mp4','video/webm','video/quicktime','audio/mpeg','audio/wav','audio/mp4','audio/ogg')),
  size_bytes bigint not null check (size_bytes between 1 and 4000000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null
);
create index assets_workspace_recent_idx on public.assets(workspace_id, created_at desc);
create index assets_creator_idx on public.assets(created_by);

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.projects enable row level security;
alter table public.assets enable row level security;

-- Remove any implicit broad grants from project-specific default privileges.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.projects, public.assets from public, anon, authenticated;
grant select on public.profiles, public.workspaces, public.workspace_members, public.projects, public.assets to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant update (name) on public.workspaces to authenticated;
grant insert (workspace_id,name,description,status,editor_state,created_by),
  update (name,description,status,editor_state), delete on public.projects to authenticated;
grant insert (id,workspace_id,name,object_path,mime_type,size_bytes,created_by),
  update (name), delete on public.assets to authenticated;

create function studio_private.current_user_id() returns uuid
language sql stable security invoker set search_path = ''
as $$
  select case when (auth.jwt()->>'is_anonymous') is distinct from 'true' then auth.uid() end
$$;
revoke all on function studio_private.current_user_id() from public, anon, authenticated;
grant execute on function studio_private.current_user_id() to authenticated;

-- Reads only the calling user's membership, bypassing membership RLS to avoid recursion.
create function studio_private.workspace_role(p_workspace_id uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select role from public.workspace_members
  where workspace_id = p_workspace_id and user_id = (select studio_private.current_user_id())
$$;
revoke all on function studio_private.workspace_role(uuid) from public, anon, authenticated;
grant execute on function studio_private.workspace_role(uuid) to authenticated;

create function studio_private.bootstrap_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  if new.is_anonymous then return new; end if;
  insert into public.profiles(id,display_name)
    values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'),80),''),'Pengguna'))
    on conflict (id) do nothing;
  insert into public.workspaces(name,owner_id,kind)
    values ('Ruang Personal',new.id,'personal')
    on conflict (owner_id) where kind = 'personal' do nothing
    returning id into v_workspace;
  if v_workspace is not null then
    insert into public.workspace_members(workspace_id,user_id,role) values (v_workspace,new.id,'owner');
  end if;
  return new;
end
$$;
revoke all on function studio_private.bootstrap_user() from public, anon, authenticated;
create trigger studio_bootstrap_user after insert on auth.users
for each row execute function studio_private.bootstrap_user();
create trigger studio_bootstrap_converted_user after update of is_anonymous on auth.users
for each row when (old.is_anonymous is true and new.is_anonymous is false)
execute function studio_private.bootstrap_user();

create function studio_private.touch_project() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end
$$;
revoke all on function studio_private.touch_project() from public, anon, authenticated;
create trigger studio_touch_project before update on public.projects
for each row execute function studio_private.touch_project();

create policy profile_read_self on public.profiles for select to authenticated
  using (id = (select studio_private.current_user_id()));
create policy profile_update_self on public.profiles for update to authenticated
  using (id = (select studio_private.current_user_id()))
  with check (id = (select studio_private.current_user_id()));

create policy workspace_read_member on public.workspaces for select to authenticated
  using (studio_private.workspace_role(id) is not null);
create policy workspace_rename_owner on public.workspaces for update to authenticated
  using (owner_id = (select studio_private.current_user_id()))
  with check (owner_id = (select studio_private.current_user_id()));

create policy member_read_self_or_owner on public.workspace_members for select to authenticated
  using (user_id = (select studio_private.current_user_id()) or studio_private.workspace_role(workspace_id) = 'owner');

create policy project_read_member on public.projects for select to authenticated
  using (studio_private.workspace_role(workspace_id) is not null);
create policy project_create_editor on public.projects for insert to authenticated
  with check (created_by = (select studio_private.current_user_id()) and studio_private.workspace_role(workspace_id) in ('owner','editor'));
create policy project_update_editor on public.projects for update to authenticated
  using (studio_private.workspace_role(workspace_id) in ('owner','editor'))
  with check (studio_private.workspace_role(workspace_id) in ('owner','editor'));
create policy project_delete_editor on public.projects for delete to authenticated
  using (studio_private.workspace_role(workspace_id) in ('owner','editor'));

create policy asset_read_member on public.assets for select to authenticated
  using (studio_private.workspace_role(workspace_id) is not null);
create policy asset_create_editor on public.assets for insert to authenticated
  with check (created_by = (select studio_private.current_user_id()) and studio_private.workspace_role(workspace_id) in ('owner','editor'));
create policy asset_rename_editor on public.assets for update to authenticated
  using (studio_private.workspace_role(workspace_id) in ('owner','editor'))
  with check (studio_private.workspace_role(workspace_id) in ('owner','editor'));
create policy asset_delete_editor on public.assets for delete to authenticated
  using (studio_private.workspace_role(workspace_id) in ('owner','editor'));

create function studio_private.create_team_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := studio_private.current_user_id();
  v_workspace uuid;
begin
  if v_user is null then raise exception 'Akses ditolak' using errcode = '42501'; end if;
  insert into public.workspaces(name,owner_id,kind)
    values (btrim(p_name),v_user,'team') returning id into v_workspace;
  insert into public.workspace_members(workspace_id,user_id,role) values (v_workspace,v_user,'owner');
  return v_workspace;
end
$$;
revoke all on function studio_private.create_team_workspace(text) from public, anon, authenticated;
grant execute on function studio_private.create_team_workspace(text) to authenticated;

create function studio_private.set_workspace_member(p_workspace_id uuid,p_email text,p_role text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := studio_private.current_user_id();
  v_target uuid;
begin
  if v_actor is null or not exists (
    select 1 from public.workspaces where id = p_workspace_id and owner_id = v_actor and kind = 'team'
  ) then raise exception 'Akses ditolak' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('editor','viewer') then
    raise exception 'Peran tidak valid' using errcode = '22023';
  end if;
  select id into v_target from auth.users
    where lower(email) = lower(btrim(p_email))
      and email_confirmed_at is not null and is_anonymous is not true
      and deleted_at is null and id <> v_actor
    order by id limit 1;
  if v_target is null then raise exception 'Anggota tidak dapat ditambahkan' using errcode = '22023'; end if;
  insert into public.workspace_members(workspace_id,user_id,role) values (p_workspace_id,v_target,p_role)
  on conflict (workspace_id,user_id) do update set role = excluded.role
    where workspace_members.role <> 'owner';
  return v_target;
end
$$;
revoke all on function studio_private.set_workspace_member(uuid,text,text) from public, anon, authenticated;
grant execute on function studio_private.set_workspace_member(uuid,text,text) to authenticated;

create function studio_private.remove_workspace_member(p_workspace_id uuid,p_user_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid := studio_private.current_user_id();
begin
  if v_actor is null or p_user_id is not distinct from v_actor or not exists (
    select 1 from public.workspaces where id = p_workspace_id and owner_id = v_actor and kind = 'team'
  ) then raise exception 'Akses ditolak' using errcode = '42501'; end if;
  delete from public.workspace_members where workspace_id = p_workspace_id and user_id = p_user_id and role <> 'owner';
end
$$;
revoke all on function studio_private.remove_workspace_member(uuid,uuid) from public, anon, authenticated;
grant execute on function studio_private.remove_workspace_member(uuid,uuid) to authenticated;

-- Data API only exposes these SECURITY INVOKER entry points.
create function public.create_team_workspace(p_name text) returns uuid
language sql security invoker set search_path = ''
as $$ select studio_private.create_team_workspace(p_name) $$;
create function public.set_workspace_member(p_workspace_id uuid,p_email text,p_role text) returns uuid
language sql security invoker set search_path = ''
as $$ select studio_private.set_workspace_member(p_workspace_id,p_email,p_role) $$;
create function public.remove_workspace_member(p_workspace_id uuid,p_user_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select studio_private.remove_workspace_member(p_workspace_id,p_user_id) $$;
revoke all on function public.create_team_workspace(text), public.set_workspace_member(uuid,text,text),
  public.remove_workspace_member(uuid,uuid) from public, anon, authenticated;
grant execute on function public.create_team_workspace(text), public.set_workspace_member(uuid,text,text),
  public.remove_workspace_member(uuid,uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('studio-assets','studio-assets',false,4000000,array[
    'image/jpeg','image/png','image/webp','image/gif','image/avif',
    'video/mp4','video/webm','video/quicktime','audio/mpeg','audio/wav','audio/mp4','audio/ogg']);

create function studio_private.storage_workspace(p_path text) returns uuid
language sql immutable strict security invoker set search_path = ''
as $$
  select case when p_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(p_path,'/',1)::uuid end
$$;
revoke all on function studio_private.storage_workspace(text) from public, anon, authenticated;
grant execute on function studio_private.storage_workspace(text) to authenticated;

create policy studio_asset_storage_read on storage.objects for select to authenticated
  using (bucket_id = 'studio-assets' and studio_private.workspace_role(studio_private.storage_workspace(name)) is not null);
create policy studio_asset_storage_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'studio-assets' and studio_private.workspace_role(studio_private.storage_workspace(name)) in ('owner','editor'));
create policy studio_asset_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'studio-assets' and studio_private.workspace_role(studio_private.storage_workspace(name)) in ('owner','editor'));

commit;
