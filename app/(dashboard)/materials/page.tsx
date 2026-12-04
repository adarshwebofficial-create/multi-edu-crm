"use client";
import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import { useAuth } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { PlanLockCard } from "@/components/billing/PlanLockCard";
import {
  PiPlus, PiBook, PiFilePdf, PiFilePpt, PiImage, PiVideo, PiNotepad,
  PiTrash, PiEye, PiDownloadSimple, PiLink, PiSpinner, PiX,
} from "react-icons/pi";

interface Material {
  id: string;
  title: string;
  description: string;
  type: string;
  subject: string;
  fileUrl: string | null;
  youtubeUrl: string | null;
  textContent: string | null;
  fileName: string | null;
  fileSize: string | null;
  createdAt: string;
}

const TYPE_OPTIONS = [
  { value: "pdf", label: "PDF" },
  { value: "ppt", label: "PPT / Presentation" },
  { value: "image", label: "Image" },
  { value: "video", label: "YouTube Video" },
  { value: "text", label: "Text / Notes" },
  { value: "other", label: "Other File" },
];

function getIcon(type: string) {
  if (type === "pdf") return <PiFilePdf size={18} className="text-red-500" />;
  if (type === "ppt") return <PiFilePpt size={18} className="text-orange-500" />;
  if (type === "image") return <PiImage size={18} className="text-emerald-600" />;
  if (type === "video") return <PiVideo size={18} className="text-red-600" />;
  if (type === "text") return <PiNotepad size={18} className="text-zinc-500" />;
  return <PiBook size={18} className="text-zinc-500" />;
}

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

export default function MaterialsPage() {
  const { user, hydrated } = useAuth();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("pdf");
  const [subject, setSubject] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [textContent, setTextContent] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const fetchMaterials = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/materials", { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Failed to load materials");
        return;
      }
      setMaterials(json.data || []);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void fetchMaterials(); }, [fetchMaterials]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) { setFormError("Title is required."); return; }
    if (type === "video" && !youtubeUrl.trim()) { setFormError("YouTube URL required."); return; }
    if (type === "text" && !textContent.trim()) { setFormError("Text content required."); return; }
    if (["pdf","ppt","image","other"].includes(type) && !file) { setFormError("Please select a file."); return; }

    setSaving(true);
    setFormError(null);
    try {
      let res: Response;
      if (file && ["pdf","ppt","image","other"].includes(type)) {
        const fd = new FormData();
        fd.append("title", title.trim());
        fd.append("description", description.trim());
        fd.append("type", type);
        fd.append("subject", subject.trim());
        if (youtubeUrl) fd.append("youtubeUrl", youtubeUrl.trim());
        if (textContent) fd.append("textContent", textContent.trim());
        fd.append("file", file);
        res = await fetch("/api/materials", { method: "POST", body: fd, credentials: "include" });
      } else {
        res = await fetch("/api/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ title, description, type, subject, youtubeUrl, textContent }),
        });
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormError(json.error?.message || "Failed to create.");
        return;
      }
      // reset
      setTitle(""); setDescription(""); setType("pdf"); setSubject(""); setYoutubeUrl(""); setTextContent(""); setFile(null);
      setShowForm(false);
      void fetchMaterials();
    } catch {
      setFormError("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this material? Students will no longer see it.")) return;
    const res = await fetch(`/api/materials/${id}`, { method: "DELETE", credentials: "include" });
    if (res.ok) setMaterials((prev) => prev.filter((m) => m.id !== id));
  }

  if (
    hydrated &&
    !hasPlanFeature(
      user?.subscriptionPlan,
      user?.subscriptionStatus,
      user?.subscriptionExpiresAt,
      "studyMaterials"
    )
  ) {
    return (
      <PlanLockCard
        title="Study Materials is a Paid Feature"
        description="Upload PDFs, PPTs, notes, and YouTube lectures for your students starting from the Starter plan (₹50/month)."
        requiredPlanLabel="Starter Plan (₹50/mo) & Above"
      />
    );
  }

  return (
    <div className="max-w-[1000px] mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900 flex items-center gap-2"><PiBook size={22} className="text-zinc-600" /> Study Materials</h1>
          <p className="text-sm text-zinc-500 mt-1">Upload PDFs, PPTs, images, notes and YouTube videos for students</p>
        </div>
        <Button variant="primary" size="sm" icon={<PiPlus size={14} />} onClick={() => { setShowForm(true); setFormError(null); }}>
          Add Material
        </Button>
      </div>

      {loading && <div className="flex justify-center py-16"><div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-900 rounded-full animate-spin" /></div>}
      {error && !loading && <div className="text-center py-12"><p className="text-sm text-red-600">{error}</p><Button variant="ghost" size="sm" onClick={fetchMaterials} className="mt-3">Retry</Button></div>}

      {!loading && !error && materials.length === 0 && (
        <div className="text-center py-16 bg-white border border-zinc-200 rounded-xl">
          <PiBook size={32} className="mx-auto text-zinc-300 mb-3" />
          <p className="text-sm font-medium text-zinc-700">No materials yet</p>
          <p className="text-xs text-zinc-500 mt-1">Add your first study material for students.</p>
        </div>
      )}

      {!loading && materials.length > 0 && (
        <div className="grid gap-3">
          {materials.map((m) => (
            <div key={m.id} className="bg-white border border-zinc-200 rounded-xl p-4 flex gap-4 hover:border-zinc-300 transition-colors">
              <div className="w-10 h-10 rounded-lg bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0">
                {getIcon(m.type)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-zinc-900 truncate">{m.title}</p>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-600 capitalize">{m.type}</span>
                  {m.subject && <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700">{m.subject}</span>}
                  <span className="text-[11px] font-mono text-zinc-500">{new Date(m.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</span>
                  {m.fileSize && <span className="text-[11px] font-mono text-zinc-500">{m.fileSize}</span>}
                </div>
                {m.description && <p className="text-xs text-zinc-600 mt-2 line-clamp-2">{m.description}</p>}
                {m.type === "video" && m.youtubeUrl && (
                  <a href={m.youtubeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-2"><PiLink size={12} /> {m.youtubeUrl}</a>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {m.fileUrl && (
                  <a href={m.fileUrl} target="_blank" rel="noreferrer" className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600" title="Download / View"><PiEye size={14} /></a>
                )}
                {m.youtubeUrl && getYoutubeId(m.youtubeUrl) && (
                  <a href={`https://www.youtube.com/watch?v=${getYoutubeId(m.youtubeUrl)}`} target="_blank" rel="noreferrer" className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-red-600" title="Watch"><PiVideo size={14} /></a>
                )}
                <button onClick={() => handleDelete(m.id)} className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-red-50 text-zinc-400 hover:text-red-600 transition-colors" title="Delete"><PiTrash size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Material Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setShowForm(false)} />
          <div className="relative z-10 w-full max-w-[560px] bg-white rounded-2xl border border-zinc-200 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h3 className="font-semibold text-zinc-900">Add Study Material</h3>
              <button onClick={() => setShowForm(false)} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"><PiX size={18} /></button>
            </div>
            <form onSubmit={handleCreate} className="flex-1 overflow-y-auto p-6 space-y-4">
              {formError && <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>}
              <Input label="Title *" placeholder="e.g. Thermodynamics Notes Chapter 3" value={title} onChange={(e) => setTitle(e.target.value)} required />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-700 mb-1">Type *</label>
                  <CustomSelect value={type} onChange={setType} options={TYPE_OPTIONS} />
                </div>
                <Input label="Subject" placeholder="e.g. Physics" value={subject} onChange={(e) => setSubject(e.target.value)} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-700 mb-1">Description</label>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Brief description for students..." className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 resize-none" />
              </div>

              {type === "video" && (
                <Input label="YouTube URL *" placeholder="https://www.youtube.com/watch?v=..." value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} required />
              )}
              {type === "text" && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-700 mb-1">Text Content *</label>
                  <textarea value={textContent} onChange={(e) => setTextContent(e.target.value)} rows={6} placeholder="Paste notes, formulas, or study text here..." className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 resize-none" required />
                </div>
              )}
              {["pdf","ppt","image","other"].includes(type) && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-700 mb-1">File * (PDF, PPT, Image)</label>
                  <input type="file" accept={type === "pdf" ? ".pdf" : type === "ppt" ? ".ppt,.pptx" : type === "image" ? "image/*" : "*"} onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full text-sm border border-zinc-200 rounded-lg p-2" required />
                  {file && <p className="text-xs text-emerald-600 mt-1">{file.name} · {Math.round(file.size/1024)} KB</p>}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <Button type="submit" variant="primary" size="sm" disabled={saving} icon={saving ? <PiSpinner className="animate-spin" /> : <PiPlus /> } className="flex-1">{saving ? "Uploading..." : "Add Material"}</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
