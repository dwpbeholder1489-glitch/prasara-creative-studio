"use client";

import Link from "next/link";
import { ArrowLeft, Image, Film, Music } from "lucide-react";
import { studioHref } from "../navigation";
import { FormEvent, useEffect, useState } from "react";
import { assetTypes, bucket, canEdit, type Asset, type Workspace } from "../model";
import { studioClient } from "../supabase";
import { uploadWorkspaceAsset } from "../asset-upload";

const pageSize = 30;

export function Assets({ workspace, focusAsset }: { workspace: Workspace; focusAsset?: string | null }) {
  const [assets, setAssets] = useState<Asset[]>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [revision, reload] = useState(0);
  const writable = canEdit(workspace.role);

  useEffect(() => {
    const controller = new AbortController();
    let query = studioClient().from("assets").select("id,name,object_path,mime_type,size_bytes", { count: "exact" }).eq("workspace_id", workspace.id);
    query = focusAsset ? query.eq("id", focusAsset) : query.order("created_at", { ascending: false }).order("id").range(page * pageSize, (page + 1) * pageSize - 1);
    query.abortSignal(controller.signal).returns<Asset[]>()
      .then(({ data, count, error }) => {
        if (controller.signal.aborted) return;
        setAssets(data ?? []);
        setTotal(count ?? 0);
        if (error) setMessage("Pustaka aset gagal dimuat.");
      });
    return () => controller.abort();
  }, [workspace.id, page, revision, focusAsset]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("file");
    if (!(file instanceof File)) return;
    setBusy(true);
    setMessage("");
    try {
      await uploadWorkspaceAsset(workspace.id, file);
      form.reset();
      setPage(0);
      setMessage("Aset berhasil diunggah.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unggahan gagal.");
    } finally {
      reload(value => value + 1);
      setBusy(false);
    }
  }

  async function download(asset: Asset) {
    setBusy(true);
    setMessage("");
    const response = await fetch(`/studio/aset/${asset.id}`, { cache: "no-store" }).catch(() => null);
    if (!response?.ok) setMessage("Aset gagal diunduh atau sudah dihapus.");
    else {
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = asset.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setBusy(false);
  }

  async function remove(asset: Asset) {
    if (!window.confirm(`Hapus aset “${asset.name}” secara permanen?`)) return;
    setBusy(true);
    const db = studioClient();
    const removed = await db.storage.from(bucket).remove([asset.object_path]);
    if (removed.error) setMessage("Berkas gagal dihapus.");
    else {
      const deleted = await db.from("assets").delete().eq("id", asset.id).eq("workspace_id", workspace.id).select("id").maybeSingle();
      setMessage(deleted.error || !deleted.data ? "Data aset gagal dihapus. Coba lagi." : "Aset dihapus.");
      if (assets?.length === 1 && page > 0) setPage(page - 1);
      reload((value) => value + 1);
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-5">
      {focusAsset && <Link className="studio-secondary" href={studioHref(workspace.id, "assets")}><ArrowLeft size={15} /> Semua aset</Link>}
      {writable && !focusAsset && <form className="studio-card studio-form sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={upload}>
        <label>Unggah gambar, video, atau audio (maks. 4 MB)<input type="file" name="file" required accept={assetTypes.join(",")} /></label>
        <button className="studio-button" disabled={busy}>Unggah aset</button>
      </form>}
      <p role="status" className="text-sm text-muted">{busy ? "Memproses aset…" : message}</p>
      {!assets && <p className="text-sm text-muted">Memuat pustaka…</p>}
      {assets?.length === 0 && !message && <p className="studio-card text-sm text-muted">Belum ada aset di workspace ini.</p>}
      {!!assets?.length && <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {assets.map((asset) => <li key={asset.id} className="studio-card grid content-between gap-4">
          <div><div className="asset-preview">{asset.mime_type.startsWith("image/") ? <img src={`/studio/aset/${asset.id}?preview`} alt="" /> : asset.mime_type.startsWith("video/") ? <Film size={30} /> : asset.mime_type.startsWith("audio/") ? <Music size={30} /> : <Image size={30} />}</div><h2 className="mt-3 break-all font-semibold">{asset.name}</h2>
            <p className="mt-1 text-xs text-muted">{asset.mime_type} · {new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(asset.size_bytes / 1000)} KB</p></div>
          <div className="flex flex-wrap gap-2">
            <button className="studio-secondary" disabled={busy} onClick={() => download(asset)}>Unduh</button>
            {writable && <button className="studio-secondary" disabled={busy} onClick={() => remove(asset)}>Hapus</button>}
          </div>
        </li>)}
      </ul>}
      {total > pageSize && <div className="flex gap-2">
        <button className="studio-secondary" disabled={busy || page === 0} onClick={() => setPage(page - 1)}>Sebelumnya</button>
        <button className="studio-secondary" disabled={busy || (page + 1) * pageSize >= total} onClick={() => setPage(page + 1)}>Berikutnya</button>
      </div>}
    </div>
  );
}
