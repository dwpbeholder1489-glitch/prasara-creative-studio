# Creative Studio database
Use a new Supabase project exclusively for Creative Studio. Never point this migration or these tests at PRASARA OS. If the dashboard asks for an organization upgrade or shows a nonzero project charge, stop.

## Apply and verify
1. Apply `supabase/migrations/20261211063550_studio_core.sql` to the dedicated project with Supabase migrations. Default exposed schemas are sufficient; never expose `studio_private` in Data API settings.
2. Confirm email/password Auth is enabled and anonymous signup is disabled. Set the site URL and allowed redirects to the real Studio deployment, plus a localhost URL only when needed for development. Install the signup/recovery templates documented by the application. Keep credentials out of commits; the app uses the public project key with the signed-in user's identity.
3. Supabase's [built-in SMTP](https://supabase.com/docs/guides/auth/auth-smtp) only sends to project-team addresses and is rate-limited. Public email confirmation and recovery need SMTP approved for the Studio domain; confirm delivery and expiration before opening public registration. Do not disable email confirmation to work around this.
4. Run the Studio database's Security Advisor. On an isolated local Supabase database run `psql "$LOCAL_STUDIO_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/studio_isolation.sql`. The tests run in a transaction and roll fixtures back; they test database policies, not sending mail or the Storage HTTP data path. In a real Studio deployment verify signup/confirmation, recovery, login/logout, two-account tenant separation, reloading persisted edits, and real asset upload/download/revocation through Supabase Storage. Include a viewer and a revoked member.

## Access matrix

| Capability | Owner | Editor | Viewer | Nonmember |
| --- | --- | --- | --- | --- |
| Read workspace projects and assets | Yes | Yes | Yes | No |
| Create, edit, remove projects and assets | Yes | Yes | No | No |
| Rename workspace | Yes | No | No | No |
| View full roster and manage roles | Team only | No | No | No |

Users can view/update their own profile only. Each non-anonymous signup gets one private personal workspace. Personal workspaces cannot be shared. The owner of a team workspace can add an already registered, confirmed user by email and grant editor or viewer access; no invitation email is sent. Roles are read from database membership, not user-editable metadata or a cached token claim. Owner transfer/deletion is not part of this release. Admin cleanup must account for private Storage objects before removing an account that owns workspaces; cascading deletions in Postgres do not delete blobs.

Objects in private bucket `studio-assets` use paths `<workspace UUID>/<asset UUID>`. Bucket upload limits and metadata checks both cap size at 4,000,000 bytes and allow only specific image/video/audio types. The bucket does not permit public reads or overwrite. The client should only allow short-lived signed URLs or authenticated downloads and avoid caching private assets. A signed URL already issued before revocation can remain usable until it expires.

### Docker-free check
For database-rule regressions without Docker, run the same transactional SQL tests on PostgreSQL 17 through PGlite. The harness only supplies minimal managed-schema fixtures; it does not simulate GoTrue, PostgREST, SMTP, or the Storage server.

```sh
checkout="$PWD"
test_dir="$(mktemp -d)"
cp supabase/tests/local-postgres.mjs "$test_dir/"
npm install --prefix "$test_dir" --no-audit --no-fund --no-save @electric-sql/pglite@0.3.14
node "$test_dir/local-postgres.mjs" "$checkout"
```
