"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ExamQuitModal from "@/components/ExamQuitModal";
import SaveWordButton from "@/components/SaveWordButton";
import { trackModuleActivity } from "@/lib/activityTracker";
import {
  playBanglaMeaning,
  preloadBanglaAudio,
  preloadBanglaTexts,
  stopBanglaAudio,
} from "@/lib/banglaAudio";
import { stopEnglishAudio } from "@/lib/englishAudio";
import { saveLevelProgress } from "@/lib/progressSync";
import { playSound } from "@/lib/sounds";
import { buildSpokenGameRounds, reshuffleGameRound, type GameRound } from "@/lib/spokenGameEngine";
import { ZERO_TO_SPOKEN_PACKS } from "@/lib/spokenPatterns";
import { useWordData } from "@/lib/useWordData";
import { recordWeakWord } from "@/lib/weakWords";

type FeedbackState =
  | null
  | {
      correct: boolean;
      correctSentence: string;
      correctBangla?: string;
      itemIndex: number;
      useDynamicBangla?: boolean;
      tip?: string;
      userReplyText?: string;
    };

export default function PlayGameLevelPage() {
  const params = useParams<{ levelId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [quitOpen, setQuitOpen] = useState(false);
  const levelId = params?.levelId ?? "patterns-1";

  const parts = levelId.split("-");
  const stage = parts[0] ?? "patterns";
  const levelNumber = Number(parts[1] ?? "1");
  const safeLevelNum = Number.isFinite(levelNumber) && levelNumber >= 1 ? levelNumber : 1;
  const file = `level_${String(safeLevelNum).padStart(2, "0")}`;
  const returnToDashboard = searchParams.get("from") === "dashboard";
  const backHref = returnToDashboard
    ? "/dashboard"
    : stage === "patterns" || stage === "spoken"
      ? "/stage/spoken"
      : `/stage/${stage}`;

  const packMeta = useMemo(
    () => (stage === "patterns" ? ZERO_TO_SPOKEN_PACKS.find((p) => p.level === safeLevelNum) : null),
    [stage, safeLevelNum]
  );

  const { words, isLoading, error, retry } = useWordData(stage, file);

  const [queue, setQueue] = useState<GameRound[]>([]);
  const [cursor, setCursor] = useState(0);
  const [masteredIndices, setMasteredIndices] = useState<Set<number>>(new Set());
  const [firstTryAttempts, setFirstTryAttempts] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);

  // Per-round interaction states
  const [placedTiles, setPlacedTiles] = useState<{ id: string; text: string }[]>([]);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);
  const [isPrevLocked, setIsPrevLocked] = useState(false);
  const completedSavedRef = useRef(false);
  const lastAutoPlayedUidRef = useRef<string>("");
  const speechSeqRef = useRef(0);
  const chainedTimerRef = useRef<number | null>(null);

  // Sequential 70% pass unlock check for patterns Pack 2+
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (stage === "patterns" && safeLevelNum > 1) {
      const prevDone =
        window.localStorage.getItem(`completed_patterns-${safeLevelNum - 1}`) === "true";
      setIsPrevLocked(!prevDone);
    } else {
      setIsPrevLocked(false);
    }
  }, [stage, safeLevelNum]);

  // Initialize deterministic 10-round game queue whenever words load
  useEffect(() => {
    if (words.length === 0) return;
    const built = buildSpokenGameRounds(words, levelId);
    setQueue(built);
    setCursor(0);
    setMasteredIndices(new Set());
    setFirstTryAttempts(0);
    setFirstTryCorrect(0);
    setCombo(0);
    setMaxCombo(0);
    setPlacedTiles([]);
    setSelectedChoice(null);
    setFeedback(null);
    completedSavedRef.current = false;
    lastAutoPlayedUidRef.current = "";
  }, [words, levelId]);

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

  useEffect(() => {
    if (words.length > 0) {
      preloadBanglaAudio(
        stage,
        file,
        words.map((_, idx) => idx)
      );
    }
  }, [words, stage, file]);

  useEffect(() => {
    return () => {
      speechSeqRef.current += 1;
      if (chainedTimerRef.current) {
        window.clearTimeout(chainedTimerRef.current);
        chainedTimerRef.current = null;
      }
      stopBanglaAudio();
      stopEnglishAudio();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const cancelAllSpeech = useCallback(() => {
    speechSeqRef.current += 1;
    if (chainedTimerRef.current) {
      window.clearTimeout(chainedTimerRef.current);
      chainedTimerRef.current = null;
    }
    stopBanglaAudio();
    stopEnglishAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakBangla = useCallback(
    (text: string, itemIndex: number) => {
      if (!text.trim()) return;
      cancelAllSpeech();
      playBanglaMeaning({
        stage,
        file,
        index: itemIndex,
        text,
      });
    },
    [stage, file, cancelAllSpeech]
  );

  const speakEnglish = useCallback(
    (text: string, rate = 0.92, thenBangla?: { text: string; itemIndex: number }) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) {
        if (thenBangla?.text?.trim()) {
          playBanglaMeaning({
            stage,
            file,
            index: thenBangla.itemIndex,
            text: thenBangla.text,
          });
        }
        return;
      }
      cancelAllSpeech();
      const mySeq = speechSeqRef.current;
      const utterance = new SpeechSynthesisUtterance(text.trim());
      utterance.lang = "en-US";
      utterance.rate = rate;
      if (selectedVoiceURI) {
        const matched = window.speechSynthesis
          .getVoices()
          .find((v) => v.voiceURI === selectedVoiceURI);
        if (matched) utterance.voice = matched;
      }

      if (thenBangla?.text?.trim()) {
        const triggerBangla = () => {
          if (speechSeqRef.current !== mySeq) return;
          chainedTimerRef.current = window.setTimeout(() => {
            if (speechSeqRef.current !== mySeq) return;
            playBanglaMeaning({
              stage,
              file,
              index: thenBangla.itemIndex,
              text: thenBangla.text,
            });
          }, 40);
        };
        utterance.onend = triggerBangla;
        utterance.onerror = triggerBangla;
      }

      window.speechSynthesis.speak(utterance);
    },
    [selectedVoiceURI, stage, file, cancelAllSpeech]
  );

  const totalUnique = words.length;
  const isCompleted = queue.length > 0 && cursor >= queue.length;
  const activeRound = !isCompleted ? queue[cursor] : undefined;

  // Preload current + next round R2 studio Male Bangla MP3s (0..9 main, 100..109 chat prompt, 200..209 chat reply)
  useEffect(() => {
    if (queue.length === 0 || isCompleted) return;
    const indicesToWarm: number[] = [];
    const textsToWarm: string[] = [];
    for (const r of queue.slice(cursor, cursor + 2)) {
      indicesToWarm.push(r.itemIndex);
      if (r.type === "chat") {
        indicesToWarm.push(100 + r.itemIndex, 200 + r.itemIndex);
      }
      if (stage !== "patterns") {
        if (r.word?.bangla) textsToWarm.push(r.word.bangla);
        if (r.chatPromptBn) textsToWarm.push(r.chatPromptBn);
      }
    }
    preloadBanglaAudio(stage, file, indicesToWarm);
    if (textsToWarm.length > 0) preloadBanglaTexts(textsToWarm);
  }, [queue, cursor, isCompleted, stage, file]);

  const progressPercent = useMemo(() => {
    if (totalUnique === 0) return 0;
    return Math.min(100, Math.round((masteredIndices.size / totalUnique) * 100));
  }, [masteredIndices.size, totalUnique]);

  // Auto-play chat partner question (English -> then Male studio Bangla) when entering a chat round
  useEffect(() => {
    if (!activeRound || activeRound.type !== "chat" || cursor === 0) return;
    if (lastAutoPlayedUidRef.current === activeRound.uid) return;
    lastAutoPlayedUidRef.current = activeRound.uid;
    const prompt = activeRound.chatPrompt || activeRound.word.word;
    const promptBn = activeRound.chatPromptBn || "";
    const bnIndex =
      stage === "patterns"
        ? 100 + activeRound.itemIndex
        : promptBn.trim() === activeRound.word.bangla.trim()
          ? activeRound.itemIndex
          : -1;
    const timer = window.setTimeout(() => {
      speakEnglish(
        prompt,
        0.94,
        promptBn ? { text: promptBn, itemIndex: bnIndex } : undefined
      );
    }, 180);
    return () => window.clearTimeout(timer);
  }, [activeRound, cursor, stage, speakEnglish]);

  // Save completion ONLY when user achieves 70%+ accuracy (sequential unlock rule)
  useEffect(() => {
    if (!isCompleted || completedSavedRef.current || typeof window === "undefined") return;
    completedSavedRef.current = true;
    const finalAccuracy =
      firstTryAttempts > 0 ? Math.round((firstTryCorrect / firstTryAttempts) * 100) : 100;
    const passed = finalAccuracy >= 70;

    trackModuleActivity("learn");
    if (passed) {
      playSound("winner");
      const now = Date.now();
      try {
        window.localStorage.setItem(`completed_${levelId}`, "true");
        window.localStorage.setItem(`study_timestamp_${levelId}`, String(now));
      } catch {
        // ignore storage quota
      }
      void saveLevelProgress(levelId, { completed: true, studiedAtMs: now });
    } else {
      playSound("prev");
    }
  }, [isCompleted, levelId, firstTryAttempts, firstTryCorrect]);

  const recordAnswer = useCallback(
    (
      round: GameRound,
      isCorrect: boolean,
      correctSentence: string,
      options?: { userReplyText?: string; correctBangla?: string; banglaIndexOverride?: number }
    ) => {
      const correctBangla = options?.correctBangla ?? round.word.bangla;
      const bnIdx =
        options?.banglaIndexOverride !== undefined ? options.banglaIndexOverride : round.itemIndex;

      if (!round.isRetry) {
        setFirstTryAttempts((prev) => prev + 1);
        if (isCorrect) setFirstTryCorrect((prev) => prev + 1);
      }

      if (isCorrect) {
        playSound("swipe");
        trackModuleActivity("learn");
        setMasteredIndices((prev) => {
          const next = new Set(prev);
          next.add(round.itemIndex);
          return next;
        });
        setCombo((prev) => {
          const next = prev + 1;
          setMaxCombo((m) => Math.max(m, next));
          return next;
        });
        speakEnglish(
          correctSentence,
          0.94,
          correctBangla ? { text: correctBangla, itemIndex: bnIdx } : undefined
        );
      } else {
        playSound("prev");
        setCombo(0);
        recordWeakWord({
          stage,
          file,
          wordIndex: round.itemIndex,
          word: correctSentence,
          bangla: correctBangla || round.word.bangla || "",
          sourceMode: "flashcard",
        });
        // Smart Mistake Retry Loop: re-shuffle options/tiles before re-queuing so user can't memorize positions
        setQueue((prev) => [...prev, reshuffleGameRound(round, prev.length)]);
      }

      setFeedback({
        correct: isCorrect,
        correctSentence,
        correctBangla,
        itemIndex: bnIdx,
        tip: round.word.patternTip,
        userReplyText: options?.userReplyText,
      });
    },
    [speakEnglish, stage, file]
  );

  const handleContinue = useCallback(() => {
    if (!feedback) return;
    cancelAllSpeech();
    playSound("next");
    setFeedback(null);
    setPlacedTiles([]);
    setSelectedChoice(null);
    setCursor((prev) => prev + 1);
  }, [feedback, cancelAllSpeech]);

  const handleCheckTiles = useCallback(() => {
    if (!activeRound || activeRound.type !== "tiles" || feedback) return;
    const expected = (activeRound.correctTokens ?? []).join(" ").trim();
    const actual = placedTiles.map((t) => t.text).join(" ").trim();
    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9'\s]/g, "").replace(/\s+/g, " ").trim();
    const isRight = normalize(actual) === normalize(expected);
    recordAnswer(activeRound, isRight, activeRound.word.word);
  }, [activeRound, feedback, placedTiles, recordAnswer]);

  // Laptop Enter shortcut to Check or Continue smoothly
  useEffect(() => {
    if (typeof window === "undefined" || isCompleted || !activeRound) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      if (feedback) {
        e.preventDefault();
        handleContinue();
      } else if (
        activeRound.type === "tiles" &&
        placedTiles.length === (activeRound.correctTokens?.length ?? 0) &&
        placedTiles.length > 0
      ) {
        e.preventDefault();
        handleCheckTiles();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCompleted, activeRound, feedback, placedTiles.length, handleContinue, handleCheckTiles]);

  const handleTapTileFromBank = (tile: { id: string; text: string }) => {
    if (feedback) return;
    playSound("next");
    setPlacedTiles((prev) => [...prev, tile]);
    // Softly pronounce single tapped word for auditory reinforcement
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const clean = tile.text.replace(/[?!.,]+$/, "");
      if (clean) speakEnglish(clean, 1.0);
    }
  };

  const handleRemovePlacedTile = (tileId: string) => {
    if (feedback) return;
    playSound("prev");
    setPlacedTiles((prev) => prev.filter((t) => t.id !== tileId));
  };

  const handlePickChatOption = (option: { text: string; bangla: string; isCorrect: boolean }) => {
    if (!activeRound || feedback) return;
    setSelectedChoice(option.text);
    const rightOption = activeRound.chatOptions?.find((o) => o.isCorrect);
    const correctText = rightOption?.text || activeRound.word.word;
    const correctBn = rightOption?.bangla || activeRound.word.bangla;
    recordAnswer(activeRound, option.isCorrect, correctText, {
      userReplyText: option.text,
      correctBangla: correctBn,
      banglaIndexOverride:
        stage === "patterns"
          ? 200 + activeRound.itemIndex
          : correctBn.trim() === activeRound.word.bangla.trim()
            ? activeRound.itemIndex
            : -1,
    });
  };

  const handlePickFillChoice = (choice: string) => {
    if (!activeRound || feedback) return;
    setSelectedChoice(choice);
    const isRight =
      choice.toLowerCase().trim() === (activeRound.fillAnswer || "").toLowerCase().trim();
    recordAnswer(activeRound, isRight, activeRound.word.word);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">গেম লোড হচ্ছে...</p>
      </div>
    );
  }

  if (error && words.length === 0) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <div className="rounded-2xl border border-rose-300/30 bg-rose-500/10 p-6 text-center">
          <p className="text-sm text-rose-100">{error}</p>
          <button
            type="button"
            onClick={() => void retry()}
            className="mt-4 cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold"
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      </div>
    );
  }

  if (isPrevLocked) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-amber-300/35 bg-slate-900/90 p-6 text-center shadow-2xl">
          <p className="text-3xl">🔒</p>
          <h1 className="mt-2 text-xl font-extrabold text-white">
            Pack {safeLevelNum} এখনো লক করা আছে
          </h1>
          <p className="mt-2 text-sm font-medium text-slate-300">
            এই প্যাকটি আনলক করতে আগে <strong className="text-amber-200">Pack {safeLevelNum - 1}</strong>-এর গেমে কমপক্ষে{" "}
            <strong className="text-emerald-300">৭০% স্কোর</strong> অর্জন করুন।
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              href={`/play/patterns-${safeLevelNum - 1}`}
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
            >
              Pack {safeLevelNum - 1} খেলুন →
            </Link>
            <Link
              href={backHref}
              className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-slate-100"
            >
              ← সব প্যাক
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const placedIds = new Set(placedTiles.map((t) => t.id));
  const accuracy =
    firstTryAttempts > 0 ? Math.round((firstTryCorrect / firstTryAttempts) * 100) : 100;
  const passedPack = accuracy >= 70;
  const nextPackNumber = stage === "patterns" && safeLevelNum < 20 ? safeLevelNum + 1 : null;

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col justify-center px-2.5 py-3.5 sm:px-6 sm:py-8">
        <section className="w-full rounded-2xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/14 via-[#0d192a]/95 to-[#070b14]/98 px-3 py-3.5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-6">
          {/* Top Progress & Combo Bar */}
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            {!isCompleted ? (
              <button
                type="button"
                onClick={() => setQuitOpen(true)}
                className="shrink-0 cursor-pointer rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-100 transition-colors hover:bg-white/20 sm:px-3.5 sm:py-2"
              >
                ← <span className="hidden sm:inline">প্যাক</span>
              </button>
            ) : (
              <Link
                href={backHref}
                className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-100 transition-colors hover:bg-white/20 sm:px-3.5 sm:py-2"
              >
                ← <span className="hidden sm:inline">প্যাক</span>
              </Link>
            )}

            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300 sm:text-xs">
                <span className="truncate">
                  {packMeta ? `Pack ${packMeta.level}: ${packMeta.title}` : `Level ${safeLevelNum}`}
                </span>
                <span className="shrink-0 pl-2">
                  {masteredIndices.size} / {totalUnique}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-emerald-300 to-teal-300 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div
              className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition ${
                combo >= 2
                  ? "border-amber-300/60 bg-amber-400/20 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.2)]"
                  : "border-white/15 bg-white/5 text-slate-300"
              }`}
              title="টানা সঠিক উত্তরের কম্বো"
            >
              🔥 {combo}x
            </div>
          </div>

          {/* Clear 70% Pass Target Notice */}
          {!isCompleted ? (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-300/25 bg-emerald-400/[0.08] px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 sm:px-3 sm:text-xs">
              <span className="truncate">🎯 ৭০%+ স্কোরে পরের প্যাক আনলক</span>
              {firstTryAttempts > 0 ? (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ${
                    accuracy >= 70
                      ? "bg-emerald-400/25 text-emerald-200"
                      : "bg-amber-400/25 text-amber-200"
                  }`}
                >
                  স্কোর: {accuracy}%
                </span>
              ) : null}
            </div>
          ) : null}

          {/* COMPLETED CELEBRATION SCREEN */}
          {isCompleted ? (
            <div
              className={`mt-6 rounded-2xl border p-5 text-center sm:p-8 ${
                passedPack
                  ? "border-emerald-300/35 bg-gradient-to-br from-emerald-400/15 via-cyan-400/10 to-slate-950/70"
                  : "border-amber-300/40 bg-gradient-to-br from-amber-400/15 via-rose-400/10 to-slate-950/70"
              }`}
            >
              <div
                className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border text-3xl shadow-lg ${
                  passedPack
                    ? "border-amber-300/45 bg-amber-400/15"
                    : "border-amber-300/50 bg-amber-400/20"
                }`}
              >
                {passedPack ? "🏆" : "🎯"}
              </div>
              <h1 className="mt-3 text-2xl font-black text-white sm:text-3xl">
                {passedPack ? "অসাধারণ! প্যাক পাস করেছেন!" : "আর একটু চেষ্টা করুন!"}
              </h1>
              <p
                className={`mt-1.5 text-xs font-semibold sm:text-sm ${
                  passedPack ? "text-emerald-200" : "text-amber-200"
                }`}
              >
                {passedPack
                  ? nextPackNumber
                    ? `৭০%+ স্কোর অর্জিত — Pack ${nextPackNumber} আনলক হয়ে গেছে!`
                    : `${packMeta ? packMeta.title : "এই প্যাক"}-এর সব প্যাটার্ন সম্পন্ন হয়েছে!`
                  : `পরের প্যাক আনলক করতে কমপক্ষে ৭০% স্কোর লাগবে (আপনার স্কোর: ${accuracy}%)।`}
              </p>

              <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-3">
                <div className="rounded-xl border border-emerald-300/30 bg-slate-950/60 p-3">
                  <p className="text-[10px] font-bold uppercase text-emerald-200">স্কোর (৭০%+)</p>
                  <p
                    className={`mt-1 text-xl font-black sm:text-2xl ${
                      passedPack ? "text-emerald-300" : "text-amber-300"
                    }`}
                  >
                    {accuracy}%
                  </p>
                </div>
                <div className="rounded-xl border border-amber-300/30 bg-slate-950/60 p-3">
                  <p className="text-[10px] font-bold uppercase text-amber-200">Max Combo</p>
                  <p className="mt-1 text-xl font-black text-amber-200 sm:text-2xl">🔥 {maxCombo}x</p>
                </div>
                <div className="rounded-xl border border-cyan-300/30 bg-slate-950/60 p-3">
                  <p className="text-[10px] font-bold uppercase text-cyan-200">প্যাটার্ন</p>
                  <p className="mt-1 text-xl font-black text-cyan-200 sm:text-2xl">{totalUnique}টি</p>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                {passedPack && nextPackNumber ? (
                  <Link
                    href={`/flashcard/patterns-${nextPackNumber}`}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-lg transition hover:brightness-110"
                  >
                    <span>পরের প্যাক (Pack {nextPackNumber}) →</span>
                  </Link>
                ) : null}

                <button
                  type="button"
                  onClick={() => {
                    const rebuilt = buildSpokenGameRounds(words, levelId);
                    setQueue(rebuilt);
                    setCursor(0);
                    setMasteredIndices(new Set());
                    setFirstTryAttempts(0);
                    setFirstTryCorrect(0);
                    setCombo(0);
                    setMaxCombo(0);
                    setPlacedTiles([]);
                    setSelectedChoice(null);
                    setFeedback(null);
                    completedSavedRef.current = false;
                    lastAutoPlayedUidRef.current = "";
                  }}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-5 py-3 text-xs font-extrabold transition sm:text-sm ${
                    passedPack
                      ? "border border-cyan-300/40 bg-cyan-400/15 text-cyan-100 hover:bg-cyan-400/25"
                      : "bg-gradient-to-r from-amber-300 to-emerald-300 text-[#0f0f1a] shadow-lg hover:brightness-110"
                  }`}
                >
                  <span>🔄</span>
                  <span>{passedPack ? "আবার খেলুন" : "আবার খেলে ৭০%+ করুন"}</span>
                </button>

                {!passedPack ? (
                  <Link
                    href={`/flashcard/${levelId}`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-300/40 bg-emerald-400/15 px-4 py-3 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-400/25 sm:text-sm"
                  >
                    <span>🃏</span>
                    <span>ফ্ল্যাশকার্ড দেখুন</span>
                  </Link>
                ) : null}

                <Link
                  href={backHref}
                  className="inline-flex items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-bold text-slate-200 transition hover:bg-white/20 sm:text-sm"
                >
                  সব প্যাক দেখুন
                </Link>
              </div>
            </div>
          ) : activeRound ? (
            <div className="mt-4 sm:mt-5">
              {/* Round Kind Pill */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-cyan-400/12 px-2.5 py-1 text-[11px] font-extrabold text-cyan-100 sm:px-3 sm:text-xs">
                  {activeRound.type === "tiles"
                    ? "🧩 বাক্য সাজাও"
                    : activeRound.type === "chat"
                      ? "💬 চ্যাট রিপ্লাই দাও"
                      : "⚡ শূন্যস্থান পূরণ করো"}
                </span>

                {activeRound.isRetry ? (
                  <span className="rounded-full border border-amber-300/45 bg-amber-400/18 px-2.5 py-1 text-[10.5px] font-extrabold text-amber-200">
                    🔁 আবার চেষ্টা করো
                  </span>
                ) : null}
              </div>

              {/* ============================================================
                  GAME TYPE 1: DUOLINGO WORD-TILE SENTENCE BUILDER
                 ============================================================ */}
              {activeRound.type === "tiles" ? (
                <div className="mt-3.5 space-y-3.5">
                  <div className="rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-400/10 to-slate-950/65 p-4 text-center sm:p-5">
                    <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-300">
                      ইংরেজিতে কীভাবে বলবে?
                    </p>
                    <h2 className="mt-1.5 text-xl font-black leading-snug text-emerald-300 sm:text-2xl">
                      {activeRound.word.bangla}
                    </h2>
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakBangla(activeRound.word.bangla, activeRound.itemIndex)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-3 py-1.5 text-xs font-bold text-emerald-100 transition-colors hover:bg-emerald-400/25"
                      >
                        <span>🔊</span>
                        <span>বাংলা</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => speakEnglish(activeRound.word.word, 0.85)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-100 transition-colors hover:bg-white/20"
                      >
                        <span>💡</span>
                        <span>হিন্ট শুনুন</span>
                      </button>
                    </div>
                  </div>

                  {/* Answer Drop Tray */}
                  <div
                    className={`min-h-[68px] rounded-2xl border-2 border-dashed p-3 transition-colors sm:min-h-[76px] ${
                      feedback
                        ? feedback.correct
                          ? "border-emerald-300/70 bg-emerald-400/12"
                          : "border-rose-400/70 bg-rose-500/12"
                        : "border-cyan-300/35 bg-slate-950/60"
                    }`}
                  >
                    {placedTiles.length === 0 ? (
                      <p className="flex h-10 items-center justify-center text-xs font-semibold text-slate-400 sm:text-sm">
                        নিচের শব্দগুলোতে ট্যাপ করে এখানে বাক্য সাজাও 👇
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {placedTiles.map((tile) => (
                          <button
                            key={tile.id}
                            type="button"
                            disabled={Boolean(feedback)}
                            onClick={() => handleRemovePlacedTile(tile.id)}
                            className="cursor-pointer rounded-xl border border-cyan-300/55 border-b-2 bg-cyan-400/20 px-3 py-2 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-cyan-400/30 disabled:cursor-default sm:px-3.5 sm:text-base"
                          >
                            {tile.text}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Shuffled Word Tile Bank & Check Row (swaps cleanly with Feedback card so height never grows) */}
                  {!feedback ? (
                    <>
                      <div className="flex flex-wrap items-center justify-center gap-2 py-1">
                        {(activeRound.shuffledTokens ?? []).map((tile) => {
                          const isUsed = placedIds.has(tile.id);
                          return (
                            <button
                              key={tile.id}
                              type="button"
                              disabled={isUsed}
                              onClick={() => handleTapTileFromBank(tile)}
                              className={`rounded-xl border border-b-2 px-3.5 py-2 text-sm font-extrabold transition-colors sm:px-4 sm:py-2.5 sm:text-base ${
                                isUsed
                                  ? "border-white/10 bg-white/[0.03] text-transparent cursor-default select-none"
                                  : "cursor-pointer border-white/25 border-b-cyan-300/45 bg-slate-800/90 text-white shadow-md hover:border-cyan-200/60 hover:bg-slate-700/90"
                              }`}
                            >
                              {tile.text}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={placedTiles.length === 0}
                          onClick={() => {
                            playSound("prev");
                            setPlacedTiles([]);
                          }}
                          className="cursor-pointer rounded-xl border border-white/15 bg-white/8 px-4 py-3 text-xs font-bold text-slate-200 transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          disabled={placedTiles.length < (activeRound.correctTokens?.length ?? 1)}
                          onClick={handleCheckTiles}
                          className="flex-1 cursor-pointer rounded-2xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35 sm:text-base"
                        >
                          যাচাই করুন ✓
                        </button>
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}

              {/* ============================================================
                  GAME TYPE 2: BUSUU / WHATSAPP CHAT REPLY SIMULATOR
                 ============================================================ */}
              {activeRound.type === "chat" ? (
                <div className="mt-3 space-y-3">
                  {/* Chat Thread Box */}
                  <div className="space-y-3 rounded-2xl border border-white/12 bg-slate-950/70 p-3 sm:p-4">
                    {/* Incoming Partner Bubble — Full-Width Text on All Phones */}
                    <div className="rounded-2xl rounded-tl-sm border border-cyan-300/30 bg-[#182c3d] p-3 sm:p-4">
                      {/* Compact Top Header Row: Avatar + Audio Buttons */}
                      <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-cyan-300/40 bg-cyan-400/15 text-xs">
                            🤖
                          </span>
                          <span className="text-[11px] font-bold text-cyan-200/90">Partner</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => speakEnglish(activeRound.chatPrompt || activeRound.word.word, 0.9)}
                            className="cursor-pointer rounded-lg border border-cyan-300/35 bg-cyan-400/15 px-2.5 py-1 text-[11px] font-bold text-cyan-100 hover:bg-cyan-400/25"
                            aria-label="Play English message"
                          >
                            🔊 EN
                          </button>
                          {activeRound.chatPromptBn ? (
                            <button
                              type="button"
                              onClick={() =>
                                speakBangla(
                                  activeRound.chatPromptBn || "",
                                  stage === "patterns"
                                    ? 100 + activeRound.itemIndex
                                    : activeRound.chatPromptBn?.trim() === activeRound.word.bangla.trim()
                                      ? activeRound.itemIndex
                                      : -1
                                )
                              }
                              className="cursor-pointer rounded-lg border border-emerald-300/35 bg-emerald-400/15 px-2.5 py-1 text-[11px] font-bold text-emerald-100 hover:bg-emerald-400/25"
                              aria-label="Play Bangla meaning"
                            >
                              🔊 বাংলা
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {/* Full-Width Message Text (Never Squeezed on 320px-430px Phones) */}
                      <p className="text-base font-black leading-snug text-white sm:text-lg">
                        {activeRound.chatPrompt}
                      </p>
                      {activeRound.chatPromptBn ? (
                        <p className="mt-1 text-xs font-semibold leading-relaxed text-cyan-200 sm:text-sm">
                          {activeRound.chatPromptBn}
                        </p>
                      ) : null}
                    </div>

                    {/* Sent User Bubble (appears once answered) */}
                    {feedback && feedback.userReplyText ? (
                      <div className="flex items-start justify-end gap-2">
                        <div
                          className={`max-w-[88%] rounded-2xl rounded-tr-sm border px-3 py-2 text-right sm:px-3.5 sm:py-2.5 ${
                            feedback.correct
                              ? "border-emerald-300/50 bg-emerald-500/25 text-emerald-50"
                              : "border-rose-400/50 bg-rose-500/20 text-rose-100"
                          }`}
                        >
                          <p className="text-sm font-extrabold leading-snug sm:text-base">
                            {feedback.userReplyText}
                          </p>
                        </div>
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-300/40 bg-emerald-400/15 text-xs sm:h-8 sm:w-8 sm:text-sm">
                          🧑
                        </div>
                      </div>
                    ) : (
                      <p className="text-center text-[11px] font-semibold text-slate-400">
                        সঠিক উত্তরটি বেছে নাও 👇
                      </p>
                    )}
                  </div>

                  {/* 3 Clean Tappable Reply Cards (hidden once answered so Feedback + Next fits in-place with zero scroll) */}
                  {!feedback ? (
                    <div className="space-y-2">
                      {(activeRound.chatOptions ?? []).map((opt) => (
                        <button
                          key={opt.text}
                          type="button"
                          onClick={() => handlePickChatOption(opt)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-2xl border border-b-2 border-white/15 bg-slate-800/80 px-3.5 py-2.5 text-left transition-colors hover:border-cyan-300/50 hover:bg-slate-800 sm:px-4 sm:py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-extrabold leading-snug text-white sm:text-base">
                              {opt.text}
                            </p>
                            <p className="mt-0.5 text-xs font-semibold leading-snug text-emerald-200/90">
                              {opt.bangla}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-2 py-1 text-[11px] font-bold text-cyan-200 sm:text-xs">
                            <span className="hidden sm:inline">পাঠান </span>→
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* ============================================================
                  GAME TYPE 3: BABBEL SMART BLANK FILL
                 ============================================================ */}
              {activeRound.type === "fill" ? (
                <div className="mt-3.5 space-y-4">
                  <div className="rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-400/10 to-slate-950/65 p-4 text-center sm:p-6">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <p className="text-sm font-bold text-emerald-300 sm:text-base">
                        {activeRound.word.bangla}
                      </p>
                      <button
                        type="button"
                        onClick={() => speakBangla(activeRound.word.bangla, activeRound.itemIndex)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300/35 bg-emerald-400/15 px-2 py-0.5 text-[11px] font-bold text-emerald-100 transition-colors hover:bg-emerald-400/25"
                        aria-label="Play Bangla meaning"
                      >
                        <span>🔊</span>
                        <span>বাংলা</span>
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-2 text-xl font-black text-white sm:text-2xl">
                      {activeRound.fillBefore ? <span>{activeRound.fillBefore}</span> : null}
                      <span
                        className={`inline-flex min-w-[82px] items-center justify-center rounded-xl border-2 px-3 py-1 text-lg font-black sm:text-xl ${
                          feedback
                            ? feedback.correct
                              ? "border-emerald-300 bg-emerald-400/25 text-emerald-100"
                              : "border-amber-300 bg-amber-400/20 text-amber-100"
                            : "border-dashed border-cyan-300 bg-cyan-400/15 text-cyan-200"
                        }`}
                      >
                        {feedback ? activeRound.fillAnswer : "_____"}
                      </span>
                      {activeRound.fillAfter ? <span>{activeRound.fillAfter}</span> : null}
                    </div>
                  </div>

                  {/* 3 Big Choice Pills (swaps cleanly with Feedback card once answered) */}
                  {!feedback ? (
                    <div className="grid grid-cols-3 gap-2 sm:gap-3">
                      {(activeRound.fillChoices ?? []).map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => handlePickFillChoice(choice)}
                          className="cursor-pointer break-words rounded-2xl border border-b-2 border-white/25 border-b-cyan-300/45 bg-slate-800/90 px-2 py-3 text-center text-xs font-black text-white transition-colors hover:border-cyan-200/70 hover:bg-slate-700/90 sm:px-3 sm:py-4 sm:text-base"
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* ============================================================
                  BOTTOM FEEDBACK & CONTINUE BAR (IN-PLACE, ZERO SCROLL)
                 ============================================================ */}
              {feedback ? (
                <div
                  className={`mt-3 rounded-2xl border p-3 sm:p-4 ${
                    feedback.correct
                      ? "border-emerald-300/50 bg-emerald-400/15"
                      : "border-rose-400/50 bg-rose-500/15"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-black sm:text-base ${
                          feedback.correct ? "text-emerald-200" : "text-rose-200"
                        }`}
                      >
                        {feedback.correct
                          ? "✅ দারুণ! একদম ঠিক হয়েছে!"
                          : "💡 কোনো সমস্যা নেই — সঠিক উত্তরটা দেখে নাও:"}
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-white">
                        “{feedback.correctSentence}”
                      </p>
                      {feedback.tip ? (
                        <p className="mt-1.5 text-xs font-semibold text-amber-100/95">
                          💡 {feedback.tip}
                        </p>
                      ) : null}
                      {!feedback.correct ? (
                        <p className="mt-1 text-[11px] font-semibold text-rose-200/90">
                          🔁 প্যাকের শেষে এটা আরেকবার প্র্যাকটিস করাবো যাতে মনে গেঁথে যায়।
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          speakEnglish(
                            feedback.correctSentence,
                            0.94,
                            feedback.correctBangla
                              ? {
                                  text: feedback.correctBangla,
                                  itemIndex: feedback.itemIndex,
                                }
                              : undefined
                          )
                        }
                        className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                        aria-label="Replay correct sentence"
                      >
                        🔊
                      </button>
                      <SaveWordButton
                        mini
                        wordData={{
                          stage,
                          file,
                          wordIndex: feedback.itemIndex >= 0 ? feedback.itemIndex : 0,
                          word: feedback.correctSentence,
                          bangla: feedback.correctBangla || "",
                        }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleContinue}
                    className={`mt-3 w-full cursor-pointer rounded-xl px-4 py-3 text-sm font-extrabold transition hover:brightness-110 ${
                      feedback.correct
                        ? "bg-gradient-to-r from-emerald-300 to-cyan-300 text-[#0f0f1a]"
                        : "bg-gradient-to-r from-amber-300 to-rose-300 text-[#0f0f1a]"
                    }`}
                  >
                    {feedback.correct ? "পরেরটি →" : "বুঝেছি, পরেরটি →"}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </main>
      <ExamQuitModal
        open={quitOpen}
        title="গেম থেকে বের হবেন?"
        onStay={() => setQuitOpen(false)}
        onQuit={() => {
          stopBanglaAudio();
          stopEnglishAudio();
          setQuitOpen(false);
          router.push(backHref);
        }}
      />
    </div>
  );
}
