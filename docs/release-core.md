# SaaS Core: deployment and verification

This app uses a dedicated PRASARA Creative Studio Supabase project. Do not link or run a migration against PRASARA OS. The environment parser refuses the existing PRASARA OS project URL. The server uses only a publishable key and authenticated sessions; no service-role key is required.

## Deploy

1. Confirm the target is the existing **prasara-creative-studio** project in Vercel, linked to the repository of the same name. Framework: Next.js; root directory: repo root; leave the output override empty.
2. Set `CREATIVE_SUPABASE_URL`, `CREATIVE_SUPABASE_PUBLISHABLE_KEY`, and `CREATIVE_SITE_URL` for the chosen Vercel environment. The site URL is the exact HTTPS origin for that environment. Keep production and preview configuration separate.
3. In the dedicated Supabase Auth URL Configuration, set Site URL to the production origin. Allow the exact auth callback URLs ending in `/auth/callback?flow=signup` and `/auth/callback?flow=recovery`. Add equivalent exact staging URLs only if needed. Local PKCE links need the exact localhost origin allowed, and must open in the browser that initiated the request.
4. Keep mail confirmation enabled and configure SMTP using a permitted sender. [Supabase's default sender only delivers to organization members](https://supabase.com/docs/guides/auth/auth-smtp) and is not suitable for public signups or password recovery. Do not weaken verification or deploy a paid integration to bypass this gate.
5. Run the migration in `supabase/migrations/` only on the dedicated Supabase project if it has not already been applied; confirm RLS, storage bucket privacy, and Security Advisor. Use fixtures or authorized test accounts, not live business records.
6. Test Vercel Preview first. Check `/api/health` reports `coreConfigured: true`, then complete verified email registration, password reset via link, login/logout, reload persistence, uploads/downloads, and role checks. Validate production with two separate accounts after promotion. Don't declare the stage finished without the live checks.

## Role matrix

| Action | Owner | Editor | Viewer |
|---|---|---|---|
| Read workspace, projects and assets | Yes | Yes | Yes |
| Create/update/archive projects and storyboard | Yes | Yes | No |
| Upload/delete assets | Yes | Yes | No |
| Manage registered members in a team workspace | Yes | No | No |

Personal workspace is private and unshareable. Team membership requires a registered, email-verified account. Changing membership takes effect for subsequent DB/storage requests without changing the member's JWT. Editor state is stored in Supabase with an optimistic revision check; the current editor is a storyboard/shot planner, not a video renderer. The asset limit is 4 MB per file.

## Repeat tests locally

- `npm ci && npm run build && npm run typecheck`
- `find 'app/(core)/w' -name model.test.mjs -exec node {} \;`
- Follow [the database instructions](database.md) to run SQL authorization checks against actual PostgreSQL.

## Initial owner-only launch

Keep `CREATIVE_TEAM_ENABLED=false`. In the dedicated Supabase project, the second migration denies signup for every email until the approved email is inserted into the private allowlist. Seed just the owner email out-of-band (don't put personal details in SQL files or public Git history); use a parameterized equivalent of a parameterized insert of the approved email, SHA-256 digest of a cryptographically random 32-byte base64url token, and an expiry. Deliver that token privately as `/auth/register#token`, not as a query parameter. The trigger strips the transient token metadata from the Auth account. The verified email remains required; possession of the activation link alone does not establish an Auth session. Do not remove the database-side check to enable collaboration testing on production. Sign in and reset flows still require verified email; first activation and recovery should be tested using the owner's mailbox with the owner participating.
