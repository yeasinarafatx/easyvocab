"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  enableWebPushNotifications,
  getCurrentPushSubscription,
  sendSelfTestPush,
} from "@/lib/pushClient";
import { supabase } from "@/lib/supabase";

type NotificationStats = {
  totalDevices: number;
  uniqueUsers: number;
  freeUsers: number;
  premiumUsers: number;
  sentToday: number;
};

type LogItem = {
  id: string;
  kind: string;
  audience: string;
  title: string;
  body: string;
  url: string;
  sent_date: string;
  delivered_count: number;
  failed_count: number;
  created_at: string;
};

type DailySummary = {
  dryRun: boolean;
  dateDhaka: string;
  subscribedUsers: number;
  skippedStudiedToday: number;
  skippedAlreadyNotified: number;
  eligibleUsers: number;
  deliveredDevices: number;
  failedDevices: number;
  breakdown: {
    streak_rescue: number;
    mistake_review: number;
    comeback: number;
    daily_nudge: number;
  };
};

const QUICK_TEMPLATES = [
  {
    label: "⚡ অফার (Free ইউজার)",
    audience: "free" as const,
    title: "⚡ প্রিমিয়ামে স্পেশাল অফার চলছে!",
    message: "bKash/Nagad পেমেন্টেই ১ সেকেন্ডে সব ১০০+ লেভেল ও ২০০০+ শব্দ আনলক করুন।",
    url: "/payment",
  },
  {
    label: "🔥 ডেইলি প্র্যাকটিস",
    audience: "all" as const,
    title: "🔥 আজকের ২০টি ইংরেজি শব্দ শিখেছেন?",
    message: "মাত্র ৫ মিনিট সময় দিন — আজকের লেভেল শেষ করে আপনার স্ট্রিক ধরে রাখুন!",
    url: "/dashboard",
  },
  {
    label: "🎯 রিভিশন রিমাইন্ডার",
    audience: "all" as const,
    title: "🎯 ভুল হওয়া শব্দগুলো রিভিশন করুন",
    message: "স্মার্ট রিভিউ লিস্ট থেকে কঠিন শব্দগুলো ২ মিনিটে ঝালাই করে নিন।",
    url: "/review",
  },
];

export default function AdminNotificationsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [stats, setStats] = useState<NotificationStats>({
    totalDevices: 0,
    uniqueUsers: 0,
    freeUsers: 0,
    premiumUsers: 0,
    sentToday: 0,
  });
  const [logs, setLogs] = useState<LogItem[]>([]);

  // Broadcast form
  const [audience, setAudience] = useState<"all" | "free" | "premium">("all");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [targetUrl, setTargetUrl] = useState("/dashboard");
  const [sending, setSending] = useState(false);

  // Admin device & daily cron controls
  const [adminSubscribed, setAdminSubscribed] = useState(false);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [cronBusy, setCronBusy] = useState(false);
  const [dailySummary, setDailySummary] = useState<DailySummary | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      router.replace("/login");
      return;
    }

    const res = await fetch("/api/admin/notifications", {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 403 || res.status === 401) {
      setIsAdmin(false);
      setAccessDenied(true);
      setLoading(false);
      return;
    }

    const payload = (await res.json()) as {
      ok?: boolean;
      configured?: boolean;
      stats?: NotificationStats;
      recentLogs?: LogItem[];
      error?: string;
    };

    if (!res.ok || !payload.ok) {
      setAccessDenied(false);
      setError(payload.error || "নোটিফিকেশন ডেটা লোড করা যায়নি।");
      setLoading(false);
      return;
    }

    setAccessDenied(false);
    setIsAdmin(true);
    setConfigured(Boolean(payload.configured));
    if (payload.stats) setStats(payload.stats);
    setLogs(payload.recentLogs ?? []);

    const sub = await getCurrentPushSubscription();
    setAdminSubscribed(Boolean(sub));
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleEnableAdminDevice = async () => {
    setDeviceBusy(true);
    setNotice(null);
    setError(null);
    const res = await enableWebPushNotifications();
    setDeviceBusy(false);

    if (!res.ok) {
      setError(res.reason || "এই ডিভাইসে রিমাইন্ডার চালু করা যায়নি।");
      return;
    }
    setAdminSubscribed(true);
    setNotice("✅ এই ডিভাইসটি নোটিফিকেশনের জন্য সাবস্ক্রাইব হয়েছে! এবার টেস্ট পাঠিয়ে দেখতে পারেন।");
    void loadData();
  };

  const handleSelfTest = async () => {
    setDeviceBusy(true);
    setNotice(null);
    setError(null);
    const res = await sendSelfTestPush();
    setDeviceBusy(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice(res.message);
    void loadData();
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);

    if (!title.trim() || !message.trim()) {
      setError("টাইটেল এবং মেসেজ দুটোই লিখুন।");
      return;
    }

    const audienceLabel =
      audience === "free"
        ? `শুধু Free ইউজার (${stats.freeUsers} জন)`
        : audience === "premium"
          ? `শুধু Premium ইউজার (${stats.premiumUsers} জন)`
          : `সব সাবস্ক্রাইবড ইউজার (${stats.uniqueUsers} জন)`;

    if (!window.confirm(`${audienceLabel}-কে এই নোটিফিকেশনটি পাঠাতে চান?`)) {
      return;
    }

    setSending(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        router.replace("/login");
        return;
      }

      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "broadcast",
          audience,
          title: title.trim(),
          message: message.trim(),
          url: targetUrl,
        }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        delivered?: number;
        failed?: number;
        targetedUsers?: number;
        error?: string;
      };

      if (!res.ok || !payload.ok) {
        setError(payload.error || "ব্রডকাস্ট পাঠানো যায়নি।");
        return;
      }

      setNotice(
        `🚀 ব্রডকাস্ট সম্পন্ন! ${payload.targetedUsers ?? 0} জন ইউজারের মধ্যে ${payload.delivered ?? 0}টি ডিভাইসে পৌঁছেছে${
          payload.failed ? ` (${payload.failed} ব্যর্থ)` : ""
        }।`
      );
      setTitle("");
      setMessage("");
      void loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "ব্রডকাস্ট এরর");
    } finally {
      setSending(false);
    }
  };

  const handleDailyReminders = async (dryRun: boolean) => {
    if (
      !dryRun &&
      !window.confirm(
        "যারা আজকে প্র্যাকটিস করেনি, তাদের সবাইকে স্মার্ট ডেইলি রিমাইন্ডার পাঠাতে চান?"
      )
    ) {
      return;
    }

    setCronBusy(true);
    setNotice(null);
    setError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        router.replace("/login");
        return;
      }

      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "run_daily_reminders",
          dryRun,
        }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        summary?: DailySummary;
        error?: string;
      };

      if (!res.ok || !payload.ok || !payload.summary) {
        setError(payload.error || "ডেইলি রিমাইন্ডার রান করা যায়নি।");
        return;
      }

      setDailySummary(payload.summary);
      setNotice(
        dryRun
          ? `🔎 প্রিভিউ: আজকে ${payload.summary.eligibleUsers} জন ইউজার অটো-রিমাইন্ডার পাওয়ার যোগ্য (ইতোমধ্যে পড়েছে: ${payload.summary.skippedStudiedToday} জন)।`
          : `✅ ডেইলি রিমাইন্ডার পাঠানো হয়েছে! ${payload.summary.deliveredDevices}টি ডিভাইসে ডেলিভারি হয়েছে।`
      );
      if (!dryRun) void loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "ডেইলি রিমাইন্ডার এরর");
    } finally {
      setCronBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">নোটিফিকেশন সেন্টার লোড হচ্ছে...</p>
      </div>
    );
  }

  if (accessDenied) {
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

  if (!isAdmin && error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f1a] px-4 text-center text-slate-100">
        <h1 className="text-lg font-extrabold text-amber-200">নোটিফিকেশন সেন্টার লোড করা যায়নি</h1>
        <p className="mt-2 max-w-md rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-100">
          {error}
        </p>
        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadData();
            }}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-2 text-sm font-extrabold text-[#0f0f1a]"
          >
            আবার চেষ্টা করুন
          </button>
          <Link
            href="/dashboard"
            className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold"
          >
            ← ড্যাশবোর্ড
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-400/12 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
        <section className="rounded-3xl border border-cyan-300/25 bg-gradient-to-b from-cyan-400/10 via-[#0a1322]/96 to-[#050811]/98 p-4 shadow-2xl shadow-black/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:p-7">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold text-white sm:text-2xl">
                🔔 Push Notification Center
              </h1>
              <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                ১০০% ফ্রি Web Push — ডেইলি স্ট্রিক রিমাইন্ডার ও ১-ক্লিক Admin Broadcast কন্ট্রোল করুন।
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadData()}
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

          {!configured ? (
            <div className="mt-4 rounded-xl border border-amber-300/45 bg-amber-400/15 px-4 py-3 text-xs font-bold text-amber-100">
              ⚠️ সার্ভারে <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> ও <code>VAPID_PRIVATE_KEY</code> সেট করা নেই।
            </div>
          ) : null}

          {/* Live Stats */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-cyan-300/25 bg-cyan-400/[0.08] p-3.5">
              <p className="text-[11px] font-bold text-cyan-200">সাবস্ক্রাইবড ইউজার</p>
              <p className="mt-1 text-2xl font-extrabold text-white">{stats.uniqueUsers}</p>
            </div>
            <div className="rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.08] p-3.5">
              <p className="text-[11px] font-bold text-emerald-200">অ্যাক্টিভ ডিভাইস</p>
              <p className="mt-1 text-2xl font-extrabold text-white">{stats.totalDevices}</p>
            </div>
            <div className="rounded-2xl border border-amber-300/25 bg-amber-400/[0.08] p-3.5">
              <p className="text-[11px] font-bold text-amber-200">Free / Premium</p>
              <p className="mt-1 text-2xl font-extrabold text-white">
                {stats.freeUsers} / {stats.premiumUsers}
              </p>
            </div>
            <div className="rounded-2xl border border-violet-300/25 bg-violet-400/[0.08] p-3.5">
              <p className="text-[11px] font-bold text-violet-200">আজকে ডেলিভারি</p>
              <p className="mt-1 text-2xl font-extrabold text-white">{stats.sentToday}</p>
            </div>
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

          {/* Admin Self-Test & Duolingo Daily Engine */}
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/12 bg-slate-950/55 p-4">
              <h2 className="text-sm font-extrabold text-white">📱 আপনার নিজের ডিভাইস টেস্ট</h2>
              <p className="mt-1 text-xs text-slate-300">
                প্রথমে নিজের এই ব্রাউজার/ফোনে Allow দিয়ে ইনস্ট্যান্ট টেস্ট নোটিফিকেশন দেখে নিন।
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!adminSubscribed ? (
                  <button
                    type="button"
                    disabled={deviceBusy}
                    onClick={() => void handleEnableAdminDevice()}
                    className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-3.5 py-2 text-xs font-extrabold text-[#0f0f1a] transition hover:brightness-105 disabled:opacity-60"
                  >
                    {deviceBusy ? "চালু হচ্ছে..." : "🔔 এই ডিভাইসে চালু করুন"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={deviceBusy}
                    onClick={() => void handleSelfTest()}
                    className="cursor-pointer rounded-xl border border-emerald-300/50 bg-emerald-400/20 px-3.5 py-2 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-400/30 disabled:opacity-60"
                  >
                    {deviceBusy ? "পাঠানো হচ্ছে..." : "🔔 টেস্ট নোটিফিকেশন পাঠান"}
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-slate-950/55 p-4">
              <h2 className="text-sm font-extrabold text-white">🔥 স্মার্ট ডেইলি রিমাইন্ডার</h2>
              <p className="mt-1 text-xs text-slate-300">
                যারা আজকে পড়েনি, তাদের স্ট্রিক / ভুল শব্দ / কামব্যাক অনুযায়ী পার্সোনালাইজড মেসেজ পাঠায় (দিনে সর্বোচ্চ ১ বার)।
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={cronBusy}
                  onClick={() => void handleDailyReminders(true)}
                  className="cursor-pointer rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-3.5 py-2 text-xs font-extrabold text-cyan-100 transition hover:bg-cyan-400/25 disabled:opacity-60"
                >
                  {cronBusy ? "চেক হচ্ছে..." : "🔎 প্রিভিউ দেখুন"}
                </button>
                <button
                  type="button"
                  disabled={cronBusy}
                  onClick={() => void handleDailyReminders(false)}
                  className="cursor-pointer rounded-xl border border-amber-300/45 bg-amber-400/20 px-3.5 py-2 text-xs font-extrabold text-amber-100 transition hover:bg-amber-400/30 disabled:opacity-60"
                >
                  {cronBusy ? "পাঠানো হচ্ছে..." : "🚀 এখনই রান করুন"}
                </button>
              </div>
              {dailySummary ? (
                <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-[11px] text-slate-200">
                  যোগ্যের সংখ্যা: <strong>{dailySummary.eligibleUsers}</strong> • 🔥 Streak:{" "}
                  {dailySummary.breakdown.streak_rescue} • 🎯 Review:{" "}
                  {dailySummary.breakdown.mistake_review} • 👋 Comeback:{" "}
                  {dailySummary.breakdown.comeback} • ✨ Nudge:{" "}
                  {dailySummary.breakdown.daily_nudge}
                </div>
              ) : null}
            </div>
          </div>

          {/* Broadcast Composer */}
          <form
            onSubmit={handleSendBroadcast}
            className="mt-5 rounded-2xl border border-cyan-300/25 bg-slate-950/60 p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-white">📢 কাস্টম ব্রডকাস্ট পাঠান</h2>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      setAudience(tpl.audience);
                      setTitle(tpl.title);
                      setMessage(tpl.message);
                      setTargetUrl(tpl.url);
                    }}
                    className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:border-cyan-300/50 hover:bg-cyan-400/15"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Audience Selector */}
            <div className="mt-4 flex flex-wrap gap-2">
              {(
                [
                  { id: "all", label: `সব ইউজার (${stats.uniqueUsers})` },
                  { id: "free", label: `শুধু Free (${stats.freeUsers})` },
                  { id: "premium", label: `শুধু Premium (${stats.premiumUsers})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAudience(opt.id)}
                  className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                    audience === opt.id
                      ? "border border-cyan-300/60 bg-cyan-400/20 text-cyan-100"
                      : "border border-white/15 bg-white/5 text-slate-300 hover:bg-white/12"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-slate-300">নোটিফিকেশন টাইটেল</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  placeholder="যেমন: ⚡ আজকের স্পেশাল ডিসকাউন্ট!"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300">ক্লিক করলে কোন পেজ খুলবে</label>
                <select
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-cyan-300/60 focus:outline-none"
                >
                  <option value="/dashboard">/dashboard (ড্যাশবোর্ড)</option>
                  <option value="/payment">/payment (প্রিমিয়াম আপগ্রেড)</option>
                  <option value="/review">/review (ভুল শব্দ রিভিশন)</option>
                  <option value="/saved">/saved (পছন্দের শব্দ)</option>
                  <option value="/resources/free">/resources/free (ফ্রি রিসোর্স)</option>
                  <option value="/resources/paid">/resources/paid (প্রিমিয়াম রিসোর্স)</option>
                </select>
              </div>
            </div>

            <div className="mt-3">
              <label className="text-xs font-bold text-slate-300">মেসেজ বডি</label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={300}
                placeholder="সংক্ষিপ্ত ও আকর্ষণীয় বাংলা মেসেজ লিখুন..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:outline-none"
              />
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={sending || !configured}
                className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-xs font-extrabold text-[#0f0f1a] shadow-lg transition hover:brightness-105 active:scale-95 disabled:opacity-50 sm:text-sm"
              >
                {sending ? "পাঠানো হচ্ছে..." : "📢 এখনই ব্রডকাস্ট পাঠান"}
              </button>
            </div>
          </form>

          {/* Recent Logs */}
          <div className="mt-6">
            <h2 className="text-sm font-extrabold text-white">📜 সাম্প্রতিক নোটিফিকেশন লগ</h2>
            {logs.length === 0 ? (
              <p className="mt-2 rounded-2xl border border-white/10 bg-slate-950/40 px-4 py-6 text-center text-xs text-slate-400">
                এখনও কোনো নোটিফিকেশন পাঠানো হয়নি।
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase text-cyan-200">
                          {log.kind}
                        </span>
                        <span className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                          {log.audience}
                        </span>
                        <p className="truncate text-xs font-extrabold text-white sm:text-sm">
                          {log.title}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-300">{log.body}</p>
                    </div>
                    <div className="shrink-0 text-right text-[11px] font-bold">
                      <p className="text-emerald-300">✓ {log.delivered_count} delivered</p>
                      <p className="text-slate-400">{log.sent_date}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
