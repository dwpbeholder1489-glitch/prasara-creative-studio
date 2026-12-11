"use client";

import { useEffect, useRef, useState } from "react";
import type { Asset } from "../model";
import type { Layer } from "./document";
import { buildMediaPreview, type MediaPreview } from "./media-preview";
import type { MediaBank, MediaElement } from "./render";

function createElement(kind: Layer["kind"], url: string): MediaElement {
  if (kind === "image") {
    const image = new Image();
    image.src = url;
    return image;
  }
  const media = document.createElement(kind === "video" ? "video" : "audio");
  if (media instanceof HTMLVideoElement) media.playsInline = true;
  media.preload = "auto";
  media.src = url;
  return media;
}

type Source = { controller: AbortController; url?: string; failed: boolean; preview?: MediaPreview };

export function useMedia(layers: Layer[], assets: readonly Pick<Asset, "id">[]) {
  const bank = useRef<MediaBank>(new Map());
  const sources = useRef(new Map<string, Source>());
  const [version, setVersion] = useState(0);
  const assetSet = assets.map(item => item.id).join(",");
  const layerSet = layers.filter(layer => layer.asset).map(layer => `${layer.id}:${layer.kind}:${layer.asset}`).join(",");

  useEffect(() => {
    const loaded = sources.current;
    const elements = bank.current;
    return () => {
      for (const source of loaded.values()) {
        source.controller.abort();
        if (source.url) URL.revokeObjectURL(source.url);
      }
      for (const element of elements.values()) if (element instanceof HTMLMediaElement) element.pause();
      loaded.clear();
      elements.clear();
    };
  }, []);

  useEffect(() => {
    const allowed = new Set(assetSet.split(","));
    const entries = layerSet ? layerSet.split(",").map(entry => entry.split(":") as [string, Layer["kind"], string]) : [];
    const ids = new Set(entries.map(([id]) => id));
    const activeAssets = new Set(entries.map(([, , asset]) => asset));
    for (const [id, element] of bank.current) {
      if (ids.has(id)) continue;
      if (element instanceof HTMLMediaElement) element.pause();
      bank.current.delete(id);
    }
    for (const [id, source] of sources.current) {
      if (activeAssets.has(id)) continue;
      source.controller.abort();
      if (source.url) URL.revokeObjectURL(source.url);
      sources.current.delete(id);
    }
    for (const [, kind, asset] of entries) {
      if (!allowed.has(asset) || sources.current.has(asset)) continue;
      const source: Source = { controller: new AbortController(), failed: false };
      sources.current.set(asset, source);
      fetch(`/studio/aset/${asset}?preview`, { signal: source.controller.signal, cache: "no-store" })
        .then(response => {
          if (!response.ok) throw new Error("Aset gagal dimuat");
          return response.blob();
        }).then(blob => {
          if (source.controller.signal.aborted) return;
          source.url = URL.createObjectURL(blob);
          setVersion(current => current + 1);
          void buildMediaPreview(kind, source.url, blob, source.controller.signal).then(preview => {
            if (!preview || source.controller.signal.aborted) return;
            source.preview = preview;
            setVersion(current => current + 1);
          }).catch(() => {});
        }).catch(() => {
          if (!source.controller.signal.aborted) {
            source.failed = true;
            setVersion(current => current + 1);
          }
        });
    }
    for (const [id, kind, asset] of entries) {
      const url = sources.current.get(asset)?.url;
      if (!url || bank.current.has(id)) continue;
      const element = createElement(kind, url);
      const refresh = () => setVersion(current => current + 1);
      element.addEventListener("load", refresh, { once: true });
      element.addEventListener("loadeddata", refresh, { once: true });
      element.addEventListener("error", refresh, { once: true });
      bank.current.set(id, element);
      setVersion(current => current + 1);
    }
  }, [assetSet, layerSet, version]);

  const unavailable = layers.filter(layer => {
    if (!layer.asset) return false;
    const media = bank.current.get(layer.id);
    return !assets.some(asset => asset.id === layer.asset) || sources.current.get(layer.asset)?.failed ||
      (media instanceof HTMLMediaElement && media.error) || (media instanceof HTMLImageElement && media.complete && !media.naturalWidth);
  });
  const pending = layers.some(layer => {
    if (!layer.asset || unavailable.includes(layer)) return false;
    const element = bank.current.get(layer.id);
    return !element || (element instanceof HTMLImageElement ? !element.complete : element.readyState < 2);
  });

  const previews = new Map([...sources.current].flatMap(([id, source]) => source.preview ? [[id, source.preview] as const] : []));
  return { bank, version, unavailable, pending, previews };
}
