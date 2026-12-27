"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import LandingVideo from "@/components/LandingVideo";
import AdminCountdownManager from "@/components/AdminCountdownManager";
import AdminTestimonialsManager from "@/components/AdminTestimonialsManager";
import {
  DEFAULT_HERO_VIDEO,
  extractYouTubeVideoId,
  type LandingFaqItem,
} from "@/lib/landingContent";
import { supabase } from "@/lib/supabase";

type FaqRow = Required<Pick<LandingFaqItem, "id" | "question" | "answer" | "sort_order" | "visible">> & {
  video_url: string | null;
  video_title: string | null;
};

export default function AdminLandingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // Hero video state
  const [heroUrl, setHeroUrl] = useState(DEFAULT_HERO_VIDEO.videoUrl);
  const [heroTitle, setHeroTitle] = useState(DEFAULT_HERO_VIDEO.title);
  const [savingHero, setSavingHero] = useState(false);
  const [heroMsg, setHeroMsg] = useState("");

  // FAQ state
  const [faqs, setFaqs] = useState<FaqRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [faqForm, setFaqForm] = useState({
    question: "",
    answer: "",
    video_url: "",
    video_title: "",
    sort_order: 1,
    visible: true,
  });
  const [savingFaq, setSavingFaq] = useState(false);
  const [faqMsg, setFaqMsg] = useState("");

  const loadContent = useCallback(async () => {
    const [settingsRes, faqsRes] = await Promise.all([
      supabase.from("site_settings").select("value").eq("key", "hero_video").maybeSingle(),
      supabase
        .from("landing_faqs")
        .select("id, question, answer, video_url, video_title, sort_order, visible")
        .order("sort_order", { ascending: true }),
    ]);

    if (!settingsRes.error && settingsRes.data?.value) {
      const val = settingsRes.data.value as { videoUrl?: string; title?: string };
      if (val.videoUrl) setHeroUrl(val.videoUrl);
      if (val.title) setHeroTitle(val.title);
    }

    if (!faqsRes.error && Array.isArray(faqsRes.data)) {
      const rows = faqsRes.data as FaqRow[];
      setFaqs(rows);
      setFaqForm((prev) => ({
        ...prev,
        sort_order: rows.length > 0 ? Math.max(...rows.map((r) => r.sort_order)) + 1 : 1,
      }));
    } else if (faqsRes.error) {
      setFaqMsg(`⚠️ টেবিল লোড হয়নি (${faqsRes.error.message})। আগে Supabase-এ 006_landing_cms.sql রান করুন।`);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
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
          await loadContent();
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [router, loadContent]);

  const handleSaveHero = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeroMsg("");
    const parsedId = extractYouTubeVideoId(heroUrl);
    if (!parsedId) {
      setHeroMsg("❌ সঠিক YouTube ভিডিও লিংক বা Video ID দিন।");
      return;
    }

    setSavingHero(true);
    try {
      const { error } = await supabase.from("site_settings").upsert(
        {
          key: "hero_video",
          value: {
            videoUrl: heroUrl.trim(),
            title: heroTitle.trim() || DEFAULT_HERO_VIDEO.title,
          },
        },
        { onConflict: "key" }
      );

      if (error) throw error;
      setHeroMsg("✅ Hero ভিডিও সফলভাবে আপডেট হয়েছে!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Save failed";
      setHeroMsg(`❌ এরর: ${msg}`);
    } finally {
      setSavingHero(false);
    }
  };

  const resetFaqForm = (nextOrder?: number) => {
    setEditingId(null);
    setFaqForm({
      question: "",
      answer: "",
      video_url: "",
      video_title: "",
      sort_order: nextOrder ?? (faqs.length > 0 ? Math.max(...faqs.map((r) => r.sort_order)) + 1 : 1),
      visible: true,
    });
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setFaqMsg("");

    const question = faqForm.question.trim();
    const answer = faqForm.answer.trim();
    const videoUrl = faqForm.video_url.trim();
    const videoTitle = faqForm.video_title.trim();

    if (!question || !answer) {
      setFaqMsg("❌ প্রশ্ন এবং উত্তর দুটোই লিখুন।");
      return;
    }

    if (videoUrl && !extractYouTubeVideoId(videoUrl)) {
      setFaqMsg("❌ FAQ ভিডিওর YouTube লিংক সঠিক নয়। খালি রাখুন অথবা সঠিক লিংক দিন।");
      return;
    }

    setSavingFaq(true);
    try {
      const payload = {
        question,
        answer,
        video_url: videoUrl || null,
        video_title: videoTitle || null,
        sort_order: Number(faqForm.sort_order) || 0,
        visible: faqForm.visible,
      };

      if (editingId) {
        const { error } = await supabase.from("landing_faqs").update(payload).eq("id", editingId);
        if (error) throw error;
        setFaqMsg("✅ FAQ আপডেট হয়েছে!");
      } else {
        const { error } = await supabase.from("landing_faqs").insert([payload]);
        if (error) throw error;
        setFaqMsg("✅ নতুন FAQ যোগ হয়েছে!");
      }

      await loadContent();
      resetFaqForm();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Save failed";
      setFaqMsg(`❌ এরর: ${msg}`);
    } finally {
      setSavingFaq(false);
    }
  };

  const handleStartEdit = (item: FaqRow) => {
    setEditingId(item.id);
    setFaqForm({
      question: item.question,
      answer: item.answer,
      video_url: item.video_url ?? "",
      video_title: item.video_title ?? "",
      sort_order: item.sort_order,
      visible: item.visible,
    });
    setFaqMsg("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleVisible = async (item: FaqRow) => {
    const { error } = await supabase
      .from("landing_faqs")
      .update({ visible: !item.visible })
      .eq("id", item.id);
    if (error) {
      setFaqMsg(`❌ এরর: ${error.message}`);
      return;
    }
    await loadContent();
  };

  const handleDeleteFaq = async (id: string) => {
    if (!window.confirm("এই FAQ টি ডিলিট করতে চান?")) return;
    const { error } = await supabase.from("landing_faqs").delete().eq("id", id);
    if (error) {
      setFaqMsg(`❌ এরর: ${error.message}`);
      return;
    }
    if (editingId === id) resetFaqForm();
    await loadContent();
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm">Loading Landing CMS...</p>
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
          Dashboard এ ফিরে যান
        </Link>
      </div>
    );
  }

  const previewHeroId = extractYouTubeVideoId(heroUrl);
  const previewFaqId = extractYouTubeVideoId(faqForm.video_url);

  return (
    <div className="min-h-screen bg-[#0f0f1a] px-3 py-5 text-slate-100 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top bar (mobile friendly) */}
        <header className="flex flex-col gap-3 rounded-2xl border border-cyan-300/25 bg-gradient-to-b from-cyan-400/10 via-[#0a1322]/96 to-[#050811]/98 p-4 shadow-xl shadow-black/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Admin Panel</p>
            <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">Landing Page CMS</h1>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              Hero ভিডিও এবং FAQ (ভিডিওসহ) সরাসরি এখান থেকেই আপডেট করুন।
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/"
              target="_blank"
              className="rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-3.5 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-400/25 sm:text-sm"
            >
              লাইভ পেজ দেখুন ↗
            </Link>
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-white/20 sm:text-sm"
            >
              ← Dashboard
            </Link>
          </div>
        </header>

        {/* Section 1: Hero Video */}
        <section className="rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 sm:p-6">
          <h2 className="text-lg font-bold text-amber-300">🎬 Hero Section ভিডিও</h2>
          <p className="mt-1 text-xs text-slate-400">
            যেকোনো YouTube লিংক (watch, youtu.be, shorts) বা Video ID পেস্ট করে Save করুন।
          </p>

          <form onSubmit={handleSaveHero} className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">YouTube ভিডিও লিংক</label>
                <input
                  type="text"
                  value={heroUrl}
                  onChange={(e) => setHeroUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full rounded-xl border border-white/20 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">ভিডিওর উপরের টাইটেল</label>
                <input
                  type="text"
                  value={heroTitle}
                  onChange={(e) => setHeroTitle(e.target.value)}
                  placeholder="বিস্তারিত জানতে ভিডিওটি দেখুন"
                  className="w-full rounded-xl border border-white/20 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingHero}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-105 disabled:opacity-50 cursor-pointer sm:w-auto"
              >
                {savingHero ? "সেভ হচ্ছে..." : "Hero ভিডিও সেভ করুন"}
              </button>

              {heroMsg ? <p className="text-xs font-semibold text-slate-200">{heroMsg}</p> : null}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-400">লাইভ প্রিভিউ:</p>
              {previewHeroId ? (
                <LandingVideo videoId={previewHeroId} title={heroTitle} compact />
              ) : (
                <div className="flex aspect-video items-center justify-center rounded-2xl border border-dashed border-rose-400/40 bg-slate-950/60 p-4 text-center text-xs text-rose-300">
                  সঠিক YouTube লিংক দিলে এখানে প্রিভিউ দেখাবে
                </div>
              )}
            </div>
          </form>
        </section>

        {/* Section 2: Add / Edit FAQ */}
        <section className="rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-cyan-200">
              {editingId ? "✏️ FAQ এডিট করুন" : "➕ নতুন FAQ যোগ করুন"}
            </h2>
            {editingId ? (
              <button
                type="button"
                onClick={() => resetFaqForm()}
                className="rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel Edit
              </button>
            ) : null}
          </div>

          <form onSubmit={handleSaveFaq} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">প্রশ্ন (Question)</label>
              <input
                type="text"
                value={faqForm.question}
                onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
                placeholder="যেমন: পেমেন্ট করার পদ্ধতি কী?"
                className="w-full rounded-xl border border-white/20 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">উত্তর (Answer)</label>
              <textarea
                rows={3}
                value={faqForm.answer}
                onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
                placeholder="বিস্তারিত উত্তর লিখুন..."
                className="w-full rounded-xl border border-white/20 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  ভিডিও লিংক (অপশনাল — YouTube URL)
                </label>
                <input
                  type="text"
                  value={faqForm.video_url}
                  onChange={(e) => setFaqForm({ ...faqForm, video_url: e.target.value })}
                  placeholder="https://youtu.be/... (না থাকলে খালি রাখুন)"
                  className="w-full rounded-xl border border-white/20 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  ভিডিওর টাইটেল (অপশনাল)
                </label>
                <input
                  type="text"
                  value={faqForm.video_title}
                  onChange={(e) => setFaqForm({ ...faqForm, video_title: e.target.value })}
                  placeholder="যেমন: পেমেন্ট করার ভিডিও গাইড"
                  className="w-full rounded-xl border border-white/20 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
                />
              </div>
            </div>

            {previewFaqId ? (
              <div className="max-w-md pt-1">
                <p className="mb-1.5 text-xs font-semibold text-amber-300">FAQ ভিডিও প্রিভিউ:</p>
                <LandingVideo
                  videoId={previewFaqId}
                  title={faqForm.video_title || "ভিডিও গাইড দেখুন"}
                  compact
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-300">ক্রম (Order):</label>
                <input
                  type="number"
                  value={faqForm.sort_order}
                  onChange={(e) => setFaqForm({ ...faqForm, sort_order: Number(e.target.value) || 0 })}
                  className="w-20 rounded-lg border border-white/20 bg-slate-950/80 px-2.5 py-1.5 text-sm text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={faqForm.visible}
                  onChange={(e) => setFaqForm({ ...faqForm, visible: e.target.checked })}
                  className="h-4 w-4 accent-emerald-400"
                />
                ল্যান্ডিং পেজে দেখাবে (Visible)
              </label>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingFaq}
                className="w-full rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-105 disabled:opacity-50 cursor-pointer sm:w-auto"
              >
                {savingFaq ? "সেভ হচ্ছে..." : editingId ? "FAQ আপডেট করুন" : "নতুন FAQ সেভ করুন"}
              </button>
            </div>

            {faqMsg ? <p className="text-xs font-semibold text-slate-200">{faqMsg}</p> : null}
          </form>
        </section>

        {/* Section 3: Existing FAQs (Mobile-first cards) */}
        <section className="rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 sm:p-6">
          <h2 className="text-lg font-bold text-slate-100">📋 সব FAQ ({faqs.length}টি)</h2>
          <div className="mt-4 space-y-3">
            {faqs.length === 0 ? (
              <p className="text-sm text-slate-400">এখনো কোনো FAQ নেই।</p>
            ) : (
              faqs.map((item) => {
                const hasVideo = Boolean(extractYouTubeVideoId(item.video_url));
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 ${
                      item.visible
                        ? "border-white/15 bg-slate-950/60"
                        : "border-white/10 bg-slate-950/30 opacity-65"
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                            #{item.sort_order}
                          </span>
                          {hasVideo ? (
                            <span className="rounded-full border border-amber-300/45 bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                              ▶ ভিডিও যুক্ত
                            </span>
                          ) : null}
                          {!item.visible ? (
                            <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-200">
                              লুকানো
                            </span>
                          ) : null}
                        </div>
                        <h3 className="mt-1.5 text-sm font-bold text-white sm:text-base">{item.question}</h3>
                        <p className="mt-1 text-xs leading-6 text-slate-300 sm:text-sm">{item.answer}</p>
                      </div>

                      <div className="flex flex-wrap gap-2 self-start">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="rounded-lg border border-cyan-300/35 bg-cyan-400/15 px-3 py-1.5 text-xs font-bold text-cyan-100 hover:bg-cyan-400/25 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleVisible(item)}
                          className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/20 cursor-pointer"
                        >
                          {item.visible ? "Hide" : "Show"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFaq(item.id)}
                          className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <AdminCountdownManager />

        <AdminTestimonialsManager />
      </div>
    </div>
  );
}
