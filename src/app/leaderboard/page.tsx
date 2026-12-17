"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import LeaderboardShareModal from "@/components/LeaderboardShareModal";
import { getAvatarById } from "@/lib/avatarProfile";
import { syncProgressWithCloud } from "@/lib/progressSync";
import { supabase } from "@/lib/supabase";

type LeaderboardScope = "daily" | "all";

type LeaderboardRow = {
  rank_num: number;
  user_id: string;
  display_name: string;
  avatar_id: string;
  learning_goal: string;
  total_levels: number;
  total_words: number;
  today_levels: number;
  today_words: number;
  active_days: number;
  is_me: boolean;
};

export default function LeaderboardPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [scope, setScope] = useState<LeaderboardScope>("all");
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const loadLeaderboard = useCallback(async (targetScope: LeaderboardScope) => {
    setLoading(true);
    setError(null);

    const { data, error: rpcError } = await supabase.rpc("get_leaderboard", {
      p_scope: targetScope,
      p_limit: 200,
    });

    setLoading(false);

    if (rpcError) {
      setError(rpcError.message);
      setRows([]);
      return;
    }

    setRows((data as LeaderboardRow[]) ?? []);
  }, []);

  useEffect(() => {
    let active = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (!data.session) {
        router.replace("/login?redirect=%2Fleaderboard");
        return;
      }

      setAuthChecked(true);
      // Sync user's latest local progress to cloud first so their rank is 100% up-to-date
      await syncProgressWithCloud().catch(() => {});
      if (!active) return;
      await loadLeaderboard("all");
    };

    void init();
    return () => {
      active = false;
    };
  }, [router, loadLeaderboard]);

  const handleScopeChange = (nextScope: LeaderboardScope) => {
    setScope(nextScope);
    void loadLeaderboard(nextScope);
  };

  const topThree = useMemo(() => rows.slice(0, 3), [rows]);
  const restRows = useMemo(() => rows.slice(3), [rows]);
  const myRow = useMemo(() => rows.find((r) => r.is_me) ?? null, [rows]);

  // Podium display order on desktop/mobile: #2 (left), #1 (center elevated), #3 (right)
  const podiumOrder = useMemo(() => {
    if (topThree.length === 0) return [];
    const first = topThree[0];
    const second = topThree[1];
    const third = topThree[2];
    const ordered: LeaderboardRow[] = [];
    if (second) ordered.push(second);
    if (first) ordered.push(first);
    if (third) ordered.push(third);
    return ordered;
  }, [topThree]);

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-100">
        <p className="text-sm font-semibold text-slate-300">লিডারবোর্ড লোড হচ্ছে...</p>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-cyan-400/18 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-4xl px-3 py-5 sm:px-6 sm:py-10">
        {/* Top Nav */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200/25 bg-white/[0.06] px-3.5 py-2 text-xs font-bold text-cyan-100 transition hover:bg-white/[0.12] sm:text-sm"
          >
            ← Dashboard
          </Link>

          <div className="flex items-center gap-2">
            {myRow ? (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-2 text-xs font-extrabold text-[#0f0f1a] shadow-md shadow-amber-500/25 transition hover:brightness-110 sm:text-sm"
              >
                📤 র‍্যাঙ্ক শেয়ার
              </button>
            ) : null}
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/35 bg-cyan-400/12 px-3 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/20 sm:text-sm"
            >
              👤 Profile
            </Link>
          </div>
        </div>

        <section className="rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-slate-900/90 via-[#152233]/92 to-[#102930]/88 p-4 shadow-2xl shadow-black/40 backdrop-blur-xl sm:rounded-3xl sm:p-7">
          {/* Header */}
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-200 sm:text-xs">
              🏆 Authentic Live Rankings
            </span>
            <h1 className="mt-2.5 text-2xl font-extrabold text-white sm:text-3xl">
              Vocab Speak Leaderboard
            </h1>
            <p className="mt-1.5 text-xs font-semibold text-slate-300 sm:text-sm">
              ১০০% রিয়েল প্রগ্রেস — প্রতিদিন নতুন লেভেল শেষ করে টপার হোন!
            </p>
          </div>

          {/* Scope Tabs: All-Time (default) vs Daily */}
          <div className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-1.5 rounded-2xl border border-cyan-200/20 bg-slate-950/70 p-1.5">
            <button
              type="button"
              onClick={() => handleScopeChange("all")}
              className={`cursor-pointer rounded-xl py-2.5 text-xs font-extrabold transition sm:text-sm ${
                scope === "all"
                  ? "bg-gradient-to-r from-cyan-300 to-emerald-300 text-[#0f0f1a] shadow-md shadow-cyan-500/20"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              👑 ওভারঅল ({scope === "all" ? rows.length : "All"})
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange("daily")}
              className={`cursor-pointer rounded-xl py-2.5 text-xs font-extrabold transition sm:text-sm ${
                scope === "daily"
                  ? "bg-gradient-to-r from-amber-400 to-orange-500 text-[#0f0f1a] shadow-md shadow-amber-500/20"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              🔥 আজকের টপার (Daily)
            </button>
          </div>

          {/* Current User Summary Banner */}
          {myRow ? (
            <div className="mt-5 flex flex-col items-center justify-between gap-3 rounded-2xl border border-cyan-300/35 bg-gradient-to-r from-cyan-400/15 via-slate-900/80 to-emerald-400/15 px-4 py-3.5 sm:flex-row sm:px-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/50 bg-amber-400/20 text-base font-extrabold text-amber-200">
                  #{myRow.rank_num}
                </span>
                <div>
                  <p className="text-sm font-extrabold text-white">
                    আপনার বর্তমান অবস্থান: Rank #{myRow.rank_num}
                  </p>
                  <p className="text-xs font-semibold text-cyan-100/90">
                    {scope === "daily"
                      ? `আজকে শিখেছেন ${myRow.today_words} শব্দ (${myRow.today_levels} লেভেল)`
                      : `মোট শিখেছেন ${myRow.total_words} শব্দ (${myRow.total_levels} লেভেল)`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-2 text-xs font-extrabold text-[#0f0f1a] transition hover:brightness-110 sm:w-auto sm:text-sm"
              >
                📤 আমার র‍্যাঙ্ক শেয়ার করুন
              </button>
            </div>
          ) : !loading && !error ? (
            <div className="mt-5 flex flex-col items-center justify-between gap-3 rounded-2xl border border-amber-300/25 bg-amber-400/[0.08] px-4 py-3.5 text-center sm:flex-row sm:text-left">
              <p className="text-xs font-semibold text-amber-100 sm:text-sm">
                {scope === "daily"
                  ? "আজকে এখনও কোনো লেভেল কমপ্লিট করেননি — ১টি লেভেল শেষ করলেই আজকের লিডারবোর্ডে চলে আসবেন!"
                  : "১টি লেভেল কমপ্লিট করলেই ওভারঅল লিডারবোর্ডে আপনার নাম দেখাবে!"}
              </p>
              <Link
                href="/dashboard"
                className="shrink-0 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-xs font-extrabold text-[#0f0f1a]"
              >
                প্র্যাকটিস শুরু করুন →
              </Link>
            </div>
          ) : null}

          {error ? (
            <div className="mt-5 rounded-2xl border border-rose-300/35 bg-rose-500/15 p-4 text-center text-xs font-semibold text-rose-100 sm:text-sm">
              লিডারবোর্ড লোড করা যায়নি: {error}
            </div>
          ) : null}

          {loading ? (
            <div className="mt-8 py-10 text-center text-sm font-semibold text-slate-300">
              র‍্যাংকিং লোড হচ্ছে...
            </div>
          ) : rows.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-10 text-center">
              <p className="text-base font-extrabold text-white">
                {scope === "daily"
                  ? "🔥 আজকে এখনও কেউ প্রথম লেভেল শেষ করেনি!"
                  : "এখনও কোনো র‍্যাংকিং তৈরি হয়নি।"}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-slate-300 sm:text-sm">
                এখনই ১টি লেভেল কমপ্লিট করে আজকের **Rank #1 টপার** হয়ে যান!
              </p>
              <Link
                href="/dashboard"
                className="mt-4 inline-flex rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-xs font-extrabold text-[#0f0f1a] sm:text-sm"
              >
                এখনই প্র্যাকটিস করুন →
              </Link>
            </div>
          ) : (
            <>
              {/* Top 3 3D Avatar Podium */}
              <div className="mt-6 grid grid-cols-3 items-end gap-2 sm:gap-4">
                {podiumOrder.map((learner) => {
                  const isFirst = learner.rank_num === 1;
                  const isSecond = learner.rank_num === 2;
                  const words = scope === "daily" ? learner.today_words : learner.total_words;
                  const avatar = getAvatarById(learner.avatar_id);

                  const cardStyle = isFirst
                    ? "border-amber-300/60 bg-gradient-to-b from-amber-400/20 via-slate-900/90 to-slate-950/90 shadow-[0_12px_35px_rgba(251,191,36,0.2)] pb-5 pt-5"
                    : isSecond
                      ? "border-slate-300/40 bg-gradient-to-b from-slate-300/12 via-slate-900/85 to-slate-950/90 pb-4 pt-4"
                      : "border-orange-300/35 bg-gradient-to-b from-orange-400/12 via-slate-900/85 to-slate-950/90 pb-4 pt-4";

                  const medal = isFirst ? "🥇" : isSecond ? "🥈" : "🥉";

                  return (
                    <div
                      key={learner.user_id}
                      className={`relative flex flex-col items-center rounded-2xl border px-2 text-center sm:px-4 ${cardStyle} ${
                        learner.is_me ? "ring-2 ring-cyan-300/80" : ""
                      }`}
                    >
                      <span className="text-lg sm:text-2xl">{medal}</span>
                      <div
                        className={`mt-1.5 overflow-hidden rounded-full border-2 bg-slate-900 ${
                          isFirst
                            ? "h-16 w-16 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.4)] sm:h-20 sm:w-20"
                            : "h-12 w-12 border-cyan-300/60 sm:h-16 sm:w-16"
                        }`}
                      >
                        <img
                          src={avatar.src}
                          alt={learner.display_name}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <p className="mt-2 w-full truncate text-xs font-extrabold text-white sm:text-sm">
                        {learner.display_name}
                        {learner.is_me ? " (আপনি)" : ""}
                      </p>
                      <span className="mt-1 rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                        {learner.learning_goal}
                      </span>
                      <p
                        className={`mt-2 text-sm font-extrabold sm:text-lg ${
                          isFirst ? "text-amber-300" : "text-emerald-300"
                        }`}
                      >
                        {words} শব্দ
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Rank #4+ Clean List */}
              {restRows.length > 0 ? (
                <div className="mt-5 space-y-2">
                  {restRows.map((learner) => {
                    const words = scope === "daily" ? learner.today_words : learner.total_words;
                    const avatar = getAvatarById(learner.avatar_id);

                    return (
                      <div
                        key={learner.user_id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 sm:px-4 sm:py-3 ${
                          learner.is_me
                            ? "border-cyan-300/60 bg-cyan-400/15"
                            : "border-white/10 bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-7 shrink-0 text-center text-xs font-extrabold text-slate-300 sm:text-sm">
                            #{learner.rank_num}
                          </span>
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-cyan-300/40 bg-slate-900 sm:h-10 sm:w-10">
                            <img
                              src={avatar.src}
                              alt={learner.display_name}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-extrabold text-white">
                              {learner.display_name}
                              {learner.is_me ? (
                                <span className="ml-1.5 rounded bg-cyan-400/25 px-1.5 py-0.5 text-[10px] font-extrabold text-cyan-100">
                                  আপনি
                                </span>
                              ) : null}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-300">
                              🎯 {learner.learning_goal} · {learner.active_days} দিন এক্টিভ
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-extrabold text-emerald-300 sm:text-base">
                            {words} শব্দ
                          </p>
                          <p className="text-[10px] font-semibold text-slate-400">
                            {scope === "daily" ? "আজকে" : "মোট"}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </>
          )}
        </section>
      </main>

      {myRow ? (
        <LeaderboardShareModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          scope={scope}
          rankNum={myRow.rank_num}
          displayName={myRow.display_name}
          avatarSrc={getAvatarById(myRow.avatar_id).src}
          learningGoal={myRow.learning_goal}
          wordsCount={scope === "daily" ? myRow.today_words : myRow.total_words}
          totalWords={myRow.total_words}
          activeDays={myRow.active_days}
        />
      ) : null}
    </div>
  );
}
