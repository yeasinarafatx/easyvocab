"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { dataLoader } from "@/lib/dataLoader";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync, requiresPremium } from "@/lib/premium";
import { syncProgressWithCloud } from "@/lib/progressSync";
import { ZERO_TO_SPOKEN_PACKS } from "@/lib/spokenPatterns";
import { REAL_LIFE_MISSIONS } from "@/lib/spokenMissions";
import { trackMetaEvent } from "@/lib/metaPixel";

type StageName = "beginner" | "intermediate" | "advanced" | "exam" | "spoken";
type PracticeMode = "typing" | "speaking" | "flashcard" | "game";
type SpokenSection = "patterns" | "missions";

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

  const handleSelectSpokenSection = (section: SpokenSection) => {
    setSpokenSection(section);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem("vocabspeak_spoken_tab", section);
      } catch {
        // ignore
      }
      const nextUrl = section === "missions" ? "/stage/spoken?tab=missions" : "/stage/spoken";
      window.history.replaceState(null, "", nextUrl);
    }
  };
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
    if (typeof window !== "undefined" && stageName === "spoken") {
      const urlTab = new URLSearchParams(window.location.search).get("tab");
      if (urlTab === "missions" || urlTab === "patterns") {
        setSpokenSection(urlTab);
        try {
          window.sessionStorage.setItem("vocabspeak_spoken_tab", urlTab);
        } catch {
          // ignore
        }
      } else {
        try {
          const saved = window.sessionStorage.getItem("vocabspeak_spoken_tab");
          if (saved === "missions") setSpokenSection("missions");
        } catch {
          // ignore
        }
      }
    }
  }, [stageName]);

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
        for (const mission of REAL_LIFE_MISSIONS) {
          const mId = mission.slug;
          if (window.localStorage.getItem(`completed_${mId}`) === "true") {
            completed.add(mId);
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

      <main className="relative z-10 mx-auto w-full max-w-6xl px-2.5 py-4 sm:px-6 sm:py-8 lg:px-10">
        <section className="rounded-2xl border border-cyan-300/25 bg-gradient-to-b from-cyan-400/10 via-[#0a1322]/96 to-[#050811]/98 p-3.5 shadow-2xl shadow-black/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-8 lg:p-10">
          <div className="flex flex-col gap-3 border-b border-white/10 pb-4 sm:gap-4 sm:pb-7">
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-200 sm:text-xs">
                  Vocab Speak
                </p>
                <h1 className="mt-1 truncate text-xl font-extrabold leading-tight sm:mt-1.5 sm:text-4xl">{config.bengali}</h1>
              </div>

              {isSpokenStage ? (
                <Link
                  href={backHref}
                  className="shrink-0 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:bg-white/20 whitespace-nowrap sm:px-4 sm:py-2 sm:text-sm"
                >
                  ← <span className="hidden sm:inline">Dashboard</span><span className="sm:hidden">ড্যাশবোর্ড</span>
                </Link>
              ) : null}
            </div>

            {/* Practice Mode Selection Container (hidden on Spoken since both Zero-to-Spoken & Missions have direct 2-button cards) */}
            {!isSpokenStage ? (
            <div className="mt-4 sm:mt-6">
              <p className="mb-3 text-xs font-bold tracking-[0.08em] text-white/90 sm:text-sm">
                মোড সিলেক্ট করুন
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2 sm:gap-3">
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

          <div className="mt-4 sm:mt-7">
            {/* Clean Side-by-Side 2-Track Switcher on Mobile & Desktop: Zero to Spoken vs Real-Life Missions */}
            {isSpokenStage ? (
              <div className="mb-5">
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/12 bg-slate-950/65 p-1.5 sm:gap-3 sm:p-2">
                  <button
                    type="button"
                    onClick={() => handleSelectSpokenSection("patterns")}
                    className={`flex cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-left transition sm:p-4 ${
                      spokenSection === "patterns"
                        ? "border-cyan-300/65 bg-gradient-to-br from-cyan-400/22 via-emerald-400/14 to-slate-900/85 shadow-md shadow-cyan-500/10"
                        : "border-transparent bg-white/[0.03] hover:bg-white/[0.07]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-base sm:text-xl">🔥</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold sm:text-[11px] ${
                          spokenSection === "patterns"
                            ? "border border-emerald-300/45 bg-emerald-400/20 text-emerald-200"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        ২০ প্যাক
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-extrabold leading-snug text-white sm:mt-2 sm:text-base">
                      Zero to Spoken
                    </p>
                    <p className="mt-0.5 text-[10.5px] font-medium leading-snug text-slate-300 sm:text-xs">
                      ফ্ল্যাশকার্ড ও গেম
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectSpokenSection("missions")}
                    className={`flex cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-left transition sm:p-4 ${
                      spokenSection === "missions"
                        ? "border-violet-300/65 bg-gradient-to-br from-violet-400/22 via-cyan-400/12 to-slate-900/85 shadow-md shadow-violet-500/10"
                        : "border-transparent bg-white/[0.03] hover:bg-white/[0.07]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-base sm:text-xl">🎭</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold sm:text-[11px] ${
                          spokenSection === "missions"
                            ? "border border-violet-300/45 bg-violet-400/20 text-violet-100"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        ২০ মিশন
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-extrabold leading-snug text-white sm:mt-2 sm:text-base">
                      Real-Life Missions
                    </p>
                    <p className="mt-0.5 text-[10.5px] font-medium leading-snug text-slate-300 sm:text-xs">
                      বাস্তব কথা ও জোড়া মেলাও
                    </p>
                  </button>
                </div>
              </div>
            ) : null}

            {showFreeNotice && !isSpokenStage ? (
              <p className="mb-3 text-xs text-cyan-100/90">
                Level 1 সবার জন্য free। Level 2+ unlock করতে Premium payment লাগবে।
              </p>
            ) : null}

            {!isSpokenStage ? (
              <p className="mb-5 text-xs font-semibold text-emerald-200/90 sm:text-sm">
                🎯 Exam-এ <span className="font-bold text-emerald-300">৭০%+</span> স্কোরে পরের লেভেল আনলক।
              </p>
            ) : null}

            {isSpokenStage && spokenSection === "missions" ? (
              <>
                <p className="mb-4 text-xs font-semibold text-emerald-200/90 sm:text-sm">
                  🎯 ৭০%+ স্কোরে পরের মিশন আনলক।
                  {showFreeNotice ? (
                    <span className="ml-2 text-amber-200">(Mission 1 ফ্রি · ২–২০ প্রিমিয়াম)</span>
                  ) : null}
                </p>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                  {REAL_LIFE_MISSIONS.map((mission) => {
                    const isCompleted = completedLevelIds.has(mission.slug);
                    const prevSlug = `mission-${mission.id - 1}`;
                    const isPremiumLocked = !premiumReady
                      ? requiresPremium(mission.id, false)
                      : !isPremium && requiresPremium(mission.id, false);
                    const isSeqUnlocked = mission.id === 1 || completedLevelIds.has(prevSlug);

                    if (isPremiumLocked) {
                      return (
                        <Link
                          key={mission.slug}
                          href="/payment"
                          onClick={() =>
                            trackMetaEvent("Lead", { content_name: `Locked Mission ${mission.slug}` })
                          }
                          className="group flex h-full flex-col justify-between rounded-2xl border border-amber-300/30 bg-gradient-to-br from-amber-300/12 to-[#2e271f]/90 p-4 transition hover:border-amber-200/65"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-md border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-amber-200">
                                {mission.emoji} Mission {mission.id}
                              </span>
                              <LockIcon />
                            </div>
                            <h3 className="mt-2.5 text-[15px] font-extrabold leading-snug text-white">
                              {mission.title}
                            </h3>
                            <p className="mt-1 text-xs font-semibold text-amber-200/85">
                              {mission.banglaSubtitle}
                            </p>
                          </div>

                          <div className="mt-4 rounded-xl border border-amber-300/40 bg-amber-400/15 py-2 text-center text-[11px] font-extrabold text-amber-100 transition group-hover:bg-amber-400/25">
                            👑 প্রিমিয়াম আনলক
                          </div>
                        </Link>
                      );
                    }

                    if (!isSeqUnlocked) {
                      return (
                        <div
                          key={mission.slug}
                          aria-disabled="true"
                          className="flex h-full flex-col justify-between rounded-2xl border border-white/12 bg-gradient-to-br from-slate-500/8 to-slate-900/75 p-4 opacity-60"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                                {mission.emoji} Mission {mission.id}
                              </span>
                              <LockIcon />
                            </div>
                            <h3 className="mt-2.5 text-[15px] font-extrabold leading-snug text-slate-200">
                              {mission.title}
                            </h3>
                            <p className="mt-1 text-xs font-medium text-slate-400">
                              {mission.banglaSubtitle}
                            </p>
                          </div>

                          <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] py-2 text-center text-[11px] font-bold text-slate-400">
                            🔒 লকড
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={mission.slug}
                        className="group flex h-full flex-col justify-between rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/16 via-[#0c192b]/95 to-[#060912]/98 p-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:-translate-y-0.5 hover:border-cyan-200/70"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-md border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-cyan-100">
                              {mission.emoji} Mission {mission.id}
                            </span>
                            {shouldShowCompleted && isCompleted ? (
                              <span className="rounded-full border border-emerald-300/40 bg-emerald-400/15 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-300">
                                ✓ পাস
                              </span>
                            ) : null}
                          </div>

                          <h3 className="mt-2.5 text-[15px] font-extrabold leading-snug text-white">
                            {mission.title}
                          </h3>
                          <p className="mt-1 text-xs font-semibold text-emerald-300">
                            {mission.banglaSubtitle}
                          </p>
                        </div>

                        <div className="mt-4">
                          <Link
                            href={`/mission/${mission.slug}`}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-3 py-2 text-xs font-extrabold text-[#0f0f1a] shadow-sm transition hover:brightness-110"
                          >
                            <span>🪜</span>
                            <span>শুরু করুন →</span>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : isSpokenStage && spokenSection === "patterns" ? (
              <>
                <p className="mb-4 text-xs font-semibold text-emerald-200/90 sm:text-sm">
                  🎯 গেমে <span className="font-bold text-emerald-300">৭০%+</span> পেলেই পরের প্যাক আনলক।
                </p>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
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
                          className="flex h-full flex-col justify-between rounded-2xl border border-white/12 bg-gradient-to-br from-slate-500/8 to-slate-900/75 p-4 opacity-60"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                                Pack {pack.level}
                              </span>
                              <LockIcon />
                            </div>
                            <h3 className="mt-2.5 text-[15px] font-extrabold leading-snug text-slate-200">
                              {pack.title}
                            </h3>
                            <p className="mt-1 text-xs font-medium text-slate-400">
                              {pack.banglaSubtitle}
                            </p>
                          </div>

                          <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] py-2 text-center text-[11px] font-bold text-slate-400">
                            🔒 লকড
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={levelId}
                        className="group flex h-full flex-col justify-between rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/16 via-[#0c192b]/95 to-[#060912]/98 p-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:-translate-y-0.5 hover:border-cyan-200/70"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-md border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-cyan-100">
                              Pack {pack.level}
                            </span>
                            {shouldShowCompleted && isCompleted ? (
                              <span className="rounded-full border border-emerald-300/40 bg-emerald-400/15 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-300">
                                ✓ পাস
                              </span>
                            ) : null}
                          </div>

                          <h3 className="mt-2.5 text-[15px] font-extrabold leading-snug text-white">
                            {pack.title}
                          </h3>
                          <p className="mt-1 text-xs font-semibold text-emerald-300">
                            {pack.banglaSubtitle}
                          </p>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <Link
                            href={`/flashcard/${levelId}`}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-2 py-2 text-[11px] font-extrabold text-emerald-100 transition hover:bg-emerald-400/25"
                          >
                            <span>🃏</span>
                            <span>ফ্ল্যাশকার্ড</span>
                          </Link>
                          <Link
                            href={`/play/${levelId}`}
                            className="inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-2 py-2 text-[11px] font-extrabold text-[#0f0f1a] shadow-sm transition hover:brightness-110"
                          >
                            <span>🎮</span>
                            <span>গেম</span>
                          </Link>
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
                  ? "group rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/16 via-[#0c192b]/95 to-[#060912]/98 p-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:-translate-y-0.5 hover:border-cyan-200/70 hover:from-cyan-400/24"
                  : isPremiumLocked
                    ? "rounded-2xl border border-amber-300/35 bg-gradient-to-b from-amber-400/16 via-[#1d170f]/95 to-[#060912]/98 p-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:-translate-y-0.5 hover:border-amber-200/70"
                  : "rounded-2xl border border-white/12 bg-gradient-to-b from-white/[0.05] via-[#0c1220]/90 to-[#060912]/95 p-4 opacity-70 shadow-inner";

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
