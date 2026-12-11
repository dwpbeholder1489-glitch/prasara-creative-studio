export const assetMimeTypes = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif",
  "video/mp4", "video/webm", "video/quicktime",
  "audio/mpeg", "audio/wav", "audio/mp4", "audio/ogg",
] as const;
export type AssetMime = (typeof assetMimeTypes)[number];
export const assetBucket = "studio-assets";
export const assetFileLimit = 4_000_000;
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const assetPath = (workspaceId: string, assetId: string) => `${workspaceId}/${assetId}`;
export const assetCategories = ["image", "video", "audio"] as const;
export const categories = { image: "Gambar", video: "Video", audio: "Audio" };
export type Asset = { id: string; name: string; mime_type: AssetMime; size_bytes: number; created_at: string };

export function parseMime(type: string): AssetMime | undefined {
  const normalized = { "audio/x-wav": "audio/wav", "audio/mp3": "audio/mpeg", "audio/x-m4a": "audio/mp4" }[type] ?? type;
  return assetMimeTypes.find((mime) => normalized === mime);
}

export function readFilename(raw: string) {
  return raw.toWellFormed().split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 180).toWellFormed() || "media";
}

export function literalAssetSearch(value: string) {
  return value.toWellFormed().replace(/[\u0000-\u001f\u007f]/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Quick header sanity check. This is not a complete media decoder or malware scan.
export function hasMediaHeader(mime: AssetMime, b: Uint8Array) {
  const ascii = (offset: number, value: string) => Array.from(value).every((c, i) => b[offset + i] === c.charCodeAt(0));
  const hex = (...bytes: number[]) => bytes.every((value, i) => b[i] === value);
  const isoMedia = b.length >= 12 && ascii(4, "ftyp");
  switch (mime) {
    case "image/jpeg": return hex(255, 216, 255);
    case "image/png": return hex(137, 80, 78, 71, 13, 10, 26, 10);
    case "image/webp": return ascii(0, "RIFF") && ascii(8, "WEBP");
    case "image/gif": return ascii(0, "GIF87a") || ascii(0, "GIF89a");
    case "image/avif": return isoMedia && (ascii(8, "avif") || ascii(8, "avis") || [16, 20, 24, 28].some((i) => ascii(i, "avif") || ascii(i, "avis")));
    case "video/mp4": case "video/quicktime": case "audio/mp4": return isoMedia;
    case "video/webm": return hex(26, 69, 223, 163);
    case "audio/mpeg": return ascii(0, "ID3") || (b.length >= 3 && b[0] === 255 && (b[1] & 224) === 224 && (b[1] & 6) !== 0);
    case "audio/wav": return ascii(0, "RIFF") && ascii(8, "WAVE");
    case "audio/ogg": return ascii(0, "OggS");
  }
}

export function formatSize(bytes: number) {
  return bytes < 1_000_000
    ? `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(bytes / 1000)} KB`
    : `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(bytes / 1_000_000)} MB`;
}

export function downloadName(value: string) {
  return `attachment; filename="media"; filename*=UTF-8''${encodeURIComponent(readFilename(value)).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
