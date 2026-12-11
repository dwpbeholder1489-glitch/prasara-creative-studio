"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { studioClient } from "../supabase";
import { canEdit, type Asset, type Project, type Workspace } from "../model";
import { studioHref, preproductionHref } from "../navigation";
import { uploadWorkspaceAsset } from "../asset-upload";
import { readDocument } from "../_editor/document";
import { blankBlueprint, readBlueprint, type Blueprint } from "./model";
import { buildProduction, readBuildManifest } from "./engine";
import { Phase04Dashboard, Phase04Editor, type Phase04ProjectSummary } from "./presentation";

type StoredBlueprint = {
  blueprint: unknown; manifest: unknown; revision: number; updated_at: string;
};
type VersionRow = { id: string; label: string; created_at: string };
type DashboardRow = { project_id: string; revision: number; scene_count: number; storyboard_count: number; updated_at: string };
type Loaded = { project: Project; row: StoredBlueprint | null; assets: Asset[]; versions: VersionRow[] };
type Timeline = { past: Blueprint[]; current: Blueprint; future: Blueprint[] };
type SaveReceipt = { revision: number; updated_at: string; checkpoint_id?: string };
const assetFields = "id,name,object_path,mime_type,size_bytes";
const projectFields = "id,name,status,description,updated_at,editor_state";
const versionFields = "id,label,created_at";
const encoded = (doc: Blueprint) => JSON.stringify(doc);
const saveFailure = "Gagal menyimpan blueprint. Periksa koneksi dan coba lagi.";

export function Phase04({ workspace, id, dirtyChange, newProject }: {
  workspace: Workspace; id: string | null; dirtyChange: (value: boolean) => void; newProject: (mode: Blueprint["mode"]) => void;
}) {
  return id
    ? <Phase04Load key={workspace.id + id} workspace={workspace} id={id} dirtyChange={dirtyChange} />
    : <Phase04Home key={workspace.id} workspace={workspace} newProject={newProject} />;
}

function Phase04Home({ workspace, newProject }: { workspace: Workspace; newProject: (mode: Blueprint["mode"]) => void }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Phase04ProjectSummary[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    const db = studioClient();
    Promise.all([
      db.from("projects").select("id,name,status,updated_at").eq("workspace_id", workspace.id)
        .order("updated_at", { ascending: false }).limit(200).abortSignal(abort.signal).returns<Project[]>(),
      db.from("studio_blueprints").select("project_id,revision,scene_count,storyboard_count,updated_at").eq("workspace_id", workspace.id)
        .order("updated_at", { ascending: false }).limit(500).abortSignal(abort.signal).returns<DashboardRow[]>(),
    ]).then(([projects, counts]) => {
      if (abort.signal.aborted) return;
      if (projects.error || counts.error) { setProjects([]); setError("Gagal memuat proyek pra-produksi. Coba muat ulang."); return; }
      const stats = new Map(counts.data.map(row => [row.project_id, row]));
      setProjects(projects.data.map(project => ({
        id: project.id, name: project.name, status: project.status,
        updatedAt: stats.get(project.id)?.updated_at ?? project.updated_at,
        version: stats.get(project.id)?.revision,
        sceneCount: stats.get(project.id)?.scene_count,
        storyboardCount: stats.get(project.id)?.storyboard_count,
      })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    }).catch(() => { if (!abort.signal.aborted) { setError("Gagal memuat proyek pra-produksi. Coba muat ulang."); setProjects([]); } });
    return () => abort.abort();
  }, [workspace.id]);
  return <>
    {error && <p className="studio-alert" role="alert">{error}</p>}
    <Phase04Dashboard projects={projects ?? []} busy={!projects} readOnly={!canEdit(workspace.role)}
      onNewProject={newProject} onOpenProject={id => router.push(preproductionHref(workspace.id, id))} />
  </>;
}

function Phase04Load({ workspace, id, dirtyChange }: { workspace: Workspace; id: string; dirtyChange: (value: boolean) => void }) {
  const [loaded, setLoaded] = useState<Loaded>();
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const db = studioClient();
    setNotice("");
    Promise.all([
      db.from("projects").select(projectFields).eq("workspace_id", workspace.id).eq("id", id)
        .abortSignal(abort.signal).maybeSingle<Project>(),
      db.from("studio_blueprints").select("blueprint,manifest,revision,updated_at")
        .eq("workspace_id", workspace.id).eq("project_id", id).abortSignal(abort.signal).maybeSingle<StoredBlueprint>(),
      db.from("assets").select(assetFields).eq("workspace_id", workspace.id).order("created_at", { ascending: false })
        .limit(500).abortSignal(abort.signal).returns<Asset[]>(),
      db.from("studio_blueprint_versions").select(versionFields).eq("workspace_id", workspace.id).eq("project_id", id)
        .order("created_at", { ascending: false }).limit(100).abortSignal(abort.signal).returns<VersionRow[]>(),
    ]).then(([project, row, assets, versions]) => {
      if (abort.signal.aborted) return;
      if (project.error || row.error || assets.error || versions.error) setNotice("Data pra-produksi belum bisa dimuat.");
      else if (!project.data) setNotice("Proyek tidak ditemukan di workspace ini.");
      else setLoaded({ project: project.data, row: row.data, assets: assets.data ?? [], versions: versions.data ?? [] });
    }).catch(() => { if (!abort.signal.aborted) setNotice("Data pra-produksi belum bisa dimuat."); });
    return () => abort.abort();
  }, [workspace.id, id, attempt]);

  if (!loaded) return <section className="studio-card">
    <p className="muted-empty" role={notice ? "alert" : "status"}>{notice || "Memuat pra-produksi…"}</p>
    {notice && <button className="studio-secondary" onClick={() => setAttempt(x => x + 1)}>Coba lagi</button>}
  </section>;
  return <Phase04Workspace {...loaded} workspace={workspace} dirtyChange={dirtyChange} />;
}

function Phase04Workspace({ workspace, project, row, assets: initialAssets, versions: initialVersions, dirtyChange }: Loaded & {
  workspace: Workspace; dirtyChange: (value: boolean) => void;
}) {
  const router = useRouter();
  const writable = canEdit(workspace.role);
  const [history, setHistory] = useState<Timeline>(() => ({
    past: [], current: row ? readBlueprint(row.blueprint) : blankBlueprint(), future: [],
  }));
  const current = useRef(history.current);
  current.current = history.current;
  const savedRevision = useRef(row?.revision ?? 0);
  const manifest = useRef(readBuildManifest(row?.manifest));
  const [savedDoc, setSavedDoc] = useState(() => encoded(history.current));
  const [versions, setVersions] = useState(initialVersions);
  const [assets, setAssets] = useState(initialAssets);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = writable && encoded(history.current) !== savedDoc;

  useEffect(() => { dirtyChange(dirty || busy); }, [dirtyChange, dirty, busy]);
  useEffect(() => () => dirtyChange(false), [dirtyChange]);

  const change = useCallback((next: Blueprint) => {
    if (!writable) return;
    setHistory(h => encoded(next) === encoded(h.current) ? h : ({
      past: [...h.past.slice(-59), h.current], current: next, future: [],
    }));
  }, [writable]);

  const persist = useCallback(async (checkpoint?: string, build?: { sceneId?: string; kind?: "build" | "rebuild" }) => {
    if (!writable || lock.current) return false;
    lock.current = true;
    setBusy(true);
    setSaveError("");
    if (checkpoint || build) setNotice("");
    try {
      const db = studioClient();
      const blueprint = current.current;
      const input: Record<string, unknown> = {
        p_workspace: workspace.id, p_project: project.id, p_revision: savedRevision.current,
        p_blueprint: blueprint,
      };
      let buildNotice = "";
      if (checkpoint) input.p_checkpoint = checkpoint;
      if (build) {
        const { data: latest, error } = await db.from("projects").select("editor_state,updated_at")
          .eq("workspace_id", workspace.id).eq("id", project.id).maybeSingle<Pick<Project, "editor_state" | "updated_at">>();
        if (error || !latest) throw new Error("Komposisi terbaru gagal dibaca. Build belum disimpan.");
        const latestDoc = readDocument(latest.editor_state);
        const result = buildProduction(blueprint, latestDoc, {
          sceneId: build.sceneId, assets, manifest: manifest.current,
        });
        if (result.document === latestDoc) {
          setNotice(result.issues.map(x => x.message).join(" ") || "Tidak ada adegan yang dapat dibangun.");
          return false;
        }
        input.p_manifest = result.manifest;
        input.p_composition = result.document;
        input.p_editor_updated_at = latest.updated_at;
        buildNotice = [build.kind === "rebuild" ? "Adegan dibangun ulang." : "Komposisi produksi tersimpan di Creative Editor.",
          ...result.issues.map(x => x.message)].join(" ");
      }
      const { data, error } = await db.rpc("studio_preproduction_save", input);
      if (error || !data) {
        if (error?.code === "40001" || error?.code === "22023") throw new Error(error.message);
        throw new Error(build ? "Build gagal disimpan. Komposisi sebelumnya tidak diubah." : saveFailure);
      }
      const receipt = data as SaveReceipt;
      savedRevision.current = receipt.revision;
      setSavedDoc(encoded(blueprint));
      if (build) {
        manifest.current = input.p_manifest as typeof manifest.current;
        setNotice(buildNotice);
      }
      if (checkpoint && receipt.checkpoint_id) {
        setVersions(items => [{ id: receipt.checkpoint_id!, label: checkpoint, created_at: receipt.updated_at }, ...items]);
        setNotice("Versi blueprint tersimpan.");
      }
      return true;
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : saveFailure);
      return false;
    } finally { lock.current = false; setBusy(false); }
  }, [workspace.id, project.id, writable, assets]);

  useEffect(() => {
    if (!dirty || busy || saveError) return;
    const timeout = setTimeout(() => { void persist(); }, 550);
    return () => clearTimeout(timeout);
  }, [dirty, busy, saveError, history.current, persist]);

  async function navigate(dest: string) {
    if (lock.current) { setNotice("Tunggu sampai penyimpanan selesai."); return; }
    if (dirty && !await persist()) return;
    router.push(dest);
  }

  function undo() {
    if (!writable) return;
    setHistory(h => h.past.length ? ({
      past: h.past.slice(0, -1), current: h.past.at(-1)!, future: [h.current, ...h.future],
    }) : h);
  }
  function redo() {
    if (!writable) return;
    setHistory(h => h.future.length ? ({
      past: [...h.past, h.current], current: h.future[0], future: h.future.slice(1),
    }) : h);
  }

  async function restore(id: string) {
    if (!writable || !versions.some(v => v.id === id) || lock.current) return;
    const { data, error } = await studioClient().from("studio_blueprint_versions").select("blueprint")
      .eq("workspace_id", workspace.id).eq("project_id", project.id).eq("id", id).maybeSingle<{ blueprint: unknown }>();
    if (error || !data) { setNotice("Versi tidak berhasil dimuat."); return; }
    change(readBlueprint(data.blueprint));
    setNotice("Versi dimuat ke draf. Komposisi Creative Editor tidak diubah.");
  }

  async function upload(file: File) {
    if (!writable) throw new Error("Workspace ini hanya dapat dibaca.");
    const asset = await uploadWorkspaceAsset(workspace.id, file);
    setAssets(items => [asset, ...items]);
    return asset;
  }

  return <Phase04Editor project={project} editorBase={readDocument(project.editor_state)} blueprint={history.current} assets={assets} readOnly={!writable}
    saveState={busy ? "saving" : saveError ? "error" : dirty ? "idle" : "saved"}
    notice={saveError || notice}
    versions={versions.map(v => ({ id: v.id, label: v.label, createdAt: v.created_at }))}
    onChange={change} onUndo={undo} onRedo={redo} canUndo={history.past.length > 0} canRedo={history.future.length > 0}
    onSave={() => { void persist(); }}
    onVersionSave={label => { if (label.trim()) void persist(label.trim()); }}
    onVersionRestore={id => { void restore(id); }}
    onBack={() => { void navigate(preproductionHref(workspace.id)); }}
    onOpenCreativeEditor={() => { void navigate(studioHref(workspace.id, "projects", project.id)); }}
    onBuild={(sceneId, kind) => { void persist(undefined, { sceneId, kind }); }}
    onUpload={upload} onResolveAsset={async id => {
      if (!assets.some(asset => asset.id === id)) throw new Error("Aset tidak tersedia di workspace ini.");
      return `/studio/aset/${encodeURIComponent(id)}?preview`;
    }} />;
}
