"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { dataLoader } from "@/lib/dataLoader";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync, requiresPremium } from "@/lib/premium";
import { syncProgressWithCloud } from "@/lib/progressSync";
import { trackMetaEvent } from "@/lib/metaPixel";

type StageName = "beginner" | "intermediate" | "advanced" | "exam" | "spoken";
type PracticeMode = "typing" | "speaking" | "flashcard";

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

  // Set default mode based on stage
  useEffect(() => {
    if (stageName === "spoken") {
      setSelectedMode("speaking");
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
            : typingCompleted;

        if (isCompletedForMode) {
          completed.add(levelId);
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
    if (selectedMode === "speaking") return `/speak/${levelId}`;
    if (selectedMode === "flashcard") return `/flashcard/${levelId}`;
    return `/learn/${levelId}`;
  };

  const modeLabel =
    selectedMode === "typing"
      ? "Typing"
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
          <div className="flex flex-col gap-4 border-b border-white/10 pb-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">
                Vocab Speak
              </p>
              <h1 className="mt-2 text-3xl font-extrabold leading-tight sm:text-4xl">{config.bengali}</h1>
            </div>

            {/* Practice Mode Selection Container */}
            <div className="mt-6">
              <p className="mb-3 text-xs font-bold tracking-[0.08em] text-white/90 sm:text-sm">
                মোড সিলেক্ট করুন
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2 sm:gap-3">
                {stageName === "spoken" ? (
                  <>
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
          </div>

          <div className="mt-10">
            {showFreeNotice ? (
              <p className="mb-4 text-xs text-cyan-100/90">
                Level 1 সবার জন্য free। Level 2+ unlock করতে Premium payment লাগবে।
              </p>
            ) : null}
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
          </div>
        </section>
      </main>
    </div>
  );
}
