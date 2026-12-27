"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PremiumLockedNotice from "@/components/PremiumLockedNotice";
import SaveWordButton from "@/components/SaveWordButton";
import { trackModuleActivity } from "@/lib/activityTracker";
import { playBanglaMeaning, preloadBanglaAudio, stopBanglaAudio } from "@/lib/banglaAudio";
import {
  BD_EXAM_MODULES,
  getBdExamStorageKey,
  parseBdExamPackId,
  type BdExamPackData,
  type BdExamWord,
} from "@/lib/bdExamVocab";
import { playEnglishWord, preloadEnglishAudio, stopEnglishAudio } from "@/lib/englishAudio";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";
import { saveLevelProgress } from "@/lib/progressSync";
import { playSound } from "@/lib/sounds";
import { recordWeakWord } from "@/lib/weakWords";

type ActiveTab = "learn" | "exam" | "done";
type ExamStage = "match" | "mcq";

function randomShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function BdExamVocabPackPage() {
  const params = useParams<{ packId: string }>();
  const router = useRouter();
  const packId = params?.packId ?? "synonyms-1";
  const parsed = useMemo(() => parseBdExamPackId(packId), [packId]);

  const initialSnap = getCachedPremiumSnapshotSync();
  const isFreePack = parsed?.packNumber === 1;
  const [accessReady, setAccessReady] = useState(() => Boolean(isFreePack || initialSnap?.hasSession));
  const [hasSession, setHasSession] = useState(() => Boolean(initialSnap?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialSnap?.isPremium));
  const [isPrevLocked, setIsPrevLocked] = useState(false);

  const [packData, setPackData] = useState<BdExamPackData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tab, setTab] = useState<ActiveTab>("learn");
  const [wordIndex, setWordIndex] = useState(0);
  const [autoAudio, setAutoAudio] = useState(true);
  const [bnSpeed, setBnSpeed] = useState<0.85 | 1 | 1.15>(() => {
    if (typeof window === "undefined") return 1;
    const saved = window.localStorage.getItem("vocabspeak_bd_bn_speed");
    if (saved === "0.85") return 0.85;
    if (saved === "1.15") return 1.15;
    return 1;
  });
  const [showExample, setShowExample] = useState(false);
  const [typingInput, setTypingInput] = useState("");
  const [typingCorrect, setTypingCorrect] = useState(false);

  // Tab 2 Exam State: Stage 1 (5+5 Tap-to-Match) + Stage 2 (5 Real 4-Option BD MCQs)
  const [examStage, setExamStage] = useState<ExamStage>("match");
  const [matchBoard, setMatchBoard] = useState<0 | 1>(0);
  const [leftOrder, setLeftOrder] = useState<number[]>([]);
  const [rightOrder, setRightOrder] = useState<number[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [selectedRight, setSelectedRight] = useState<number | null>(null);
  const [matchedSet, setMatchedSet] = useState<Set<number>>(new Set());
  const [wrongPair, setWrongPair] = useState<{ left: number; right: number } | null>(null);

  const [mcqOrder, setMcqOrder] = useState<number[]>([]);
  const [mcqCursor, setMcqCursor] = useState(0);
  const [mcqOptions, setMcqOptions] = useState<string[]>([]);
  const [mcqFeedback, setMcqFeedback] = useState<{ correct: boolean; picked: string } | null>(null);
  const [quitOpen, setQuitOpen] = useState(false);

  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const completedSavedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const typingInputRef = useRef<HTMLInputElement | null>(null);

  const stopAllSpeech = useCallback(() => {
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

  useEffect(() => () => stopAllSpeech(), [stopAllSpeech]);

  const cycleBnSpeed = useCallback(() => {
    setBnSpeed((prev) => {
      const next: 0.85 | 1 | 1.15 = prev === 1 ? 0.85 : prev === 0.85 ? 1.15 : 1;
      try {
        window.localStorage.setItem("vocabspeak_bd_bn_speed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const audioStage = parsed ? `bd${parsed.module}` : "bdsynonyms";
  const audioLevelFile = parsed ? `level_${String(parsed.packNumber).padStart(2, "0")}` : "level_01";

  const speakEnglish = useCallback(
    (text: string, idx: number) => {
      if (!text.trim()) return;
      stopAllSpeech();
      const cleaned = text.replace(/\s*\/\s*/g, ", ").trim();
      playEnglishWord({
        stage: audioStage,
        file: audioLevelFile,
        index: idx,
        text: cleaned,
        rate: 0.96,
      });
    },
    [stopAllSpeech, audioStage, audioLevelFile]
  );

  const speakBangla = useCallback(
    (text: string, idx: number) => {
      if (!text.trim()) return;
      stopAllSpeech();
      const cleaned = text.replace(/\s*\/\s*/g, ", ").trim();
      playBanglaMeaning({
        stage: audioStage,
        file: audioLevelFile,
        index: idx,
        text: cleaned,
        rate: bnSpeed,
      });
    },
    [stopAllSpeech, bnSpeed, audioStage, audioLevelFile]
  );

  useEffect(() => {
    if (!parsed) return;
    let active = true;
    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      if (!snap.hasSession) {
        router.replace(`/login?redirect=${encodeURIComponent(`/bd-exam-vocab/${packId}`)}`);
        return;
      }
      setHasSession(true);
      setIsPremium(snap.isPremium);
      setAccessReady(true);
    });

    if (typeof window !== "undefined") {
      if (parsed.packNumber > 1) {
        const prevKey = getBdExamStorageKey(parsed.module, parsed.packNumber - 1);
        setIsPrevLocked(window.localStorage.getItem(`completed_${prevKey}`) !== "true");
      } else {
        setIsPrevLocked(false);
      }
    }

    return () => {
      active = false;
    };
  }, [parsed, packId, router]);

  const setupMatchBoard = useCallback((board: 0 | 1, totalWords: number) => {
    const start = board * 5;
    const end = Math.min(start + 5, totalWords);
    const indices = Array.from({ length: Math.max(0, end - start) }, (_, i) => start + i);
    setMatchBoard(board);
    setLeftOrder(randomShuffle(indices));
    setRightOrder(randomShuffle(indices));
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedSet(new Set());
    setWrongPair(null);
  }, []);

  const buildMcqOptions = useCallback((word: BdExamWord | undefined) => {
    if (!word) return [];
    return randomShuffle([word.mcqAnswer, ...word.mcqDistractors]);
  }, []);

  const resetExam = useCallback(
    (words: BdExamWord[]) => {
      stopAllSpeech();
      setExamStage("match");
      setTotalAttempts(0);
      setCorrectCount(0);
      completedSavedRef.current = false;
      setupMatchBoard(0, words.length);
      const pickedFive = randomShuffle(words.map((_, i) => i)).slice(0, Math.min(5, words.length));
      setMcqOrder(pickedFive);
      setMcqCursor(0);
      setMcqFeedback(null);
      if (pickedFive.length > 0) {
        setMcqOptions(buildMcqOptions(words[pickedFive[0]]));
      }
    },
    [stopAllSpeech, setupMatchBoard, buildMcqOptions]
  );

  useEffect(() => {
    if (!parsed) return;
    let active = true;
    setLoading(true);
    setLoadError(null);

    void fetch(`/api/bd-exam-vocab/${encodeURIComponent(packId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("প্যাক ডাটা পাওয়া যায়নি।");
        return (await res.json()) as BdExamPackData;
      })
      .then((data) => {
        if (!active) return;
        setPackData(data);
        setTab("learn");
        setWordIndex(0);
        setShowExample(false);
        setTypingInput("");
        setTypingCorrect(false);
        resetExam(data.words);
        setLoading(false);
        const indices = data.words.map((_, i) => i);
        preloadEnglishAudio(audioStage, audioLevelFile, indices);
        preloadBanglaAudio(audioStage, audioLevelFile, indices);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "ডাটা লোড করা যায়নি।");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [packId, parsed, resetExam]);

  const words = useMemo(() => packData?.words ?? [], [packData]);
  const activeWord = words[wordIndex];
  const accuracy = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 100;
  const passedPack = accuracy >= 70;

  useEffect(() => {
    if (tab !== "done" || completedSavedRef.current || !parsed) return;
    completedSavedRef.current = true;
    trackModuleActivity("learn");

    if (passedPack) {
      playSound("winner");
      const now = Date.now();
      const key = getBdExamStorageKey(parsed.module, parsed.packNumber);
      try {
        window.localStorage.setItem(`completed_${key}`, "true");
        window.localStorage.setItem(`study_timestamp_${key}`, String(now));
      } catch {
        // ignore
      }
      void saveLevelProgress(key, { completed: true, studiedAtMs: now });
    } else {
      playSound("prev");
    }
  }, [tab, passedPack, parsed]);

  const handleGoWord = (nextIdx: number, opts?: { refocusInput?: boolean }) => {
    stopAllSpeech();
    setTypingInput("");
    setTypingCorrect(false);
    setShowExample(false);
    if (nextIdx < 0) return;
    if (nextIdx >= words.length) {
      playSound("next");
      setTab("exam");
      return;
    }
    playSound(nextIdx > wordIndex ? "next" : "prev");
    setWordIndex(nextIdx);
    if (autoAudio && words[nextIdx]) {
      speakEnglish(words[nextIdx].word, nextIdx);
    }
    if (opts?.refocusInput) {
      window.requestAnimationFrame(() => {
        typingInputRef.current?.focus();
      });
    }
  };

  const handleTypingChange = (val: string) => {
    setTypingInput(val);
    if (!activeWord) return;
    if (val.trim().toLowerCase() === activeWord.word.trim().toLowerCase()) {
      setTypingCorrect(true);
      playSound("swipe");
    } else {
      setTypingCorrect(false);
    }
  };

  const handleTypingKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || !activeWord) return;
    const isExact = typingInput.trim().toLowerCase() === activeWord.word.trim().toLowerCase();
    if (typingCorrect || isExact) {
      e.preventDefault();
      handleGoWord(wordIndex + 1, { refocusInput: true });
    }
  };

  const evaluatePair = (leftIdx: number, rightIdx: number) => {
    setTotalAttempts((p) => p + 1);
    if (leftIdx === rightIdx) {
      setCorrectCount((p) => p + 1);
      playSound("swipe");
      if (words[leftIdx]) speakEnglish(words[leftIdx].word, leftIdx);

      const nextMatched = new Set(matchedSet);
      nextMatched.add(leftIdx);
      setMatchedSet(nextMatched);
      setSelectedLeft(null);
      setSelectedRight(null);
      setWrongPair(null);

      const expected = Math.min(5, words.length - matchBoard * 5);
      if (nextMatched.size >= expected) {
        timerRef.current = window.setTimeout(() => {
          if (matchBoard === 0 && words.length > 5) {
            playSound("next");
            setupMatchBoard(1, words.length);
          } else {
            playSound("next");
            setExamStage("mcq");
          }
        }, 500);
      }
    } else {
      playSound("prev");
      const missed = words[leftIdx];
      if (missed && parsed) {
        recordWeakWord({
          stage: `bdexam_${parsed.module}`,
          file: `level_${String(parsed.packNumber).padStart(2, "0")}`,
          wordIndex: leftIdx,
          word: missed.word,
          bangla: missed.bangla,
          pos: missed.pos,
          example: missed.example,
          sourceMode: "typing",
        });
      }
      setWrongPair({ left: leftIdx, right: rightIdx });
      timerRef.current = window.setTimeout(() => {
        setSelectedLeft(null);
        setSelectedRight(null);
        setWrongPair(null);
      }, 360);
    }
  };

  const handlePickMcq = (picked: string) => {
    if (mcqFeedback) return;
    const targetWord = words[mcqOrder[mcqCursor]];
    if (!targetWord) return;

    const isRight = picked.trim().toLowerCase() === targetWord.mcqAnswer.trim().toLowerCase();
    setTotalAttempts((p) => p + 1);
    if (isRight) {
      setCorrectCount((p) => p + 1);
      playSound("swipe");
    } else {
      playSound("prev");
      if (parsed) {
        recordWeakWord({
          stage: `bdexam_${parsed.module}`,
          file: `level_${String(parsed.packNumber).padStart(2, "0")}`,
          wordIndex: mcqOrder[mcqCursor],
          word: targetWord.word,
          bangla: targetWord.bangla,
          pos: targetWord.pos,
          example: targetWord.example,
          sourceMode: "typing",
        });
      }
    }
    setMcqFeedback({ correct: isRight, picked });
  };

  const handleNextMcq = () => {
    if (mcqCursor + 1 < mcqOrder.length) {
      const nextC = mcqCursor + 1;
      setMcqCursor(nextC);
      setMcqFeedback(null);
      setMcqOptions(buildMcqOptions(words[mcqOrder[nextC]]));
      playSound("next");
    } else {
      setTab("done");
    }
  };

  if (!parsed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <p className="text-sm font-bold text-rose-200">প্যাক পাওয়া যায়নি।</p>
        <Link href="/bd-exam-vocab" className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold">
          ← ফিরে যান
        </Link>
      </div>
    );
  }

  const modMeta = BD_EXAM_MODULES.find((m) => m.id === parsed.module);
  const backHref = `/bd-exam-vocab?tab=${parsed.module}`;
  const nextPackNum = parsed.packNumber < 25 ? parsed.packNumber + 1 : null;

  if (!accessReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">অ্যাক্সেস যাচাই হচ্ছে...</p>
      </div>
    );
  }

  if (!isFreePack && hasSession && !isPremium) {
    return (
      <PremiumLockedNotice message="BD Admission & Job 1000 Verified Vocab (Pack 2–25) আনলক করতে প্রিমিয়াম অ্যাক্টিভ করুন।" />
    );
  }

  if (isPrevLocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-amber-300/35 bg-slate-900/90 p-6 text-center shadow-2xl">
          <p className="text-3xl">🔒</p>
          <h1 className="mt-2 text-lg font-extrabold text-white">
            Pack {parsed.packNumber} এখনো লক করা আছে
          </h1>
          <p className="mt-2 text-xs text-slate-300 sm:text-sm">
            আগে <strong className="text-amber-200">Pack {parsed.packNumber - 1}</strong>-এ{" "}
            <strong className="text-emerald-300">৭০%+ স্কোর</strong> করলেই এটি আনলক হবে।
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              href={`/bd-exam-vocab/${parsed.module}-${parsed.packNumber - 1}`}
              className="rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-4 py-2.5 text-xs font-extrabold text-[#0f0f1a] sm:text-sm"
            >
              Pack {parsed.packNumber - 1} শুরু করুন →
            </Link>
            <Link
              href={backHref}
              className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-100 sm:text-sm"
            >
              ← সব প্যাক
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">প্যাক লোড হচ্ছে...</p>
      </div>
    );
  }

  if (loadError || !packData || words.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <p className="text-sm font-bold text-rose-200">{loadError || "ডাটা পাওয়া যায়নি।"}</p>
        <Link href={backHref} className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold">
          ← ফিরে যান
        </Link>
      </div>
    );
  }

  const currentMcqWord = words[mcqOrder[mcqCursor]];

  const primaryLabel =
    parsed.module === "synonyms"
      ? "সমার্থক (Syn)"
      : parsed.module === "oneword"
        ? "এক কথায় অর্থ"
        : parsed.module === "prepositions"
          ? "সঠিক ব্যবহার"
          : "মূল অর্থ / নিয়ম";

  const secondaryLabel =
    parsed.module === "synonyms"
      ? "বিপরীত (Ant)"
      : parsed.module === "idioms"
        ? "সতর্কতা / টিপস"
        : "এক্সাম টিপস";

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-amber-400/18 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col justify-center px-2.5 py-3.5 sm:px-6 sm:py-7">
        <section className="w-full rounded-2xl border border-amber-300/30 bg-gradient-to-b from-amber-400/14 via-[#18161a]/95 to-[#070b14]/98 px-3 py-3.5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-6">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2">
            {tab === "exam" ? (
              <button
                type="button"
                onClick={() => setQuitOpen(true)}
                className="shrink-0 cursor-pointer rounded-xl border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-100 hover:bg-white/20 sm:px-3.5 sm:py-1.5"
              >
                ← ব্যাক
              </button>
            ) : (
              <Link
                href={backHref}
                onClick={stopAllSpeech}
                className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-100 hover:bg-white/20 sm:px-3.5 sm:py-1.5"
              >
                ← প্যাক
              </Link>
            )}
            <p className="min-w-0 truncate text-center text-xs font-extrabold text-white sm:text-sm">
              {modMeta?.emoji} Pack {parsed.packNumber}: {packData.title}
            </p>
            <span className="shrink-0 rounded-lg border border-white/15 bg-white/8 px-2 py-0.5 text-[11px] font-bold text-slate-300">
              {tab === "learn"
                ? `${wordIndex + 1}/${words.length}`
                : tab === "exam"
                  ? examStage === "match"
                    ? `জোড়া ${matchBoard + 1}/2`
                    : `MCQ ${mcqCursor + 1}/${mcqOrder.length}`
                  : "✓"}
            </span>
          </div>

          {/* 2 Clean Tabs: 1. শিখো | 2. পরীক্ষা */}
          <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 p-1 sm:mt-3">
            <button
              type="button"
              onClick={() => {
                stopAllSpeech();
                setTab("learn");
              }}
              className={`cursor-pointer rounded-lg px-2 py-1.5 text-xs font-extrabold transition sm:py-2 sm:text-sm ${
                tab === "learn"
                  ? "bg-emerald-400/25 text-emerald-100 shadow-sm"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              👀 ১. শিখো
            </button>
            <button
              type="button"
              onClick={() => {
                stopAllSpeech();
                if (tab === "done") resetExam(words);
                setTab("exam");
              }}
              className={`cursor-pointer rounded-lg px-2 py-1.5 text-xs font-extrabold transition sm:py-2 sm:text-sm ${
                tab === "exam" || tab === "done"
                  ? "bg-gradient-to-r from-amber-300 to-emerald-300 text-[#0f0f1a] shadow-sm"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              📝 ২. পরীক্ষা (MCQ)
            </button>
          </div>

          {/* ================================================================
              TAB 1: 1-SCREEN STUDY CARD WITH VERIFIED EXAM TAGS (0 SCROLL ON MOBILE)
             ================================================================ */}
          {tab === "learn" && activeWord ? (
            <div className="mt-2 space-y-2 sm:mt-3 sm:space-y-3">
              <div className="rounded-2xl border border-amber-300/35 bg-gradient-to-b from-amber-400/16 via-[#1a1816]/95 to-[#070b14]/98 p-2.5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:p-5">
                {/* Top Row: Exam Tags (Corner Badges) + Audio Controls */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {activeWord.examTags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-amber-300/40 bg-amber-400/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-200 sm:text-[10.5px]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAutoAudio((v) => !v)}
                      className={`cursor-pointer rounded-lg border px-1.5 py-1 text-[10px] font-bold sm:px-2 sm:text-[11px] ${
                        autoAudio
                          ? "border-cyan-300/45 bg-cyan-400/18 text-cyan-100"
                          : "border-white/15 bg-white/8 text-slate-400"
                      }`}
                    >
                      {autoAudio ? "🔊 অটো" : "🔇 অটো"}
                    </button>
                    <button
                      type="button"
                      onClick={() => speakEnglish(activeWord.word, wordIndex)}
                      className="cursor-pointer rounded-lg border border-white/20 bg-white/12 px-2 py-1 text-[10.5px] font-bold text-white hover:bg-white/20 sm:px-2.5 sm:text-[11px]"
                    >
                      🔊 EN
                    </button>
                    <button
                      type="button"
                      onClick={() => speakBangla(activeWord.bangla, wordIndex)}
                      className="cursor-pointer rounded-lg border border-emerald-300/35 bg-emerald-400/15 px-2 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-400/25 sm:px-2.5 sm:text-[11px]"
                    >
                      🔊 বাংলা
                    </button>
                    <button
                      type="button"
                      onClick={cycleBnSpeed}
                      title="বাংলা স্পিড পরিবর্তন করুন"
                      className="cursor-pointer rounded-lg border border-amber-300/35 bg-amber-400/12 px-1.5 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/25 sm:px-2 sm:text-[11px]"
                    >
                      {bnSpeed === 0.85 ? "🐢 স্লো" : bnSpeed === 1.15 ? "⚡ ফাস্ট" : "1x"}
                    </button>
                    <SaveWordButton
                      mini
                      wordData={{
                        stage: `bdexam_${parsed.module}`,
                        file: `level_${String(parsed.packNumber).padStart(2, "0")}`,
                        wordIndex,
                        word: activeWord.word,
                        bangla: activeWord.bangla,
                        pos: activeWord.pos,
                        example: activeWord.example,
                        example_bn: activeWord.exampleBn,
                      }}
                    />
                  </div>
                </div>

                {/* Full-Width Hero Word + Bangla Meaning */}
                <div className="mt-2.5 rounded-xl border border-emerald-300/35 bg-emerald-400/[0.09] px-3 py-2.5 text-center sm:py-3.5">
                  <span className="rounded-md border border-cyan-300/30 bg-cyan-400/12 px-2 py-0.5 text-[9.5px] font-extrabold uppercase text-cyan-200">
                    {activeWord.pos}
                  </span>
                  <h1 className="mt-1 text-xl font-black tracking-wide text-white sm:text-2xl">
                    {activeWord.word}
                  </h1>
                  <p className="mt-1 text-sm font-extrabold text-emerald-300 sm:text-base">
                    {activeWord.bangla}
                  </p>
                </div>

                {/* Key Exam Info Strip (Syn/Ant or Definition/Usage) */}
                {parsed.module === "synonyms" && activeWord.secondaryNote ? (
                  <div className="mt-2 grid grid-cols-2 gap-1.5 sm:gap-2">
                    <div className="rounded-xl border border-cyan-300/25 bg-cyan-400/[0.08] px-2.5 py-1.5">
                      <p className="text-[9.5px] font-extrabold uppercase text-cyan-200">
                        {primaryLabel}
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-white sm:text-sm">
                        {activeWord.primaryNote}
                      </p>
                    </div>
                    <div className="rounded-xl border border-rose-300/25 bg-rose-400/[0.08] px-2.5 py-1.5">
                      <p className="text-[9.5px] font-extrabold uppercase text-rose-200">
                        {secondaryLabel}
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-white sm:text-sm">
                        {activeWord.secondaryNote}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 rounded-xl border border-cyan-300/25 bg-cyan-400/[0.08] px-3 py-2">
                    <p className="text-[9.5px] font-extrabold uppercase text-cyan-200">
                      {primaryLabel}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-white sm:text-sm">
                      {activeWord.primaryNote}
                    </p>
                    {activeWord.secondaryNote ? (
                      <p className="mt-1 text-[11px] font-semibold text-amber-200">
                        ⚠️ {activeWord.secondaryNote}
                      </p>
                    ) : null}
                  </div>
                )}

                {/* Exam-Pattern Sentence (1-Tap Expandable on Mobile to Keep 0-Scroll) */}
                <div className="mt-2 rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-xs font-bold text-slate-200 sm:text-sm">
                      📝 {showExample ? "পরীক্ষার মতো বাক্য:" : activeWord.example}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowExample((v) => !v)}
                      className="shrink-0 cursor-pointer rounded-md border border-white/15 bg-white/8 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-white/15"
                    >
                      {showExample ? "লুকান ▴" : "বিস্তারিত ▾"}
                    </button>
                  </div>
                  {showExample ? (
                    <div className="mt-1.5 border-t border-white/10 pt-1.5">
                      <p className="text-xs font-semibold leading-snug text-white sm:text-sm">
                        {activeWord.example}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium leading-snug text-cyan-200/95 sm:text-xs">
                        {activeWord.exampleBn}
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* Compact Spelling Practice Box */}
                <div className="mt-2 flex items-center gap-1.5 sm:mt-2.5 sm:gap-2">
                  <input
                    ref={typingInputRef}
                    type="text"
                    enterKeyHint="next"
                    value={typingInput}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    onKeyDown={handleTypingKeyDown}
                    placeholder="এখানে বানান লিখুন..."
                    autoComplete="off"
                    spellCheck={false}
                    className={`min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs font-bold focus:outline-none sm:text-sm ${
                      typingCorrect
                        ? "border-emerald-300 bg-emerald-400/20 text-emerald-100"
                        : "border-white/15 bg-slate-950/70 text-white placeholder:text-slate-400 focus:border-amber-300"
                    }`}
                  />
                  {typingCorrect ? (
                    <button
                      type="button"
                      onClick={() => handleGoWord(wordIndex + 1, { refocusInput: true })}
                      className="shrink-0 cursor-pointer rounded-lg border border-emerald-300/60 bg-emerald-400/25 px-2.5 py-2 text-[11px] font-extrabold text-emerald-100 hover:bg-emerald-400/35 sm:text-xs"
                    >
                      ✓ Enter ↵
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Navigation */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={wordIndex === 0}
                  onClick={() => handleGoWord(wordIndex - 1)}
                  className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-slate-100 hover:bg-white/20 disabled:opacity-35 sm:px-4 sm:py-2.5 sm:text-sm"
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  onClick={() => handleGoWord(wordIndex + 1)}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-3 py-2 text-xs font-extrabold text-[#0f0f1a] shadow-lg hover:brightness-110 sm:px-4 sm:py-2.5 sm:text-sm"
                >
                  {wordIndex < words.length - 1 ? "Next →" : "📝 MCQ পরীক্ষা →"}
                </button>
              </div>
            </div>
          ) : null}

          {/* ================================================================
              TAB 2 STAGE 1: 5+5 TAP-TO-MATCH WARMUP
             ================================================================ */}
          {tab === "exam" && examStage === "match" ? (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-amber-200">
                  🔗 শব্দ ↔ বাংলা অর্থ মেলাও
                </p>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                  বোর্ড {matchBoard + 1} / 2
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <div className="space-y-1.5">
                  {leftOrder.map((idx) => {
                    const item = words[idx];
                    if (!item) return null;
                    const isMatched = matchedSet.has(idx);
                    const isSelected = selectedLeft === idx;
                    const isWrong = wrongPair?.left === idx;

                    let cls = "border-white/15 bg-slate-800/85 text-white hover:border-amber-300/50";
                    if (isMatched) cls = "border-emerald-300/25 bg-emerald-400/10 text-emerald-300/40 opacity-45 cursor-default";
                    else if (isWrong) cls = "border-rose-400 bg-rose-500/25 text-rose-100";
                    else if (isSelected) cls = "border-amber-300 bg-amber-400/25 text-white ring-1 ring-amber-300/60";

                    return (
                      <button
                        key={`L-${idx}`}
                        type="button"
                        disabled={isMatched}
                        onClick={() => {
                          if (wrongPair) return;
                          playSound("next");
                          if (selectedRight !== null) {
                            setSelectedLeft(idx);
                            evaluatePair(idx, selectedRight);
                          } else {
                            setSelectedLeft((p) => (p === idx ? null : idx));
                          }
                        }}
                        className={`flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-b-2 px-2 py-1.5 text-center text-[11.5px] font-extrabold leading-snug transition sm:text-[13px] ${cls}`}
                      >
                        {isMatched ? "✓ " : ""}
                        {item.word}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  {rightOrder.map((idx) => {
                    const item = words[idx];
                    if (!item) return null;
                    const isMatched = matchedSet.has(idx);
                    const isSelected = selectedRight === idx;
                    const isWrong = wrongPair?.right === idx;

                    let cls = "border-white/15 bg-slate-800/85 text-emerald-200 hover:border-amber-300/50";
                    if (isMatched) cls = "border-emerald-300/25 bg-emerald-400/10 text-emerald-200/40 opacity-45 cursor-default";
                    else if (isWrong) cls = "border-rose-400 bg-rose-500/25 text-rose-100";
                    else if (isSelected) cls = "border-amber-300 bg-amber-400/25 text-white ring-1 ring-amber-300/60";

                    return (
                      <button
                        key={`R-${idx}`}
                        type="button"
                        disabled={isMatched}
                        onClick={() => {
                          if (wrongPair) return;
                          playSound("next");
                          if (selectedLeft !== null) {
                            setSelectedRight(idx);
                            evaluatePair(selectedLeft, idx);
                          } else {
                            setSelectedRight((p) => (p === idx ? null : idx));
                          }
                        }}
                        className={`flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-b-2 px-2 py-1.5 text-center text-[11.5px] font-bold leading-snug transition sm:text-[13px] ${cls}`}
                      >
                        {item.bangla}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {/* ================================================================
              TAB 2 STAGE 2: REAL 4-OPTION BD ADMISSION & JOB MCQ EXAM
             ================================================================ */}
          {tab === "exam" && examStage === "mcq" && currentMcqWord ? (
            <div className="mt-3 space-y-2.5">
              <div className="rounded-2xl border border-amber-300/25 bg-slate-950/65 p-3.5 text-center sm:p-4">
                <div className="flex flex-wrap items-center justify-center gap-1">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-200">
                    📝 BD Exam MCQ ({mcqCursor + 1}/{mcqOrder.length})
                  </span>
                  {currentMcqWord.examTags.slice(0, 2).map((t) => (
                    <span
                      key={t}
                      className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-sm font-bold leading-relaxed text-white sm:text-base">
                  {currentMcqWord.mcqQuestion}
                </p>
              </div>

              {!mcqFeedback ? (
                <div className="space-y-2">
                  {mcqOptions.map((opt, idx) => {
                    const letter = String.fromCharCode(65 + idx);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handlePickMcq(opt)}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-b-2 border-white/15 bg-slate-800/85 px-3.5 py-2.5 text-left text-xs font-extrabold text-white transition hover:border-amber-300/60 hover:bg-slate-800 sm:text-sm"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/20 bg-white/10 text-[11px] font-black text-amber-200">
                          {letter}
                        </span>
                        <span className="min-w-0 flex-1">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  className={`rounded-2xl border p-3.5 ${
                    mcqFeedback.correct
                      ? "border-emerald-300/50 bg-emerald-400/15"
                      : "border-rose-400/50 bg-rose-500/15"
                  }`}
                >
                  <p
                    className={`text-sm font-black ${
                      mcqFeedback.correct ? "text-emerald-200" : "text-rose-200"
                    }`}
                  >
                    {mcqFeedback.correct
                      ? "✅ একদম সঠিক উত্তর!"
                      : `💡 সঠিক উত্তর: "${currentMcqWord.mcqAnswer}"`}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-200">
                    {currentMcqWord.example}
                  </p>
                  <button
                    type="button"
                    onClick={handleNextMcq}
                    className="mt-3 w-full cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
                  >
                    {mcqCursor + 1 < mcqOrder.length ? "পরের প্রশ্ন →" : "রেজাল্ট দেখুন 🏆"}
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {/* COMPLETION SCREEN */}
          {tab === "done" ? (
            <div
              className={`mt-4 rounded-2xl border p-5 text-center ${
                passedPack
                  ? "border-emerald-300/35 bg-gradient-to-br from-emerald-400/15 via-amber-400/10 to-slate-950/75"
                  : "border-amber-300/40 bg-gradient-to-br from-amber-400/15 via-rose-400/10 to-slate-950/75"
              }`}
            >
              <p className="text-4xl">{passedPack ? "🏆" : "🎯"}</p>
              <h1 className="mt-2 text-xl font-black text-white sm:text-2xl">
                {passedPack ? `Pack ${parsed.packNumber} পাস করেছেন!` : "আরেকটু চেষ্টা করুন!"}
              </h1>
              <p
                className={`mt-1 text-xs font-semibold sm:text-sm ${
                  passedPack ? "text-emerald-200" : "text-amber-200"
                }`}
              >
                {passedPack
                  ? nextPackNum
                    ? `স্কোর ${accuracy}% — Pack ${nextPackNum} আনলক হয়েছে!`
                    : `স্কোর ${accuracy}% — এই মডিউলের সব ২৫টি প্যাক (২৫০ শব্দ) সম্পন্ন!`
                  : `পরের প্যাক আনলক করতে কমপক্ষে ৭০% স্কোর লাগবে (আপনার স্কোর: ${accuracy}%)।`}
              </p>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                {passedPack && nextPackNum ? (
                  <Link
                    href={`/bd-exam-vocab/${parsed.module}-${nextPackNum}`}
                    className="rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-5 py-2.5 text-xs font-extrabold text-[#0f0f1a] sm:text-sm"
                  >
                    Pack {nextPackNum} শুরু করুন →
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      resetExam(words);
                      setTab("exam");
                    }}
                    className="cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-5 py-2.5 text-xs font-extrabold text-[#0f0f1a] sm:text-sm"
                  >
                    🔄 আবার পরীক্ষা দিন
                  </button>
                )}
                <Link
                  href={backHref}
                  className="rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-bold text-slate-100 sm:text-sm"
                >
                  ← সব প্যাক
                </Link>
              </div>
            </div>
          ) : null}
        </section>
      </main>

      {quitOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
          onClick={() => setQuitOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-rose-400/40 bg-slate-900 text-slate-100 shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
              <h3 className="text-sm font-extrabold text-rose-200">পরীক্ষা থেকে বের হবেন?</h3>
              <button
                type="button"
                onClick={() => setQuitOpen(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/10 text-xs font-bold"
              >
                ✕
              </button>
            </div>
            <div className="p-4 text-center">
              <p className="text-xs font-semibold leading-relaxed text-slate-200 sm:text-sm">
                এখন ব্যাক করলে চলমান পরীক্ষার স্কোর সেভ হবে না। আপনি কি বের হতে চান?
              </p>
            </div>
            <div className="flex shrink-0 gap-2 border-t border-white/10 bg-slate-950/50 p-3">
              <button
                type="button"
                onClick={() => setQuitOpen(false)}
                className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 py-2 text-xs font-black text-[#0f0f1a]"
              >
                পরীক্ষা চালিয়ে যান
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAllSpeech();
                  setQuitOpen(false);
                  router.push(backHref);
                }}
                className="flex-1 cursor-pointer rounded-xl border border-rose-400/45 bg-rose-500/20 py-2 text-xs font-extrabold text-rose-100"
              >
                হ্যাঁ, বের হন
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
