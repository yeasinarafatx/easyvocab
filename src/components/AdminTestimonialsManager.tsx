"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type TestimonialRow = {
  id: string;
  author_name: string;
  author_role: string;
  quote: string;
  rating: number;
  photo_key: string | null;
  visible: boolean;
  sort_order: number;
};

export default function AdminTestimonialsManager() {
  const [rows, setRows] = useState<TestimonialRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    author_name: "",
    author_role: "",
    quote: "",
    rating: 5,
    photo_key: "" as string,
    sort_order: 1,
    visible: true,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const loadRows = useCallback(async () => {
    const { data, error } = await supabase
      .from("landing_testimonials")
      .select("id, author_name, author_role, quote, rating, photo_key, visible, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      setMsg(`⚠️ টেবিল লোড হয়নি (${error.message})। আগে Supabase-এ 010_landing_testimonials.sql রান করুন।`);
      return;
    }

    const list = (data as TestimonialRow[]) ?? [];
    setRows(list);
    setForm((prev) => ({
      ...prev,
      sort_order: list.length > 0 ? Math.max(...list.map((r) => r.sort_order)) + 1 : 1,
    }));
  }, []);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const handlePhotoSelect = async (file: File | null) => {
    if (!file) return;
    setUploadingPhoto(true);
    setMsg("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setMsg("⚠️ সেশন পাওয়া যায়নি—আবার লগইন করুন।");
        setUploadingPhoto(false);
        return;
      }

      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch("/api/testimonials/photo", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: fd,
      });

      const payload = (await res.json()) as { photo_key?: string; error?: string };
      if (!res.ok || !payload.photo_key) {
        setMsg(`❌ ছবি আপলোড ব্যর্থ: ${payload.error || "Unknown error"}`);
      } else {
        setForm((prev) => ({ ...prev, photo_key: payload.photo_key ?? "" }));
        setMsg("✅ ছবি Cloudflare R2-তে সেভ হয়েছে!");
      }
    } catch (err) {
      setMsg(`❌ আপলোড এরর: ${err instanceof Error ? err.message : "Failed"}`);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      author_name: "",
      author_role: "",
      quote: "",
      rating: 5,
      photo_key: "",
      sort_order: rows.length > 0 ? Math.max(...rows.map((r) => r.sort_order)) + 1 : 1,
      visible: true,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.author_name.trim() || !form.author_role.trim() || !form.quote.trim()) {
      setMsg("⚠️ নাম, পদবি/বিভাগ এবং রিভিউ কমেন্ট পূরণ করুন।");
      return;
    }

    setSaving(true);
    setMsg("");

    const payload = {
      author_name: form.author_name.trim(),
      author_role: form.author_role.trim(),
      quote: form.quote.trim(),
      rating: form.rating,
      photo_key: form.photo_key.trim() || null,
      sort_order: Number(form.sort_order) || 1,
      visible: form.visible,
      updated_at: new Date().toISOString(),
    };

    const { error } = editingId
      ? await supabase.from("landing_testimonials").update(payload).eq("id", editingId)
      : await supabase.from("landing_testimonials").insert(payload);

    setSaving(false);

    if (error) {
      setMsg(`❌ সেভ করা যায়নি: ${error.message}`);
      return;
    }

    setMsg(editingId ? "✅ রিভিউ আপডেট হয়েছে!" : "✅ নতুন রিভিউ ল্যান্ডিং পেজে যোগ হয়েছে!");
    resetForm();
    await loadRows();
  };

  const handleToggleVisible = async (row: TestimonialRow) => {
    const { error } = await supabase
      .from("landing_testimonials")
      .update({ visible: !row.visible })
      .eq("id", row.id);
    if (!error) await loadRows();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("এই রিভিউটি কি ডিলিট করতে চান?")) return;
    const { error } = await supabase.from("landing_testimonials").delete().eq("id", id);
    if (!error) {
      if (editingId === id) resetForm();
      await loadRows();
    }
  };

  const startEdit = (row: TestimonialRow) => {
    setEditingId(row.id);
    setForm({
      author_name: row.author_name,
      author_role: row.author_role,
      quote: row.quote,
      rating: row.rating,
      photo_key: row.photo_key ?? "",
      sort_order: row.sort_order,
      visible: row.visible,
    });
    setMsg("");
  };

  return (
    <section className="mt-8 rounded-2xl border border-cyan-300/25 bg-slate-900/75 p-4 shadow-xl sm:rounded-3xl sm:p-6">
      <div className="border-b border-white/10 pb-4">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
          Student Reviews Carousel
        </p>
        <h2 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">
          ⭐ ল্যান্ডিং পেজ ইউজার রিভিউ (Cloudflare R2 ছবিসহ)
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-300 sm:text-sm">
          এখানে যেসব রিভিউ যোগ করবেন, সেগুলো ল্যান্ডিং পেজে অটো-স্ক্রল হয়ে দেখাবে।
        </p>
      </div>

      {msg ? (
        <p className="mt-4 rounded-xl border border-cyan-300/35 bg-cyan-400/12 px-3.5 py-2.5 text-xs font-bold text-cyan-100 sm:text-sm">
          {msg}
        </p>
      ) : null}

      <form onSubmit={handleSave} className="mt-5 space-y-4">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-200">নাম *</label>
            <input
              type="text"
              value={form.author_name}
              onChange={(e) => setForm((p) => ({ ...p, author_name: e.target.value }))}
              placeholder="যেমন: রাফিউল ইসলাম"
              className="mt-1.5 w-full rounded-xl border border-white/20 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-200">
              পদবি / ডিপার্টমেন্ট / ভার্সিটি / সেশন *
            </label>
            <input
              type="text"
              value={form.author_role}
              onChange={(e) => setForm((p) => ({ ...p, author_role: e.target.value }))}
              placeholder="যেমন: CSE Dept, DU · Session 2021-22"
              className="mt-1.5 w-full rounded-xl border border-white/20 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-200">রিভিউ কমেন্ট *</label>
          <textarea
            rows={3}
            value={form.quote}
            onChange={(e) => setForm((p) => ({ ...p, quote: e.target.value }))}
            placeholder="ইউজার Vocab Speak সম্পর্কে যা বলেছেন..."
            className="mt-1.5 w-full rounded-xl border border-white/20 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
          />
        </div>

        {/* Photo Upload to Cloudflare R2 + Rating */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="rounded-xl border border-white/15 bg-white/[0.04] p-3">
            <label className="block text-xs font-bold text-cyan-200">
              ইউজারের ছবি (Cloudflare R2-তে সেভ হবে)
            </label>
            <div className="mt-2 flex items-center gap-3">
              {form.photo_key ? (
                <img
                  src={`/api/testimonials/photo?key=${encodeURIComponent(form.photo_key)}`}
                  alt="Preview"
                  className="h-12 w-12 shrink-0 rounded-full border-2 border-cyan-300 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 bg-slate-900 text-xs font-bold text-slate-400">
                  Photo
                </div>
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingPhoto}
                onChange={(e) => void handlePhotoSelect(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-slate-200 file:mr-2.5 file:cursor-pointer file:rounded-lg file:border-0 file:bg-cyan-400/20 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-cyan-100 hover:file:bg-cyan-400/30"
              />
            </div>
            {uploadingPhoto ? (
              <p className="mt-1.5 text-[11px] font-semibold text-amber-200">
                Cloudflare R2-তে আপলোড হচ্ছে...
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/15 bg-white/[0.04] p-3">
            <div>
              <label className="block text-xs font-bold text-slate-200">স্টার রেটিং</label>
              <select
                value={form.rating}
                onChange={(e) => setForm((p) => ({ ...p, rating: Number(e.target.value) }))}
                className="mt-1.5 w-full rounded-lg border border-white/20 bg-slate-950 px-2.5 py-2 text-sm font-bold text-amber-200"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {"★".repeat(n)} ({n})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200">ক্রমিক (Order)</label>
              <input
                type="number"
                min={1}
                value={form.sort_order}
                onChange={(e) => setForm((p) => ({ ...p, sort_order: Number(e.target.value) }))}
                className="mt-1.5 w-full rounded-lg border border-white/20 bg-slate-950 px-2.5 py-2 text-sm text-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={saving || uploadingPhoto}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a] shadow-md transition hover:brightness-110 disabled:opacity-50"
          >
            {saving ? "সেভ হচ্ছে..." : editingId ? "রিভিউ আপডেট করুন ✓" : "+ নতুন রিভিউ যোগ করুন"}
          </button>
          {editingId ? (
            <button
              type="button"
              onClick={resetForm}
              className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/15"
            >
              বাতিল করুন
            </button>
          ) : null}
        </div>
      </form>

      {/* Existing Reviews List */}
      <div className="mt-6 space-y-3 border-t border-white/10 pt-5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-cyan-200">
          সেভ করা রিভিউ ({rows.length}টি)
        </p>

        {rows.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4 text-xs font-semibold text-slate-400">
            এখনও কোনো রিভিউ যোগ করা হয়নি। উপরে প্রথম রিভিউ যোগ করলেই ল্যান্ডিং পেজে লাইভ হয়ে যাবে।
          </p>
        ) : (
          rows.map((row) => (
            <div
              key={row.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.04] p-3.5 sm:flex-row sm:items-center sm:p-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                {row.photo_key ? (
                  <img
                    src={`/api/testimonials/photo?key=${encodeURIComponent(row.photo_key)}`}
                    alt={row.author_name}
                    className="h-11 w-11 shrink-0 rounded-full border border-cyan-300/50 object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-slate-800 text-xs font-extrabold text-cyan-200">
                    {row.author_name.slice(0, 2)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-extrabold text-white">{row.author_name}</p>
                    <span className="text-xs font-bold text-amber-300">{"★".repeat(row.rating)}</span>
                    {!row.visible ? (
                      <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                        Hidden
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs font-semibold text-cyan-200">{row.author_role}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-200">{row.quote}</p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(row)}
                  className="cursor-pointer rounded-lg border border-cyan-300/35 bg-cyan-400/12 px-3 py-1.5 text-xs font-bold text-cyan-100 hover:bg-cyan-400/20"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleVisible(row)}
                  className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-white/20"
                >
                  {row.visible ? "Hide" : "Show"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(row.id)}
                  className="cursor-pointer rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
