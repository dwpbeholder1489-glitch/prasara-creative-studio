import { studioServer } from "../../server";
import { assetTypes, bucket } from "../../model";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request, context: RouteContext<"/studio/aset/[id]">) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return new Response(null, { status: 404, headers });
  }
  const db = await studioServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user || user.is_anonymous) return new Response(null, { status: 401, headers });

  const { data: asset, error } = await db.from("assets").select("object_path,mime_type").eq("id", id).maybeSingle();
  if (error) return new Response(null, { status: 502, headers });
  if (!asset) return new Response(null, { status: 404, headers });

  const download = await db.storage.from(bucket).download(asset.object_path, {}, { cache: "no-store" });
  if (download.error) return new Response(null, { status: 404, headers });
  const preview = new URL(request.url).searchParams.has("preview") && assetTypes.includes(asset.mime_type);
  return new Response(download.data, {
    headers: { ...headers, "Content-Type": preview ? asset.mime_type : "application/octet-stream", "Content-Disposition": preview ? "inline" : "attachment" },
  });
}
