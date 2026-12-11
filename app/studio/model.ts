export type Role = "owner" | "editor" | "viewer";
export type Workspace = { id: string; name: string; kind: "personal" | "team"; role: Role };
export type Profile = { id: string; display_name: string; time_zone: string };
export type Project = {
  id: string;
  name: string;
  description: string;
  status: keyof typeof projectStatus;
  updated_at: string;
  created_at?: string;
  editor_state?: unknown;
};
export type Asset = {
  id: string;
  name: string;
  object_path: string;
  mime_type: string;
  size_bytes: number;
};
export type Member = { user_id: string; role: Role; display_name: string };

export const projectStatus = { draft: "Draf", in_progress: "Dikerjakan", completed: "Selesai", archived: "Arsip" };
export const roleLabel = { owner: "Pemilik", editor: "Editor", viewer: "Pembaca" };
export const timeZones = { "Asia/Jakarta": "WIB", "Asia/Makassar": "WITA", "Asia/Jayapura": "WIT", UTC: "UTC" };
export const bucket = "studio-assets";
export const mediaTypes = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif",
  "video/mp4", "video/webm", "video/quicktime", "audio/mpeg", "audio/wav", "audio/mp4", "audio/ogg", "audio/webm",
];
export const assetTypes = [...mediaTypes, "application/pdf", "text/plain"];
export const maxAssetBytes = 50_000_000;
export const canEdit = (role: Role) => role === "owner" || role === "editor";
