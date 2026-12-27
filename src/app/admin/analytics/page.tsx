"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { computeStreakFromDates, type TrackedModule } from "@/lib/activityTracker";
import { supabase } from "@/lib/supabase";

type ActivityRow = {
  user_id: string;
  activity_date: string;
  module: TrackedModule;
  actions_count: number;
};

type WeakWordRow = {
  word: string;
  bangla: string;
  mistake_count: number;
  user_id: string;
};

type ModuleStat = {
  key: TrackedModule;
  label: string;
  users: number;
  sharePercent: number;
  actions: number;
  barClass: string;
};

type TopMistake = {
  word: string;
  bangla: string;
  totalMistakes: number;
  usersCount: number;
};

const MODULE_META: Array<{ key: TrackedModule; label: string; barClass: string }> = [
  { key: "learn", label: "Learn (Typing)", barClass: "from-cyan-400 to-sky-400" },
  { key: "speak", label: "Speak (Voice)", barClass: "from-emerald-400 to-teal-400" },
  { key: "flashcard", label: "Flashcard", barClass: "from-violet-400 to-indigo-400" },
  { key: "review", label: "Mistake Review", barClass: "from-amber-400 to-orange-400" },
  { key: "resources", label: "Resources (PDF)", barClass: "from-rose-400 to-pink-400" },
];

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [daysWindow, setDaysWindow] = useState<7 | 30>(30);
  const [notice, setNotice] = useState("");

  const [dau, setDau] = useState(0);
  const [wau, setWau] = useState(0);
  const [returningPercent, setReturningPercent] = useState(0);
  const [activeStreakUsers, setActiveStreakUsers] = useState(0);
  const [avgStreak, setAvgStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [moduleStats, setModuleStats] = useState<ModuleStat[]>([]);
  const [topMistakes, setTopMistakes] = useState<TopMistake[]>([]);

  const loadAnalytics = useCallback(async (windowDays: 7 | 30) => {
    setNotice("");
    const sinceDate = dateDaysAgo(windowDays);
    const todayStr = dateDaysAgo(0);
    const sevenDaysAgo = dateDaysAgo(7);

    const [activityRes, weakRes] = await Promise.all([
      supabase
        .from("user_daily_activity")
        .select("user_id, activity_date, module, actions_count")
        .gte("activity_date", sinceDate)
        .limit(10000),
      supabase
        .from("user_weak_words")
        .select("word, bangla, mistake_count, user_id")
        .limit(5000),
    ]);

    if (activityRes.error) {
      setNotice(
        `⚠️ Activity টেবিল এখনো তৈরি হয়নি (${activityRes.error.message})। আগে Supabase-এ 008_activity_and_streak.sql রান করুন।`
      );
    } else {
      const rows = (activityRes.data ?? []) as ActivityRow[];
      const todayUsers = new Set<string>();
      const weekUsers = new Set<string>();
      const userDates = new Map<string, Set<string>>();
      const moduleUsers = new Map<TrackedModule, Set<string>>();
      const moduleActions = new Map<TrackedModule, number>();

      for (const m of MODULE_META) {
        moduleUsers.set(m.key, new Set());
        moduleActions.set(m.key, 0);
      }

      for (const row of rows) {
        if (row.activity_date === todayStr) todayUsers.add(row.user_id);
        if (row.activity_date >= sevenDaysAgo) weekUsers.add(row.user_id);

        if (!userDates.has(row.user_id)) userDates.set(row.user_id, new Set());
        userDates.get(row.user_id)?.add(row.activity_date);

        moduleUsers.get(row.module)?.add(row.user_id);
        moduleActions.set(row.module, (moduleActions.get(row.module) ?? 0) + (row.actions_count || 1));
      }

      const totalWindowUsers = userDates.size;
      let returningCount = 0;
      const streaks: number[] = [];

      for (const datesSet of userDates.values()) {
        if (datesSet.size >= 2) returningCount += 1;
        const streak = computeStreakFromDates(Array.from(datesSet));
        if (streak > 0) streaks.push(streak);
      }

      setDau(todayUsers.size);
      setWau(weekUsers.size);
      setReturningPercent(
        totalWindowUsers > 0 ? Math.round((returningCount / totalWindowUsers) * 100) : 0
      );
      setActiveStreakUsers(streaks.length);
      setAvgStreak(
        streaks.length > 0
          ? Math.round((streaks.reduce((a, b) => a + b, 0) / streaks.length) * 10) / 10
          : 0
      );
      setMaxStreak(streaks.length > 0 ? Math.max(...streaks) : 0);

      const computedModules: ModuleStat[] = MODULE_META.map((m) => {
        const uCount = moduleUsers.get(m.key)?.size ?? 0;
        const actions = moduleActions.get(m.key) ?? 0;
        const share = totalWindowUsers > 0 ? Math.round((uCount / totalWindowUsers) * 100) : 0;
        return {
          key: m.key,
          label: m.label,
          users: uCount,
          sharePercent: share,
          actions,
          barClass: m.barClass,
        };
      }).sort((a, b) => b.users - a.users || b.actions - a.actions);

      setModuleStats(computedModules);
    }

    if (!weakRes.error && Array.isArray(weakRes.data)) {
      const grouped = new Map<string, { word: string; bangla: string; totalMistakes: number; users: Set<string> }>();
      for (const row of weakRes.data as WeakWordRow[]) {
        const key = row.word.toLowerCase();
        const curr = grouped.get(key) ?? {
          word: row.word,
          bangla: row.bangla,
          totalMistakes: 0,
          users: new Set<string>(),
        };
        curr.totalMistakes += row.mistake_count || 1;
        curr.users.add(row.user_id);
        grouped.set(key, curr);
      }

      const top = Array.from(grouped.values())
        .map((g) => ({
          word: g.word,
          bangla: g.bangla,
          totalMistakes: g.totalMistakes,
          usersCount: g.users.size,
        }))
        .sort((a, b) => b.totalMistakes - a.totalMistakes)
        .slice(0, 10);

      setTopMistakes(top);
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
          await loadAnalytics(daysWindow);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [router, loadAnalytics, daysWindow]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm">Loading Analytics...</p>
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
        {/* Clean Mobile Header */}
        <header className="flex flex-col gap-3 rounded-2xl border border-cyan-300/25 bg-gradient-to-b from-cyan-400/10 via-[#0a1322]/96 to-[#050811]/98 p-4 shadow-xl shadow-black/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Admin Insights</p>
            <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">📊 Retention & Module Analytics</h1>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              কোন মডিউল কত % চলছে, রিটেনশন কেমন এবং কোন শব্দে বেশি ভুল হচ্ছে।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/15 bg-slate-950/80 p-1">
              {([7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDaysWindow(d)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    daysWindow === d ? "bg-cyan-400/25 text-cyan-100" : "text-slate-400"
                  }`}
                >
                  {d} দিন
                </button>
              ))}
            </div>
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-white/20"
            >
              ← Dashboard
            </Link>
          </div>
        </header>

        {notice ? (
          <div className="rounded-xl border border-amber-300/35 bg-amber-400/15 px-4 py-3 text-xs font-semibold text-amber-100">
            {notice}
          </div>
        ) : null}

        {/* Section 1: 4 Simple Core KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">আজকে অ্যাক্টিভ (DAU)</p>
            <p className="mt-2 text-3xl font-extrabold text-cyan-200">{dau}</p>
            <p className="mt-1 text-[11px] text-slate-400">আজকে পড়া ইউজার</p>
          </div>
          <div className="rounded-2xl border border-emerald-200/20 bg-slate-900/75 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">৭ দিনে অ্যাক্টিভ (WAU)</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-200">{wau}</p>
            <p className="mt-1 text-[11px] text-slate-400">সাপ্তাহিক ইউজার</p>
          </div>
          <div className="rounded-2xl border border-violet-200/20 bg-slate-900/75 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">ফিরে আসার হার</p>
            <p className="mt-2 text-3xl font-extrabold text-violet-200">{returningPercent}%</p>
            <p className="mt-1 text-[11px] text-slate-400">২+ দিন ফিরে এসেছে ({daysWindow}d)</p>
          </div>
          <div className="rounded-2xl border border-amber-200/20 bg-slate-900/75 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">🔥 অ্যাক্টিভ স্ট্রিক</p>
            <p className="mt-2 text-3xl font-extrabold text-amber-200">{activeStreakUsers}</p>
            <p className="mt-1 text-[11px] text-slate-400">গড় {avgStreak} দিন • সর্বোচ্চ {maxStreak} দিন</p>
          </div>
        </section>

        {/* Section 2: Module Usage % */}
        <section className="rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 sm:p-6">
          <h2 className="text-base font-bold text-white sm:text-lg">
            🎯 কোন মডিউল কত % ইউজার ব্যবহার করছে ({daysWindow} দিন)
          </h2>
          <div className="mt-4 space-y-3.5">
            {moduleStats.map((m) => (
              <div key={m.key}>
                <div className="mb-1 flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-bold text-slate-100">{m.label}</span>
                  <span className="text-slate-300">
                    <strong className="text-white">{m.sharePercent}%</strong> ({m.users} ইউজার • {m.actions} সেশন)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${m.barClass} transition-all duration-300`}
                    style={{ width: `${Math.max(m.sharePercent, m.users > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: Top 10 Missed Words */}
        <section className="rounded-2xl border border-rose-200/20 bg-slate-900/75 p-4 sm:p-6">
          <h2 className="text-base font-bold text-rose-200 sm:text-lg">
            ⚠️ ইউজাররা সবচেয়ে বেশি ভুল করছে যে শব্দগুলোতে (টপ ১০)
          </h2>
          {topMistakes.length === 0 ? (
            <p className="mt-3 text-xs text-slate-400">এখনো কোনো মিস্টেক ডেটা জমা হয়নি।</p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {topMistakes.map((item, idx) => (
                <div
                  key={item.word}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">
                      {idx + 1}. {item.word}{" "}
                      <span className="font-normal text-emerald-300">— {item.bangla}</span>
                    </p>
                    <p className="text-[11px] text-slate-400">{item.usersCount} জন ইউজার ভুল করেছে</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-rose-400/35 bg-rose-500/20 px-2.5 py-0.5 text-xs font-bold text-rose-200">
                    {item.totalMistakes}x
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
