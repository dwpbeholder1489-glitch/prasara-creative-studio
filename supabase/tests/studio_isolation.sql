-- Run on a disposable local Supabase database after the migration.
-- All fixtures are rolled back. Do not run on an unrelated database.
begin;

create function pg_temp.assert_true(p_ok boolean,p_label text) returns void
language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAIL: %',p_label; end if;
  raise notice 'PASS: %',p_label;
end
$$;

create function pg_temp.assert_sqlstate(p_command text,p_state text,p_label text) returns void
language plpgsql as $$
declare v_state text;
begin
  begin
    execute p_command;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
  end;
  perform pg_temp.assert_true(v_state = p_state,p_label || ' (SQLSTATE ' || coalesce(v_state,'none') || ')');
end
$$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,is_anonymous) values
 ('01000000-0000-4000-8000-000000000001','owner@example.test',now(),'{"display_name":"   Pemilik   "}',false),
 ('01000000-0000-4000-8000-000000000002','editor@example.test',now(),'{}',false),
 ('01000000-0000-4000-8000-000000000003','viewer@example.test',now(),'{}',false),
 ('01000000-0000-4000-8000-000000000004','outsider@example.test',now(),'{}',false),
 ('01000000-0000-4000-8000-000000000005','unconfirmed@example.test',null,'{}',false),
 ('01000000-0000-4000-8000-000000000006',null,null,'{}',true);

select pg_temp.assert_true((select not public and file_size_limit=4000000 from storage.buckets where id='studio-assets'),
  'private storage bucket and size cap');
select pg_temp.assert_true((select count(*)=5 from public.workspaces
  where owner_id::text like '01000000-0000-4000-8000-00000000000%' and kind='personal'), 'one personal workspace per registered user');
select pg_temp.assert_true((select count(*)=0 from public.profiles
  where id='01000000-0000-4000-8000-000000000006'), 'anonymous user not bootstrapped');

set local role anon;
select pg_temp.assert_sqlstate('select * from public.projects','42501','anonymous database read denied');
select pg_temp.assert_sqlstate($x$select public.create_team_workspace('Anon')$x$,'42501','anonymous RPC denied');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}';
select pg_temp.assert_true((select count(*)=0 from public.profiles),'anonymous Auth session denied even with authenticated role');
select pg_temp.assert_sqlstate($x$select public.create_team_workspace('Anon')$x$,'42501','anonymous Auth cannot create workspace');

set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}';
select pg_temp.assert_true((select count(*)=1 and min(display_name)='Pemilik' from public.profiles),'only own profile visible; signup name normalized');
update public.profiles set display_name='Pemilik Studio' where id='01000000-0000-4000-8000-000000000001';
select pg_temp.assert_true((select min(display_name)='Pemilik Studio' from public.profiles),'profile update persisted');
select set_config('studio.test_personal',(select id::text from public.workspaces where kind='personal'),true);
select set_config('studio.test_team',public.create_team_workspace(' Tim Uji ')::text,true);
select pg_temp.assert_true((select count(*)=2 from public.workspaces),'owner sees personal and newly created team');
select pg_temp.assert_sqlstate($x$select public.set_workspace_member(current_setting('studio.test_personal')::uuid,'editor@example.test','editor')$x$,'42501','personal workspace cannot be shared');
select pg_temp.assert_sqlstate($x$select public.set_workspace_member(current_setting('studio.test_team')::uuid,'editor@example.test','owner')$x$,'22023','owner cannot assign secondary owner');
select pg_temp.assert_sqlstate($x$select public.set_workspace_member(current_setting('studio.test_team')::uuid,'unconfirmed@example.test','viewer')$x$,'22023','unconfirmed user cannot be added');
select pg_temp.assert_sqlstate($x$select public.remove_workspace_member(current_setting('studio.test_team')::uuid,'01000000-0000-4000-8000-000000000001')$x$,'42501','owner cannot remove own role');
select public.set_workspace_member(current_setting('studio.test_team')::uuid,' EDITOR@example.test ','editor');
select public.set_workspace_member(current_setting('studio.test_team')::uuid,'viewer@example.test','viewer');
select pg_temp.assert_true((select count(*)=3 from public.workspace_members
  where workspace_id=current_setting('studio.test_team')::uuid),'owner sees verified roster');
select pg_temp.assert_sqlstate($x$update public.workspaces set owner_id='01000000-0000-4000-8000-000000000002'$x$,'42501','workspace ownership column immutable through Data API');
insert into public.projects(workspace_id,name) values (current_setting('studio.test_personal')::uuid,'Proyek privat');
insert into public.projects(workspace_id,name,editor_state)
  values (current_setting('studio.test_team')::uuid,'Proyek tim','{"scenes":[]}');
select pg_temp.assert_sqlstate($x$insert into public.projects(workspace_id,name,created_by)
 values (current_setting('studio.test_team')::uuid,'Forged','01000000-0000-4000-8000-000000000003')$x$,'42501','creator cannot be impersonated');
select pg_temp.assert_sqlstate($x$insert into public.assets(id,workspace_id,name,object_path,mime_type,size_bytes)
  values ('02000000-0000-4000-8000-000000000001',current_setting('studio.test_team')::uuid,'file',
          current_setting('studio.test_personal')||'/02000000-0000-4000-8000-000000000001','image/png',100)$x$,'23514','asset metadata path cannot target another workspace');
insert into public.assets(id,workspace_id,name,object_path,mime_type,size_bytes)
  values ('02000000-0000-4000-8000-000000000001',current_setting('studio.test_team')::uuid,'test.png',
          current_setting('studio.test_team')||'/02000000-0000-4000-8000-000000000001','image/png',100);
-- Transactional Storage API policy checks; no actual files are written to object storage.
insert into storage.objects(bucket_id,name)
  values ('studio-assets',current_setting('studio.test_team')||'/02000000-0000-4000-8000-000000000001');
select pg_temp.assert_sqlstate($x$insert into storage.objects(bucket_id,name)
  values ('studio-assets',current_setting('studio.test_team')||'/../02000000-0000-4000-8000-000000000002')$x$,'42501','nested/malformed storage path denied');

set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000004","role":"authenticated"}';
select pg_temp.assert_true((select count(*)=0 from public.projects),'outsider sees no team or foreign personal projects');
select pg_temp.assert_true((select count(*)=0 from public.assets),'outsider sees no asset metadata');
select pg_temp.assert_true((select count(*)=0 from storage.objects where bucket_id='studio-assets'),'outsider sees no objects');
select pg_temp.assert_sqlstate($x$insert into storage.objects(bucket_id,name)
  values ('studio-assets',current_setting('studio.test_team')||'/02000000-0000-4000-8000-000000000002')$x$,'42501','outsider cannot upload to a known foreign path');
select pg_temp.assert_sqlstate($x$select public.set_workspace_member(current_setting('studio.test_team')::uuid,'outsider@example.test','editor')$x$,'42501','outsider cannot self-enroll');

set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000003","role":"authenticated"}';
select pg_temp.assert_true((select count(*)=1 and min(name)='Proyek tim' from public.projects),'viewer reads team project but not personal project');
select pg_temp.assert_true((select count(*)=1 from public.assets),'viewer reads team asset metadata');
select pg_temp.assert_true((select count(*)=1 from storage.objects where bucket_id='studio-assets'),'viewer reads team objects');
select pg_temp.assert_true((select count(*)=1 from public.workspace_members
  where workspace_id=current_setting('studio.test_team')::uuid),'viewer sees own membership only');
select pg_temp.assert_sqlstate($x$insert into public.projects(workspace_id,name)
  values (current_setting('studio.test_team')::uuid,'No')$x$,'42501','viewer cannot create project');
with x as (update public.projects set name='No' returning id)
select pg_temp.assert_true((select count(*)=0 from x),'viewer cannot update projects');
with x as (delete from public.assets returning id)
select pg_temp.assert_true((select count(*)=0 from x),'viewer cannot delete asset metadata');
select pg_temp.assert_sqlstate($x$insert into storage.objects(bucket_id,name)
  values ('studio-assets',current_setting('studio.test_team')||'/02000000-0000-4000-8000-000000000002')$x$,'42501','viewer cannot upload');

set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000002","role":"authenticated"}';
with x as (update public.projects set editor_state='{"scenes":[{"title":"A"}]}' where name='Proyek tim' returning id)
select pg_temp.assert_true((select count(*)=1 from x),'editor can persist project state');
insert into public.projects(workspace_id,name,status)
  values (current_setting('studio.test_team')::uuid,'Proyek baru editor','in_progress');
insert into storage.objects(bucket_id,name)
  values ('studio-assets',current_setting('studio.test_team')||'/02000000-0000-4000-8000-000000000002');
select pg_temp.assert_sqlstate($x$update public.projects set workspace_id=current_setting('studio.test_personal')::uuid$x$,'42501','project tenant cannot be reassigned');
select pg_temp.assert_sqlstate($x$update public.assets set object_path='forged'$x$,'42501','asset path cannot be reassigned');
select pg_temp.assert_sqlstate($x$update public.workspace_members set role='owner'$x$,'42501','membership direct writes denied');
select pg_temp.assert_sqlstate($x$select public.set_workspace_member(current_setting('studio.test_team')::uuid,'viewer@example.test','editor')$x$,'42501','editor cannot change roles');

set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000001","role":"authenticated"}';
select pg_temp.assert_true((select editor_state->'scenes'->0->>'title'='A' and updated_at > created_at
  from public.projects where name='Proyek tim'),'different session observes persisted editor state and updated timestamp');
select public.set_workspace_member(current_setting('studio.test_team')::uuid,'editor@example.test','viewer');

set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000002","role":"authenticated"}';
with x as (delete from public.projects where name='Proyek baru editor' returning id)
select pg_temp.assert_true((select count(*)=0 from x),'role downgrade takes effect without refreshing JWT');

set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.remove_workspace_member(current_setting('studio.test_team')::uuid,'01000000-0000-4000-8000-000000000002');

set local request.jwt.claims = '{"sub":"01000000-0000-4000-8000-000000000002","role":"authenticated"}';
select pg_temp.assert_true((select count(*)=0 from public.projects),'revoked member immediately loses project access');
select pg_temp.assert_true((select count(*)=0 from storage.objects where bucket_id='studio-assets'),'revoked member immediately loses object access');

reset role;
rollback;
