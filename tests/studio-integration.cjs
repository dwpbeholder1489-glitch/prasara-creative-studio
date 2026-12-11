const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");
const { readFileSync } = require("node:fs");
const { PRASARA_TEST_FIXTURE, PRASARA_TEST_SUPABASE_URL: URL, PRASARA_TEST_SUPABASE_KEY: KEY } = process.env;
if (!PRASARA_TEST_FIXTURE || !URL || !KEY) throw new Error("Set the three PRASARA_TEST_* variables for dedicated test accounts.");
const { users, password } = JSON.parse(readFileSync(PRASARA_TEST_FIXTURE, "utf8"));
if (users.length !== 3 || !users.every(({ email }) => email.startsWith("studio-phase02-") && email.endsWith("@example.invalid"))) {
  throw new Error("Use three disposable studio-phase02-*@example.invalid accounts.");
}
const client = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
function ok(result) {
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}
async function main() {
  const anonymous = client();
  assert((await anonymous.from("projects").select("id")).error);
  assert((await anonymous.auth.signUp({ email: "studio-phase02-denied@example.invalid", password, options: { data: { owner_activation: "invalid" } } })).error);
  assert((await anonymous.auth.signInWithPassword({ email: users[0].email, password: "wrong-password" })).error);
  const actors = await Promise.all(users.map(async ({ email, id }) => {
    const db = client();
    assert.equal(ok(await db.auth.signInWithPassword({ email, password })).user.id, id);
    const personal = ok(await db.from("workspaces").select("id,kind").eq("kind", "personal").single());
    const profile = ok(await db.from("profiles").select("id,display_name").single());
    assert.equal(profile.id, id);
    return { db, personal: personal.id };
  }));
  const [{ db: owner }, { db: member }, { db: outsider }] = actors;
  assert.deepEqual(ok(await outsider.from("workspaces").select("id").eq("id", actors[0].personal)), []);
  const team = ok(await owner.rpc("create_team_workspace", { p_name: "Phase 02 isolation check" }));
  const project = ok(await owner.from("projects").insert({ workspace_id: team, name: "Isolation check" }).select().single());
  const code = randomBytes(32).toString("hex");
  assert((await outsider.rpc("invite_member", { p_workspace: team, p_role: "editor", p_email: users[2].email, p_code: code })).error);
  ok(await owner.rpc("invite_member", { p_workspace: team, p_role: "viewer", p_email: users[1].email, p_code: code }));
  assert((await outsider.rpc("accept_invitation", { p_code: code })).error);
  assert.equal(ok(await member.rpc("accept_invitation", { p_code: code })), team);
  assert((await member.rpc("accept_invitation", { p_code: code })).error);
  assert.equal(ok(await owner.rpc("member_directory", { p_workspace: team })).length, 2);
  assert.deepEqual(ok(await outsider.rpc("member_directory", { p_workspace: team })), []);
  assert.equal(ok(await member.from("projects").select("name").eq("id", project.id).single()).name, "Isolation check");
  assert.deepEqual(ok(await member.from("projects").update({ description: "Forbidden" }).eq("id", project.id).select()), []);
  assert((await member.from("projects").insert({ workspace_id: team, name: "Forbidden" })).error);
  assert((await member.rpc("change_member_role", { p_workspace: team, p_user: users[1].id, p_role: "editor" })).error);
  assert((await owner.rpc("change_member_role", { p_workspace: team, p_user: users[0].id, p_role: "viewer" })).error);
  ok(await owner.rpc("change_member_role", { p_workspace: team, p_user: users[1].id, p_role: "editor" }));
  const written = ok(await member.from("projects").update({ description: "Persisted brief" })
    .eq("id", project.id).eq("updated_at", project.updated_at).select().single());
  assert.notEqual(written.updated_at, project.updated_at);
  assert.deepEqual(ok(await owner.from("projects").update({ description: "Stale" }).eq("id", project.id).eq("updated_at", project.updated_at).select()), []);
  assert.equal(ok(await owner.from("projects").select("description").eq("id", project.id).single()).description, "Persisted brief");
  assert.deepEqual(ok(await outsider.from("projects").select("*").eq("workspace_id", team)), []);
  const id = randomUUID();
  const path = team + "/" + id;
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLZkAAAAASUVORK5CYII=", "base64");
  const storage = (db) => db.storage.from("studio-assets");
  ok(await member.from("assets").insert({ id, workspace_id: team, object_path: path, name: "fixture.png", mime_type: "image/png", size_bytes: png.length }));
  ok(await storage(member).upload(path, png, { contentType: "image/png", cacheControl: "0" }));
  try {
    const data = ok(await storage(owner).download(path, {}, { cache: "no-store" }));
    assert.deepEqual(Buffer.from(await data.arrayBuffer()), png);
    assert((await storage(outsider).download(path, {}, { cache: "no-store" })).error);
    assert((await storage(anonymous).download(path, {}, { cache: "no-store" })).error);
    assert((await storage(outsider).upload(team + "/" + randomUUID(), png, { contentType: "image/png", cacheControl: "0" })).error);
    assert(!(await fetch(URL + "/storage/v1/object/public/studio-assets/" + path)).ok);
    ok(await owner.rpc("change_member_role", { p_workspace: team, p_user: users[1].id, p_role: "viewer" }));
    assert.equal(ok(await storage(member).download(path, {}, { cache: "no-store" })).size, png.length);
    assert((await storage(member).upload(team + "/" + randomUUID(), png, { contentType: "image/png", cacheControl: "0" })).error);
    ok(await owner.rpc("remove_workspace_member", { p_workspace_id: team, p_user_id: users[1].id }));
    assert.deepEqual(ok(await member.from("workspaces").select("id").eq("id", team)), []);
    const jwt = ok(await member.auth.getSession()).session.access_token;
    const req = await fetch(URL + "/storage/v1/object/authenticated/studio-assets/" + path + "?check=" + randomUUID(), { headers: { authorization: "Bearer " + jwt, apikey: KEY } });
    console.log("Revoked direct request", req.status, req.headers.get("cf-cache-status"));
    assert(!req.ok);
  } finally {
    ok(await storage(owner).remove([path]));
    ok(await owner.from("assets").delete().eq("id", id));
  }
  ok(await owner.auth.signOut({ scope: "local" }));
  assert.equal(ok(await owner.auth.getSession()).session, null);
  console.log("PASS Auth login/rejection/logout; personal workspace; team invitation and roles; project persistence/CAS; private storage read/write/revocation; tenant isolation");
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
