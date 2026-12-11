"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { assetFileLimit, assetMimeTypes } from "./model";

function UploadButton({ invalid }: { invalid: boolean }) {
  const { pending } = useFormStatus();
  return <button className="core-btn core-btn-primary disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={invalid || pending}>
    {pending ? "Mengunggah…" : "Unggah file"}
  </button>;
}

export function AssetUploadForm({ action }: { action: (payload: FormData) => void | Promise<void> }) {
  const [oversize, setOversize] = useState(false);
  return <form action={action} className="core-stack mt-4">
    <label className="grid gap-1 font-medium">File media
      <input className="core-field !min-w-0 !w-full" name="file" type="file" accept={assetMimeTypes.join(",")} required
        onChange={(event) => setOversize((event.currentTarget.files?.[0]?.size ?? 0) > assetFileLimit)}
        aria-invalid={oversize} aria-describedby="asset-file-help" />
    </label>
    <p id="asset-file-help" className={`text-sm ${oversize ? "text-red-700" : "core-subtle"}`} aria-live="polite">
      {oversize ? "File ini terlalu besar. Pilih file maksimal 4 MB." : "JPG, PNG, WebP, GIF, AVIF, MP4, WebM, MOV, MP3, WAV, M4A, atau OGG. Maksimal 4 MB per file."}
    </p>
    <div><UploadButton invalid={oversize} /></div>
  </form>;
}
