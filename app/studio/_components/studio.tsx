"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BookOpenText, Building2, ChevronDown, Clapperboard, Folder, Image, Layers3, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, Settings as SettingsIcon, Users, X } from "lucide-react";
import { Brand } from "../../_components/brand";
import { studioClient } from "../supabase";
import { canEdit, roleLabel, type Profile, type Workspace } from "../model";
import { Jobs } from "./projects";
import { Assets } from "./assets";
import { Settings, Team } from "./settings";
import { Dashboard, FormatIcon, Templates } from "./dashboard";
import { GlobalSearch } from "./global-search";
import { sectionNames, sections, studioHref, preproductionHref, type Section } from "../navigation";
import { blank, formats, type Format } from "../_editor/document";
import { Editor } from "../_editor/editor";
import { Phase04 } from "../_preproduction/controller";
import { blankBlueprint, type ProductionMode } from "../_preproduction/model";
import { templateDocument, type Template } from "../templates";

const icons = { dashboard: LayoutDashboard, projects: Folder, production: Clapperboard, assets: Image, templates: Layers3, preproduction: BookOpenText, team: Users, settings: SettingsIcon };
const mobileSections = ["dashboard", "projects", "production", "assets"] as const;

export function Studio({ workspaces, profile, email }: { workspaces: Workspace[]; profile: Profile; email: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  const [creation, setCreation] = useState<{ format: Format; template?: Template; phaseMode?: ProductionMode }>();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const location = useRef(params.toString());
  const lastLocation = useRef<string | null>(null);
  const view = params.get("view");
  const section = sections.find(item => item === view) ?? "dashboard";
  const editor = params.get("editor");
  const phaseProject = section === "preproduction" ? params.get("preproduction") : null;
  const project = params.get("project");
  const asset = params.get("asset");
  const workspace = workspaces.find(item => item.id === params.get("workspace")) ?? workspaces[0];
  const workspaceId = workspace?.id;

  useEffect(() => {
    const current = params.toString();
    if (current === location.current) return;
    lastLocation.current = location.current;
    location.current = current;
  }, [params]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (creation && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [creation]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const element = shell.current;
    if (!viewport || !element) return;
    const update = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      element.style.setProperty("--studio-visual-height", `${viewport.height}px`);
      element.style.setProperty("--studio-keyboard-inset", `${viewport.scale === 1 ? inset : 0}px`);
      element.dataset.keyboard = String(viewport.scale === 1 && inset > 100);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  async function logout() {
    const { error } = await studioClient().auth.signOut({ scope: "local" });
    if (error) setMessage("Gagal keluar. Coba lagi.");
    else window.location.assign("/masuk");
  }

  function switchWorkspace(id: string) {
    router.push(studioHref(id));
    router.refresh();
  }

  function create(format: Format, template?: Template) {
    if (!workspace || !canEdit(workspace.role)) return;
    setCreateError("");
    setCreation({ format, template });
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspace || !creation || creating) return;
    const values = new FormData(event.currentTarget);
    const name = String(values.get("name")).trim();
    if (!name) { setCreateError("Nama proyek wajib diisi."); return; }
    setCreating(true);
    if (creation.phaseMode) {
      const { data, error } = await studioClient().rpc("studio_preproduction_create", {
        p_workspace: workspace.id, p_name: name, p_composition: blank("custom"),
        p_blueprint: { ...blankBlueprint(), mode: creation.phaseMode, brief: { ...blankBlueprint().brief, title: name } },
      });
      setCreating(false);
      if (error || typeof data !== "string") setCreateError("Proyek pra-produksi gagal dibuat. Coba lagi.");
      else { dialog.current?.close(); router.push(preproductionHref(workspace.id, data)); }
      return;
    }
    const { data, error } = await studioClient().from("projects").insert({
      workspace_id: workspace.id, name,
      editor_state: creation.template ? templateDocument(creation.template) : blank(creation.format, creation.format === "content" ? "9:16" : "16:9"),
    }).select("id").single();
    setCreating(false);
    if (error || !data) setCreateError("Proyek gagal dibuat. Coba lagi.");
    else {
      dialog.current?.close();
      router.push(studioHref(workspace.id, "projects", data.id));
    }
  }

  function backToProjects() {
    const previous = new URLSearchParams(lastLocation.current ?? "");
    if (editor && previous.has("preproduction")) { router.back(); return; }
    if (lastLocation.current !== null && !previous.has("editor") && !previous.has("project")) router.back();
    else if (editor && previous.has("project")) router.back();
    else router.replace(studioHref(workspaceId, "projects"));
  }

  function menuLink(item: Section, compact = false) {
    const Icon = icons[item];
    return <Link key={item} href={studioHref(workspaceId, item)} aria-current={item === section ? "page" : undefined}
      title={compact ? sectionNames[item] : undefined} aria-label={sectionNames[item]} aria-disabled={dirty || undefined}
      onClick={event => { if (dirty) event.preventDefault(); else setMobileMenu(false); }}>
      <Icon size={18} strokeWidth={1.85} />{!compact && <span>{sectionNames[item]}</span>}
    </Link>;
  }

  return <div ref={shell} className={`studio-shell ${collapsed ? "studio-collapsed" : ""} ${editor ? "studio-editor-shell" : ""} ${phaseProject ? "studio-phase04-editing" : ""}`}>
    <aside className="studio-sidebar">
      <Brand compact={collapsed} />
      <nav aria-label="Navigasi utama Studio" className="studio-nav">{sections.map(item => menuLink(item, collapsed))}</nav>
      <button className="sidebar-toggle" aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"} onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={18} /><span>Ciutkan sidebar</span></>}
      </button>
    </aside>
    <div className="studio-workarea">
      <header className="studio-top">
        <div className="studio-mobile-brand"><Brand compact /></div>
        <label className="workspace-selector"><Building2 size={19} />
          <div><span>Workspace</span><select aria-label="Workspace" value={workspaceId ?? ""} disabled={dirty || !workspaces.length} onChange={event => switchWorkspace(event.target.value)}>
            {workspaces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></div><ChevronDown size={13} />
        </label>
        <nav aria-label="Navigasi header Studio" className="studio-top-nav">
          {(["dashboard", "projects", "production", "assets", "templates"] as const).map(item => menuLink(item))}
        </nav>
        <GlobalSearch workspace={workspaceId} disabled={dirty} />
        <details className="studio-account">
          <summary aria-label="Menu akun"><span>{(profile.display_name.trim().charAt(0) || "P").toUpperCase()}</span><ChevronDown size={14} /></summary>
          <div className="account-popover"><strong>{profile.display_name}</strong><small>{email}</small>
            <Link href={studioHref(workspaceId, "settings")} onClick={event => { if (dirty) event.preventDefault(); }}>Pengaturan akun</Link>
            <button disabled={dirty} onClick={logout}><LogOut size={15} /> Keluar</button>
          </div>
        </details>
      </header>
      {message && <p className="studio-alert" role="alert">{message}</p>}
      {editor && workspace ? <Editor key={`${workspace.id}:${editor}`} id={editor} workspace={workspace} userId={profile.id} back={backToProjects} setDirty={setDirty} />
        : <main className="studio-main">
          {section !== "dashboard" && section !== "preproduction" && <header className="studio-page-heading">
            <div>{workspace && <p>{workspace.name} · {roleLabel[workspace.role]}</p>}<h1>{sectionNames[section]}</h1></div>
            {section === "projects" && !project && workspace && canEdit(workspace.role) && <button className="studio-button" onClick={() => create("custom")}><Plus size={17} /> Buat proyek</button>}
          </header>}
          {section === "settings" && <Settings key={workspaceId} workspace={workspace} profile={profile} selectWorkspace={switchWorkspace} />}
          {section === "team" && <Team key={workspaceId} workspace={workspace} selectWorkspace={switchWorkspace} />}
          {workspace && (section === "dashboard" || section === "production") && <Dashboard key={`${workspaceId}:${section}`} workspace={workspace} timeZone={profile.time_zone} create={create} production={section === "production"} />}
          {workspace && section === "projects" && <Jobs key={`${workspaceId}:${project ?? ""}`} workspace={workspace} project={project} onDirty={setDirty} back={backToProjects} />}
          {workspace && section === "assets" && <Assets key={`${workspaceId}:${asset ?? ""}`} workspace={workspace} focusAsset={asset} />}
          {workspace && section === "preproduction" && <Phase04 workspace={workspace} id={phaseProject}
            dirtyChange={setDirty} newProject={phaseMode => {
              if (canEdit(workspace.role)) { setCreateError(""); setCreation({ format: "custom", phaseMode }); }
            }} />}
          {workspace && section === "templates" && <Templates workspace={workspace} create={create} />}
        </main>}
    </div>
    {!editor && <nav className="studio-mobile-nav" aria-label="Navigasi seluler">
      {mobileSections.map(item => menuLink(item))}
      <button aria-expanded={mobileMenu} onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={19} /> : <Menu size={19} />}<span>Lainnya</span></button>
      {mobileMenu && <div className="mobile-more">{(["templates", "preproduction", "team", "settings"] as const).map(item => menuLink(item))}</div>}
    </nav>}
    <dialog ref={dialog} className="studio-dialog" onClose={() => setCreation(undefined)} onCancel={event => { if (creating) event.preventDefault(); }}>
      {creation && <form className="studio-form" onSubmit={createProject}>
        <div className="dash-heading"><h2><FormatIcon format={creation.format} size={20} /> {creation.phaseMode ? "Buat pra-produksi" : "Buat proyek"}</h2>
          <button className="icon-button" type="button" aria-label="Tutup" disabled={creating} onClick={() => dialog.current?.close()}><X size={18} /></button></div>
        <p className="text-sm text-muted">{creation.phaseMode ? "Script & Storyboard Studio" : creation.template?.name ?? formats[creation.format]}</p>
        <label>Nama proyek<input autoFocus name="name" required maxLength={120} defaultValue={creation.template?.name ?? ""} /></label>
        {createError && <p className="text-sm text-red-800" role="alert">{createError}</p>}
        <button className="studio-button" disabled={creating}>{creating ? "Membuat…" : creation.phaseMode ? "Buat dan buka pra-produksi" : "Buat dan buka editor"}</button>
      </form>}
    </dialog>
  </div>;
}
