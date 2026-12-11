import { assetTypes, bucket, maxAssetBytes, type Asset } from "./model";
import { studioClient, supabaseKey, supabaseUrl } from "./supabase";

const extensions: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm",
  mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg",
  pdf: "application/pdf", txt: "text/plain",
};

export function fileType(file: File) {
  const extension = extensions[file.name.toLowerCase().split(".").at(-1) ?? ""];
  if (file.type === "audio/x-wav") return "audio/wav";
  if (file.type === "audio/x-m4a") return "audio/mp4";
  return file.type && file.type !== "application/octet-stream" ? file.type : extension ?? "";
}

export function validateAsset(file: File) {
  if (!assetTypes.includes(fileType(file))) return "Format belum didukung. Pilih media yang didukung, PDF, atau TXT.";
  if (file.size === 0) return "File kosong.";
  if (file.size > maxAssetBytes) return "Ukuran file melebihi 50 MB.";
  return "";
}

type UploadOptions = { progress?: (loaded: number) => void; signal?: AbortSignal };

function uploadWithProgress(path: string, file: File, mime: string, token: string, options: UploadOptions) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    if (options.signal?.aborted) { reject(new Error("Unggahan dibatalkan.")); return; }
    xhr.open("POST", `${supabaseUrl}/storage/v1/object/${bucket}/${path}`);
    xhr.setRequestHeader("apikey", supabaseKey);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("Content-Type", mime);
    xhr.setRequestHeader("Cache-Control", "max-age=0");
    xhr.upload.onprogress = event => options.progress?.(Math.min(file.size, event.loaded));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Server menolak unggahan (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("Koneksi terputus saat mengunggah."));
    xhr.onabort = () => reject(new Error("Unggahan dibatalkan."));
    xhr.onloadend = () => options.signal?.removeEventListener("abort", abort);
    options.signal?.addEventListener("abort", abort, { once: true });
    xhr.send(file);
  });
}

export async function uploadWorkspaceAsset(workspace: string, file: File, options?: UploadOptions): Promise<Asset> {
  const problem = validateAsset(file);
  if (problem) throw new Error(problem);

  const db = studioClient();
  const id = crypto.randomUUID();
  const asset = {
    id,
    object_path: `${workspace}/${id}`,
    name: file.name.trim().slice(0, 180) || "Aset tanpa nama",
    mime_type: fileType(file),
    size_bytes: file.size,
  };

  const storage = db.storage.from(bucket);
  try {
    if (options) {
      const { data } = await db.auth.getSession();
      if (!data.session) throw new Error("Sesi berakhir. Masuk kembali untuk melanjutkan.");
      await uploadWithProgress(asset.object_path, file, asset.mime_type, data.session.access_token, options);
    } else {
      const uploaded = await storage.upload(asset.object_path, file, { contentType: asset.mime_type, cacheControl: "0" });
      if (uploaded.error) throw new Error(uploaded.error.message);
    }
    const { error } = await db.from("assets").insert({ ...asset, workspace_id: workspace });
    if (error) throw new Error("Data aset gagal disimpan.");
  } catch (error) {
    await storage.remove([asset.object_path]);
    throw error;
  }
  return asset;
}
