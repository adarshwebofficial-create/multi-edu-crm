"use client";
import React, { useEffect, useState } from "react";
import { PiFileText, PiFilePdf, PiDownload, PiEye } from "react-icons/pi";

export default function PortalDocumentsPage() {
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/portal/documents", { credentials: "include" });
        const json = await res.json();
        if (json.success) setDocs(json.data || []);
        else setError(json.error?.message || "Failed to load documents");
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="py-10 text-center text-sm text-zinc-500">Loading documents...</div>;
  if (error) return <div className="py-10 text-center text-sm text-red-600">{error}</div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-semibold text-zinc-900">My Documents</h2>
        <p className="text-sm text-zinc-500 mt-1">Aadhaar, marksheets and certificates submitted at admission</p>
      </div>

      {docs.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center">
          <p className="text-sm text-zinc-500">No documents uploaded yet.</p>
          <p className="text-xs text-zinc-400 mt-1">Contact your institute to upload documents.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {docs.map((doc: any) => {
            const url = doc.fileUrl || doc.url || "";
            const isPdf = url.toLowerCase().includes(".pdf") || url.startsWith("data:application/pdf") || (doc.name || "").toLowerCase().endsWith(".pdf");
            return (
              <div key={doc.id} className="bg-white border border-zinc-200 rounded-xl p-4 flex gap-4 hover:border-zinc-300 transition-colors">
                <div className="w-10 h-10 rounded-lg bg-zinc-50 border border-zinc-200 flex items-center justify-center shrink-0">
                  {isPdf ? <PiFilePdf size={18} className="text-red-500" /> : <PiFileText size={18} className="text-zinc-600" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-900 truncate">{doc.title || doc.name}</p>
                  <p className="text-[11px] font-mono text-zinc-500 mt-1">{doc.type?.replace(/_/g, " ")} {doc.fileSize ? `· ${doc.fileSize}` : ""} {doc.uploadedAt ? `· ${new Date(doc.uploadedAt).toLocaleDateString("en-IN")}` : ""}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a href={url} target="_blank" rel="noreferrer" className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600" title="View"><PiEye size={14} /></a>
                  <a href={url} download={doc.title || doc.name} target="_blank" rel="noreferrer" className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600" title="Download"><PiDownload size={14} /></a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
