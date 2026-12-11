"use client";

import { useEffect, useState } from "react";
import { studioClient } from "../supabase";
import { projectStatus, type Project, type Workspace } from "../model";

type Overview = { projects: number; assets: number; recent: Project[] };

export function Dashboard({ workspace, timeZone, navigate }: {
  workspace: Workspace; timeZone: string; navigate: (section: "Proyek" | "Pustaka aset") => void;
}) {
  const [overview, setOverview] = useState<Overview>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const db = studioClient();
    Promise.all([
      db.from("projects").select("id,name,description,status,updated_at", { count: "exact" }).eq("workspace_id", workspace.id).order("updated_at", { ascending: false }).limit(5).abortSignal(controller.signal).returns<Project[]>(),
      db.from("assets").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id).abortSignal(controller.signal),
    ]).then(([projects, assets]) => {
      if (controller.signal.aborted) return;
      if (projects.error || assets.error) setError(true);
      else setOverview({ projects: projects.count ?? 0, assets: assets.count ?? 0, recent: projects.data });
    });
    return () => controller.abort();
  }, [workspace.id]);

  if (error) return <p role="alert">Ringkasan gagal dimuat.</p>;
  if (!overview) return <p role="status">Memuat ringkasan…</p>;

  const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone });
  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <button className="studio-card text-left hover:border-plum/40" onClick={() => navigate("Proyek")}>
          <span className="text-sm text-muted">Proyek</span><strong className="block font-display text-4xl">{overview.projects}</strong>
        </button>
        <button className="studio-card text-left hover:border-plum/40" onClick={() => navigate("Pustaka aset")}>
          <span className="text-sm text-muted">Aset</span><strong className="block font-display text-4xl">{overview.assets}</strong>
        </button>
      </div>
      <section className="studio-card">
        <h2 className="text-lg font-semibold">Proyek terakhir diperbarui</h2>
        {!overview.recent.length && <p className="mt-4 text-sm text-muted">Workspace ini belum memiliki proyek.</p>}
        <ul className="mt-2 divide-y divide-ink/10">
          {overview.recent.map((project) => <li key={project.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
            <strong className="break-all">{project.name}</strong>
            <span className="text-muted">{projectStatus[project.status]} · {date.format(new Date(project.updated_at))}</span>
          </li>)}
        </ul>
      </section>
    </div>
  );
}
