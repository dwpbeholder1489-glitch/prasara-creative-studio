import { assetTypes, bucket, type Asset } from "./model";
import { studioClient } from "./supabase";

export async function uploadWorkspaceAsset(workspace: string, file: File): Promise<Asset> {
  if (!assetTypes.includes(file.type) || file.size < 1 || file.size > 4_000_000) {
    throw new Error("Pilih gambar, video, atau audio yang didukung dengan ukuran maksimal 4 MB.");
  }

  const db = studioClient();
  const id = crypto.randomUUID();
  const asset = {
    id,
    object_path: `${workspace}/${id}`,
    name: file.name.trim().slice(0, 180),
    mime_type: file.type,
    size_bytes: file.size,
  };
  const { error } = await db.from("assets").insert({ ...asset, workspace_id: workspace });
  if (error) throw new Error("Data aset gagal disimpan.");

  const storage = db.storage.from(bucket);
  const uploaded = await storage.upload(asset.object_path, file, { contentType: file.type, cacheControl: "0" });
  if (uploaded.error) {
    const cleanup = await storage.remove([asset.object_path]);
    if (!cleanup.error) await db.from("assets").delete().eq("id", id).eq("workspace_id", workspace);
    throw new Error("Unggahan gagal. Coba unggah kembali.");
  }
  return asset;
}
