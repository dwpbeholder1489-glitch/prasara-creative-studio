import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const sql = name => readFile(new URL("../supabase/migrations/" + name, import.meta.url), "utf8");
const ids = {
  owner: "00000000-0000-4000-8000-000000000001", viewer: "00000000-0000-4000-8000-000000000002",
  outsider: "00000000-0000-4000-8000-000000000003",
};
const blank = { version: 1, mode: "manual", brief: {}, scenes: [] };
const filled = { ...blank, scenes: [{ id: "opening", shots: [{ id: "wide" }] }] };

test("actual PostgreSQL migrations: create, save, version, RLS and atomic concurrent handoff", async () => {
  const db = new PGlite();
  const use = async (id, anon = false) => {
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('test.uid',$1,false), set_config('test.jwt',$2,false)", [id, JSON.stringify({ is_anonymous: anon })]);
  };
  let checked = 0;
  const expect = (a, b) => { assert.deepEqual(a, b); checked++; };
  const denied = async (promise, code = "42501") => { await assert.rejects(promise, e => e.code === code); checked++; };
  const get = async (query, values = []) => (await db.query(query, values)).rows;
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      grant usage on schema auth to anon, authenticated;
      create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,is_anonymous boolean not null default false);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('test.uid',true),'')::uuid$$;
      create function auth.jwt() returns jsonb language sql stable as
        $$select coalesce(nullif(current_setting('test.jwt',true),'')::jsonb,'{}')$$;
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
    `);
    await db.exec(await sql("20261211063847_studio_core.sql"));
    await db.exec(await sql("20261211113346_studio_preproduction.sql"));
    for (const [role,id] of Object.entries(ids)) {
      await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,'{}')",[id,role+"@example.invalid"]);
    }
    const [target] = await get("select id from public.workspaces where owner_id=$1",[ids.owner]);
    const [foreign] = await get("select id from public.workspaces where owner_id=$1",[ids.outsider]);
    const workspace = target.id;
    await db.query("insert into public.workspace_members(workspace_id,user_id,role) values($1,$2,'viewer')",[workspace,ids.viewer]);
    await use(ids.owner);
    const create = (w,payload=blank) => get("select public.studio_preproduction_create($1,'Studio test','{}'::jsonb,$2::jsonb) as id",[w,JSON.stringify(payload)]);
    const invalid = await get("select count(*)::int as n from projects where workspace_id=$1",[workspace]);
    await denied(create(workspace, { ...blank, version: 7 }),"22023");
    expect(await get("select count(*)::int as n from projects where workspace_id=$1",[workspace]),invalid);
    const [{ id }] = await create(workspace);
    const read = () => get("select revision,scene_count,storyboard_count,blueprint,manifest from studio_blueprints where project_id=$1",[id]);
    const versions = () => get("select label,blueprint from studio_blueprint_versions where project_id=$1",[id]);
    const save = (revision, blueprint, label=null, composition=null, timestamp=null, w=workspace) =>
      get("select public.studio_preproduction_save($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7::jsonb,$8) as result",
        [w,id,revision,JSON.stringify(blueprint),label,composition && JSON.stringify({version:1}),composition && JSON.stringify(composition),timestamp]);
    expect((await read())[0].blueprint,blank);
    await denied(save(1,filled,null,null,null,foreign.id));
    await denied(save(1,{...blank,scenes:Array.from({length:61},()=>({}))}),"22023");
    const saved = (await save(1,filled,"Cut 1"))[0].result;
    expect(saved.revision,2);
    expect((await read())[0].storyboard_count,1);
    expect(await versions(),[{label:"Cut 1",blueprint:filled}]);
    await denied(save(1,blank),"40001");
    const [{ timestamp }] = await get("select updated_at::text as timestamp from projects where id=$1",[id]);
    await get("update projects set editor_state='{\"manual\":true}' where id=$1",[id]);
    await denied(save(2,filled,null,{layers:[{id:"generated"}]},timestamp),"40001");
    expect((await read())[0].revision,2);
    const [{ timestamp: fresh }] = await get("select updated_at::text as timestamp from projects where id=$1",[id]);
    const composition = { layers: [{ id: "generated" }, { id: "manually-kept" }] };
    expect((await save(2,filled,null,composition,fresh))[0].result.revision,3);
    expect((await get("select editor_state from projects where id=$1",[id]))[0].editor_state,composition);
    expect((await read())[0].manifest,{version:1});
    expect((await save(3,blank))[0].result.revision,4);
    expect((await read())[0].manifest,{version:1});
    const [{ blueprint: previous }] = await versions();
    expect((await save(4,previous))[0].result.revision,5);
    expect((await read())[0].blueprint,filled);
    expect((await get("select editor_state from projects where id=$1",[id]))[0].editor_state,composition);

    await use(ids.viewer);
    expect((await read()).length,1);
    expect((await versions()).length,1);
    await denied(save(5,blank));
    await denied(create(workspace));
    await denied(get("update studio_blueprints set revision=20 where project_id=$1",[id]));
    await use(ids.outsider);
    expect(await read(),[]);
    expect(await versions(),[]);
    await denied(save(5,blank));
    await denied(save(5,blank,null,null,null,foreign.id));
    await use(ids.owner,true);
    expect(await read(),[]);
    await denied(save(5,blank));
    await db.exec("reset role; set role anon");
    await denied(read());
    await denied(save(5,blank));
    await db.exec("reset role");
    await db.query("update workspace_members set role='editor' where workspace_id=$1 and user_id=$2",[workspace,ids.viewer]);
    await use(ids.viewer);
    expect((await save(5,blank))[0].result.revision,6);
    await use(ids.owner);
    await db.query("delete from projects where id=$1",[id]);
    expect(await read(),[]);
    expect(await versions(),[]);
    console.log(`Phase 04 database: ${checked} assertions`);
  } finally { await db.close(); }
});
