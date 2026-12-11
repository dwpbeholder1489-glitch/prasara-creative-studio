export const sections = ["dashboard", "projects", "production", "assets", "templates", "preproduction", "team", "settings"] as const;
export type Section = typeof sections[number];
export const sectionNames: Record<Section, string> = {
  dashboard: "Dashboard", projects: "Proyek", production: "Produksi", assets: "Aset",
  templates: "Template", preproduction: "Script & Storyboard", team: "Tim", settings: "Pengaturan",
};

export function studioHref(workspace?: string, section: Section = "dashboard", project?: string, detail?: boolean) {
  const params = new URLSearchParams();
  if (workspace) params.set("workspace", workspace);
  if (section !== "dashboard") params.set("view", section);
  if (project) params.set(detail ? "project" : "editor", project);
  return params.size ? `/studio?${params}` : "/studio";
}

export function preproductionHref(workspace?: string, project?: string) {
  const params = new URLSearchParams({ view: "preproduction" });
  if (workspace) params.set("workspace", workspace);
  if (project) params.set("preproduction", project);
  return `/studio?${params}`;
}
