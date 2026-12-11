"use server";

import { requireWorkspace } from "@/lib/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assetBucket, assetFileLimit, assetPath, hasMediaHeader, parseMime, readFilename, uuidPattern } from "./model";

export async function uploadAsset(workspaceId: string, form: FormData) {
  const { supabase, userId, workspace, role } = await requireWorkspace(workspaceId);
  const root = `/w/${workspace.id}`;
  const path = `${root}/assets`;
  if (role === "viewer") redirect(`${path}?notice=permission`);

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) redirect(`${path}?notice=empty`);
  if (file.size > assetFileLimit) redirect(`${path}?notice=size`);
  const mime = parseMime(file.type);
  if (!mime || !hasMediaHeader(mime, new Uint8Array(await file.slice(0, 64).arrayBuffer()))) {
    redirect(`${path}?notice=type`);
  }
  const id = crypto.randomUUID();
  const objectPath = assetPath(workspace.id, id);
  const bucket = supabase.storage.from(assetBucket);
  const { error: uploadError } = await bucket.upload(objectPath, file, {
    cacheControl: "0", contentType: mime, upsert: false,
  });
  if (uploadError) redirect(`${path}?notice=upload`);
  const { error: insertError } = await supabase.from("assets").insert({
    id, workspace_id: workspace.id, name: readFilename(file.name), object_path: objectPath,
    mime_type: mime, size_bytes: file.size, created_by: userId,
  });
  if (insertError) {
    // An interrupted HTTP response need not mean an insert failed: verify before cleanup.
    const { data, error: lookupError } = await supabase.from("assets")
      .select("id").eq("workspace_id", workspace.id).eq("id", id).maybeSingle();
    if (lookupError) redirect(`${path}?notice=uncertain`);
    if (!data) {
      const { error: cleanupError } = await bucket.remove([objectPath]);
      redirect(`${path}?notice=${cleanupError ? "uncertain" : "record"}`);
    }
  }

  revalidatePath(root);
  revalidatePath(path);
  redirect(`${path}?notice=uploaded`);
}

export async function deleteAsset(workspaceId: string, assetId: string) {
  const { supabase, workspace, role } = await requireWorkspace(workspaceId);
  const root = `/w/${workspace.id}`;
  const path = `${root}/assets`;
  if (role === "viewer") redirect(`${path}?notice=permission`);
  if (!uuidPattern.test(assetId)) redirect(`${path}?notice=missing`);
  const { data, error: readError } = await supabase.from("assets").select("object_path")
    .eq("workspace_id", workspace.id).eq("id", assetId).maybeSingle();
  if (readError) redirect(`${path}?notice=delete`);
  const objectPath = assetPath(workspace.id, assetId);
  if (!data || data.object_path !== objectPath) redirect(`${path}?notice=missing`);

  // Remove the file first, so Storage failures don't produce unlisted orphan files.
  // Calling remove again is safe when a previous attempt removed the file but not the record.
  const { error: removeError } = await supabase.storage.from(assetBucket).remove([objectPath]);
  if (removeError) redirect(`${path}?notice=delete`);
  const { error: metadataError, data: removed } = await supabase.from("assets").delete()
    .eq("workspace_id", workspace.id).eq("id", assetId).select("id").maybeSingle();
  if (metadataError) redirect(`${path}?notice=delete-record`);
  if (!removed) {
    const { data: current, error: verifyError } = await supabase.from("assets").select("id")
      .eq("workspace_id", workspace.id).eq("id", assetId).maybeSingle();
    if (verifyError || current) redirect(`${path}?notice=delete-record`);
  }

  revalidatePath(root);
  revalidatePath(path);
  redirect(`${path}?notice=deleted`);
}
