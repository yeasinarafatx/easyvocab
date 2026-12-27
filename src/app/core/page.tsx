"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { syncProgressWithCloud } from "@/lib/progressSync";

type CoreLevelKey = "Beginner" | "Intermediate" | "Advanced";

const coreLevels: Array<{
  key: CoreLevelKey;
  title: string;
  description: string;
  href: string;
  totalLevels: number;
  unlockText: string;
  accent: string;
}> = [
  {
    key: "Beginner",
    title: "Beginner",
    description: "Daily words and easy core practice",
    href: "/stage/beginner",
    totalLevels: 10,
    unlockText: "এই module open করতে কিছু unlock লাগবে না",
    accent: "from-cyan-300 to-emerald-300",
  },
  {
    key: "Intermediate",
    title: "Intermediate",
    description: "Build confidence with stronger lessons",
    href: "/stage/intermediate",
    totalLevels: 15,
    unlockText: "Beginner-এর 5টি level complete করলে unlock হবে",
    accent: "from-cyan-300 to-sky-300",
  },
  {
    key: "Advanced",
    title: "Advanced",
    description: "Complete the final core English track",
    href: "/stage/advanced",
    totalLevels: 15,
    unlockText: "Intermediate-এর 8টি level complete করলে unlock হবে",
    accent: "from-cyan-300 to-violet-300",
  },
];

export default function CorePage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [completedCount, setCompletedCount] = useState<Record<CoreLevelKey, number>>({
    Beginner: 0,
    Intermediate: 0,
    Advanced: 0,
  });

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        router.replace("/login?redirect=%2Fcore");
        return;
      }
      setAuthChecked(true);
    });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;

    const refreshCounts = () => {
      const counts: Record<CoreLevelKey, number> = {
        Beginner: 0,
        Intermediate: 0,
        Advanced: 0,
      };

      for (let i = 1; i <= 10; i++) {
        if (window.localStorage.getItem(`completed_beginner-${i}`) === "true") counts.Beginner++;
      }
      for (let i = 1; i <= 15; i++) {
        if (window.localStorage.getItem(`completed_intermediate-${i}`) === "true") counts.Intermediate++;
      }
      for (let i = 1; i <= 15; i++) {
        if (window.localStorage.getItem(`completed_advanced-${i}`) === "true") counts.Advanced++;
      }

      setCompletedCount(counts);
    };

    refreshCounts();
    void syncProgressWithCloud().then((updated) => {
      if (active && updated) {
        refreshCounts();
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const overallProgress = useMemo(() => {
    return ((completedCount.Beginner + completedCount.Intermediate + completedCount.Advanced) / 40) * 100;
  }, [completedCount]);

  const intermediateUnlocked = completedCount.Beginner >= 5;
  const advancedUnlocked = completedCount.Intermediate >= 8;

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0f0f1a] text-slate-100" />
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-10">
        <section className="rounded-3xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/80 via-slate-900/70 to-[#122531]/70 p-6 shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">Vocab Speak</p>
              <h1 className="mt-2 text-3xl font-extrabold leading-tight sm:text-4xl">IELTS, SAT, ADMISSION</h1>
              <p className="mt-2 text-sm text-slate-100">Beginner, Intermediate, Advanced আলাদা clean page</p>
            </div>

            <Link
              href="/dashboard"
              className="rounded-lg border border-white/25 bg-white/15 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:bg-white/20"
            >
              Dashboard এ ফিরে যান
            </Link>
          </div>

          <div className="mt-8 rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/18 via-[#0d192b]/94 to-[#070b14]/98 p-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] sm:p-5">
            <div className="mb-2 flex items-center justify-between text-[11px] text-slate-200 sm:text-xs">
              <p>Overall Progress</p>
              <p>{Math.round(overallProgress)}%</p>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
            {coreLevels.map((level) => {
              const isLocked =
                level.key === "Beginner"
                  ? false
                  : level.key === "Intermediate"
                    ? !intermediateUnlocked
                    : !advancedUnlocked;

              const completed = completedCount[level.key];
              const progressPercent = (completed / level.totalLevels) * 100;

              if (isLocked) {
                return (
                  <div
                    key={level.key}
                    className="rounded-2xl border border-slate-400/30 bg-gradient-to-br from-slate-500/20 to-slate-900/70 p-4 shadow-lg shadow-black/20 sm:p-5"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">Core Track</p>
                    <h2 className="mt-3 text-xl font-extrabold text-slate-100 sm:text-2xl">{level.title}</h2>
                    <p className="mt-2 text-xs text-slate-300 sm:text-sm">{level.description}</p>
                    <p className="mt-3 text-xs text-slate-300">{level.unlockText}</p>
                    <div className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-center text-sm font-semibold text-slate-300">
                      Locked
                    </div>
                  </div>
                );
              }

              return (
                <Link
                  key={level.key}
                  href={level.href}
                  className="rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/20 via-[#0d192b]/94 to-[#070b14]/98 p-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:border-cyan-200/80 hover:from-cyan-400/28 sm:p-5"
                >
                  <div className={`h-1 w-14 rounded-full bg-gradient-to-r ${level.accent}`} />
                  <h2 className="mt-3 text-xl font-extrabold text-slate-50 sm:text-2xl">{level.title}</h2>
                  <p className="mt-2 text-xs text-slate-200 sm:text-sm">{level.description}</p>

                  <div className="mt-3">
                    <div className="mb-2 flex items-center justify-between text-[11px] text-slate-200 sm:text-xs">
                      <p>Progress</p>
                      <p>{Math.round(progressPercent)}%</p>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200/15">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-white/25 bg-white/15 px-4 py-2.5 text-center text-sm font-semibold text-cyan-100">
                    Open {level.title}
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Dedicated Computer-Delivered IELTS Mock Test Section */}
          <div className="mt-7 rounded-2xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400/18 via-[#0c1e22]/94 to-[#070b14]/98 p-5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-emerald-300/45 bg-emerald-400/20 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-200">
                    IDP / CAMBRIDGE CDI INTERFACE
                  </span>
                  <span className="text-xs font-bold text-cyan-200">
                    Listening &amp; Reading
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-extrabold text-white sm:text-2xl">
                  IELTS Computer-Delivered Mock Tests (30 Full Tests)
                </h2>
                <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
                  আসল কম্পিউটার-বেসড পরীক্ষার মতো Split-Screen, Highlight, Notes, টাইমার ও ইনস্ট্যান্ট Band Score — Test 01 সবার জন্য ফ্রি!
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                <Link
                  href="/ielts-vocab"
                  className="rounded-xl border border-emerald-300/45 bg-emerald-400/18 px-4 py-3 text-center text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-400/28 sm:text-sm"
                >
                  IELTS 1000 Vocab →
                </Link>
                <Link
                  href="/ielts-mock"
                  className="rounded-xl bg-cyan-400 px-5 py-3 text-center text-xs font-black text-[#090d16] shadow-md transition hover:bg-cyan-300 sm:text-sm"
                >
                  মক টেস্ট শুরু করুন →
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
