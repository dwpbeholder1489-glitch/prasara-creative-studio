import { blank, makeLayer, type Document, type Format, type Ratio } from "./_editor/document";

export const templates = [
  { id: "brand-film", name: "Brand Film", format: "video", ratio: "16:9", background: "#102a24", accent: "#11865e", subtitle: "CERITA MEREK ANDA" },
  { id: "product-launch", name: "Peluncuran Produk", format: "campaign", ratio: "1:1", background: "#dceee4", accent: "#136b4b", subtitle: "SEGERA HADIR" },
  { id: "social-story", name: "Social Story", format: "content", ratio: "9:16", background: "#172623", accent: "#28b687", subtitle: "BAGIKAN CERITA ANDA" },
] as const satisfies readonly { id: string; name: string; format: Format; ratio: Ratio; background: string; accent: string; subtitle: string }[];

export type Template = typeof templates[number];

export function templateDocument(template: Template): Document {
  return {
    ...blank(template.format, template.ratio), background: template.background,
    layers: [
      makeLayer("shape", 30, { name: "Aksen", x: 0.5, y: 0.63, w: 0.28, h: 0.018, color: template.accent }),
      makeLayer("text", 30, { name: "Subjudul", text: template.subtitle, y: 0.56, fontSize: 0.026, color: template.id === "product-launch" ? "#174130" : "#ffffff" }),
      makeLayer("text", 30, { name: "Judul", text: template.name, y: 0.45, w: 0.88, color: template.id === "product-launch" ? "#174130" : "#ffffff" }),
    ],
  };
}
