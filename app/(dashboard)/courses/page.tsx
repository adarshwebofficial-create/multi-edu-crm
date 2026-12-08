"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import {
  PiBook,
  PiPlus,
  PiMagnifyingGlass,
  PiX,
  PiPencilSimple,
  PiTrash,
} from "react-icons/pi";

interface ApiCourse {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  subjects: string[];
  durationMonths: number | null;
  feeAmount: number;
  status: "active" | "archived";
  createdAt: string;
}

const DEFAULT_FORM = {
  name: "",
  code: "",
  description: "",
  subjectsText: "",
  durationMonths: "",
  feeAmount: "",
  status: "active" as "active" | "archived",
};

export default function CoursesPage() {
  const [courses, setCourses] = useState<ApiCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingCourse, setEditingCourse] = useState<ApiCourse | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState(DEFAULT_FORM);

  const { user } = useAuth();
  void user; // available if needed for role checks

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const q = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await fetch(`/api/courses${q}`);
      const json = await res.json();
      if (json.success) {
        setCourses(json.data || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchCourses, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchCourses, search]);

  function openCreateModal() {
    setEditingCourse(null);
    setFormData(DEFAULT_FORM);
    setFormError(null);
    setShowModal(true);
  }

  function openEditModal(course: ApiCourse) {
    setEditingCourse(course);
    setFormData({
      name: course.name,
      code: course.code ?? "",
      description: course.description ?? "",
      subjectsText: course.subjects.join(", "),
      durationMonths: course.durationMonths != null ? String(course.durationMonths) : "",
      feeAmount: course.feeAmount ? String(course.feeAmount) : "",
      status: course.status,
    });
    setFormError(null);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingCourse(null);
    setFormData(DEFAULT_FORM);
    setFormError(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);

    const payload = {
      name: formData.name,
      code: formData.code || undefined,
      description: formData.description || undefined,
      subjects: formData.subjectsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      durationMonths: formData.durationMonths ? parseInt(formData.durationMonths) || undefined : undefined,
      feeAmount: formData.feeAmount ? parseFloat(formData.feeAmount) || 0 : 0,
      status: formData.status,
    };

    try {
      const url = editingCourse ? `/api/courses/${editingCourse.id}` : "/api/courses";
      const method = editingCourse ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormError(json.error?.message || "Failed to save course.");
        return;
      }
      closeModal();
      fetchCourses();
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingCourse) return;
    if (!confirm("Delete this course? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/courses/${editingCourse.id}`, { method: "DELETE" });
      if (res.ok) {
        closeModal();
        fetchCourses();
      }
    } catch {
      // silent
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">
            Courses
          </h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            Manage your course catalogue and fee structures
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-48 sm:w-60">
            <Input
              placeholder="Search courses..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<PiMagnifyingGlass size={15} />}
            />
          </div>
          <Button
            variant="primary"
            size="sm"
            icon={<PiPlus size={14} />}
            onClick={openCreateModal}
          >
            <span className="hidden sm:inline">Add Course</span>
            <span className="sm:hidden">New</span>
          </Button>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      )}

      {/* Empty state */}
      {!loading && courses.length === 0 && (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8">
          <PiBook size={32} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No courses found</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1 mb-4">
            Create your first course to manage fee structures and subject catalogues.
          </p>
          <Button variant="primary" size="sm" onClick={openCreateModal} icon={<PiPlus size={14} />}>
            Add Course
          </Button>
        </div>
      )}

      {/* Course grid */}
      {!loading && courses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.map((course) => (
            <div
              key={course.id}
              className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[16px] p-5 flex flex-col justify-between gap-3 hover:scale-[1.02] transition-all duration-150 hover:shadow-[var(--shadow-float)]"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] leading-snug">
                      {course.name}
                    </h3>
                    {course.code && (
                      <span className="badge badge-info text-[10px] mt-1 inline-block">
                        {course.code}
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      "badge flex-shrink-0 text-[10px]",
                      course.status === "active" ? "badge-success" : "badge-neutral"
                    )}
                  >
                    {course.status}
                  </span>
                </div>

                <div className="space-y-1 text-xs text-[var(--color-ink-secondary)]">
                  {course.subjects.length > 0 ? (
                    <p className="text-[var(--color-ink-secondary)]">
                      {course.subjects.join(", ")}
                    </p>
                  ) : (
                    <p className="text-[var(--color-ink-muted)] italic">No subjects</p>
                  )}
                  {course.durationMonths != null && (
                    <p className="text-[var(--color-ink-muted)] text-[11px]">
                      {course.durationMonths} month{course.durationMonths !== 1 ? "s" : ""}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--color-hairline)] flex items-center justify-between">
                <span className="font-mono font-600 text-sm text-[var(--color-ink)]">
                  {course.feeAmount > 0
                    ? `₹${course.feeAmount.toLocaleString("en-IN")}`
                    : "—"}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<PiPencilSimple size={13} />}
                  onClick={() => openEditModal(course)}
                >
                  Edit
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={closeModal} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[520px] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">
                {editingCourse ? "Edit Course" : "Add Course"}
              </h3>
              <button
                onClick={closeModal}
                className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              >
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {formError && (
                <div className="bg-[rgba(179,67,45,0.08)] border border-[var(--color-danger)] rounded-[var(--radius-sm)] p-2.5 text-xs text-[var(--color-danger)]">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Course Name *
                </label>
                <Input
                  required
                  placeholder="e.g. JEE Main Preparation"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Course Code
                  </label>
                  <Input
                    placeholder="e.g. JEE-MAIN"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Duration (months)
                  </label>
                  <Input
                    type="number"
                    min="1"
                    max="60"
                    placeholder="e.g. 12"
                    value={formData.durationMonths}
                    onChange={(e) => setFormData({ ...formData, durationMonths: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Subjects
                </label>
                <Input
                  placeholder="e.g. Physics, Chemistry, Maths"
                  value={formData.subjectsText}
                  onChange={(e) => setFormData({ ...formData, subjectsText: e.target.value })}
                />
                <p className="text-[10px] text-[var(--color-ink-muted)] mt-1">
                  Separate subjects with commas
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Brief description of this course..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:outline-none focus:border-[var(--color-gold)] resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Fee Amount (₹)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="e.g. 15000"
                    value={formData.feeAmount}
                    onChange={(e) => setFormData({ ...formData, feeAmount: e.target.value })}
                  />
                </div>
                {editingCourse && (
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                      Status
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          status: e.target.value as "active" | "archived",
                        })
                      }
                      className="w-full h-9 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)]"
                    >
                      <option value="active">Active</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                )}
              </div>

              <div
                className={cn(
                  "flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]",
                  editingCourse ? "justify-between" : ""
                )}
              >
                {editingCourse && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    className="text-[var(--color-danger)] hover:text-[var(--color-danger)]"
                    icon={<PiTrash size={14} />}
                    onClick={handleDelete}
                  >
                    Delete
                  </Button>
                )}
                <div className="flex items-center gap-2 ml-auto">
                  <Button
                    variant="primary"
                    size="md"
                    type="submit"
                    disabled={saving}
                  >
                    {saving
                      ? editingCourse
                        ? "Saving..."
                        : "Creating..."
                      : editingCourse
                      ? "Save Changes"
                      : "Create Course"}
                  </Button>
                  <Button variant="ghost" size="md" type="button" onClick={closeModal}>
                    Cancel
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
