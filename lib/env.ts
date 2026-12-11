export function studioEnv() {
  const url = process.env.CREATIVE_SUPABASE_URL;
  const key = process.env.CREATIVE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const target = new URL(url);
    const local = ["127.0.0.1", "localhost"].includes(target.hostname);
    if (target.host === "exesrrnkmlzzqvstdxmg.supabase.co" || (!local && (target.protocol !== "https:" || !target.hostname.endsWith(".supabase.co")))) return null;
    if (!key.startsWith("sb_publishable_") && !(local && key.startsWith("eyJ"))) return null;
    return { url:target.origin, key };
  } catch { return null; }
}
export function authOrigin() {
  const raw = process.env.CREATIVE_SITE_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost","127.0.0.1"].includes(url.hostname)) ? url.origin : null;
  } catch { return null; }
}
