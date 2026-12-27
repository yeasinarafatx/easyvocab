"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import ExamQuitModal from "@/components/ExamQuitModal";
import PremiumLockedNotice from "@/components/PremiumLockedNotice";
import SaveWordButton from "@/components/SaveWordButton";
import { trackModuleActivity } from "@/lib/activityTracker";
import {
  playBanglaMeaning,
  preloadBanglaAudio,
  preloadBanglaTexts,
  stopBanglaAudio,
} from "@/lib/banglaAudio";
import {
  playEnglishWord,
  preloadEnglishAudio,
  stopEnglishAudio,
} from "@/lib/englishAudio";
import {
  fetchPremiumSnapshot,
  getCachedPremiumSnapshotSync,
  requiresPremium,
} from "@/lib/premium";
import { saveLevelProgress } from "@/lib/progressSync";
import { playSound } from "@/lib/sounds";
import { recordWeakWord } from "@/lib/weakWords";
import {
  getMissionMetaById,
  TOTAL_REAL_LIFE_MISSIONS,
  type MissionStep,
} from "@/lib/spokenMissions";

type MissionTab = "flashcard" | "match" | "done";
type CardMode = "english-to-bangla" | "bangla-to-english";

function randomShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export default function MissionPage() {
  const params = useParams<{ missionId: string }>();
  const router = useRouter();
  const [quitOpen, setQuitOpen] = useState(false);
  const missionId = params?.missionId ?? "mission-1";
  const match = missionId.match(/^mission-(\d{1,2})$/);
  const missionNum = match ? Math.min(TOTAL_REAL_LIFE_MISSIONS, Math.max(1, Number(match[1]))) : 1;
  const levelFile = `level_${String(missionNum).padStart(2, "0")}`;
  const meta = getMissionMetaById(missionNum);

  const needsPremium = requiresPremium(missionNum, false);
  const initialSnap = getCachedPremiumSnapshotSync();
  const [accessReady, setAccessReady] = useState(() => !needsPremium || Boolean(initialSnap?.hasSession));
  const [hasSession, setHasSession] = useState(() => Boolean(initialSnap?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialSnap?.isPremium));
  const [isPrevLocked, setIsPrevLocked] = useState(false);

  const [steps, setSteps] = useState<MissionStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // 2 Freely-Clickable Tabs: "flashcard" (3D ফ্ল্যাশকার্ড) & "match" (জোড়া মেলাও) + "done"
  const [tab, setTab] = useState<MissionTab>("flashcard");
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);

  // Tab 1: World-Class 3D Flip Flashcard state
  const [cardIndex, setCardIndex] = useState(0);
  const [cardMode, setCardMode] = useState<CardMode>("english-to-bangla");
  const [isFlipped, setIsFlipped] = useState(false);
  const [slideDirection, setSlideDirection] = useState<"none" | "next" | "prev">("none");
  const [autoSound, setAutoSound] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = window.localStorage.getItem("vocabspeak_mission_autosound");
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  // Tab 2: Compact 5 + 5 Tap-to-Match state
  const [matchBoard, setMatchBoard] = useState<0 | 1>(0);
  const [matchLeftOrder, setMatchLeftOrder] = useState<number[]>([]);
  const [matchRightOrder, setMatchRightOrder] = useState<number[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [selectedRight, setSelectedRight] = useState<number | null>(null);
  const [matchedSet, setMatchedSet] = useState<Set<number>>(new Set());
  const [wrongPair, setWrongPair] = useState<{ left: number; right: number } | null>(null);

  // Match Accuracy Score (70%+ passes & unlocks next mission)
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctMatches, setCorrectMatches] = useState(0);

  const seqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const completedSavedRef = useRef(false);

  useEffect(() => {
    let active = true;
    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      setHasSession(snap.hasSession);
      setIsPremium(snap.isPremium);
      setAccessReady(true);
    });

    if (typeof window !== "undefined") {
      if (missionNum > 1) {
        const prevDone =
          window.localStorage.getItem(`completed_mission-${missionNum - 1}`) === "true";
        setIsPrevLocked(!prevDone);
      } else {
        setIsPrevLocked(false);
      }
    }

    return () => {
      active = false;
    };
  }, [missionNum]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      const preferred =
        voices.find(
          (v) =>
            v.lang === "en-US" &&
            (v.voiceURI.toLowerCase().includes("female") || v.name.toLowerCase().includes("samantha"))
        ) ||
        voices.find((v) => v.lang === "en-US") ||
        null;
      setSelectedVoiceURI(preferred?.voiceURI ?? null);
    };
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const stopAllAudio = useCallback(() => {
    seqRef.current += 1;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    stopBanglaAudio();
    stopEnglishAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    return () => stopAllAudio();
  }, [stopAllAudio]);

  useEffect(() => {
    if (steps.length === 0) return;
    const indices = steps.map((_, idx) => idx);
    preloadEnglishAudio("missions", levelFile, indices);
    preloadBanglaAudio("missions", levelFile, indices);
    // Warm Bangla fallback blobs too so localhost & fallback playback has 0ms lag
    preloadBanglaTexts(steps.map((s) => s.replyBn));
  }, [steps, levelFile]);

  const speakEn = useCallback(
    (idx: number, text: string, onEnded?: () => void) => {
      playEnglishWord({
        stage: "missions",
        file: levelFile,
        index: idx,
        text,
        rate: 1.18,
        voiceURI: selectedVoiceURI,
        onEnded,
      });
    },
    [levelFile, selectedVoiceURI]
  );

  const speakBn = useCallback(
    (idx: number, text: string, onEnded?: () => void) => {
      playBanglaMeaning({
        stage: "missions",
        file: levelFile,
        index: idx,
        text,
        onEnded,
      });
    },
    [levelFile]
  );

  const speakEnThenBn = useCallback(
    (idx: number, enText: string, bnText: string) => {
      stopAllAudio();
      const mySeq = seqRef.current;
      speakEn(idx, enText, () => {
        if (seqRef.current !== mySeq) return;
        timerRef.current = window.setTimeout(() => {
          if (seqRef.current !== mySeq) return;
          speakBn(idx, bnText);
        }, 15);
      });
    },
    [stopAllAudio, speakEn, speakBn]
  );

  const setupMatchBoard = useCallback((board: 0 | 1, totalSteps: number) => {
    const start = board * 5;
    const end = Math.min(start + 5, totalSteps);
    const indices = Array.from({ length: Math.max(0, end - start) }, (_, i) => start + i);
    setMatchBoard(board);
    setMatchLeftOrder(randomShuffle(indices));
    setMatchRightOrder(randomShuffle(indices));
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedSet(new Set());
    setWrongPair(null);
  }, []);

  const resetMatchGame = useCallback(
    (totalSteps: number) => {
      stopAllAudio();
      setTotalAttempts(0);
      setCorrectMatches(0);
      completedSavedRef.current = false;
      setupMatchBoard(0, totalSteps);
    },
    [stopAllAudio, setupMatchBoard]
  );

  // Fetch mission JSON
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    void fetch(`/api/missions/mission-${missionNum}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("মিশন ডাটা লোড করা যায়নি");
        return (await res.json()) as MissionStep[];
      })
      .then((data) => {
        if (!active) return;
        setSteps(data);
        setTab("flashcard");
        setCardIndex(0);
        setIsFlipped(false);
        setSlideDirection("none");
        resetMatchGame(data.length);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "ডাটা লোড করতে সমস্যা হয়েছে");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [missionNum, resetMatchGame]);

  const toggleAutoSound = () => {
    setAutoSound((prev) => {
      const next = !prev;
      if (!next) stopAllAudio();
      try {
        window.localStorage.setItem("vocabspeak_mission_autosound", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Flashcard Flip: always silent (no auto voice on flip — Bangla plays only when user taps বাংলা)
  const handleFlip = useCallback(() => {
    if (!steps[cardIndex]) return;
    playSound("swipe");
    setIsFlipped((prev) => !prev);
  }, [steps, cardIndex]);

  const handleGoPrev = useCallback(() => {
    if (cardIndex <= 0) return;
    stopAllAudio();
    playSound("prev");
    const prevIdx = Math.max(0, cardIndex - 1);
    setSlideDirection("prev");
    setIsFlipped(false);
    setCardIndex(prevIdx);
    if (autoSound && steps[prevIdx]) {
      speakEn(prevIdx, steps[prevIdx].replyEn);
    }
  }, [cardIndex, steps, autoSound, stopAllAudio, speakEn]);

  const handleGoNext = useCallback(() => {
    stopAllAudio();
    if (cardIndex < steps.length - 1) {
      playSound("next");
      const nextIdx = cardIndex + 1;
      setSlideDirection("next");
      setIsFlipped(false);
      setCardIndex(nextIdx);
      const nextStep = steps[nextIdx];
      if (autoSound && nextStep) {
        speakEn(nextIdx, nextStep.replyEn);
      }
    } else {
      playSound("next");
      setTab("match");
    }
  }, [cardIndex, steps, autoSound, stopAllAudio, speakEn]);

  // Keyboard shortcuts for Flashcard tab (Space = Flip, Left/Right = Prev/Next)
  useEffect(() => {
    if (typeof window === "undefined" || tab !== "flashcard" || steps.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        handleFlip();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleGoNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleGoPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tab, steps.length, handleFlip, handleGoNext, handleGoPrev]);

  // Match Pair Evaluation
  const evaluatePair = useCallback(
    (leftIdx: number, rightIdx: number) => {
      setTotalAttempts((prev) => prev + 1);
      if (leftIdx === rightIdx) {
        setCorrectMatches((prev) => prev + 1);
        playSound("swipe");
        const step = steps[leftIdx];
        if (step) {
          speakEnThenBn(leftIdx, step.replyEn, step.replyBn);
        }

        const nextMatched = new Set(matchedSet);
        nextMatched.add(leftIdx);
        setMatchedSet(nextMatched);
        setSelectedLeft(null);
        setSelectedRight(null);
        setWrongPair(null);

        const expectedCount = Math.min(5, steps.length - matchBoard * 5);
        if (nextMatched.size >= expectedCount) {
          timerRef.current = window.setTimeout(() => {
            if (matchBoard === 0 && steps.length > 5) {
              playSound("next");
              setupMatchBoard(1, steps.length);
            } else {
              setTab("done");
            }
          }, 650);
        }
      } else {
        playSound("prev");
        const missed = steps[leftIdx];
        if (missed) {
          recordWeakWord({
            stage: "mission",
            file: levelFile,
            wordIndex: leftIdx,
            word: missed.replyEn,
            bangla: missed.replyBn,
            sourceMode: "flashcard",
          });
        }
        setWrongPair({ left: leftIdx, right: rightIdx });
        timerRef.current = window.setTimeout(() => {
          setSelectedLeft(null);
          setSelectedRight(null);
          setWrongPair(null);
        }, 380);
      }
    },
    [steps, matchedSet, matchBoard, speakEnThenBn, setupMatchBoard, levelFile]
  );

  const handleTapLeft = (idx: number) => {
    if (matchedSet.has(idx) || wrongPair) return;
    playSound("next");
    if (selectedRight !== null) {
      setSelectedLeft(idx);
      evaluatePair(idx, selectedRight);
    } else {
      setSelectedLeft((prev) => (prev === idx ? null : idx));
    }
  };

  const handleTapRight = (idx: number) => {
    if (matchedSet.has(idx) || wrongPair) return;
    playSound("next");
    if (selectedLeft !== null) {
      setSelectedRight(idx);
      evaluatePair(selectedLeft, idx);
    } else {
      setSelectedRight((prev) => (prev === idx ? null : idx));
    }
  };

  const accuracy = totalAttempts > 0 ? Math.round((correctMatches / totalAttempts) * 100) : 100;
  const passedMission = accuracy >= 70;
  const nextMissionNum = missionNum < TOTAL_REAL_LIFE_MISSIONS ? missionNum + 1 : null;

  useEffect(() => {
    if (tab !== "done" || completedSavedRef.current) return;
    completedSavedRef.current = true;
    trackModuleActivity("speak");

    if (passedMission) {
      playSound("winner");
      const now = Date.now();
      const idKey = `mission-${missionNum}`;
      try {
        window.localStorage.setItem(`completed_${idKey}`, "true");
        window.localStorage.setItem(`study_timestamp_${idKey}`, String(now));
      } catch {
        // ignore
      }
      void saveLevelProgress(idKey, { completed: true, studiedAtMs: now });
    } else {
      playSound("prev");
    }
  }, [tab, passedMission, missionNum]);

  const switchTab = (nextTab: "flashcard" | "match") => {
    stopAllAudio();
    if (nextTab === "match" && tab === "done") {
      resetMatchGame(steps.length);
    }
    setTab(nextTab);
  };

  if (needsPremium && !accessReady) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">অ্যাক্সেস যাচাই হচ্ছে...</p>
      </div>
    );
  }

  if (needsPremium && !hasSession) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-cyan-200/25 bg-slate-900/90 p-6 text-center shadow-2xl">
          <p className="text-3xl">{meta?.emoji ?? "🎭"}</p>
          <h1 className="mt-2 text-xl font-extrabold text-white">Mission {missionNum}-এর জন্য Login করুন</h1>
          <div className="mt-5 flex justify-center gap-2.5">
            <Link
              href={`/login?redirect=${encodeURIComponent(`/mission/mission-${missionNum}`)}`}
              className="inline-flex rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
            >
              Login করুন
            </Link>
            <Link
              href="/stage/spoken?tab=missions"
              className="inline-flex rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-slate-100"
            >
              ← ফিরে যান
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (needsPremium && !isPremium) {
    return (
      <PremiumLockedNotice message="Mission 2 থেকে 20 (Sports Coaching, Job Interview, Freelancing, Airport সহ) আনলক করতে প্রিমিয়াম অ্যাক্টিভ করুন।" />
    );
  }

  if (isPrevLocked) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-amber-300/35 bg-slate-900/90 p-6 text-center shadow-2xl">
          <p className="text-3xl">🔒</p>
          <h1 className="mt-2 text-xl font-extrabold text-white">
            Mission {missionNum} এখনো লক করা আছে
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            আগে <strong className="text-amber-200">Mission {missionNum - 1}</strong>-এ{" "}
            <strong className="text-emerald-300">৭০%+ স্কোর</strong> করলেই এটি আনলক হবে।
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              href={`/mission/mission-${missionNum - 1}`}
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
            >
              Mission {missionNum - 1} শুরু করুন →
            </Link>
            <Link
              href="/stage/spoken?tab=missions"
              className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-slate-100"
            >
              ← সব মিশন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">মিশন লোড হচ্ছে...</p>
      </div>
    );
  }

  if (loadError || steps.length === 0) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <div className="rounded-2xl border border-rose-300/30 bg-rose-500/10 p-6 text-center">
          <p className="text-sm text-rose-100">{loadError || "মিশন ডাটা পাওয়া যায়নি।"}</p>
          <Link
            href="/stage/spoken?tab=missions"
            className="mt-4 inline-flex rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold"
          >
            ← ফিরে যান
          </Link>
        </div>
      </div>
    );
  }

  const activeCard = steps[cardIndex];
  const frontLabel = cardMode === "english-to-bangla" ? "English Phrase" : "বাংলা অর্থ";
  const backLabel = cardMode === "english-to-bangla" ? "বাংলা অর্থ" : "English Phrase";
  const frontValue = cardMode === "english-to-bangla" ? activeCard?.replyEn : activeCard?.replyBn;
  const backValue = cardMode === "english-to-bangla" ? activeCard?.replyBn : activeCard?.replyEn;

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col justify-center px-2.5 py-3.5 sm:px-6 sm:py-7">
        <section className="w-full rounded-2xl border border-emerald-300/30 bg-gradient-to-b from-emerald-400/14 via-[#0c1c21]/95 to-[#070b14]/98 px-3 py-3.5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-6">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2.5">
            {tab === "match" ? (
              <button
                type="button"
                onClick={() => setQuitOpen(true)}
                className="shrink-0 cursor-pointer rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:px-3.5 sm:py-2"
              >
                ← মিশন
              </button>
            ) : (
              <Link
                href="/stage/spoken?tab=missions"
                onClick={stopAllAudio}
                className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:px-3.5 sm:py-2"
              >
                ← মিশন
              </Link>
            )}

            <p className="min-w-0 truncate text-center text-xs font-extrabold text-white sm:text-sm">
              {meta?.emoji} Mission {missionNum}: {meta?.title}
            </p>

            <span className="shrink-0 rounded-lg border border-white/15 bg-white/8 px-2 py-1 text-[11px] font-bold text-slate-300">
              {tab === "flashcard"
                ? `${cardIndex + 1}/${steps.length}`
                : tab === "match"
                  ? `${matchBoard + 1}/2`
                  : "✓"}
            </span>
          </div>

          {/* 2 Freely-Clickable Tabs: 1. ফ্ল্যাশকার্ড | 2. জোড়া মেলাও */}
          <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 p-1">
            <button
              type="button"
              onClick={() => switchTab("flashcard")}
              className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                tab === "flashcard"
                  ? "bg-emerald-400/25 text-emerald-100 shadow-sm"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              🃏 ১. ফ্ল্যাশকার্ড
            </button>
            <button
              type="button"
              onClick={() => switchTab("match")}
              className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                tab === "match" || tab === "done"
                  ? "bg-gradient-to-r from-cyan-300 to-emerald-300 text-[#0f0f1a] shadow-sm"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              🔗 ২. জোড়া মেলাও
            </button>
          </div>

          {/* ================================================================
              TAB 1: SILKY 3D STACKED FLIP FLASHCARD
             ================================================================ */}
          {tab === "flashcard" && activeCard ? (
            <div className="mt-3.5">
              {/* Mode + Audio Row — Clean Single/Compact Wrap on 320px-430px Phones */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                <div className="flex items-center gap-0.5 rounded-xl border border-white/15 bg-white/10 p-0.5 sm:gap-1 sm:p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSlideDirection("none");
                      setCardMode("english-to-bangla");
                      setIsFlipped(false);
                    }}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-bold transition sm:px-2.5 sm:text-xs ${
                      cardMode === "english-to-bangla"
                        ? "bg-cyan-300/25 text-cyan-100"
                        : "text-slate-200 hover:bg-white/12"
                    }`}
                  >
                    EN→BN
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSlideDirection("none");
                      setCardMode("bangla-to-english");
                      setIsFlipped(false);
                    }}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-bold transition sm:px-2.5 sm:text-xs ${
                      cardMode === "bangla-to-english"
                        ? "bg-emerald-300/25 text-emerald-100"
                        : "text-slate-200 hover:bg-white/12"
                    }`}
                  >
                    BN→EN
                  </button>
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={toggleAutoSound}
                    aria-pressed={autoSound}
                    title={autoSound ? "অটো সাউন্ড বন্ধ করুন" : "অটো সাউন্ড চালু করুন"}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border px-2 text-[10.5px] font-bold transition-colors sm:h-9 sm:px-3 sm:text-xs ${
                      autoSound
                        ? "border-cyan-300/45 bg-cyan-400/18 text-cyan-100 hover:bg-cyan-400/28"
                        : "border-white/15 bg-white/8 text-slate-400 hover:bg-white/15"
                    }`}
                  >
                    <span>{autoSound ? "🔊" : "🔇"}</span>
                    <span>অটো</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopAllAudio();
                      speakEn(cardIndex, activeCard.replyEn);
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-white/20 bg-white/12 px-2 text-[11px] font-bold text-white transition-colors hover:bg-white/20 sm:h-9 sm:px-3 sm:text-xs"
                  >
                    <img src="/icons/premium/megaphone-front-premium.svg" alt="EN" className="h-3.5 w-3.5" />
                    <span>EN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopAllAudio();
                      speakBn(cardIndex, activeCard.replyBn);
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-2 text-[11px] font-bold text-emerald-200 transition-colors hover:bg-emerald-400/25 sm:h-9 sm:px-3 sm:text-xs"
                  >
                    <img src="/icons/premium/megaphone-front-premium.svg" alt="BN" className="h-3.5 w-3.5" />
                    <span>বাংলা</span>
                  </button>
                  <SaveWordButton
                    mini
                    wordData={{
                      stage: "missions",
                      file: levelFile,
                      wordIndex: cardIndex,
                      word: activeCard.replyEn,
                      bangla: activeCard.replyBn,
                    }}
                  />
                </div>
              </div>

              {/* 3D Stacked Deck */}
              <div className="relative mt-4 pb-6">
                {cardIndex < steps.length - 2 ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-7 bottom-0 h-14 rounded-b-2xl border border-cyan-300/22 bg-gradient-to-b from-[#132536]/80 to-[#0e1c2b]/90 shadow-lg shadow-black/30 sm:inset-x-10 sm:rounded-b-3xl"
                  />
                ) : null}

                {cardIndex < steps.length - 1 ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3.5 bottom-3 h-16 rounded-b-2xl border border-cyan-300/32 bg-gradient-to-b from-[#183044]/95 to-[#122536]/95 shadow-xl shadow-black/35 sm:inset-x-5 sm:bottom-3.5 sm:rounded-b-3xl"
                  />
                ) : null}

                <div
                  key={`${missionId}-${cardIndex}-${cardMode}`}
                  className={`fc-scene relative z-10 cursor-pointer select-none ${
                    slideDirection === "next"
                      ? "fc-slide-next"
                      : slideDirection === "prev"
                        ? "fc-slide-prev"
                        : ""
                  }`}
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    if (!t) return;
                    touchStartRef.current = { x: t.clientX, y: t.clientY };
                    didSwipeRef.current = false;
                  }}
                  onTouchEnd={(e) => {
                    const start = touchStartRef.current;
                    const t = e.changedTouches[0];
                    touchStartRef.current = null;
                    if (!start || !t) return;
                    const dx = t.clientX - start.x;
                    const dy = t.clientY - start.y;
                    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                      didSwipeRef.current = true;
                      if (dx < 0) handleGoNext();
                      else handleGoPrev();
                    }
                  }}
                  onClick={() => {
                    if (didSwipeRef.current) {
                      didSwipeRef.current = false;
                      return;
                    }
                    handleFlip();
                  }}
                >
                  <div className={`fc-card relative grid w-full ${isFlipped ? "fc-card-flipped" : ""}`}>
                    {/* FRONT FACE */}
                    <div
                      className={`fc-face col-start-1 row-start-1 flex min-h-[215px] w-full flex-col items-center justify-center rounded-2xl border border-cyan-300/30 bg-gradient-to-br from-[#193042] via-[#142333] to-[#132b34] p-5 text-center shadow-2xl shadow-black/40 sm:min-h-[260px] sm:rounded-3xl sm:p-7 ${
                        isFlipped ? "pointer-events-none" : ""
                      }`}
                    >
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-cyan-200/90 sm:text-xs">
                        {frontLabel}
                      </p>
                      <h1
                        className={`mt-3 break-words text-2xl font-extrabold leading-tight sm:text-4xl ${
                          cardMode === "bangla-to-english" ? "text-emerald-300" : "text-slate-50"
                        }`}
                      >
                        {frontValue}
                      </h1>
                      <p className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-slate-200">
                        <span>🔄</span>
                        <span>ট্যাপ করে ফ্লিপ করুন</span>
                        <span className="hidden text-slate-400 sm:inline">· Space</span>
                      </p>
                    </div>

                    {/* BACK FACE */}
                    <div
                      className={`fc-face-back col-start-1 row-start-1 flex min-h-[215px] w-full flex-col items-center justify-center rounded-2xl border border-emerald-300/40 bg-gradient-to-br from-[#16383d] via-[#152d38] to-[#13323a] p-5 text-center shadow-2xl shadow-black/40 sm:min-h-[260px] sm:rounded-3xl sm:p-7 ${
                        !isFlipped ? "pointer-events-none" : ""
                      }`}
                    >
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-emerald-200 sm:text-xs">
                        {backLabel}
                      </p>
                      <h1 className="mt-2.5 break-words text-2xl font-extrabold leading-tight text-emerald-300 sm:text-4xl">
                        {backValue}
                      </h1>
                      {activeCard.phonetic ? (
                        <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
                          {activeCard.phonetic}
                        </p>
                      ) : null}
                      {activeCard.tipBn ? (
                        <p className="mt-3 max-w-md rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-1.5 text-[11.5px] font-semibold text-amber-100">
                          💡 {activeCard.tipBn}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>

              {/* Navigation Buttons */}
              <div className="mt-1 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={cardIndex === 0}
                  onClick={handleGoPrev}
                  className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-bold text-slate-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  onClick={handleGoNext}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-3 text-xs font-extrabold text-[#0f0f1a] shadow-lg transition hover:brightness-110 sm:text-sm"
                >
                  {cardIndex < steps.length - 1 ? "Next →" : "🔗 জোড়া মেলাও →"}
                </button>
              </div>
            </div>
          ) : null}

          {/* ================================================================
              TAB 2: COMPACT 5 + 5 TAP-TO-MATCH PAIRS
             ================================================================ */}
          {tab === "match" ? (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-cyan-200">
                  🔗 বাংলা ↔ ইংরেজি জোড়া মেলাও
                </p>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                  বোর্ড {matchBoard + 1} / {steps.length > 5 ? 2 : 1}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                {/* Left: Compact Bangla */}
                <div className="space-y-1.5">
                  {matchLeftOrder.map((idx) => {
                    const st = steps[idx];
                    if (!st) return null;
                    const isMatched = matchedSet.has(idx);
                    const isSelected = selectedLeft === idx;
                    const isWrong = wrongPair?.left === idx;

                    let cls =
                      "border-white/15 bg-slate-800/85 text-emerald-200 hover:border-cyan-300/50 hover:bg-slate-800";
                    if (isMatched) {
                      cls = "border-emerald-300/25 bg-emerald-400/10 text-emerald-300/40 opacity-45 cursor-default";
                    } else if (isWrong) {
                      cls = "border-rose-400 bg-rose-500/25 text-rose-100";
                    } else if (isSelected) {
                      cls = "border-cyan-300 bg-cyan-400/25 text-white ring-1 ring-cyan-300/60";
                    }

                    return (
                      <button
                        key={`L-${idx}`}
                        type="button"
                        disabled={isMatched}
                        onClick={() => handleTapLeft(idx)}
                        className={`flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-b-2 px-2 py-1.5 text-center text-[11.5px] font-bold leading-snug transition active:scale-[0.98] sm:min-h-[48px] sm:px-3 sm:text-[13px] ${cls}`}
                      >
                        {isMatched ? "✓ " : ""}
                        {st.replyBn}
                      </button>
                    );
                  })}
                </div>

                {/* Right: Compact English */}
                <div className="space-y-1.5">
                  {matchRightOrder.map((idx) => {
                    const st = steps[idx];
                    if (!st) return null;
                    const isMatched = matchedSet.has(idx);
                    const isSelected = selectedRight === idx;
                    const isWrong = wrongPair?.right === idx;

                    let cls =
                      "border-white/15 bg-slate-800/85 text-white hover:border-cyan-300/50 hover:bg-slate-800";
                    if (isMatched) {
                      cls = "border-emerald-300/25 bg-emerald-400/10 text-emerald-200/40 opacity-45 cursor-default";
                    } else if (isWrong) {
                      cls = "border-rose-400 bg-rose-500/25 text-rose-100";
                    } else if (isSelected) {
                      cls = "border-cyan-300 bg-cyan-400/25 text-white ring-1 ring-cyan-300/60";
                    }

                    return (
                      <button
                        key={`R-${idx}`}
                        type="button"
                        disabled={isMatched}
                        onClick={() => handleTapRight(idx)}
                        className={`flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-b-2 px-2 py-1.5 text-center text-[11.5px] font-extrabold leading-snug transition active:scale-[0.98] sm:min-h-[48px] sm:px-3 sm:text-[13px] ${cls}`}
                      >
                        {st.replyEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {/* ================================================================
              COMPLETION SCREEN
             ================================================================ */}
          {tab === "done" ? (
            <div
              className={`mt-5 rounded-2xl border p-5 text-center sm:p-7 ${
                passedMission
                  ? "border-emerald-300/35 bg-gradient-to-br from-emerald-400/15 via-cyan-400/10 to-slate-950/75"
                  : "border-amber-300/40 bg-gradient-to-br from-amber-400/15 via-rose-400/10 to-slate-950/75"
              }`}
            >
              <p className="text-4xl">{passedMission ? "🏆" : "🎯"}</p>
              <h1 className="mt-2.5 text-2xl font-black text-white sm:text-3xl">
                {passedMission ? `${meta?.emoji} Mission ${missionNum} Cleared!` : "আরেকটু চেষ্টা করুন!"}
              </h1>
              <p className={`mt-1.5 text-xs font-semibold sm:text-sm ${passedMission ? "text-emerald-200" : "text-amber-200"}`}>
                {passedMission
                  ? nextMissionNum
                    ? `স্কোর ${accuracy}% — +১০টি কথা প্রগ্রেসে যোগ হয়েছে ও Mission ${nextMissionNum} আনলক!`
                    : `স্কোর ${accuracy}% — সব ২০টি মিশন সম্পন্ন হয়েছে!`
                  : `পরের মিশন আনলক করতে কমপক্ষে ৭০% স্কোর লাগবে (আপনার স্কোর: ${accuracy}%)।`}
              </p>

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                {passedMission && nextMissionNum ? (
                  <Link
                    href={`/mission/mission-${nextMissionNum}`}
                    className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-lg transition hover:brightness-110"
                  >
                    পরের মিশন (Mission {nextMissionNum}) →
                  </Link>
                ) : null}

                <button
                  type="button"
                  onClick={() => {
                    resetMatchGame(steps.length);
                    setTab("match");
                  }}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-5 py-3 text-xs font-extrabold text-cyan-100 hover:bg-cyan-400/25 sm:text-sm"
                >
                  🔄 আবার মেলাও
                </button>

                <Link
                  href="/stage/spoken?tab=missions"
                  className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-bold text-slate-200 hover:bg-white/20 sm:text-sm"
                >
                  সব মিশন দেখুন
                </Link>
              </div>

              <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950/55 p-3.5 text-left">
                <p className="mb-2.5 text-xs font-extrabold text-cyan-200">
                  ✅ আজকে যে ১০টি কথা শিখলেন (ট্যাপ করে শুনুন):
                </p>
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {steps.map((st, idx) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => speakEnThenBn(idx, st.replyEn, st.replyBn)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/[0.04] px-3 py-2 text-left transition hover:border-cyan-300/40 hover:bg-white/[0.08]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-white sm:text-sm">{st.replyEn}</p>
                        <p className="text-[11px] font-semibold text-emerald-300/90">{st.replyBn}</p>
                      </div>
                      <span className="shrink-0 text-xs text-cyan-300">🔊</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </main>
      <ExamQuitModal
        open={quitOpen}
        title="মিশন টেস্ট থেকে বের হবেন?"
        onStay={() => setQuitOpen(false)}
        onQuit={() => {
          stopAllAudio();
          setQuitOpen(false);
          router.push("/stage/spoken?tab=missions");
        }}
      />
    </div>
  );
}
