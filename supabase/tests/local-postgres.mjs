// Docker-free SQL policy check. See docs/database.md; the Auth/Storage services are not emulated.
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const checkout = resolve(process.argv[2] ?? ".");
const db = new PGlite();
let assertions = 0;
const options = {
  onNotice(notice) {
    if (notice.message.startsWith("PASS:")) {
      assertions++;
      console.log(notice.message);
    }
  },
};
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, email_confirmed_at timestamptz,
      raw_user_meta_data jsonb, is_anonymous boolean not null default false, deleted_at timestamptz
    );
    create function auth.jwt() returns jsonb language sql stable as
      'select nullif(current_setting(''request.jwt.claims'',true),'''')::jsonb';
    create function auth.uid() returns uuid language sql stable as
      'select (auth.jwt()->>''sub'')::uuid';
    grant usage on schema auth to anon, authenticated;
    create schema storage;
    create table storage.buckets (
      id text primary key, name text not null, public boolean,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
      name text not null, unique(bucket_id,name)
    );
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
  `);
  console.log((await db.query("select version()")).rows[0].version);
  await db.exec(readFileSync(resolve(checkout, "supabase/migrations/20261211063550_studio_core.sql"), "utf8"), options);
  await db.exec(readFileSync(resolve(checkout, "supabase/tests/studio_isolation.sql"), "utf8"), options);
  if (!assertions) throw new Error("No SQL assertions observed");
  console.log(`Passed ${assertions} SQL policy assertions.`);
} finally {
  await db.close();
}
