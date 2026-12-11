export const statuses = ["draft", "in_progress", "completed", "archived"] as const;
export type ProjectStatus = (typeof statuses)[number];
export const statusNames: Record<ProjectStatus, string> = {
  draft: "Draf",
  in_progress: "Dikerjakan",
  completed: "Selesai",
  archived: "Diarsipkan",
};
export const statusStyles: Record<ProjectStatus, string> = {
  draft: "bg-slate-100 text-slate-700",
  in_progress: "bg-amber-100 text-amber-900",
  completed: "bg-emerald-100 text-emerald-900",
  archived: "bg-zinc-100 text-zinc-700",
};
export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  updated_at: string;
};

export function parseStatus(value: FormDataEntryValue | string | undefined | null) {
  return statuses.find((status) => status === value);
}
export function readProjectForm(form: FormData) {
  const rawName = form.get("name");
  const rawDescription = form.get("description") ?? "";
  if (typeof rawName !== "string" || typeof rawDescription !== "string") return null;
  const name = rawName.trim();
  const description = rawDescription.trim();
  if (!name || name.length > 120 || description.length > 2000 || name.includes("\u0000") || description.includes("\u0000")) return null;
  return { name, description };
}
export const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
}).format(new Date(value));
