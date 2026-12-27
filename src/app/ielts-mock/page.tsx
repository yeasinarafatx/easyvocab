"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  formatBand,
  IELTS_MAP_TEST_IDS,
  IELTS_MOCK_TESTS,
} from "@/lib/ieltsMock";
import {
  getBestBandForTest,
  getLocalIeltsAttemptsSync,
  syncIeltsAttemptsWithCloud,
  type IeltsMockAttempt,
} from "@/lib/ieltsMockProgress";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";
import { supabase } from "@/lib/supabase";
import { trackMetaEvent } from "@/lib/metaPixel";

const ADMIN_SHOWCASE_SCORES: Array<{ listening: number; reading: number }> = [
  { listening: 5.5, reading: 5.0 },
  { listening: 5.0, reading: 5.5 },
  { listening: 6.0, reading: 5.5 },
  { listening: 6.0, reading: 6.0 },
  { listening: 6.5, reading: 6.0 },
  { listening: 6.5, reading: 6.5 },
  { listening: 7.0, reading: 6.0 },
  { listening: 7.0, reading: 6.5 },
  { listening: 7.5, reading: 7.0 },
  { listening: 7.0, reading: 7.0 },
  { listening: 7.5, reading: 7.0 },
  { listening: 8.0, reading: 7.5 },
  { listening: 7.5, reading: 7.5 },
];

export default function IeltsMockLobbyPage() {
  const router = useRouter();
  const initialPremium = getCachedPremiumSnapshotSync();
  const [hasSession, setHasSession] = useState(() => Boolean(initialPremium?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialPremium?.isPremium));
  const [isAdmin, setIsAdmin] = useState(false);
  const [premiumReady, setPremiumReady] = useState(() => Boolean(initialPremium?.hasSession));
  const [rawAttempts, setRawAttempts] = useState<IeltsMockAttempt[]>(() => getLocalIeltsAttemptsSync());
  const [filter, setFilter] = useState<"all" | "done" | "pending">("all");

  // Interleave tests cleanly: Free Demo (#1) first, then 2 Normal + 1 Map rhythm across all 30 tests
  const orderedTests = useMemo(() => {
    const freeTest = IELTS_MOCK_TESTS.find((t) => t.isFree);
    const rest = IELTS_MOCK_TESTS.filter((t) => !t.isFree);
    const normalPool = rest.filter((t) => !IELTS_MAP_TEST_IDS.has(t.id));
    const mapPool = rest.filter((t) => IELTS_MAP_TEST_IDS.has(t.id));

    const result = freeTest ? [freeTest] : [];
    let nIdx = 0;
    let mIdx = 0;
    while (nIdx < normalPool.length || mIdx < mapPool.length) {
      if (nIdx < normalPool.length) result.push(normalPool[nIdx++]);
      if (nIdx < normalPool.length) result.push(normalPool[nIdx++]);
      if (mIdx < mapPool.length) result.push(mapPool[mIdx++]);
    }
    return result;
  }, []);

  useEffect(() => {
    let active = true;
    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      if (!snap.hasSession) {
        router.replace("/login?redirect=%2Fielts-mock");
        return;
      }
      setHasSession(true);
      setIsPremium(snap.isPremium);
      setPremiumReady(true);
    });

    void syncIeltsAttemptsWithCloud().then((merged) => {
      if (active) setRawAttempts(merged);
    });

    void supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user?.id;
      if (!uid || !active) return;
      const { data: adminRow } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", uid)
        .maybeSingle();
      if (active && adminRow?.user_id) {
        setIsAdmin(true);
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  const attempts = useMemo(() => {
    if (!isAdmin) return rawAttempts;
    const showcase: IeltsMockAttempt[] = [];
    const now = Date.now();
    orderedTests.slice(0, ADMIN_SHOWCASE_SCORES.length).forEach((test, i) => {
      const pair = ADMIN_SHOWCASE_SCORES[i];
      const baseTime = new Date(now - (ADMIN_SHOWCASE_SCORES.length - i) * 86400000).toISOString();
      showcase.push({
        id: `admin-showcase-${test.slug}-l`,
        testSlug: test.slug,
        module: "listening",
        correctCount: Math.round((pair.listening / 9) * 40),
        totalQuestions: 40,
        bandScore: pair.listening,
        partScores: [9, 9, 9, 8],
        timeSpentSeconds: 1800,
        completedAt: baseTime,
      });
      showcase.push({
        id: `admin-showcase-${test.slug}-r`,
        testSlug: test.slug,
        module: "reading",
        correctCount: Math.round((pair.reading / 9) * 40),
        totalQuestions: 40,
        bandScore: pair.reading,
        partScores: [11, 11, 11],
        timeSpentSeconds: 3200,
        completedAt: baseTime,
      });
    });
    return [...showcase, ...rawAttempts];
  }, [isAdmin, rawAttempts, orderedTests]);

  const summary = useMemo(() => {
    let bestListening: number | null = null;
    let bestReading: number | null = null;
    const completedTestSlugs = new Set<string>();
    for (const a of attempts) {
      completedTestSlugs.add(a.testSlug);
      if (a.module === "listening") {
        bestListening = bestListening === null ? a.bandScore : Math.max(bestListening, a.bandScore);
      } else {
        bestReading = bestReading === null ? a.bandScore : Math.max(bestReading, a.bandScore);
      }
    }
    return {
      totalAttempts: isAdmin ? completedTestSlugs.size : attempts.length,
      bestListening,
      bestReading,
    };
  }, [attempts, isAdmin]);

  if (!hasSession) {
    return <div className="min-h-screen bg-[#0f0f1a]" />;
  }

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-6xl px-2.5 py-4 sm:px-6 sm:py-8 lg:px-10">
        <section className="rounded-2xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/10 via-[#0a1424]/96 to-[#050811]/98 p-4 shadow-2xl shadow-black/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-8">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-5">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-200">
                Computer-Delivered IELTS (CDI)
              </p>
              <h1 className="mt-1 text-2xl font-black leading-tight text-white sm:text-4xl">
                🎓 IELTS Mock Test Center
              </h1>
              <p className="mt-1.5 text-xs font-medium text-slate-300 sm:text-sm">
                আসল কম্পিউটার-বেসড IELTS Listening & Reading পরীক্ষা দিন — ইনস্ট্যান্ট Band Score ও ব্যাখ্যা সহ।
              </p>
            </div>

            <Link
              href="/dashboard"
              className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
            >
              ← ড্যাশবোর্ড
            </Link>
          </div>

          {/* Mobile Recommendation Banner */}
          <div className="mt-4 rounded-xl border border-amber-300/30 bg-amber-400/[0.08] px-3.5 py-2.5 text-xs font-semibold text-amber-100 lg:hidden">
            💻 আসল Computer-Delivered Split-Screen অভিজ্ঞতার জন্য ল্যাপটপ/পিসি রিকমেন্ডেড — তবে ফোনেও আরামে প্র্যাকটিস করতে পারবেন।
          </div>

          {/* User IELTS Stats Strip */}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-2xl border border-white/15 bg-gradient-to-b from-white/[0.08] via-[#0c1322]/95 to-[#060912]/98 p-3 text-center shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <p className="text-[10.5px] font-bold text-slate-400 sm:text-xs">মোট টেস্ট</p>
              <p className="mt-1 text-lg font-black text-white sm:text-2xl">{summary.totalAttempts}</p>
            </div>
            <div className="rounded-2xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/14 via-[#0c1828]/95 to-[#060912]/98 p-3 text-center shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <p className="text-[10.5px] font-bold text-cyan-200 sm:text-xs">সেরা Listening</p>
              <p className="mt-1 text-lg font-black text-cyan-100 sm:text-2xl">
                {summary.bestListening !== null ? `Band ${formatBand(summary.bestListening)}` : "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-300/30 bg-gradient-to-b from-emerald-400/14 via-[#0b1b20]/95 to-[#060912]/98 p-3 text-center shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <p className="text-[10.5px] font-bold text-emerald-200 sm:text-xs">সেরা Reading</p>
              <p className="mt-1 text-lg font-black text-emerald-100 sm:text-2xl">
                {summary.bestReading !== null ? `Band ${formatBand(summary.bestReading)}` : "—"}
              </p>
            </div>
          </div>

          {/* Free/Premium Notice */}
          {premiumReady && !isPremium ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-300/35 bg-gradient-to-r from-amber-400/12 via-cyan-400/10 to-emerald-400/10 px-4 py-3">
              <p className="text-xs font-bold text-amber-100 sm:text-sm">
                🎁 Test 01 সবার জন্য ফ্রি! Test 02–30 সহ ৩০টি ফুল কম্পিউটার-বেসড মক টেস্ট লাইফটাইম ফ্রি পেতে প্রিমিয়াম নিন।
              </p>
              <Link
                href="/payment"
                onClick={() => trackMetaEvent("Lead", { content_name: "IELTS Mock Lobby Upgrade" })}
                className="shrink-0 rounded-lg bg-gradient-to-r from-amber-300 to-emerald-300 px-3.5 py-1.5 text-xs font-extrabold text-[#0f0f1a] transition hover:brightness-105"
              >
                প্রিমিয়াম আনলক →
              </Link>
            </div>
          ) : null}

          {/* Filter Bar */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-300 sm:text-sm">
              মোট {IELTS_MOCK_TESTS.length}টি পূর্ণাঙ্গ Academic Mock Test (২,৪০০ প্রশ্ন)
            </p>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: `সব (${IELTS_MOCK_TESTS.length})` },
                  { id: "done", label: "সম্পন্ন" },
                  { id: "pending", label: "বাকি আছে" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    filter === tab.id
                      ? "border-cyan-300/60 bg-cyan-400/20 text-cyan-100"
                      : "border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mock Test Cards Grid */}
          <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {orderedTests
              .filter((test) => {
                const hasAttempt =
                  getBestBandForTest(attempts, test.slug, "listening") !== null ||
                  getBestBandForTest(attempts, test.slug, "reading") !== null;
                if (filter === "done") return hasAttempt;
                if (filter === "pending") return !hasAttempt;
                return true;
              })
              .map((test, displayIdx) => {
                const locked = !test.isFree && (!premiumReady || !isPremium);
                const bestL = getBestBandForTest(attempts, test.slug, "listening");
                const bestR = getBestBandForTest(attempts, test.slug, "reading");
                const isMapTest = IELTS_MAP_TEST_IDS.has(test.id);
                const displayNum = String(displayIdx + 1).padStart(2, "0");

                return (
                  <div
                    key={test.slug}
                    className={`flex flex-col justify-between rounded-2xl border p-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:-translate-y-0.5 ${
                      locked
                        ? "border-amber-300/30 bg-gradient-to-b from-amber-400/14 via-[#1a150f]/95 to-[#060912]/98"
                        : "border-cyan-300/35 bg-gradient-to-b from-cyan-400/14 via-[#0b1727]/95 to-[#060912]/98 hover:border-cyan-200/70"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                              test.isFree
                                ? "border-emerald-300/50 bg-emerald-400/20 text-emerald-200"
                                : locked
                                  ? "border-amber-300/45 bg-amber-400/15 text-amber-200"
                                  : "border-cyan-300/40 bg-cyan-400/15 text-cyan-100"
                            }`}
                          >
                            {test.isFree ? "FREE DEMO" : locked ? "👑 PRO" : "OPEN"}
                          </span>
                          {isMapTest ? (
                            <span className="rounded-full border border-violet-300/45 bg-violet-400/18 px-2 py-0.5 text-[10px] font-extrabold text-violet-100">
                              🗺️ Map
                            </span>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1">
                          {bestL !== null ? (
                            <span className="rounded-md border border-cyan-300/35 bg-cyan-400/15 px-1.5 py-0.5 text-[10px] font-extrabold text-cyan-100">
                              🎧 {formatBand(bestL)}
                            </span>
                          ) : null}
                          {bestR !== null ? (
                            <span className="rounded-md border border-emerald-300/35 bg-emerald-400/15 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-100">
                              📖 {formatBand(bestR)}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <h2 className="mt-2.5 text-base font-extrabold text-white sm:text-lg">
                        Mock Test {displayNum}
                      </h2>

                      {/* Clean Keyword Chips Only */}
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {test.readingTopics.slice(0, 2).map((topic) => (
                          <span
                            key={topic}
                            className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10.5px] font-semibold text-slate-300"
                          >
                            {topic}
                          </span>
                        ))}
                        {test.listeningTopics.slice(0, 1).map((topic) => (
                          <span
                            key={topic}
                            className="rounded-md border border-cyan-300/15 bg-cyan-400/[0.06] px-2 py-0.5 text-[10.5px] font-semibold text-cyan-200/90"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="mt-4">
                      {locked ? (
                        <Link
                          href="/payment"
                          onClick={() =>
                            trackMetaEvent("Lead", { content_name: `Locked IELTS ${test.slug}` })
                          }
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/45 bg-amber-400/18 py-2 text-xs font-extrabold text-amber-100 transition hover:bg-amber-400/28"
                        >
                          <span>👑</span>
                          <span>প্রিমিয়াম আনলক →</span>
                        </Link>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <Link
                            href={`/ielts-mock/${test.slug}/listening`}
                            className="flex items-center justify-center gap-1 rounded-xl border border-cyan-300/45 bg-cyan-400/18 px-2.5 py-2 text-xs font-extrabold text-cyan-100 transition hover:bg-cyan-400/28"
                          >
                            <span>🎧</span>
                            <span>Listening</span>
                          </Link>
                          <Link
                            href={`/ielts-mock/${test.slug}/reading`}
                            className="flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-2.5 py-2 text-xs font-extrabold text-[#0f0f1a] shadow-sm transition hover:brightness-110"
                          >
                            <span>📖</span>
                            <span>Reading</span>
                          </Link>
                        </div>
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
