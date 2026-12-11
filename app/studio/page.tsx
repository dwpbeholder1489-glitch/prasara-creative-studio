import { redirect } from "next/navigation";
import { studioServer } from "./server";
import { Studio } from "./_components/studio";
import type { Profile, Role } from "./model";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ workspace?: string | string[] }> }) {
  const supabase = await studioServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) redirect("/masuk");

  const [profile, workspaces] = await Promise.all([
    supabase.from("profiles").select("id,display_name,time_zone").eq("id", user.id).single<Profile>(),
    supabase.from("workspace_members").select("role,workspace:workspaces(id,name,kind)").eq("user_id", user.id)
      .order("created_at")
      .returns<{ role: Role; workspace: { id: string; name: string; kind: "personal" | "team" } }[]>(),
  ]);

  if (profile.error || workspaces.error) throw new Error("Gagal membuka ruang kerja.");
  const { workspace } = await searchParams;
  return <Studio initialWorkspace={typeof workspace === "string" ? workspace : undefined} email={user.email ?? ""} profile={profile.data} workspaces={workspaces.data.map(({ role, workspace }) => ({ ...workspace, role }))} />;
}
