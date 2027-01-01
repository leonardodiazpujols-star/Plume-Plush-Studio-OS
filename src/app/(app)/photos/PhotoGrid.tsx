"use client";

import { useTransition } from "react";
import { Play } from "lucide-react";
import { deletePhoto, photoLinks } from "@/app/actions/notify";

export type Photo = { id: string; path: string; thumb_path: string | null; file_name: string; mime: string };

export function PhotoGrid({ photos, urls, canDelete, caption }: { photos: Photo[]; urls: Record<string, string>; canDelete: boolean; caption: string }) {
  const [pending, start] = useTransition();
  async function open(p: Photo, download: boolean) {
    const tab = download ? null : window.open("", "_blank");
    const link = (await photoLinks([p.path], download ? p.file_name || "photo" : undefined))[p.path];
    if (!link) { tab?.close(); return alert("This file couldn't be opened."); }
    if (tab) tab.location.href = link; else window.location.href = link;
  }
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
      {photos.map((p, i) => {
        const src = urls[p.thumb_path ?? p.path];
        return (
          <li key={p.id} className="flex flex-col gap-1.5">
            <button onClick={() => void open(p, false)} aria-label={`Open file ${i + 1}: ${caption}`} className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-cream text-stone">
              {src && p.mime.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt={`${caption}, photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
              ) : <span className="flex flex-col items-center gap-1 text-xs"><Play size={22} aria-hidden />Video</span>}
            </button>
            <span className="flex justify-between text-xs">
              <button className="underline" onClick={() => void open(p, true)}>Download</button>
              {canDelete && <button className="text-onyx-dark underline" disabled={pending} onClick={() => confirm("Delete this file for good?") && start(async () => { const r = await deletePhoto(p.id); if (r.error) alert(r.error); })}>Delete</button>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
