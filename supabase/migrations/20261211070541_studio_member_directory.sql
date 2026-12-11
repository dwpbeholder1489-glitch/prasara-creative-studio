begin;

create function studio_private.member_directory(p_workspace uuid)
returns table(user_id uuid, role text, display_name text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.role, p.display_name
  from public.workspace_members m join public.profiles p on p.id = m.user_id
  where m.workspace_id = p_workspace
    and studio_private.workspace_role(p_workspace) is not null
  order by (m.role = 'owner') desc, p.display_name, m.user_id
$$;

create function studio_private.change_member_role(p_workspace uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if studio_private.workspace_role(p_workspace) is distinct from 'owner'
    or p_role is null or p_role not in ('editor','viewer') then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  update public.workspace_members set role = p_role
    where workspace_id = p_workspace and user_id = p_user and role <> 'owner';
  if not found then raise exception 'Anggota tidak dapat diperbarui' using errcode = '22023'; end if;
end
$$;

create function public.member_directory(p_workspace uuid)
returns table(user_id uuid, role text, display_name text)
language sql stable set search_path = '' as $$
  select * from studio_private.member_directory(p_workspace)
$$;
create function public.change_member_role(p_workspace uuid, p_user uuid, p_role text)
returns void language sql set search_path = '' as $$
  select studio_private.change_member_role(p_workspace, p_user, p_role)
$$;

revoke all on function studio_private.member_directory(uuid), studio_private.change_member_role(uuid,uuid,text),
  public.member_directory(uuid), public.change_member_role(uuid,uuid,text) from public, anon, authenticated;
grant execute on function studio_private.member_directory(uuid), studio_private.change_member_role(uuid,uuid,text),
  public.member_directory(uuid), public.change_member_role(uuid,uuid,text) to authenticated;

commit;
