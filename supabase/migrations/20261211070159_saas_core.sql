begin;

alter table public.profiles add column time_zone text not null default 'Asia/Jakarta'
  check (time_zone in ('Asia/Jakarta','Asia/Makassar','Asia/Jayapura','UTC'));
grant update(time_zone) on public.profiles to authenticated;

create table studio_private.team_invitations (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and length(email) between 3 and 254),
  role text not null check (role in ('editor', 'viewer')),
  digest bytea not null unique check (octet_length(digest) = 32),
  expires_at timestamptz not null,
  primary key (workspace_id, email)
);
alter table studio_private.team_invitations enable row level security;
revoke all on studio_private.team_invitations from public, anon, authenticated;

create function studio_private.invite_member(p_workspace uuid, p_email text, p_role text, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.workspaces where id = p_workspace and kind = 'team'
      and owner_id = studio_private.current_user_id()
  ) then raise exception 'Akses ditolak' using errcode = '42501'; end if;
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then raise exception 'Kode tidak valid'; end if;
  insert into studio_private.team_invitations values (
    p_workspace, lower(btrim(p_email)), p_role,
    pg_catalog.sha256(pg_catalog.convert_to(p_code, 'UTF8')), now() + interval '7 days'
  )
  on conflict (workspace_id, email) do update
    set role = excluded.role, digest = excluded.digest, expires_at = excluded.expires_at;
end
$$;

create function studio_private.accept_invitation(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := studio_private.current_user_id();
  invitation studio_private.team_invitations;
begin
  delete from studio_private.team_invitations i
  using auth.users u
  where u.id = actor and u.email_confirmed_at is not null and u.deleted_at is null
    and lower(btrim(u.email)) = i.email and i.expires_at > now()
    and i.digest = pg_catalog.sha256(pg_catalog.convert_to(p_code, 'UTF8'))
  returning i.* into invitation;
  if not found then raise exception 'Undangan tidak berlaku untuk akun ini' using errcode = '22023'; end if;
  insert into public.workspace_members(workspace_id, user_id, role)
    values (invitation.workspace_id, actor, invitation.role)
    on conflict (workspace_id, user_id) do nothing;
  return invitation.workspace_id;
end
$$;

create or replace function studio_private.enforce_owner_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  email_address text := lower(btrim(new.email));
  code_digest bytea := pg_catalog.sha256(pg_catalog.convert_to(
    coalesce(new.raw_user_meta_data->>'owner_activation',''), 'UTF8'));
begin
  if new.is_anonymous is true or email_address is null then
    raise exception 'Private activation only' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if new.email is distinct from old.email or new.is_anonymous is distinct from old.is_anonymous then
      raise exception 'Private activation only' using errcode = '42501';
    end if;
    return new;
  end if;
  if not exists (
    select 1 from studio_private.owner_signup_allowlist where email = email_address
      and expires_at > now() and activation_digest = code_digest
  ) and not exists (
    select 1 from studio_private.team_invitations where email = email_address
      and expires_at > now() and digest = code_digest
  ) then raise exception 'Private activation only' using errcode = '42501'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'owner_activation';
  return new;
end
$$;

create function public.invite_member(p_workspace uuid, p_email text, p_role text, p_code text)
returns void language sql set search_path = '' as $$
  select studio_private.invite_member(p_workspace, p_email, p_role, p_code)
$$;
create function public.accept_invitation(p_code text)
returns uuid language sql set search_path = '' as $$
  select studio_private.accept_invitation(p_code)
$$;

revoke all on function studio_private.invite_member(uuid,text,text,text),
  studio_private.accept_invitation(text), public.invite_member(uuid,text,text,text),
  public.accept_invitation(text) from public, anon, authenticated;
grant execute on function studio_private.invite_member(uuid,text,text,text),
  studio_private.accept_invitation(text), public.invite_member(uuid,text,text,text),
  public.accept_invitation(text) to authenticated;

commit;
