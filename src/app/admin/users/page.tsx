"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type AdminUserItem = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  isPremium: boolean;
  premiumUnlockedAt: string | null;
  createdAt: string;
};

type FilterTab = "all" | "premium" | "free";

type PersonalNoteItem = {
  email: string;
  title: string;
  message: string;
  bannerText: string;
  bannerVisible?: boolean;
  popupEnabled?: boolean;
  popupMode?: "once" | "every_visit";
  updatedAt: string;
};

export default function AdminUsersPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [localFallback, setLocalFallback] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Permanent Personal User Note state
  const [personalNotes, setPersonalNotes] = useState<PersonalNoteItem[]>([]);
  const [noteEmail, setNoteEmail] = useState("");
  const [noteTitle, setNoteTitle] = useState("তোমার জন্য একটি স্পেশাল নোট 💛");
  const [noteBanner, setNoteBanner] = useState("");
  const [noteMessage, setNoteMessage] = useState("");
  const [noteBannerVisible, setNoteBannerVisible] = useState(true);
  const [notePopupEnabled, setNotePopupEnabled] = useState(true);
  const [notePopupMode, setNotePopupMode] = useState<"once" | "every_visit">("once");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  const loadPersonalNotes = useCallback(async (token: string) => {
    try {
      const res = await fetch("/api/admin/user-notes", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const payload = (await res.json()) as { ok?: boolean; notes?: PersonalNoteItem[] };
      if (payload.ok && Array.isArray(payload.notes)) {
        setPersonalNotes(payload.notes);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setError(null);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      router.replace("/login");
      return;
    }

    const res = await fetch("/api/admin/users", {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 403) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    const payload = (await res.json()) as {
      ok?: boolean;
      users?: AdminUserItem[];
      localFallback?: boolean;
      adminEmail?: string;
      error?: string;
    };

    if (!res.ok || !payload.ok) {
      setIsAdmin(true);
      setError(payload.error || "ইউজার লিস্ট লোড করা যায়নি।");
      void loadPersonalNotes(token);
      setLoading(false);
      return;
    }

    setIsAdmin(true);
    setUsers(payload.users ?? []);
    setLocalFallback(Boolean(payload.localFallback));
    if (payload.adminEmail) setAdminEmail(payload.adminEmail);
    void loadPersonalNotes(token);
    setLoading(false);
  }, [router, loadPersonalNotes]);

  const handleSavePersonalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const cleanEmail = noteEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("সঠিক ইমেইল দিন।");
      return;
    }
    if (!noteBanner.trim() && !noteMessage.trim()) {
      setError("অন্তত পার্মানেন্ট টেক্সট অথবা পপআপ মেসেজ লিখুন।");
      return;
    }
    setSavingNote(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        router.replace("/login");
        return;
      }
      const res = await fetch("/api/admin/user-notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: cleanEmail,
          bannerText: noteBanner.trim(),
          bannerVisible: noteBannerVisible,
          title: noteTitle.trim() || "তোমার জন্য একটি স্পেশাল নোট 💛",
          message: noteMessage.trim(),
          popupEnabled: notePopupEnabled,
          popupMode: notePopupMode,
          issueNewPopup: Boolean(noteMessage.trim()),
        }),
      });
      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setError(payload.error || "নোট সেভ করা যায়নি।");
        return;
      }
      setNotice(
        `💌 ${cleanEmail}-এর নোট সেভ হয়েছে! (ড্যাশবোর্ড টেক্সট: পার্মানেন্ট · পপআপ: ${
          notePopupEnabled ? (notePopupMode === "once" ? "একবার" : "প্রতিবার") : "অফ"
        })`
      );
      await loadPersonalNotes(token);
    } finally {
      setSavingNote(false);
    }
  };

  const handleQuickToggleBanner = async (pn: PersonalNoteItem) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return;
    const nextVisible = pn.bannerVisible === false ? true : false;
    const res = await fetch("/api/admin/user-notes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        email: pn.email,
        title: pn.title,
        bannerText: pn.bannerText,
        message: pn.message,
        bannerVisible: nextVisible,
        popupEnabled: pn.popupEnabled !== false,
        popupMode: pn.popupMode ?? "every_visit",
      }),
    });
    if (res.ok) {
      setNotice(`${pn.email}-এর ড্যাশবোর্ড টেক্সট ${nextVisible ? "দেখানো (ON)" : "হাইড (OFF)"} করা হয়েছে।`);
      await loadPersonalNotes(token);
    }
  };

  const handleQuickTogglePopup = async (pn: PersonalNoteItem) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return;
    const nextEnabled = pn.popupEnabled === false ? true : false;
    const res = await fetch("/api/admin/user-notes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        email: pn.email,
        title: pn.title,
        bannerText: pn.bannerText,
        message: pn.message,
        bannerVisible: pn.bannerVisible !== false,
        popupEnabled: nextEnabled,
        popupMode: pn.popupMode ?? "every_visit",
      }),
    });
    if (res.ok) {
      setNotice(`${pn.email}-এর পপআপ ${nextEnabled ? "চালু (ON)" : "বন্ধ (OFF)"} করা হয়েছে।`);
      await loadPersonalNotes(token);
    }
  };

  const handleDeletePersonalNote = async (email: string) => {
    if (!window.confirm(`${email}-এর স্পেশাল নোট মুছে ফেলতে চান?`)) return;
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return;
    const res = await fetch(`/api/admin/user-notes?email=${encodeURIComponent(email)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setNotice(`🗑️ ${email}-এর স্পেশাল নোট মুছে ফেলা হয়েছে।`);
      await loadPersonalNotes(token);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const counts = useMemo(() => {
    let premium = 0;
    let free = 0;
    for (const u of users) {
      if (u.isPremium) premium++;
      else free++;
    }
    return { all: users.length, premium, free };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filterTab === "premium" && !u.isPremium) return false;
      if (filterTab === "free" && u.isPremium) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, filterTab]);

  const handleToggleAccess = async (target: AdminUserItem) => {
    const nextPremium = !target.isPremium;
    const confirmMsg = nextPremium
      ? `"${target.name}" (${target.email})-কে Premium অ্যাক্সেস দিতে চান?`
      : `"${target.name}" (${target.email})-এর Premium অ্যাক্সেস বন্ধ (Revoke) করতে চান?`;

    if (!window.confirm(confirmMsg)) return;

    setBusyUserId(target.id);
    setNotice(null);
    setError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        router.replace("/login");
        return;
      }

      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: target.id,
          isPremium: nextPremium,
          reason: nextPremium ? "Granted by Admin" : "Revoked by Admin",
        }),
      });

      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setError(payload.error || "আপডেট করা যায়নি।");
        return;
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id
            ? {
                ...u,
                isPremium: nextPremium,
                premiumUnlockedAt: nextPremium ? new Date().toISOString() : null,
              }
            : u
        )
      );
      setNotice(
        nextPremium
          ? `✅ "${target.name}"-কে প্রিমিয়াম অ্যাক্সেস দেওয়া হয়েছে।`
          : `🚫 "${target.name}"-এর প্রিমিয়াম অ্যাক্সেস বন্ধ করা হয়েছে।`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "আপডেট এরর");
    } finally {
      setBusyUserId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">ইউজার লিস্ট লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f1a] px-4 text-center text-slate-100">
        <h1 className="text-xl font-extrabold text-rose-300">Admin Access Required</h1>
        <Link
          href="/dashboard"
          className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold"
        >
          ← ড্যাশবোর্ডে ফিরুন
        </Link>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-rose-400/12 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
        <section className="rounded-2xl border border-cyan-300/25 bg-gradient-to-b from-cyan-400/10 via-[#0a1322]/96 to-[#050811]/98 p-4 shadow-2xl shadow-black/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:rounded-3xl sm:p-7">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-300">Admin Panel</p>
              <h1 className="mt-1 text-xl font-black text-white sm:text-2xl">
                👥 Users, Access &amp; Personal Notes
              </h1>
              <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                ইউজারের Premium অ্যাক্সেস ম্যানেজ করুন অথবা যেকোনো নির্দিষ্ট ইমেইলে সারাজীবনের স্পেশাল নোট পাঠান।
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadUsers()}
                className="cursor-pointer rounded-xl border border-cyan-300/35 bg-cyan-400/15 px-3.5 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/25"
              >
                🔄 Refresh
              </button>
              <Link
                href="/dashboard"
                className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20"
              >
                ← ড্যাশবোর্ড
              </Link>
            </div>
          </div>

          {/* Permanent Personal User Note Box */}
          <form
            onSubmit={handleSavePersonalNote}
            className="mt-5 rounded-2xl border border-amber-300/30 bg-gradient-to-b from-amber-400/12 via-[#17121e]/95 to-[#060912]/98 p-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-amber-200 sm:text-base">
                  💌 স্পেশাল পার্সোনাল নোট (Lifetime Popup + Dashboard Banner)
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-300 sm:text-xs">
                  নির্দিষ্ট ইমেইলের ইউজার অ্যাপে ঢুকলেই পপআপ দেখবে এবং তার ড্যাশবোর্ডের প্রিমিয়াম ব্যাজের নিচে নোটটি সারাজীবন থেকে যাবে।
                </p>
              </div>
            </div>

            <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-300">ইউজারের ইমেইল</label>
                <input
                  type="email"
                  value={noteEmail}
                  onChange={(e) => setNoteEmail(e.target.value)}
                  placeholder="user@gmail.com (অথবা নিচের লিস্ট থেকে 💌 চাপুন)"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300">পপআপ টাইটেল</label>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="তোমার জন্য একটি স্পেশাল নোট 💛"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            {/* 1. Lifetime Permanent Text Section */}
            <div className="mt-3.5 rounded-xl border border-emerald-300/20 bg-emerald-400/[0.04] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-emerald-200">
                  ১. পার্মানেন্ট টেক্সট (ড্যাশবোর্ড ও প্রোফাইলের নিচে থাকবে)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-200">
                  <input
                    type="checkbox"
                    checked={noteBannerVisible}
                    onChange={(e) => setNoteBannerVisible(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-400"
                  />
                  <span>দেখান (Visible)</span>
                </label>
              </div>
              <input
                type="text"
                value={noteBanner}
                onChange={(e) => setNoteBanner(e.target.value)}
                placeholder="যেমন: তোমার জন্য সবসময় শুভকামনা 💛 (বা ছোট্ট কোনো সাজেশন)"
                className="mt-2 w-full rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-300/60 focus:outline-none sm:text-sm"
              />
            </div>

            {/* 2. Independent Popup Section */}
            <div className="mt-3 rounded-xl border border-amber-300/20 bg-amber-400/[0.04] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-amber-200">
                  ২. আলাদা পপআপ মেসেজ (নতুন মেসেজ দিলে ইউজার নতুন পপআপ দেখবে)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-200">
                  <input
                    type="checkbox"
                    checked={notePopupEnabled}
                    onChange={(e) => setNotePopupEnabled(e.target.checked)}
                    className="h-3.5 w-3.5 accent-amber-400"
                  />
                  <span>পপআপ চালু</span>
                </label>
              </div>

              <textarea
                rows={3}
                value={noteMessage}
                onChange={(e) => setNoteMessage(e.target.value)}
                placeholder="নতুন কোনো পপআপ মেসেজ লিখুন (একবার দেখার পর চলে যাবে — চাইলে প্রতিবারও সেট করতে পারবেন)..."
                className="mt-2 w-full rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none sm:text-sm"
              />

              {notePopupEnabled ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-400">কতবার দেখাবে:</span>
                  <button
                    type="button"
                    onClick={() => setNotePopupMode("once")}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      notePopupMode === "once"
                        ? "border-cyan-300/60 bg-cyan-400/20 text-cyan-100"
                        : "border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    শুধু একবার (সিন করলে চলে যাবে)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotePopupMode("every_visit")}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      notePopupMode === "every_visit"
                        ? "border-amber-300/60 bg-amber-400/20 text-amber-100"
                        : "border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    প্রতিবার অ্যাপ খুললে
                  </button>
                </div>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingNote}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-4 py-2 text-xs font-black text-[#0f0f1a] shadow-md shadow-amber-500/20 transition hover:brightness-110 disabled:opacity-50 sm:text-sm"
                >
                  {savingNote ? "সেভ হচ্ছে..." : "💌 পার্মানেন্ট নোট সেভ করুন"}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="cursor-pointer rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-3.5 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/25"
                >
                  👁️ পপআপ প্রিভিউ
                </button>
                {adminEmail ? (
                  <button
                    type="button"
                    onClick={() => setNoteEmail(adminEmail)}
                    className="cursor-pointer rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-3.5 py-2 text-xs font-bold text-emerald-100 transition hover:bg-emerald-400/25"
                  >
                    🧪 নিজের ইমেইলে ট্রাই
                  </button>
                ) : null}
              </div>
              {personalNotes.length > 0 ? (
                <span className="text-[11px] font-bold text-amber-200/90">
                  অ্যাক্টিভ নোট: {personalNotes.length}টি
                </span>
              ) : null}
            </div>

            {personalNotes.length > 0 ? (
              <div className="mt-3.5 space-y-2 border-t border-white/10 pt-3">
                {personalNotes.map((pn) => {
                  const popOn = pn.popupEnabled !== false;
                  const bannerOn = pn.bannerVisible !== false;
                  return (
                    <div
                      key={pn.email}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/20 bg-black/30 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-extrabold text-amber-200">{pn.email}</p>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${
                              bannerOn
                                ? "border-cyan-300/40 bg-cyan-400/15 text-cyan-200"
                                : "border-slate-500/40 bg-slate-700/30 text-slate-300"
                            }`}
                          >
                            {bannerOn ? "Text: ON" : "Text: Hidden"}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${
                              popOn
                                ? "border-emerald-300/40 bg-emerald-400/15 text-emerald-200"
                                : "border-slate-500/40 bg-slate-700/30 text-slate-300"
                            }`}
                          >
                            {popOn ? `Popup: ${pn.popupMode === "once" ? "একবার" : "প্রতিবার"}` : "Popup: OFF"}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-slate-300">{pn.bannerText || pn.message}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleQuickToggleBanner(pn)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                            bannerOn
                              ? "border-slate-400/35 bg-white/10 text-slate-200 hover:bg-white/20"
                              : "border-cyan-300/35 bg-cyan-400/15 text-cyan-200 hover:bg-cyan-400/25"
                          }`}
                        >
                          {bannerOn ? "Hide Text" : "Show Text"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickTogglePopup(pn)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                            popOn
                              ? "border-amber-300/35 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25"
                              : "border-emerald-300/35 bg-emerald-400/15 text-emerald-200 hover:bg-emerald-400/25"
                          }`}
                        >
                          {popOn ? "Popup Off" : "Popup On"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNoteEmail(pn.email);
                            setNoteTitle(pn.title);
                            setNoteBanner(pn.bannerText);
                            setNoteMessage(pn.message);
                            setNoteBannerVisible(pn.bannerVisible !== false);
                            setNotePopupEnabled(pn.popupEnabled !== false);
                            setNotePopupMode(pn.popupMode === "once" ? "once" : "every_visit");
                          }}
                          className="cursor-pointer rounded-lg border border-cyan-300/35 bg-cyan-400/15 px-2.5 py-1 text-[11px] font-bold text-cyan-100 hover:bg-cyan-400/25"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePersonalNote(pn.email)}
                          className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </form>

          {localFallback ? (
            <div className="mt-4 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-3.5 py-2.5 text-xs font-semibold text-cyan-100">
              ℹ️ লোকালহোস্টে `SUPABASE_SERVICE_ROLE_KEY` না থাকায় শুধু আপনার নিজের অ্যাকাউন্ট দেখাচ্ছে। লাইভ সাইট (<strong>vocabspeak.me/admin/users</strong>)-এ সব ইউজারের নাম, ইমেইল ও প্রিমিয়াম/ফ্রি লিস্ট একসাথে দেখা যাবে।
            </div>
          ) : null}

          {/* Search & Filter Tabs */}
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `সব (${counts.all})` },
                  { id: "premium", label: `Premium (${counts.premium})` },
                  { id: "free", label: `Free (${counts.free})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    filterTab === tab.id
                      ? "border border-cyan-300/60 bg-cyan-400/20 text-cyan-100"
                      : "border border-white/15 bg-white/5 text-slate-300 hover:bg-white/12"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="নাম, ইমেইল বা মোবাইল দিয়ে খুঁজুন..."
              className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2 text-sm text-white placeholder:text-slate-400 focus:border-cyan-300/60 focus:outline-none sm:w-72"
            />
          </div>

          {notice ? (
            <div className="mt-4 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-4 py-2.5 text-xs font-bold text-emerald-100 sm:text-sm">
              {notice}
            </div>
          ) : null}

          {error ? (
            <div className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200 sm:text-sm">
              ❌ {error}
            </div>
          ) : null}

          {/* User List */}
          <div className="mt-5 space-y-2.5">
            {filteredUsers.length === 0 ? (
              <p className="rounded-2xl border border-white/10 bg-slate-950/40 px-4 py-8 text-center text-sm text-slate-400">
                কোনো ইউজার পাওয়া যায়নি।
              </p>
            ) : (
              filteredUsers.map((u) => {
                const isBusy = busyUserId === u.id;
                return (
                  <div
                    key={u.id}
                    className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-950/55 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-extrabold text-white sm:text-base">
                          {u.name}
                        </p>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            u.isPremium
                              ? "border-emerald-300/50 bg-emerald-400/20 text-emerald-200"
                              : "border-slate-500/40 bg-slate-700/30 text-slate-300"
                          }`}
                        >
                          {u.isPremium ? "Premium" : "Free"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-300">
                        {u.email}
                        {u.mobile ? ` • 📱 ${u.mobile}` : ""}
                      </p>
                    </div>

                    <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setNoteEmail(u.email);
                          const existing = personalNotes.find(
                            (n) => n.email.toLowerCase() === u.email.toLowerCase()
                          );
                          if (existing) {
                            setNoteTitle(existing.title);
                            setNoteBanner(existing.bannerText);
                            setNoteMessage(existing.message);
                          }
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="cursor-pointer rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-xs font-extrabold text-amber-200 transition hover:bg-amber-400/25 active:scale-95"
                        title="এই ইউজারকে পার্মানেন্ট নোট পাঠান"
                      >
                        💌 নোট
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleAccess(u)}
                        className={`flex-1 cursor-pointer rounded-xl border px-4 py-2 text-xs font-extrabold transition active:scale-95 disabled:opacity-50 sm:flex-none ${
                          u.isPremium
                            ? "border-rose-400/45 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                            : "border-emerald-300/50 bg-emerald-400/20 text-emerald-100 hover:bg-emerald-400/30"
                        }`}
                      >
                        {isBusy
                          ? "আপডেট হচ্ছে..."
                          : u.isPremium
                            ? "🚫 অ্যাক্সেস বন্ধ করুন"
                            : "✅ প্রিমিয়াম দিন"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      {/* Admin Live Popup Preview Modal */}
      {previewOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-sm sm:p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-amber-300/40 bg-gradient-to-b from-[#161224] via-[#0d1322] to-[#060912] text-slate-100 shadow-2xl shadow-black/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-400/15 text-base">
                  💌
                </span>
                <h3 className="truncate text-sm font-black text-amber-200 sm:text-base">
                  {noteTitle.trim() || "তোমার জন্য একটি স্পেশাল নোট 💛"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 text-xs font-bold text-slate-200 hover:bg-white/20"
              >
                ✕
              </button>
            </div>
            <div className="overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
              <div className="rounded-xl border border-amber-300/20 bg-white/[0.04] p-3.5 sm:p-4">
                <p className="whitespace-pre-line break-words text-sm font-semibold leading-relaxed text-slate-100 sm:text-[15px]">
                  {noteMessage.trim() || "এখানে আপনার লেখা স্পেশাল মেসেজটি দেখাবে..."}
                </p>
              </div>
            </div>
            <div className="shrink-0 border-t border-white/10 bg-black/25 px-4 py-3">
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-4 py-2.5 text-sm font-black text-[#0f0f1a] shadow-lg shadow-amber-500/20 transition hover:brightness-110"
              >
                ধন্যবাদ 💛
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
