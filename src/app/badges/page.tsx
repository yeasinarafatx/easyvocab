"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { syncProgressWithCloud } from "@/lib/progressSync";
import { supabase } from "@/lib/supabase";

type StageKey = "patterns" | "mission" | "beginner" | "intermediate" | "advanced" | "exam";

type StageProgressConfig = {
  key: StageKey;
  label: string;
  totalLevels: number;
  wordsPerLevel: number;
};

type BadgeConfig = {
  id: number;
  name: string;
  unlockWords: number;
};

const stageConfig: StageProgressConfig[] = [
  { key: "patterns", label: "Zero to Spoken", totalLevels: 20, wordsPerLevel: 10 },
  { key: "mission", label: "Real-Life Missions", totalLevels: 20, wordsPerLevel: 10 },
  { key: "beginner", label: "Beginner", totalLevels: 10, wordsPerLevel: 20 },
  { key: "intermediate", label: "Intermediate", totalLevels: 15, wordsPerLevel: 20 },
  { key: "advanced", label: "Advanced", totalLevels: 15, wordsPerLevel: 20 },
  { key: "exam", label: "Exam", totalLevels: 30, wordsPerLevel: 20 },
];

const BADGE_MILESTONES: Array<{ name: string; unlockWords: number }> = [
  { name: "Starter", unlockWords: 50 },
  { name: "Explorer", unlockWords: 100 },
  { name: "Learner", unlockWords: 250 },
  { name: "Builder", unlockWords: 500 },
  { name: "Climber", unlockWords: 750 },
  { name: "Achiever", unlockWords: 1000 },
  { name: "Performer", unlockWords: 1500 },
  { name: "Expert", unlockWords: 2000 },
  { name: "Master", unlockWords: 3000 },
  { name: "Legend", unlockWords: 4000 },
];

export default function BadgesPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [completedByStage, setCompletedByStage] = useState<Record<StageKey, number>>({
    patterns: 0,
    mission: 0,
    beginner: 0,
    intermediate: 0,
    advanced: 0,
    exam: 0,
  });
  const [extraPacksDone, setExtraPacksDone] = useState(0);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();

      if (!mounted) return;

      if (!data.session) {
        router.replace("/login");
        return;
      }

      await syncProgressWithCloud();
      if (!mounted) return;

      if (typeof window !== "undefined") {
        const counts: Record<StageKey, number> = {
          patterns: 0,
          mission: 0,
          beginner: 0,
          intermediate: 0,
          advanced: 0,
          exam: 0,
        };

        stageConfig.forEach((stage) => {
          for (let i = 1; i <= stage.totalLevels; i++) {
            const levelId = `${stage.key}-${i}`;
            if (
              window.localStorage.getItem(`completed_${levelId}`) === "true" ||
              window.localStorage.getItem(`speak_completed_${levelId}`) === "true"
            ) {
              counts[stage.key] += 1;
            }
          }
        });

        let extraDone = 0;
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (
            k &&
            (k.startsWith("completed_ieltsvocab_") || k.startsWith("completed_bdexam_")) &&
            window.localStorage.getItem(k) === "true"
          ) {
            extraDone += 1;
          }
        }

        setCompletedByStage(counts);
        setExtraPacksDone(extraDone);
      }

      setReady(true);
    };

    void init();

    return () => {
      mounted = false;
    };
  }, [router]);

  const learnedWords = useMemo(() => {
    return (
      stageConfig.reduce((sum, stage) => sum + completedByStage[stage.key] * stage.wordsPerLevel, 0) +
      extraPacksDone * 10
    );
  }, [completedByStage, extraPacksDone]);

  const badges: BadgeConfig[] = useMemo(() => {
    return BADGE_MILESTONES.map((item, index) => ({
      id: index + 1,
      name: item.name,
      unlockWords: item.unlockWords,
    }));
  }, []);

  const unlockedBadgeCount = useMemo(() => {
    return badges.filter((b) => learnedWords >= b.unlockWords).length;
  }, [badges, learnedWords]);

  const currentBadgeNumber = useMemo(() => {
    if (unlockedBadgeCount >= badges.length) return badges.length;
    return unlockedBadgeCount + 1;
  }, [unlockedBadgeCount, badges.length]);

  const nextBadgeTargetWords = useMemo(() => {
    const next = badges.find((b) => learnedWords < b.unlockWords);
    return next ? next.unlockWords : badges[badges.length - 1].unlockWords;
  }, [badges, learnedWords]);

  const wordsNeededForNextBadge = useMemo(() => {
    return Math.max(0, nextBadgeTargetWords - learnedWords);
  }, [nextBadgeTargetWords, learnedWords]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-100">
        <p className="text-sm font-semibold">Badges লোড হচ্ছে...</p>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-10 lg:px-10">
        <section className="rounded-3xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/12 via-[#0d1828]/95 to-[#070b14]/98 p-4 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="flex flex-col gap-3 border-b border-white/10 pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">
                Achievement Track
              </p>
              <h1 className="mt-1.5 text-2xl font-black text-white sm:text-4xl">
                Your Badges
              </h1>
              <p className="mt-1.5 text-xs font-medium text-slate-300 sm:text-sm">
                সব মডিউল মিলিয়ে প্রতিটি মাইলস্টোন পূরণ করলেই নতুন ব্যাজ আনলক হবে।
              </p>
            </div>
            <Link
              href="/dashboard"
              className="inline-flex shrink-0 items-center self-start rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
            >
              ← ড্যাশবোর্ড
            </Link>
          </div>

          {/* 4 Top-Lit Obsidian Glass Stats */}
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <div className="rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/18 to-[#070b14]/96 p-4 shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <p className="text-xs font-bold text-cyan-200">Unlocked</p>
              <p className="mt-1 text-2xl font-black text-white sm:text-3xl">
                {unlockedBadgeCount}/10
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400/18 to-[#070b14]/96 p-4 shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <p className="text-xs font-bold text-emerald-200">Current Badge</p>
              <p className="mt-1 text-2xl font-black text-emerald-200 sm:text-3xl">
                #{currentBadgeNumber}
              </p>
            </div>

            <div className="rounded-2xl border border-sky-300/35 bg-gradient-to-b from-sky-400/18 to-[#070b14]/96 p-4 shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <p className="text-xs font-bold text-sky-200">Next Milestone</p>
              <p className="mt-1 text-2xl font-black text-white sm:text-3xl">
                {learnedWords}/{nextBadgeTargetWords}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-300/35 bg-gradient-to-b from-amber-400/18 to-[#070b14]/96 p-4 shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <p className="text-xs font-bold text-amber-200">Next Badge In</p>
              <p className="mt-1 text-2xl font-black text-amber-200 sm:text-3xl">
                {wordsNeededForNextBadge}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-amber-100/80">
                {wordsNeededForNextBadge > 0 ? "words left" : "All unlocked ✓"}
              </p>
            </div>
          </div>

          {/* 10 Badge Cards (Top-Lit Obsidian Glass) */}
          <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
            {badges.map((badge) => {
              const isUnlocked = learnedWords >= badge.unlockWords;
              const isCurrent = !isUnlocked && badge.id === currentBadgeNumber;
              const badgePercent = Math.min(100, Math.round((learnedWords / badge.unlockWords) * 100));

              const cardClass = isUnlocked
                ? "border-emerald-300/45 bg-gradient-to-b from-emerald-400/22 via-[#0c1f22]/94 to-[#070b14]/98 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                : isCurrent
                  ? "border-cyan-300/55 bg-gradient-to-b from-cyan-400/24 via-[#0d1b2e]/94 to-[#070b14]/98 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                  : "border-white/12 bg-gradient-to-b from-white/[0.06] to-[#070b14]/94 opacity-80";

              return (
                <div
                  key={badge.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-center transition ${cardClass}`}
                >
                  <div>
                    <div
                      className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border ${
                        isUnlocked
                          ? "border-emerald-300/45 bg-emerald-400/15"
                          : isCurrent
                            ? "border-cyan-300/50 bg-cyan-400/15"
                            : "border-white/15 bg-white/[0.06]"
                      }`}
                    >
                      {isUnlocked ? (
                        <img
                          src="/icons/premium/trophy-front-premium.svg"
                          alt="Unlocked"
                          className="h-6 w-6"
                        />
                      ) : isCurrent ? (
                        <img
                          src="/icons/premium/medal-front-color.svg"
                          alt="Current"
                          className="h-6 w-6"
                        />
                      ) : (
                        <img
                          src="/icons/premium/lock-front-color.svg"
                          alt="Locked"
                          className="h-6 w-6 opacity-75"
                        />
                      )}
                    </div>

                    <p className="mt-3 text-sm font-black text-white">Badge {badge.id}</p>
                    <p
                      className={`mt-0.5 text-xs font-bold ${
                        isUnlocked
                          ? "text-emerald-300"
                          : isCurrent
                            ? "text-cyan-200"
                            : "text-slate-400"
                      }`}
                    >
                      {badge.name}
                    </p>
                  </div>

                  <div className="mt-3">
                    <p className="text-[11px] font-semibold text-slate-400">
                      {badge.unlockWords} words
                    </p>
                    {isCurrent ? (
                      <div className="mt-2">
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-cyan-400 transition-all"
                            style={{ width: `${badgePercent}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[10.5px] font-extrabold text-cyan-200">
                          Current · {badgePercent}%
                        </p>
                      </div>
                    ) : (
                      <p
                        className={`mt-1.5 text-[11px] font-extrabold ${
                          isUnlocked ? "text-emerald-300" : "text-slate-500"
                        }`}
                      >
                        {isUnlocked ? "Unlocked ✓" : "Locked"}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
