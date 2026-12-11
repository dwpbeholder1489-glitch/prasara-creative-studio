"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { roleLabel, timeZones, type Member, type Profile, type Workspace } from "../model";
import { studioClient } from "../supabase";

type Selection = { workspace?: Workspace; selectWorkspace: (id: string) => void };

export function Settings({ workspace, profile, selectWorkspace }: Selection & { profile: Profile }) {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const { data, error } = await studioClient().from("profiles").update({
      display_name: String(form.get("name")).trim(), time_zone: form.get("zone"),
    }).eq("id", profile.id).select("id").maybeSingle();
    setNotice(error || !data ? "Profil gagal disimpan." : "Profil dan preferensi tersimpan.");
    if (data) router.refresh();
    setBusy(false);
  }

  async function saveWorkspace(event: FormEvent<HTMLFormElement>, create: boolean) {
    event.preventDefault();
    const element = event.currentTarget;
    const name = String(new FormData(element).get("name")).trim();
    setBusy(true);
    if (create) {
      const { data, error } = await studioClient().rpc("create_team_workspace", { p_name: name });
      if (error) setNotice("Workspace tim gagal dibuat.");
      else { element.reset(); selectWorkspace(data); }
    } else if (workspace) {
      const { data, error } = await studioClient().from("workspaces").update({ name })
        .eq("id", workspace.id).select("id").maybeSingle();
      setNotice(error || !data ? "Nama workspace gagal disimpan." : "Nama workspace tersimpan.");
      if (data) router.refresh();
    }
    setBusy(false);
  }

  return <div className="grid gap-5 lg:grid-cols-2">
    <form className="studio-form studio-card content-start" onSubmit={saveProfile}>
      <h2 className="text-lg font-semibold">Profil dan preferensi</h2>
      <label>Nama tampilan<input name="name" defaultValue={profile.display_name} maxLength={80} required /></label>
      <label>Zona waktu dashboard<select name="zone" defaultValue={profile.time_zone}>
        {Object.entries(timeZones).map(([zone, label]) => <option key={zone} value={zone}>{label}</option>)}
      </select></label>
      <button className="studio-button" disabled={busy}>Simpan profil</button>
    </form>
    <div className="grid gap-5">
      {workspace?.role === "owner" && <form className="studio-form studio-card" onSubmit={(event) => saveWorkspace(event, false)}>
        <h2 className="text-lg font-semibold">Pengaturan workspace</h2>
        <label>Nama workspace<input name="name" defaultValue={workspace.name} maxLength={100} required /></label>
        <button className="studio-button" disabled={busy}>Simpan nama</button>
      </form>}
      <form className="studio-form studio-card" onSubmit={(event) => saveWorkspace(event, true)}>
        <h2 className="text-lg font-semibold">Workspace tim baru</h2>
        <label>Nama tim<input name="name" maxLength={100} required /></label>
        <button className="studio-button" disabled={busy}>Buat workspace</button>
      </form>
    </div>
    <p className="text-sm text-muted" role="status">{notice}</p>
  </div>;
}

export function Team({ workspace, selectWorkspace }: Selection) {
  const [members, setMembers] = useState<Member[]>();
  const [notice, setNotice] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, reload] = useState(0);

  const id = workspace?.kind === "team" ? workspace.id : null;
  const owner = id !== null && workspace?.role === "owner";

  useEffect(() => { setPending(sessionStorage.getItem("studio-pending-invitation") ?? ""); }, []);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    studioClient().rpc("member_directory", { p_workspace: id }).abortSignal(controller.signal)
      .returns<Member[]>().then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error) setNotice("Daftar anggota gagal dimuat.");
        else setMembers(Array.isArray(data) ? data : []);
      });
    return () => controller.abort();
  }, [id, revision]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = new FormData(form);
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    setBusy(true);
    setCode("");
    const { error } = await studioClient().rpc("invite_member", {
      p_workspace: id, p_email: input.get("email"), p_role: input.get("role"), p_code: token,
    });
    if (error) setNotice("Undangan gagal dibuat.");
    else {
      setCode(token);
      setNotice("Bagikan kode ini kepada penerima. Kode berlaku tujuh hari.");
      form.reset();
    }
    setBusy(false);
  }

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const { data, error } = await studioClient().rpc("accept_invitation", { p_code: pending.trim() });
    if (error) setNotice("Undangan kedaluwarsa, sudah digunakan, atau terdaftar untuk email lain.");
    else {
      sessionStorage.removeItem("studio-pending-invitation");
      setPending("");
      selectWorkspace(data);
    }
    setBusy(false);
  }

  async function updateMember(member: Member, role?: "editor" | "viewer") {
    if (!role && !window.confirm(`Cabut akses ${member.display_name} ke workspace ini?`)) return;
    setBusy(true);
    const db = studioClient();
    const { error } = role
      ? await db.rpc("change_member_role", { p_workspace: id, p_user: member.user_id, p_role: role })
      : await db.rpc("remove_workspace_member", { p_workspace_id: id, p_user_id: member.user_id });
    setNotice(error ? "Akses anggota gagal diperbarui." : "Akses anggota diperbarui.");
    if (!error) reload((value) => value + 1);
    setBusy(false);
  }

  return <div className="grid gap-5">
    {id ? <section className="studio-card">
      <h2 className="text-lg font-semibold">Anggota workspace</h2>
      <p className="mt-1 text-sm text-muted">Pemilik mengelola akses. Editor mengelola proyek dan aset. Pembaca dapat melihat proyek dan mengunduh aset.</p>
      {!members && <p className="mt-4 text-sm text-muted">Memuat anggota…</p>}
      <ul className="mt-3 divide-y divide-ink/10">
        {members?.map((member) => (
          <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="break-all text-sm font-semibold">{member.display_name}</span>
            {owner && member.role !== "owner" ? <div className="flex flex-wrap gap-2">
              <select aria-label={`Peran ${member.display_name}`} disabled={busy} value={member.role}
                onChange={(event) => updateMember(member, event.target.value as "editor" | "viewer")} className="studio-secondary">
                <option value="viewer">Pembaca</option><option value="editor">Editor</option>
              </select>
              <button className="studio-secondary" disabled={busy} onClick={() => updateMember(member)}>Cabut akses</button>
            </div> : <span className="text-sm text-muted">{roleLabel[member.role]}</span>}
          </li>
        ))}
      </ul>
    </section> : <p className="studio-card text-sm text-muted">Ruang personal hanya untuk Anda. Buat workspace tim di Pengaturan untuk bekerja bersama.</p>}
    {owner && <form className="studio-card studio-form" onSubmit={invite}>
      <h2 className="text-lg font-semibold">Undang anggota</h2>
      <label>Email penerima<input type="email" name="email" maxLength={254} required /></label>
      <label>Peran<select name="role"><option value="viewer">Pembaca</option><option value="editor">Editor</option></select></label>
      <button className="studio-button" disabled={busy}>Buat kode undangan</button>
      {code && <output aria-label="Kode undangan" className="select-all break-all rounded-lg bg-lavender/35 p-3 font-mono text-sm">{code}</output>}
    </form>}
    <form className="studio-card studio-form" onSubmit={accept}>
      <h2 className="text-lg font-semibold">Gabung workspace tim</h2>
      <label>Kode undangan<input value={pending} onChange={(event) => setPending(event.target.value)} maxLength={128} required autoComplete="off" /></label>
      <button className="studio-button" disabled={busy}>Terima undangan</button>
    </form>
    <p className="text-sm text-muted" role="status">{notice}</p>
  </div>;
}
