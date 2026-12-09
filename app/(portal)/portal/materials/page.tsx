"use client";
import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { PiFilePdf, PiFilePpt, PiImage, PiVideo, PiNotepad, PiDownload, PiEye } from "react-icons/pi";

function getYoutubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /youtube\.com\/watch\?.*v=([A-Za-z0-9_-]{11})/,
    /youtube\.com\/live\/([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  try {
    const u = new URL(url);
    const v = u.searchParams.get("v");
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
  } catch {}
  return null;
}

function getIcon(type: string) {
  if (type === "pdf") return <PiFilePdf size={18} className="text-red-500" />;
  if (type === "ppt") return <PiFilePpt size={18} className="text-orange-500" />;
  if (type === "image") return <PiImage size={18} className="text-[var(--color-success)]" />;
  if (type === "video") return <PiVideo size={18} className="text-[var(--color-danger)]" />;
  if (type === "text") return <PiNotepad size={18} className="text-[var(--color-ink-muted)]" />;
  return <PiFilePdf size={18} className="text-[var(--color-ink-muted)]" />;
}

export default function PortalMaterialsPage() {
  const [materials, setMaterials] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/portal/materials", { credentials: "include" });
        const json = await res.json();
        if (json.success) setMaterials(json.data || []);
      } catch (e: any) {
        console.error("Failed to load materials:", e);
        setError(e?.message ?? "Failed to load materials. Please try again.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="py-10 text-center text-sm text-zinc-500">Loading materials...</div>;
  if (error) return <div className="py-10 text-center text-sm text-red-600">{error}</div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading font-700 text-[22px] text-zinc-900">Study Material</h2>
        <p className="text-sm text-zinc-500 mt-1">Notes, PDFs and videos shared by your faculty</p>
      </div>

      {selectedVideo && (
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="aspect-video bg-black">
            <iframe src={`https://www.youtube.com/embed/${selectedVideo}`} className="w-full h-full" allowFullScreen title="Video" />
          </div>
          <div className="p-3 flex justify-end">
            <button onClick={() => setSelectedVideo(null)} className="text-xs font-medium text-zinc-600 hover:text-zinc-900">Close video</button>
          </div>
        </div>
      )}

      {materials.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center">
          <p className="text-sm text-zinc-500">No study materials yet.</p>
          <p className="text-xs text-zinc-400 mt-1">Your faculty will upload notes, PPTs and videos here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {materials.map((m: any) => {
            const vid = m.youtubeUrl ? getYoutubeId(m.youtubeUrl) : null;
            return (
              <div key={m.id} className="bg-white border border-zinc-200 rounded-xl p-4 flex gap-4 hover:border-zinc-300 transition-colors">
                <div className="w-10 h-10 rounded-lg bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0">
                  {getIcon(m.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-900 truncate">{m.title}</p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-600 capitalize">{m.type}</span>
                    {m.subject && <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700">{m.subject}</span>}
                    {m.fileSize && <span className="text-[11px] font-mono text-zinc-500">{m.fileSize}</span>}
                  </div>
                  {m.description && <p className="text-xs text-zinc-600 mt-2 line-clamp-2">{m.description}</p>}
                  {m.type === "text" && m.textContent && (
                    <div className="mt-2 p-3 rounded-lg bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 whitespace-pre-wrap max-h-32 overflow-auto">
                      {m.textContent}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {m.type === "video" && vid && (
                    <button onClick={() => setSelectedVideo(vid)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700">
                      <PiVideo size={13} /> Play
                    </button>
                  )}
                  {m.fileUrl && (
                    <a href={m.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                      <PiDownload size={13} /> {m.type === "video" ? "Open" : "Download"}
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
