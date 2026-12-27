"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

interface Resource {
  id: string;
  title: string;
  file_url: string;
  is_free: boolean;
  visible: boolean;
  order: number;
  size_bytes: number;
  created_at: string;
}

type FilterTab = "all" | "free" | "paid";

export default function AdminResourcesPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [form, setForm] = useState({
    title: "",
    is_free: true,
    visible: true,
    order: 0,
    file: null as File | null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [stats, setStats] = useState({ total: 0, free: 0, paid: 0, visible: 0 });

  const fetchResources = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("resources")
        .select("*")
        .order("order", { ascending: true });

      if (error) throw error;
      const resourcesData = (data || []) as Resource[];
      setResources(resourcesData);

      setStats({
        total: resourcesData.length,
        free: resourcesData.filter((r) => r.is_free).length,
        paid: resourcesData.filter((r) => !r.is_free).length,
        visible: resourcesData.filter((r) => r.visible).length,
      });
    } catch (err) {
      console.error("Error fetching resources:", err);
      setMessage("❌ রিসোর্স লোড করা যায়নি।");
    }
  }, []);

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();

        if (error || !session?.user) {
          router.replace("/login");
          return;
        }

        const [{ data: adminRow }, { data: profileRow }] = await Promise.all([
          supabase.from("admin_users").select("user_id").eq("user_id", session.user.id).maybeSingle(),
          supabase.from("profiles").select("is_admin").eq("id", session.user.id).maybeSingle(),
        ]);

        const allowed = Boolean(adminRow?.user_id || profileRow?.is_admin);
        if (!active) return;

        setIsAdmin(allowed);
        if (allowed) {
          await fetchResources();
        }
      } catch (err) {
        console.error("Auth error:", err);
        router.replace("/login");
      } finally {
        if (active) setLoading(false);
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [router, fetchResources]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setForm((previous) => ({
      ...previous,
      file,
      title: previous.title.trim() ? previous.title : file.name.replace(/\.[^.]+$/, ""),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage("");

    try {
      if (!form.file) {
        throw new Error("অনুগ্রহ করে একটি ফাইল সিলেক্ট করুন");
      }

      const normalizedTitle = form.title.trim() || form.file.name.replace(/\.[^.]+$/, "");
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error("Authentication required");
      }

      const uploadResponse = await fetch("/api/upload-resource", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fileName: form.file.name,
          fileType: form.file.type || "application/octet-stream",
          isFree: form.is_free,
          fileSize: form.file.size,
        }),
      });

      if (!uploadResponse.ok) {
        const payload = (await uploadResponse.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || "Failed to create upload URL");
      }

      const { uploadUrl, fileKey } = (await uploadResponse.json()) as {
        uploadUrl: string;
        fileKey: string;
      };

      const uploadResult = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": form.file.type || "application/octet-stream",
        },
        body: form.file,
      });

      if (!uploadResult.ok) {
        throw new Error("Failed to upload file to R2");
      }

      const { error: dbError } = await supabase.from("resources").insert([
        {
          title: normalizedTitle,
          file_url: fileKey,
          is_free: form.is_free,
          visible: form.visible,
          order: form.order,
          size_bytes: form.file.size,
        },
      ]);

      if (dbError) throw dbError;

      setMessage("✅ রিসোর্স সফলভাবে আপলোড হয়েছে!");
      setForm({ title: "", is_free: true, visible: true, order: 0, file: null });
      await fetchResources();
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setMessage(`❌ Error: ${msg}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("এই রিসোর্সটি ডিলিট করতে চান?")) return;
    try {
      const { error } = await supabase.from("resources").delete().eq("id", id);
      if (error) throw error;
      setMessage("✅ রিসোর্স ডিলিট হয়েছে");
      await fetchResources();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Delete failed";
      setMessage(`❌ Error: ${msg}`);
    }
  };

  const handleToggleVisible = async (id: string, visible: boolean) => {
    try {
      const { error } = await supabase
        .from("resources")
        .update({ visible: !visible })
        .eq("id", id);
      if (error) throw error;
      await fetchResources();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Update failed";
      setMessage(`❌ Error: ${msg}`);
    }
  };

  const formatSize = (bytes?: number) => {
    if (!bytes || bytes <= 0) return "";
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  const filteredResources = resources.filter((r) => {
    if (filterTab === "free") return r.is_free;
    if (filterTab === "paid") return !r.is_free;
    return true;
  });

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm">Loading Resources...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0f0f1a] px-4 text-center text-slate-200">
        <p className="text-lg font-bold text-rose-300">অ্যাডমিন অ্যাক্সেস প্রয়োজন</p>
        <Link
          href="/dashboard"
          className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white"
        >
          Dashboard-এ ফিরে যান
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f0f1a] px-3 py-5 text-slate-100 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Mobile-friendly Header */}
        <header className="flex flex-col gap-3 rounded-2xl border border-amber-300/25 bg-gradient-to-b from-amber-400/10 via-[#0d1422]/96 to-[#050811]/98 p-4 shadow-xl shadow-black/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Admin Panel</p>
            <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">📂 Manage Resources</h1>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              ফোন বা ল্যাপটপ থেকে PDF/Ebook আপলোড ও কন্ট্রোল করুন।
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/landing"
              className="rounded-xl border border-cyan-300/35 bg-cyan-400/15 px-3 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-400/25"
            >
              Landing CMS
            </Link>
            <Link
              href="/admin/analytics"
              className="rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-3 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-400/25"
            >
              Analytics
            </Link>
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-white/20"
            >
              ← Dashboard
            </Link>
          </div>
        </header>

        {message ? (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
              message.includes("❌")
                ? "border-rose-400/35 bg-rose-500/15 text-rose-200"
                : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
            }`}
          >
            {message}
          </div>
        ) : null}

        {/* Compact 4-stat bar */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {[
            { label: "মোট", value: stats.total, color: "text-cyan-200" },
            { label: "ফ্রি", value: stats.free, color: "text-emerald-200" },
            { label: "প্রিমিয়াম", value: stats.paid, color: "text-amber-200" },
            { label: "ভিজিবল", value: stats.visible, color: "text-slate-100" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-3 text-center"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {stat.label}
              </p>
              <p className={`mt-1 text-2xl font-extrabold ${stat.color}`}>{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Upload Form (Mobile-first) */}
        <section className="rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 sm:p-6">
          <h2 className="text-base font-bold text-cyan-200 sm:text-lg">⬆️ নতুন রিসোর্স আপলোড</h2>
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {/* Clean File Picker Button (no ugly overflow on iPhone) */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileChange}
                accept=".pdf,.epub,.doc,.docx"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-cyan-300/35 bg-slate-950/60 px-4 py-5 text-center transition hover:border-cyan-300/65 hover:bg-slate-950/80 cursor-pointer"
              >
                <span className="text-2xl">📄</span>
                <span className="mt-1.5 text-sm font-bold text-cyan-100">
                  {form.file ? form.file.name : "ফাইল সিলেক্ট করতে ট্যাপ করুন"}
                </span>
                <span className="mt-0.5 text-xs text-slate-400">
                  {form.file
                    ? `${formatSize(form.file.size)} • বদলাতে আবার ট্যাপ করুন`
                    : "PDF, EPUB, DOC বা DOCX (সর্বোচ্চ 100 MB)"}
                </span>
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">টাইটেল</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="যেমন: IELTS Band 9 Writing Guide"
                className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
              />
            </div>

            {/* Clean Access Toggle + Order */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">অ্যাক্সেস টাইপ</label>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 p-1">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, is_free: true }))}
                    className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                      form.is_free ? "bg-emerald-400/25 text-emerald-200" : "text-slate-400"
                    }`}
                  >
                    🆓 Free
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, is_free: false }))}
                    className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                      !form.is_free ? "bg-amber-400/25 text-amber-200" : "text-slate-400"
                    }`}
                  >
                    👑 Premium
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">ক্রম (Order)</label>
                <input
                  type="number"
                  value={form.order}
                  onChange={(e) => setForm((prev) => ({ ...prev, order: parseInt(e.target.value, 10) || 0 }))}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white focus:border-cyan-300 focus:outline-none"
                />
              </div>

              <div className="flex items-end">
                <label className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2.5 text-xs font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.visible}
                    onChange={(e) => setForm((prev) => ({ ...prev, visible: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-400"
                  />
                  সাথে সাথে দেখাবে (Visible)
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-3 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "আপলোড হচ্ছে..." : "⬆️ রিসোর্স আপলোড করুন"}
            </button>
          </form>
        </section>

        {/* Resources List with Filter Tabs (No nested mobile scroll trap) */}
        <section className="rounded-2xl border border-emerald-200/20 bg-slate-900/75 p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold text-emerald-200 sm:text-lg">
              📚 আপলোড করা রিসোর্স ({filteredResources.length}টি)
            </h2>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-slate-950/80 p-1">
              {(
                [
                  { id: "all", label: "সব" },
                  { id: "free", label: "Free" },
                  { id: "paid", label: "Premium" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    filterTab === tab.id ? "bg-white/15 text-white" : "text-slate-400"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {filteredResources.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">কোনো রিসোর্স পাওয়া যায়নি।</p>
            ) : (
              filteredResources.map((r) => (
                <div
                  key={r.id}
                  className={`rounded-xl border p-3.5 sm:p-4 ${
                    r.visible
                      ? "border-white/12 bg-slate-950/60"
                      : "border-white/10 bg-slate-950/30 opacity-65"
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            r.is_free
                              ? "bg-emerald-400/20 text-emerald-200"
                              : "bg-amber-400/20 text-amber-200"
                          }`}
                        >
                          {r.is_free ? "🆓 Free" : "👑 Premium"}
                        </span>
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                          {r.visible ? "👁️ Visible" : "🔒 Hidden"}
                        </span>
                        {r.size_bytes ? (
                          <span className="text-[11px] text-slate-400">{formatSize(r.size_bytes)}</span>
                        ) : null}
                      </div>
                      <p className="mt-1.5 break-words text-sm font-bold text-white sm:text-base">
                        {r.title}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleVisible(r.id, r.visible)}
                        className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-slate-100 hover:bg-white/20 cursor-pointer"
                      >
                        {r.visible ? "Hide" : "Show"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
