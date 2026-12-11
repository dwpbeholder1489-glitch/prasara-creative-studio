"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Files, Film, Image, Import, Music, X } from "lucide-react";
import { fileType, uploadWorkspaceAsset, validateAsset } from "../asset-upload";
import { assetTypes, type Asset } from "../model";

type Candidate = { id: string; file: File; url?: string; message?: string; progress: number; added?: boolean };
type Mode = "device" | "library";
const maxFiles = 20;

export function isVisualMedia(asset: Asset) {
  return /^(image|video|audio)\//.test(asset.mime_type);
}

export function MediaImport({ workspace, assets, alreadyLinked, close, imported }: {
  workspace: string; assets: Asset[]; alreadyLinked: Set<string>;
  close: () => void; imported: (assets: Asset[]) => void;
}) {
  const [mode, setMode] = useState<Mode>("device");
  const [items, setItems] = useState<Candidate[]>([]);
  const [marked, setMarked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  const dialog = useRef<HTMLDialogElement>(null);
  const room = Math.max(0, 200 - alreadyLinked.size);

  useEffect(() => {
    dialog.current?.showModal();
    const objectUrls = urls.current;
    return () => {
      controller.current?.abort();
      for (const url of objectUrls) URL.revokeObjectURL(url);
    };
  }, []);

  function queue(files: FileList | File[]) {
    const available = Math.max(0, maxFiles - items.length);
    const list = Array.from(files);
    setNotice(list.length > available ? `Maksimal ${maxFiles} file per impor.` : "");
    const next = list.slice(0, available).map(file => {
      const message = validateAsset(file);
      const url = message ? undefined : URL.createObjectURL(file.slice(0, file.size, fileType(file)));
      if (url) urls.current.add(url);
      return { id: crypto.randomUUID(), file, url, message, progress: 0 };
    });
    setItems(current => [...current, ...next]);
  }

  function remove(item: Candidate) {
    if (item.url) { URL.revokeObjectURL(item.url); urls.current.delete(item.url); }
    setItems(current => current.filter(candidate => candidate.id !== item.id));
  }

  async function submitDevice() {
    const valid = items.filter(item => !validateAsset(item.file) && !item.added);
    if (valid.length > room) { setNotice(`Proyek hanya dapat menambahkan ${room} aset lagi.`); return; }
    if (!valid.length) return;
    const operation = new AbortController();
    controller.current = operation;
    setUploading(true);
    setNotice("");
    let added = 0;
    let failed = 0;
    for (const candidate of valid) {
      if (operation.signal.aborted) break;
      setItems(current => current.map(item => item.id === candidate.id ? { ...item, message: undefined, progress: 0 } : item));
      try {
        const asset = await uploadWorkspaceAsset(workspace, candidate.file, {
          signal: operation.signal,
          progress: loaded => setItems(current => current.map(item => item.id === candidate.id
            ? { ...item, progress: Math.min(99, Math.floor(loaded / candidate.file.size * 100)) } : item)),
        });
        imported([asset]);
        added++;
        setItems(current => current.map(item => item.id === candidate.id ? { ...item, progress: 100, added: true } : item));
      } catch (error) {
        failed++;
        setItems(current => current.map(item => item.id === candidate.id
          ? { ...item, message: error instanceof Error ? error.message : "Unggahan gagal." } : item));
      }
    }
    setUploading(false);
    controller.current = null;
    setNotice(operation.signal.aborted ? `Impor dihentikan. ${added} file sudah ditambahkan.` : `${added} file ditambahkan${failed ? `, ${failed} gagal` : ""}.`);
  }

  function addLibrary() {
    const selected = assets.filter(asset => marked.includes(asset.id));
    if (selected.length > room) return;
    imported(selected);
    close();
  }

  function deviceInput(label: string, accept: string, capture?: "environment", multiple = true) {
    return <label className="studio-secondary media-source">
      {capture ? <Camera size={16} /> : <Files size={16} />}{label}
      <input type="file" aria-label={label} className="sr-only" accept={accept} capture={capture} multiple={multiple}
        disabled={uploading} onChange={event => {
          if (event.currentTarget.files) queue(event.currentTarget.files);
          event.currentTarget.value = "";
        }} />
    </label>;
  }

  return <dialog ref={dialog} className="studio-dialog media-import-dialog" onCancel={event => { event.preventDefault(); if (!uploading) close(); }}>
    <header className="dash-heading"><h2><Import size={19} /> Impor media</h2>
      <button className="icon-button" aria-label="Tutup impor" disabled={uploading} type="button" onClick={close}><X size={19} /></button>
    </header>
    <div className="media-tabs">
      <button aria-pressed={mode === "device"} disabled={uploading} onClick={() => setMode("device")}>Perangkat</button>
      <button aria-pressed={mode === "library"} disabled={uploading} onClick={() => setMode("library")}>Asset Library</button>
    </div>
    {mode === "device" ? <>
      <div className="media-dropzone" onDragOver={event => { if (!uploading) event.preventDefault(); }}
        onDrop={event => { event.preventDefault(); if (!uploading) queue(event.dataTransfer.files); }}>
        <p>Pilih beberapa file atau seret ke sini. Maks. 50 MB per file.</p>
        <div className="flex flex-wrap gap-2">
          {deviceInput("Galeri", "image/*,video/*")}
          {deviceInput("Pilih file", assetTypes.join(","))}
          {deviceInput("Ambil foto", "image/*", "environment", false)}
          {deviceInput("Rekam video", "video/*", "environment", false)}
        </div>
      </div>
      {!!items.length && <ul className="import-file-list">{items.map(item => {
        const type = fileType(item.file);
        return <li key={item.id}>
          <div className="import-thumbnail">
            {item.url && type.startsWith("image/") ? <img src={item.url} alt="" /> :
              item.url && type.startsWith("video/") ? <video src={item.url} controls playsInline preload="metadata" /> :
              item.url && type.startsWith("audio/") ? <audio src={item.url} controls preload="metadata" /> :
                item.url ? <a className="studio-secondary" href={item.url} target="_blank" rel="noreferrer"><Files size={14} /> Preview</a> : <Files size={20} />}
          </div>
          <div className="import-file-info"><strong>{item.file.name}</strong><small>{Math.ceil(item.file.size / 1000)} KB</small>
            {(uploading || item.added || item.progress > 0) && <progress aria-label={`Progres ${item.file.name}`} max={100} value={item.progress} />}
            {item.added && <p>Ditambahkan ke proyek</p>}
            {item.message && <p className="text-red-800">{item.message}</p>}
          </div>
          {!uploading && <button className="icon-button" aria-label={`Hapus dari daftar: ${item.file.name}`} onClick={() => remove(item)}><X size={16} /></button>}
        </li>;
      })}</ul>}
      <footer className="import-footer">
        <p role="status">{notice}</p>
        {uploading ? <button className="studio-secondary" onClick={() => controller.current?.abort()}>Batalkan sisa unggahan</button>
          : <><button className="studio-secondary" onClick={close}>Selesai</button>
            <button className="studio-button" disabled={!items.some(item => !item.added && !validateAsset(item.file))} onClick={() => void submitDevice()}>
              <Import size={15} /> Impor terpilih
            </button></>}
      </footer>
    </> : <>
      <label className="studio-field">Cari di pustaka<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <ul className="import-library-list">{assets.filter(asset => asset.name.toLowerCase().includes(search.trim().toLowerCase())).map(asset => {
        const linked = alreadyLinked.has(asset.id);
        const Icon = asset.mime_type.startsWith("image/") ? Image : asset.mime_type.startsWith("video/") ? Film : asset.mime_type.startsWith("audio/") ? Music : Files;
        return <li key={asset.id}>
          <label><input type="checkbox" disabled={linked || (!marked.includes(asset.id) && marked.length >= room)} checked={linked || marked.includes(asset.id)}
            onChange={event => setMarked(current => event.target.checked ? [...current, asset.id] : current.filter(id => id !== asset.id))} />
            <Icon size={17} /><span>{asset.name}</span>{linked && <small>Di proyek</small>}</label>
          <a className="studio-secondary" href={`/studio/aset/${asset.id}${isVisualMedia(asset) ? "?preview" : ""}`}
            target="_blank" rel="noreferrer">{isVisualMedia(asset) ? "Preview" : "Unduh"}</a>
        </li>;
      })}</ul>
      {!assets.length && <p className="editor-help">Pustaka workspace masih kosong.</p>}
      <footer className="import-footer"><button className="studio-button" disabled={!marked.length} onClick={addLibrary}><Import size={15} /> Tambahkan {marked.length || ""} aset</button></footer>
    </>}
  </dialog>;
}
