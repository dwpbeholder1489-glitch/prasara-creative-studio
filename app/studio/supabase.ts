import { createBrowserClient } from "@supabase/ssr";

export const supabaseUrl = process.env.NEXT_PUBLIC_STUDIO_SUPABASE_URL ?? "https://aufnhvcaiijforyqgrxa.supabase.co";
// The publishable key identifies the dedicated Studio project. RLS authorizes every operation.
export const supabaseKey = process.env.NEXT_PUBLIC_STUDIO_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_TPhV7L2OSsdU4orDg14OZA_3OTyQFgj";

export const studioClient = () => createBrowserClient(supabaseUrl, supabaseKey);
