"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { studioClient } from "../supabase";
import { roleLabel, type Profile, type Workspace } from "../model";
import { Projects } from "./projects";
import { Assets } from "./assets";
import { Settings, Team } from "./settings";
import { Dashboard } from "./dashboard";

const sections = ["Ringkasan", "Proyek", "Pustaka aset", "Tim", "Pengaturan"] as const;
type Section = typeof sections[number];

export function Studio({ workspaces, profile, email, initialWorkspace }: {
  workspaces: Workspace[]; profile: Profile; email: string; initialWorkspace?: string;
}) {
  const [selected, setSelected] = useState(initialWorkspace ?? workspaces[0]?.id ?? "");
  const [section, setSection] = useState<Section>("Ringkasan");
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  const router = useRouter();
  const workspace = workspaces.find((item) => item.id === selected) ?? workspaces[0];

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function logout() {
    if (dirty) return;
    const { error } = await studioClient().auth.signOut({ scope: "local" });
    if (error) setMessage("Gagal keluar. Coba lagi.");
    else window.location.assign("/masuk");
  }

  function switchWorkspace(id: string) {
    setSelected(id);
    const url = new URL(window.location.href);
    url.searchParams.set("workspace", id);
    window.history.replaceState(null, "", url);
    setSection("Ringkasan");
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="bg-plum px-5 py-5 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:px-5 lg:py-8">
        <Link href="/" className="flex w-fit items-center gap-3">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-lg bg-lavender font-display text-xl text-plum">P</span>
          <span><strong className="block text-sm tracking-widest">PRASARA</strong><span className="block text-xs text-lavender">Creative Studio</span></span>
        </Link>
        <label className="mt-6 grid gap-2 text-xs font-semibold text-lavender">
          Workspace
          <select value={workspace?.id ?? ""} disabled={dirty || !workspaces.length} onChange={(event) => switchWorkspace(event.target.value)}
            className="w-full min-w-0 truncate rounded-lg border border-lavender/40 bg-plum p-2.5 text-sm text-white">
            {workspaces.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.kind === "personal" ? "Personal" : "Tim"}</option>)}
          </select>
        </label>
        <nav aria-label="Menu Studio" className="mt-4 flex flex-wrap gap-1 lg:mt-7 lg:flex-col">
          {sections.map((item) => (
            <button key={item} aria-current={section === item ? "page" : undefined} disabled={dirty && section !== item}
              onClick={() => setSection(item)}
              className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-white/15 disabled:opacity-50 ${section === item ? "bg-white/20 text-white" : "text-lavender"}`}>
              {item}
            </button>
          ))}
        </nav>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/20 pt-4 lg:mt-auto">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{profile.display_name}</p>
            <p className="truncate text-xs text-lavender">{email}</p>
          </div>
          <button type="button" disabled={dirty} onClick={logout} className="text-xs underline disabled:opacity-50">Keluar</button>
        </div>
      </aside>

      <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-8 lg:px-12 lg:py-11">
        <header className="mb-7 border-b border-ink/10 pb-5">
          {workspace && <p className="mb-2 text-sm text-muted">{workspace.name} · {roleLabel[workspace.role]}</p>}
          <h1 className="font-display text-4xl tracking-tight sm:text-5xl">{section}</h1>
        </header>
        <p className="text-sm text-muted" role="status">{message}</p>
        {section === "Pengaturan" && <Settings key={workspace?.id} workspace={workspace} profile={profile} selectWorkspace={switchWorkspace} />}
        {section === "Tim" && <Team key={workspace?.id} workspace={workspace} selectWorkspace={switchWorkspace} />}
        {workspace && section === "Ringkasan" && <Dashboard key={workspace.id} workspace={workspace} timeZone={profile.time_zone} navigate={setSection} />}
        {workspace && section === "Proyek" && <Projects key={workspace.id} workspace={workspace} onDirty={setDirty} />}
        {workspace && section === "Pustaka aset" && <Assets key={workspace.id} workspace={workspace} />}
      </main>
    </div>
  );
}
