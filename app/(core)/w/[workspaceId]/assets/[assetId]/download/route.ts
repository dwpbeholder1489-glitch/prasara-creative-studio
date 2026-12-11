import { requireWorkspace } from "@/lib/core";
import { assetBucket, assetFileLimit, assetPath, downloadName, uuidPattern } from "../../model";

const cacheHeaders = { "Cache-Control": "private, no-store", "Vary": "Cookie" };
function missing() { return new Response("Aset tidak ditemukan.", { status: 404, headers: cacheHeaders }); }

export async function GET(_request: Request, { params }: {
  params: Promise<{ workspaceId: string; assetId: string }>;
}) {
  const { workspaceId, assetId } = await params;
  const { supabase, workspace } = await requireWorkspace(workspaceId);
  if (!uuidPattern.test(assetId)) return missing();
  const { data, error } = await supabase.from("assets").select("name,object_path,size_bytes")
    .eq("workspace_id", workspace.id).eq("id", assetId).maybeSingle();
  if (error || !data || data.object_path !== assetPath(workspace.id, assetId)) return missing();
  if (data.size_bytes > assetFileLimit) return new Response("Aset melebihi batas unduhan aplikasi.", { status: 413, headers: cacheHeaders });

  const { data: blob, error: storageError } = await supabase.storage.from(assetBucket).download(data.object_path);
  if (storageError || !blob) return missing();
  if (blob.size > assetFileLimit) return new Response("Aset melebihi batas unduhan aplikasi.", { status: 413, headers: cacheHeaders });
  return new Response(blob.stream(), { headers: {
    ...cacheHeaders,
    "Content-Type": "application/octet-stream",
    "Content-Disposition": downloadName(data.name),
    "Content-Length": String(blob.size),
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  } });
}
