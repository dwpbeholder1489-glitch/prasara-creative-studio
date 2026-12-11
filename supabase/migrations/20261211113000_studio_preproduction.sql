-- Phase 04: independent pre-production state; project compositions stay in the Universal Editor.
alter table public.projects add constraint studio_project_workspace_key unique (workspace_id,id);

create table public.studio_blueprints (
  project_id uuid primary key,
  workspace_id uuid not null,
  blueprint jsonb not null,
  manifest jsonb not null default '{}'::jsonb,
  revision bigint not null default 1 check (revision >= 1),
  scene_count integer not null default 0 check (scene_count >= 0),
  storyboard_count integer not null default 0 check (storyboard_count between 0 and scene_count),
  updated_at timestamptz not null default now(),
  foreign key(workspace_id, project_id) references public.projects(workspace_id,id) on delete cascade
);
create index studio_blueprints_workspace_idx on public.studio_blueprints(workspace_id,updated_at desc);

create table public.studio_blueprint_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  project_id uuid not null,
  blueprint jsonb not null,
  label text not null check (char_length(label) between 1 and 100),
  created_at timestamptz not null default now(),
  foreign key(workspace_id, project_id) references public.projects(workspace_id,id) on delete cascade
);
create index studio_blueprint_versions_project_idx on public.studio_blueprint_versions(workspace_id,project_id,created_at desc);

alter table public.studio_blueprints enable row level security;
alter table public.studio_blueprint_versions enable row level security;
revoke all on public.studio_blueprints, public.studio_blueprint_versions from public,anon,authenticated;
grant select on public.studio_blueprints, public.studio_blueprint_versions to authenticated;
create policy studio_blueprint_read_member on public.studio_blueprints for select to authenticated
 using ((select studio_private.workspace_role(workspace_id)) in ('owner','editor','viewer'));
create policy studio_version_read_member on public.studio_blueprint_versions for select to authenticated
 using ((select studio_private.workspace_role(workspace_id)) in ('owner','editor','viewer'));

create function public.studio_preproduction_save(
 p_workspace uuid, p_project uuid, p_revision bigint, p_blueprint jsonb,
 p_checkpoint text default null, p_manifest jsonb default null,
 p_composition jsonb default null, p_editor_updated_at timestamptz default null
) returns jsonb
 language plpgsql security definer set search_path = ''
as $$
declare
 current_revision bigint;
 result_revision bigint;
 scene_total integer;
 board_total integer;
 latest_manifest jsonb;
 checkpoint_id uuid;
 v_updated timestamptz;
 editor_updated timestamptz;
begin
 if coalesce(studio_private.workspace_role(p_workspace),'') not in ('owner','editor') then
   raise exception using errcode='42501', message='Akses penulisan pra-produksi ditolak.';
 end if;
 if p_revision is null or p_revision < 0 or p_blueprint is null or
    jsonb_typeof(p_blueprint) is distinct from 'object' or
    p_blueprint->'version' is distinct from '1'::jsonb or
    coalesce(p_blueprint->>'mode','') not in ('manual','semi','automatic') or
    jsonb_typeof(p_blueprint->'brief') is distinct from 'object' or
    jsonb_typeof(p_blueprint->'scenes') is distinct from 'array' or
    octet_length(p_blueprint::text)>393216 then
   raise exception using errcode='22023', message='Blueprint tidak valid atau terlalu besar.';
 end if;
 scene_total := jsonb_array_length(p_blueprint->'scenes');
 if scene_total>60 or exists(select 1 from jsonb_array_elements(p_blueprint->'scenes') a where jsonb_typeof(a)<>'object') then
   raise exception using errcode='22023', message='Blueprint melebihi 60 adegan atau bentuk adegan tidak valid.';
 end if;
 if (p_composition is null) <> (p_manifest is null) or
    (p_composition is not null and (
      p_editor_updated_at is null or jsonb_typeof(p_composition) is distinct from 'object' or
      jsonb_typeof(p_manifest) is distinct from 'object' or
      octet_length(p_composition::text)>262144 or octet_length(p_manifest::text)>1048576
    )) then
   raise exception using errcode='22023', message='Dokumen produksi tidak valid atau terlalu besar.';
 end if;
 if p_checkpoint is not null and (length(btrim(p_checkpoint)) not between 1 and 100) then
   raise exception using errcode='22023', message='Nama versi harus 1–100 karakter.';
 end if;

 -- One lock order for autosave, versioning, and build. Never overwrite an editor save from another tab.
 select p.updated_at into editor_updated from public.projects p
 where p.workspace_id=p_workspace and p.id=p_project for update;
 if not found then
   raise exception using errcode='42501', message='Proyek tidak ditemukan di workspace ini.';
 end if;
 if p_composition is not null and editor_updated is distinct from p_editor_updated_at then
   raise exception using errcode='40001', message='Komposisi berubah di tab lain. Ulangi Build setelah memeriksa hasil terbaru.';
 end if;
 select s.revision,s.manifest into current_revision,latest_manifest from public.studio_blueprints s
 where s.workspace_id=p_workspace and s.project_id=p_project;
 if coalesce(current_revision,0)<>p_revision then
   raise exception using errcode='40001', message='Blueprint berubah di tab lain. Salin perubahan lokal sebelum memuat ulang.';
 end if;
 select count(*) into board_total from jsonb_array_elements(p_blueprint->'scenes') a
 where case when jsonb_typeof(a->'shots')='array' then jsonb_array_length(a->'shots')>0 else false end;
 insert into public.studio_blueprints as s
   (workspace_id,project_id,blueprint,manifest,revision,scene_count,storyboard_count,updated_at)
 values(p_workspace,p_project,p_blueprint,coalesce(p_manifest,latest_manifest,'{}'::jsonb),p_revision+1,scene_total,board_total,clock_timestamp())
 on conflict(project_id) do update set blueprint=excluded.blueprint,manifest=excluded.manifest,revision=excluded.revision,
   scene_count=excluded.scene_count,storyboard_count=excluded.storyboard_count,updated_at=excluded.updated_at
 returning s.revision,s.updated_at into result_revision,v_updated;
 if p_composition is not null then
   update public.projects set editor_state=p_composition where workspace_id=p_workspace and id=p_project;
 end if;
 if p_checkpoint is not null then
   if (select count(*) from public.studio_blueprint_versions where workspace_id=p_workspace and project_id=p_project)>=100 then
     raise exception using errcode='22023', message='Batas 100 versi tercapai. Versi lama tidak dihapus.';
   end if;
   insert into public.studio_blueprint_versions(workspace_id,project_id,blueprint,label)
   values(p_workspace,p_project,p_blueprint,btrim(p_checkpoint)) returning id into checkpoint_id;
 end if;
 return jsonb_build_object('revision',result_revision,'updated_at',v_updated,'checkpoint_id',checkpoint_id);
end;
$$;
revoke all on function public.studio_preproduction_save(uuid,uuid,bigint,jsonb,text,jsonb,jsonb,timestamptz) from public,anon;
grant execute on function public.studio_preproduction_save(uuid,uuid,bigint,jsonb,text,jsonb,jsonb,timestamptz) to authenticated;

-- Reuse project INSERT privileges/RLS; project creation and its first brief commit together.
create function public.studio_preproduction_create(p_workspace uuid,p_name text,p_composition jsonb,p_blueprint jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare new_project uuid;
begin
 if coalesce(studio_private.workspace_role(p_workspace),'') not in ('owner','editor') then
   raise exception using errcode='42501',message='Akses penulisan pra-produksi ditolak.';
 end if;
 if p_name is null or length(btrim(p_name)) not between 1 and 120 or
    jsonb_typeof(p_composition) is distinct from 'object' or octet_length(p_composition::text)>262144 then
   raise exception using errcode='22023',message='Data proyek tidak valid.';
 end if;
 insert into public.projects(workspace_id,name,editor_state)
 values(p_workspace,btrim(p_name),p_composition) returning id into new_project;
 perform public.studio_preproduction_save(p_workspace,new_project,0,p_blueprint);
 return new_project;
end;
$$;
revoke all on function public.studio_preproduction_create(uuid,text,jsonb,jsonb) from public,anon;
grant execute on function public.studio_preproduction_create(uuid,text,jsonb,jsonb) to authenticated;
