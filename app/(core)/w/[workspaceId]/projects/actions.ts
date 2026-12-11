"use server";

import { requireWorkspace } from "@/lib/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseStatus, readProjectForm } from "./model";

export async function createProject(workspaceId: string, form: FormData) {
  const { supabase, role, userId, workspace } = await requireWorkspace(workspaceId);
  const root = `/w/${workspace.id}`;
  const path = `${root}/projects`;
  if (role === "viewer") redirect(`${path}?notice=permission`);
  const values = readProjectForm(form);
  if (!values) redirect(`${path}?notice=invalid`);

  const { data, error } = await supabase
    .from("projects")
    .insert({ ...values, workspace_id: workspace.id, created_by: userId, status: "draft" })
    .select("id")
    .single();
  if (error || !data) redirect(`${path}?notice=failed`);
  revalidatePath(root);
  revalidatePath(path);
  redirect(`${path}/${data.id}?notice=created`);
}

export async function updateProject(workspaceId: string, projectId: string, form: FormData) {
  const { supabase, role, workspace } = await requireWorkspace(workspaceId);
  const root = `/w/${workspace.id}`;
  const path = `${root}/projects/${projectId}`;
  if (role === "viewer") redirect(`${root}/projects?notice=permission`);
  const values = readProjectForm(form);
  const status = parseStatus(form.get("status"));
  if (!values || !status) redirect(`${path}?notice=invalid`);

  const { data, error } = await supabase
    .from("projects")
    .update({ ...values, status })
    .eq("workspace_id", workspace.id)
    .eq("id", projectId)
    .select("id")
    .maybeSingle();
  if (error || !data) redirect(`${path}?notice=failed`);
  revalidatePath(root);
  revalidatePath(`${root}/projects`);
  revalidatePath(path);
  redirect(`${path}?notice=saved`);
}
