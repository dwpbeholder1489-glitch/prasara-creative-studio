"use client";

import Link from "next/link";
import { Search, X, Folder, Image, LayoutTemplate } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { studioClient } from "../supabase";
import { studioHref } from "../navigation";
import { templates } from "../templates";

type Result = { id: string; name: string; kind: "Proyek" | "Aset" | "Template"; href: string };

export function GlobalSearch({ workspace, disabled }: { workspace?: string; disabled?: boolean }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !disabled) {
        event.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => input.current?.focus());
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [disabled]);

  useEffect(() => {
    const search = query.trim();
    if (!open || !workspace || search.length < 2) return;
    const c = new AbortController();
    const wildcard = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    const timer = setTimeout(async () => {
      const db = studioClient();
      const [projects, assets] = await Promise.all(["projects", "assets"].map(table =>
        db.from(table).select("id,name").eq("workspace_id", workspace).ilike("name", wildcard).limit(6).abortSignal(c.signal)));
      if (c.signal.aborted) return;
      setMessage(projects.error || assets.error ? "Sebagian hasil gagal dimuat." : "");
      setResults([
        ...(projects.data ?? []).map(({ id, name }): Result => ({ id, name, kind: "Proyek", href: studioHref(workspace, "projects", id, true) })),
        ...(assets.data ?? []).map(({ id, name }): Result => ({ id, name, kind: "Aset", href: `${studioHref(workspace, "assets")}&asset=${id}` })),
        ...templates.filter(t => t.name.toLowerCase().includes(search.toLowerCase())).map(t => ({
          id: t.id, name: t.name, kind: "Template" as const, href: studioHref(workspace, "templates"),
        })),
      ]);
    }, 220);
    return () => { clearTimeout(timer); c.abort(); };
  }, [query, open, workspace]);

  return <div className="global-search">
    <button className="search-trigger" aria-label="Buka pencarian" disabled={disabled} onClick={() => {
      setOpen(!open);
      if (!open) requestAnimationFrame(() => input.current?.focus());
    }}><Search size={17} /><span>Cari proyek, aset, template…</span><kbd>⌘ K</kbd></button>
    {open && <section aria-label="Pencarian workspace" className="search-popover">
      <div><Search size={17} /><input ref={input} aria-label="Cari proyek, aset, atau template" value={query} onChange={e => {
        setQuery(e.target.value); setResults([]); setMessage("");
      }} placeholder="Cari proyek, aset, template…" /><button className="icon-button" aria-label="Tutup pencarian" onClick={() => setOpen(false)}><X size={18} /></button></div>
      <ul>{results.map(result => {
        const Icon = result.kind === "Proyek" ? Folder : result.kind === "Aset" ? Image : LayoutTemplate;
        return <li key={result.id}><Link href={result.href} onClick={() => { setOpen(false); setQuery(""); }}>
          <Icon size={16} /><span>{result.name}</span><small>{result.kind}</small>
        </Link></li>;
      })}</ul>
      {!results.length && <p>{query.trim().length < 2 ? "Ketik minimal dua karakter." : message || "Tidak ada hasil."}</p>}
    </section>}
  </div>;
}
