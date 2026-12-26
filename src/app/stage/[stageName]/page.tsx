"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { dataLoader } from "@/lib/dataLoader";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync, requiresPremium } from "@/lib/premium";
import { syncProgressWithCloud } from "@/lib/progressSync";
import { ZERO_TO_SPOKEN_PACKS } from "@/lib/spokenPatterns";
import { trackMetaEvent } from "@/lib/metaPixel";

type StageName = "beginner" | "intermediate" | "advanced" | "exam" | "spoken";
type PracticeMode = "typing" | "speaking" | "flashcard" | "game";
type SpokenSection = "patterns" | "situations";

// Spoken English-e typing mode user-er kach theke hidden. Code/logic thakche —
// শুধু button ta render hocche na. Wapas on korte hole `true` kore dao.
const SHOW_TYPING_IN_SPOKEN = false;

const stageConfig: Record<StageName, { bengali: string; totalLevels: number }> = {
  beginner: { bengali: "শুরুর স্তর", totalLevels: 10 },
  intermediate: { bengali: "মধ্যম স্তর", totalLevels: 15 },
  advanced: { bengali: "উন্নত স্তর", totalLevels: 15 },
  exam: { bengali: "পরীক্ষার প্রস্তুতি", totalLevels: 30 },
  spoken: { bengali: "Spoken English", totalLevels: 30 },
};

// Ei labels prottekta Spoken English word pack-er actual content-er sathe milano.
// Order = level 1..30 (data/spoken/level_01.json .. level_30.json).
const spokenTopicLabels = [
  "Meeting New People", // L01: greetings, nice to meet you
  "Supermarket",        // L02: basket, milk, discount, cashier, checkout
  "Office",             // L03: meeting, email, deadline, mute mic
  "School",             // L04: open your book, homework, raise hand
  "Transport",          // L05: bus stop, train ticket, platform, taxi
  "Hospital",           // L06: fever, headache, ER, prescription
  "Bank",               // L07: open account, deposit, ATM, PIN
  "Restaurant",         // L08: table for two, menu, order, bill
  "Phone Call",         // L09: call me back, network weak, I'll text you
  "Doctor Appointment", // L10: book appointment, reschedule, consultation
  "Emergency",          // L11: call police, ambulance, fire, stolen
  "Daily Routine",      // L12: wake up early, brush teeth, breakfast
  "Asking Directions",  // L13: go straight, turn left, I'm lost
  "Hotel",              // L14: check in, room, wifi password, housekeeping
  "Customer Support",   // L15: my order, refund, wrong item, app not working
  "Interview",          // L16: here for interview, experience, why hire you
  "Public Office",      // L17: police station, complaint, document, token
  "Friends",            // L18: how's your day, long time no see, catch up
  "Weather",            // L19: hot, cold, raining, umbrella
  "Home & Family",      // L20: come home early, cooking dinner, good night
  "Polite Requests",    // L21: could you help, borrow pen, would you mind
  "Scheduling & Plans", // L22: meeting time, postpone, deadline, punctual
  "Shopping",           // L23: reduce price, best price, my size, return
  "Health & Fitness",   // L24: gym, diet, water, lose weight, muscle
  "Events & Concert",   // L25: event start, venue, entry pass, performance
  "Problem Solving",    // L26: find a solution, the problem is fixed
  "Airport",            // L27: passport, boarding, gate, immigration
  "Pharmacy & Medicine",// L28: migraine, pharmacy, cough syrup, penicillin
  "Hosting Guests",     // L29: welcome to our home, guest room, feel at home
  "Technology",         // L30: wifi, battery low, video call, mic muted
] as const;

function LockIcon() {
  return (
    <img
      src="/icons/premium/lock-front-color.svg"
      alt="Locked"
      className="h-5 w-5"
    />
  );
}

export default function StagePage() {
  const params = useParams<{ stageName: string }>();
  const router = useRouter();
  const stageName = (params?.stageName?.toLowerCase() ?? "beginner") as StageName;
  const [selectedMode, setSelectedMode] = useState<PracticeMode>("typing");
  const [spokenSection, setSpokenSection] = useState<SpokenSection>("patterns");
  const initialPremium = getCachedPremiumSnapshotSync();
  const [premiumReady, setPremiumReady] = useState(() => Boolean(initialPremium?.hasSession));
  const [hasSession, setHasSession] = useState(() => Boolean(initialPremium?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialPremium?.isPremium));
  const [isMounted, setIsMounted] = useState(false);
  const [completedLevelIds, setCompletedLevelIds] = useState<Set<string>>(new Set());

  const config = stageConfig[stageName] || stageConfig.beginner;
  const showFreeNotice = premiumReady && !isPremium;
  // Spoken English: premium user-ra jekono word pack open korte parbe (sequential
  // progression lock bypass). Free user-der jonyo premium lock age-r motoi thakbe,
  // ar onno stage-e (beginner/intermediate/advanced/exam) kono change nei.
  const isSpokenStage = stageName === "spoken";

  useEffect(() => {
    let mounted = true;

    const loadPremiumState = async () => {
      const snapshot = await fetchPremiumSnapshot();
      if (!mounted) return;
      if (!snapshot.hasSession) {
        router.replace(`/login?redirect=${encodeURIComponent(`/stage/${stageName}`)}`);
        return;
      }
      setHasSession(true);
      setIsPremium(snapshot.isPremium);
      setPremiumReady(true);
    };

    loadPremiumState();
    return () => {
      mounted = false;
    };
  }, [router, stageName]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Set default mode based on stage: Spoken starts with Step 1 (Flashcard) -> Step 2 (Speaking)
  useEffect(() => {
    if (stageName === "spoken") {
      setSelectedMode("flashcard");
    } else {
      setSelectedMode("typing");
    }
  }, [stageName]);

  useEffect(() => {
    if (!isMounted) return;
    let active = true;

    const refreshCompleted = () => {
      const completed = new Set<string>();
      for (let i = 1; i <= config.totalLevels; i++) {
        const levelId = `${stageName}-${i}`;
        const typingCompleted = window.localStorage.getItem(`completed_${levelId}`) === "true";
        const speakingCompleted = window.localStorage.getItem(`speak_completed_${levelId}`) === "true";

        const isCompletedForMode =
          selectedMode === "speaking"
            ? speakingCompleted || typingCompleted
            : typingCompleted || speakingCompleted;

        if (isCompletedForMode) {
          completed.add(levelId);
        }
      }
      if (stageName === "spoken") {
        for (const pack of ZERO_TO_SPOKEN_PACKS) {
          const pId = `patterns-${pack.level}`;
          if (
            window.localStorage.getItem(`speak_completed_${pId}`) === "true" ||
            window.localStorage.getItem(`completed_${pId}`) === "true"
          ) {
            completed.add(pId);
          }
        }
      }
      setCompletedLevelIds(completed);
    };

    refreshCompleted();
    void syncProgressWithCloud().then((updated) => {
      if (active && updated) {
        refreshCompleted();
      }
    });

    return () => {
      active = false;
    };
  }, [isMounted, stageName, config.totalLevels, selectedMode]);

  const unlockedLevelIds = useMemo(() => {
    const unlocked = new Set<string>();

    unlocked.add(`${stageName}-1`);

    for (let i = 2; i <= config.totalLevels; i++) {
      const previousLevelId = `${stageName}-${i - 1}`;
      if (completedLevelIds.has(previousLevelId)) {
        unlocked.add(`${stageName}-${i}`);
      }
    }

    return unlocked;
  }, [stageName, config.totalLevels, completedLevelIds])

  const shouldShowCompleted = isMounted && completedLevelIds.size > 0;

  // Preload the next playable level's routes + JSON data in the background
  useEffect(() => {
    if (!isMounted) return;
    let nextLevelNum = 1;
    for (let i = 1; i <= config.totalLevels; i++) {
      if (!completedLevelIds.has(`${stageName}-${i}`)) {
        nextLevelNum = i;
        break;
      }
    }
    const nextLevelId = `${stageName}-${nextLevelNum}`;
    const nextFile = `level_${String(nextLevelNum).padStart(2, "0")}`;
    router.prefetch(`/learn/${nextLevelId}`);
    router.prefetch(`/flashcard/${nextLevelId}`);
    router.prefetch(`/speak/${nextLevelId}`);
    void dataLoader.loadData(stageName, nextFile).catch(() => {});
  }, [isMounted, stageName, config.totalLevels, completedLevelIds, router]);

  const getModeHref = (levelId: string) => {
    if (selectedMode === "game") {
      return levelId.startsWith("patterns-") ? `/play/${levelId}` : `/speak/${levelId}`;
    }
    if (selectedMode === "speaking") return `/speak/${levelId}`;
    if (selectedMode === "flashcard") return `/flashcard/${levelId}`;
    return `/learn/${levelId}`;
  };

  const modeLabel =
    selectedMode === "typing"
      ? "Typing"
      : selectedMode === "game"
        ? "Practice Game"
        : selectedMode === "speaking"
          ? "Speaking"
          : "Flashcard";

  const backHref =
    stageName === "beginner" || stageName === "intermediate" || stageName === "advanced"
      ? "/core"
      : "/dashboard";

  const backLabel =
    stageName === "beginner" || stageName === "intermediate" || stageName === "advanced"
      ? "Core এ ফিরে যান"
      : "Dashboard এ ফিরে যান";

  if (!hasSession) {
    return <div className="min-h-screen bg-[#0f0f1a]" />;
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-10">
        <section className="rounded-3xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/80 via-slate-900/70 to-[#122531]/70 p-6 shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:pb-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">
                  Vocab Speak
                </p>
                <h1 className="mt-1.5 text-2xl font-extrabold leading-tight sm:text-4xl">{config.bengali}</h1>
              </div>

              {isSpokenStage && spokenSection === "patterns" ? (
                <Link
                  href={backHref}
                  className="rounded-lg border border-white/25 bg-white/15 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:bg-white/20 whitespace-nowrap"
                >
                  {backLabel}
                </Link>
              ) : null}
            </div>

            {/* Practice Mode Selection Container (hidden on Zero-to-Spoken since every pack card has direct Flashcard + Game buttons) */}
            {!(isSpokenStage && spokenSection === "patterns") ? (
            <div className="mt-4 sm:mt-6">
              <p className="mb-3 text-xs font-bold tracking-[0.08em] text-white/90 sm:text-sm">
                মোড সিলেক্ট করুন
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2 sm:gap-3">
                {stageName === "spoken" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedMode("flashcard")}
                      className={`cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:px-4 sm:text-sm ${
                        selectedMode === "flashcard"
                          ? "border border-emerald-300/60 bg-emerald-300/30 text-emerald-50"
                          : "border border-emerald-300/30 bg-emerald-300/12 text-emerald-100 hover:bg-emerald-300/22"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-bold tracking-normal text-white">
                        <img src="/icons/premium/fav-folder-front-premium.svg" alt="Flashcard" className="h-4 w-4 sm:h-5 sm:w-5" />
                        ১. ফ্ল্যাশকার্ড
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMode("speaking")}
                      className={`cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:px-4 sm:text-sm ${
                        selectedMode === "speaking"
                          ? "border border-violet-300/60 bg-violet-300/30 text-violet-50"
                          : "border border-violet-300/30 bg-violet-300/12 text-violet-200 hover:bg-violet-300/22"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-bold tracking-normal text-white">
                        <img src="/icons/premium/megaphone-front-premium.svg" alt="Speaking" className="h-4 w-4 sm:h-5 sm:w-5" />
                        ২. স্পিকিং
                      </span>
                    </button>
                    {SHOW_TYPING_IN_SPOKEN ? (
                      <button
                        type="button"
                        onClick={() => setSelectedMode("typing")}
                        className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                          selectedMode === "typing"
                            ? "border border-cyan-200/50 bg-cyan-200/30 text-cyan-50"
                            : "border border-cyan-200/30 bg-cyan-200/12 text-cyan-100 hover:bg-cyan-200/22"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 font-bold tracking-normal text-white">
                          <img src="/icons/premium/pencil-front-premium.svg" alt="Typing" className="h-5 w-5" />
                          টাইপিং
                        </span>
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedMode("typing")}
                      className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                        selectedMode === "typing"
                          ? "border border-cyan-200/50 bg-cyan-200/30 text-cyan-50"
                          : "border border-cyan-200/30 bg-cyan-200/12 text-cyan-100 hover:bg-cyan-200/22"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 font-bold tracking-normal text-white">
                        <img src="/icons/premium/pencil-front-premium.svg" alt="Typing" className="h-5 w-5" />
                        টাইপিং
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMode("speaking")}
                      className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                        selectedMode === "speaking"
                          ? "border border-violet-300/50 bg-violet-300/30 text-violet-50"
                          : "border border-violet-300/30 bg-violet-300/12 text-violet-200 hover:bg-violet-300/22"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 font-bold tracking-normal text-white">
                        <img src="/icons/premium/megaphone-front-premium.svg" alt="Speaking" className="h-5 w-5" />
                        স্পিকিং
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMode("flashcard")}
                      className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                        selectedMode === "flashcard"
                          ? "border border-emerald-300/50 bg-emerald-300/30 text-emerald-50"
                          : "border border-emerald-300/30 bg-emerald-300/12 text-emerald-100 hover:bg-emerald-300/22"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 font-bold tracking-normal text-white">
                        <img src="/icons/premium/fav-folder-front-premium.svg" alt="Flashcard" className="h-5 w-5" />
                        ফ্ল্যাশকার্ড
                      </span>
                    </button>
                  </>
                )}
              </div>
                <Link
                  href={backHref}
                  className="rounded-lg border border-white/25 bg-white/15 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:bg-white/20 whitespace-nowrap"
                >
                  {backLabel}
                </Link>
              </div>
            </div>
            ) : null}
          </div>

          <div className="mt-8 sm:mt-10">
            {/* Clean 2-Track Switcher inside Spoken English: Zero-to-Spoken Patterns vs Real-Life Situations */}
            {isSpokenStage ? (
              <div className="mb-6">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setSpokenSection("patterns")}
                    className={`cursor-pointer rounded-2xl border p-3.5 text-left transition sm:p-4 ${
                      spokenSection === "patterns"
                        ? "border-cyan-300/65 bg-gradient-to-br from-cyan-400/20 via-emerald-400/12 to-slate-900/80 shadow-lg shadow-cyan-500/10"
                        : "border-white/15 bg-white/[0.04] hover:bg-white/[0.08]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-white sm:text-base">
                        🔥 Zero to Spoken (২০টি মূল প্যাটার্ন)
                      </span>
                      <span className="rounded-full border border-emerald-300/45 bg-emerald-400/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-200">
                        নতুনদের জন্য
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-300">
                      প্রতি প্যাকে ১০টি সহজ প্যাটার্ন · ফ্ল্যাশকার্ড ও ইন্টারঅ্যাক্টিভ গেম (বাক্য সাজানো, চ্যাট ও শূন্যস্থান)
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSpokenSection("situations");
                      if (selectedMode === "game") setSelectedMode("flashcard");
                    }}
                    className={`cursor-pointer rounded-2xl border p-3.5 text-left transition sm:p-4 ${
                      spokenSection === "situations"
                        ? "border-violet-300/65 bg-gradient-to-br from-violet-400/20 via-cyan-400/10 to-slate-900/80 shadow-lg shadow-violet-500/10"
                        : "border-white/15 bg-white/[0.04] hover:bg-white/[0.08]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-white sm:text-base">
                        🌍 Real-Life Situations (৩০টি প্যাক)
                      </span>
                      <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                        ৬০০ ফ্রেজ
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-300">
                      Doctor, Supermarket, Airport, Office, Interview-এ বাস্তব কথোপকথন
                    </p>
                  </button>
                </div>
              </div>
            ) : null}

            {showFreeNotice && !(isSpokenStage && spokenSection === "patterns") ? (
              <p className="mb-3 text-xs text-cyan-100/90">
                Level 1 সবার জন্য free। Level 2+ unlock করতে Premium payment লাগবে।
              </p>
            ) : null}

            {!isSpokenStage ? (
              <div className="mb-4 rounded-xl border border-emerald-300/25 bg-emerald-400/[0.08] px-3.5 py-2 text-xs font-bold text-emerald-100">
                🎯 নিয়ম: প্রতিটি লেভেলের Exam-এ কমপক্ষে <span className="text-emerald-300">৭০% স্কোর</span> (অথবা Typing Exam পাস) করলে পরের লেভেল আনলক হবে।
              </div>
            ) : null}

            {isSpokenStage && spokenSection === "patterns" ? (
              <>
                <div className="mb-4 rounded-xl border border-emerald-300/30 bg-emerald-400/[0.09] px-3.5 py-2.5 text-xs font-bold text-emerald-100 sm:text-sm">
                  🎯 নিয়ম: প্রতিটি প্যাকের গেমে কমপক্ষে <span className="text-emerald-300">৭০% স্কোর</span> করলে পরের প্যাকটি অটো আনলক হবে।
                </div>
                <div className="mt-2 grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                  {ZERO_TO_SPOKEN_PACKS.map((pack) => {
                    const levelId = `patterns-${pack.level}`;
                    const prevLevelId = `patterns-${pack.level - 1}`;
                    const isCompleted = completedLevelIds.has(levelId);
                    const isUnlocked = pack.level === 1 || completedLevelIds.has(prevLevelId);

                    if (!isUnlocked) {
                      return (
                        <div
                          key={levelId}
                          aria-disabled="true"
                          className="flex flex-col justify-between rounded-2xl border border-white/15 bg-gradient-to-br from-slate-500/10 to-slate-900/80 p-4 opacity-75 shadow-lg shadow-black/20"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                                Pack {pack.level} · {pack.tag}
                              </span>
                              <LockIcon />
                            </div>
                            <p className="mt-2 text-sm font-extrabold leading-snug text-slate-200 sm:text-[15px]">
                              {pack.title}
                            </p>
                            <p className="mt-1 text-xs font-semibold text-slate-400">
                              {pack.banglaSubtitle}
                            </p>
                          </div>

                          <div className="mt-3.5 border-t border-white/10 pt-3">
                            <p className="text-[11px] font-bold text-amber-200/90">
                              🔒 Pack {pack.level - 1}-এ ৭০%+ স্কোর করে আনলক করুন
                            </p>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={levelId}
                        className="group flex flex-col justify-between rounded-2xl border border-cyan-200/35 bg-gradient-to-br from-cyan-300/14 to-[#20303f]/95 p-4 shadow-lg shadow-black/20 transition hover:border-cyan-100/70"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="rounded-md border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cyan-100">
                              Pack {pack.level} · {pack.tag}
                            </span>
                            {shouldShowCompleted && isCompleted ? (
                              <span className="text-[11px] font-extrabold text-emerald-300">✓ ৭০%+ পাস</span>
                            ) : (
                              <span className="text-[10.5px] font-bold text-cyan-200">চালু আছে</span>
                            )}
                          </div>
                          <p className="mt-2 text-sm font-extrabold leading-snug text-white sm:text-[15px]">
                            {pack.title}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-emerald-300/95">
                            {pack.banglaSubtitle}
                          </p>
                        </div>

                        <div className="mt-3.5 border-t border-white/10 pt-3">
                          <p className="mb-2 text-[11px] font-semibold text-slate-300">
                            ১০টি প্যাটার্ন · ৭০%+ হলে পরের প্যাক আনলক
                          </p>
                          <div className="grid grid-cols-2 gap-1.5">
                            <Link
                              href={`/flashcard/${levelId}`}
                              className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-2.5 py-2 text-[11px] font-extrabold text-emerald-100 transition hover:bg-emerald-400/25"
                            >
                              <span>🃏</span>
                              <span>ফ্ল্যাশকার্ড</span>
                            </Link>
                            <Link
                              href={`/play/${levelId}`}
                              className="inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-2.5 py-2 text-[11px] font-extrabold text-[#0f0f1a] shadow-sm transition hover:brightness-110"
                            >
                              <span>🎮</span>
                              <span>গেম খেলুন</span>
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
            <div className="mt-2 grid grid-cols-2 gap-4 sm:gap-5 sm:grid-cols-3 lg:gap-6 lg:grid-cols-5">
              {Array.from({ length: config.totalLevels }).map((_, index) => {
                const levelNumber = index + 1;
                const levelId = `${stageName}-${levelNumber}`;
                const topicLabel = stageName === "spoken" ? spokenTopicLabels[levelNumber - 1] ?? null : null;
                const isPremiumLocked = !premiumReady
                  ? requiresPremium(levelNumber, false)
                  : !isPremium && requiresPremium(levelNumber, false);
                // Spoken: premium user-der jonyo sequential lock bypass (jekono pack
                // open). Free user-der jonyo premium lock (isPremiumLocked) thakbe.
                const isUnlocked = isSpokenStage
                  ? !isPremiumLocked
                  : !isPremiumLocked && unlockedLevelIds.has(levelId);
                const isCompleted = completedLevelIds.has(levelId);
                const cardClassName = isUnlocked
                  ? "group rounded-xl border border-cyan-200/35 bg-gradient-to-br from-cyan-300/16 to-[#2b3442]/95 p-4 shadow-lg shadow-black/20 transition hover:border-cyan-100 hover:from-cyan-300/22 hover:to-[#24384a]"
                  : isPremiumLocked
                    ? "rounded-xl border border-amber-200/35 bg-gradient-to-br from-amber-300/16 to-[#3c3026]/95 p-4 shadow-lg shadow-black/20 transition hover:border-amber-100 hover:from-amber-300/22 hover:to-[#4a2f20]"
                  : "rounded-xl border border-white/15 bg-gradient-to-br from-slate-500/10 to-slate-900/75 p-4 opacity-75";

                const cardContent = (
                  <>
                    {topicLabel ? (
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-100/90">{topicLabel}</p>
                    ) : null}
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-slate-100">Level {levelNumber}</p>
                      {!isUnlocked ? <LockIcon /> : null}
                    </div>
                    <p className="mt-3 text-xs text-slate-100">20 words</p>
                    {isPremiumLocked ? (
                      <p className="mt-1 text-[11px] font-semibold text-amber-200">Premium required</p>
                    ) : null}
                    {isCompleted ? (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-300">✓ Completed</p>
                    ) : null}
                  </>
                );

                if (isUnlocked) {
                  return (
                    <Link key={levelId} href={getModeHref(levelId)} className={cardClassName}>
                      {topicLabel ? (
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-100/90">{topicLabel}</p>
                      ) : null}
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-slate-100">Level {levelNumber}</p>
                        {shouldShowCompleted && isCompleted ? (
                          <p className="text-[11px] font-semibold text-emerald-300">✓ Completed</p>
                        ) : null}
                      </div>
                      <p className="mt-3 text-xs text-slate-100">20 words</p>
                      <p className="mt-4 inline-flex rounded-lg border border-white/25 bg-white/15 px-2 py-1 text-xs font-semibold text-slate-100">
                        Open with {modeLabel}
                      </p>
                    </Link>
                  );
                }

                if (isPremiumLocked) {
                  return (
                    <Link
                      key={levelId}
                      href="/payment"
                      onClick={() => trackMetaEvent("Lead", { content_name: `Locked Stage ${levelId}` })}
                      className={cardClassName}
                    >
                      {cardContent}
                    </Link>
                  );
                }

                return (
                  <div key={levelId} className={cardClassName} aria-disabled="true">
                    {cardContent}
                  </div>
                );
              })}
            </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
