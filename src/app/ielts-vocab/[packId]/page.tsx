"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PremiumLockedNotice from "@/components/PremiumLockedNotice";
import SaveWordButton from "@/components/SaveWordButton";
import { trackModuleActivity } from "@/lib/activityTracker";
import { playBanglaMeaning, preloadBanglaAudio, stopBanglaAudio } from "@/lib/banglaAudio";
import { playEnglishWord, preloadEnglishAudio, stopEnglishAudio } from "@/lib/englishAudio";
import {
  getIeltsVocabStorageKey,
  IELTS_VOCAB_MODULES,
  parseIeltsVocabPackId,
  type IeltsVocabPackData,
  type IeltsVocabWord,
} from "@/lib/ieltsVocab";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";
import { saveLevelProgress } from "@/lib/progressSync";
import { playSound } from "@/lib/sounds";
import { recordWeakWord } from "@/lib/weakWords";

type ActiveTab = "learn" | "challenge" | "done";
type ChallengeStage = "match" | "spotfix";

function randomShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function IeltsVocabPackPage() {
  const params = useParams<{ packId: string }>();
  const router = useRouter();
  const packId = params?.packId ?? "reading-1";
  const parsed = useMemo(() => parseIeltsVocabPackId(packId), [packId]);

  const initialSnap = getCachedPremiumSnapshotSync();
  const isFreePack = parsed?.packNumber === 1;
  const [accessReady, setAccessReady] = useState(() => Boolean(isFreePack || initialSnap?.hasSession));
  const [hasSession, setHasSession] = useState(() => Boolean(initialSnap?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialSnap?.isPremium));
  const [isPrevLocked, setIsPrevLocked] = useState(false);

  const [packData, setPackData] = useState<IeltsVocabPackData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tab, setTab] = useState<ActiveTab>("learn");
  const [wordIndex, setWordIndex] = useState(0);
  const [autoAudio, setAutoAudio] = useState(true);
  const [bnSpeed, setBnSpeed] = useState<0.85 | 1 | 1.15>(() => {
    if (typeof window === "undefined") return 1;
    const saved = window.localStorage.getItem("vocabspeak_ielts_bn_speed");
    if (saved === "0.85") return 0.85;
    if (saved === "1.15") return 1.15;
    return 1;
  });
  const [showExample, setShowExample] = useState(false);
  const [typingInput, setTypingInput] = useState("");
  const [typingCorrect, setTypingCorrect] = useState(false);

  // Challenge Tab State (Round 1: 5+5 Paraphrase Swap, Round 2: 5 Examiner Spot-Fix)
  const [challengeStage, setChallengeStage] = useState<ChallengeStage>("match");
  const [matchBoard, setMatchBoard] = useState<0 | 1>(0);
  const [leftOrder, setLeftOrder] = useState<number[]>([]);
  const [rightOrder, setRightOrder] = useState<number[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [selectedRight, setSelectedRight] = useState<number | null>(null);
  const [matchedSet, setMatchedSet] = useState<Set<number>>(new Set());
  const [wrongPair, setWrongPair] = useState<{ left: number; right: number } | null>(null);

  // Stage 2: 5 Spot-Fix Questions
  const [spotOrder, setSpotOrder] = useState<number[]>([]);
  const [spotCursor, setSpotCursor] = useState(0);
  const [spotOptions, setSpotOptions] = useState<string[]>([]);
  const [spotFeedback, setSpotFeedback] = useState<{ correct: boolean; picked: string } | null>(null);
  const [quitOpen, setQuitOpen] = useState(false);

  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const completedSavedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const typingInputRef = useRef<HTMLInputElement | null>(null);

  const audioStage = parsed ? `ielts${parsed.module}` : "ieltsreading";
  const audioFile = parsed ? `level_${String(parsed.packNumber).padStart(2, "0")}` : "level_01";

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

  const speakEnglish = useCallback(
    (text: string, idx: number) => {
      if (!text.trim()) return;
      stopAllSpeech();
      playEnglishWord({
        stage: audioStage,
        file: audioFile,
        index: idx,
        text: text.trim(),
        rate: 1.05,
      });
    },
    [stopAllSpeech, audioStage, audioFile]
  );

  const cycleBnSpeed = useCallback(() => {
    setBnSpeed((prev) => {
      const next: 0.85 | 1 | 1.15 = prev === 1 ? 0.85 : prev === 0.85 ? 1.15 : 1;
      try {
        window.localStorage.setItem("vocabspeak_ielts_bn_speed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const speakBangla = useCallback(
    (text: string, idx: number, overrideRate?: number) => {
      if (!text.trim()) return;
      stopAllSpeech();
      playBanglaMeaning({
        stage: audioStage,
        file: audioFile,
        index: idx,
        text: text.trim(),
        rate: overrideRate ?? bnSpeed,
      });
    },
    [stopAllSpeech, audioStage, audioFile, bnSpeed]
  );

  useEffect(() => {
    if (!parsed) return;
    let active = true;
    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      if (!snap.hasSession) {
        router.replace(`/login?redirect=${encodeURIComponent(`/ielts-vocab/${packId}`)}`);
        return;
      }
      setHasSession(true);
      setIsPremium(snap.isPremium);
      setAccessReady(true);
    });

    if (typeof window !== "undefined") {
      if (parsed.packNumber > 1) {
        const prevKey = getIeltsVocabStorageKey(parsed.module, parsed.packNumber - 1);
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

  const buildSpotOptions = useCallback((words: IeltsVocabWord[], targetIdx: number) => {
    const target = words[targetIdx];
    if (!target) return [];
    const distractors = randomShuffle(
      words.filter((_, i) => i !== targetIdx).map((w) => w.word)
    ).slice(0, 2);
    return randomShuffle([target.word, ...distractors]);
  }, []);

  const resetChallenge = useCallback(
    (words: IeltsVocabWord[]) => {
      stopAllSpeech();
      setChallengeStage("match");
      setTotalAttempts(0);
      setCorrectCount(0);
      completedSavedRef.current = false;
      setupMatchBoard(0, words.length);
      const pickedFive = randomShuffle(words.map((_, i) => i)).slice(0, Math.min(5, words.length));
      setSpotOrder(pickedFive);
      setSpotCursor(0);
      setSpotFeedback(null);
      if (pickedFive.length > 0) {
        setSpotOptions(buildSpotOptions(words, pickedFive[0]));
      }
    },
    [stopAllSpeech, setupMatchBoard, buildSpotOptions]
  );

  useEffect(() => {
    if (!parsed) return;
    let active = true;
    setLoading(true);
    setLoadError(null);

    void fetch(`/api/ielts-vocab/${encodeURIComponent(packId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("প্যাক ডাটা পাওয়া যায়নি।");
        return (await res.json()) as IeltsVocabPackData;
      })
      .then((data) => {
        if (!active) return;
        setPackData(data);
        setTab("learn");
        setWordIndex(0);
        setTypingInput("");
        setTypingCorrect(false);
        resetChallenge(data.words);
        setLoading(false);
        const indices = data.words.map((_, i) => i);
        preloadEnglishAudio(audioStage, audioFile, indices);
        preloadBanglaAudio(audioStage, audioFile, indices);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "ডাটা লোড করা যায়নি।");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [packId, parsed, resetChallenge, audioStage, audioFile]);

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
      const key = getIeltsVocabStorageKey(parsed.module, parsed.packNumber);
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
      setTab("challenge");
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
            setChallengeStage("spotfix");
          }
        }, 550);
      }
    } else {
      playSound("prev");
      const missed = words[leftIdx];
      if (missed) {
        recordWeakWord({
          stage: audioStage,
          file: audioFile,
          wordIndex: leftIdx,
          word: missed.word,
          bangla: missed.bangla,
          phonetic: missed.phonetic,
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

  const handlePickSpotOption = (picked: string) => {
    if (spotFeedback) return;
    const targetIdx = spotOrder[spotCursor];
    const targetWord = words[targetIdx];
    if (!targetWord) return;

    const isRight = picked.toLowerCase() === targetWord.word.toLowerCase();
    setTotalAttempts((p) => p + 1);
    if (isRight) {
      setCorrectCount((p) => p + 1);
      playSound("swipe");
      speakEnglish(targetWord.word, targetIdx);
    } else {
      playSound("prev");
      recordWeakWord({
        stage: audioStage,
        file: audioFile,
        wordIndex: targetIdx,
        word: targetWord.word,
        bangla: targetWord.bangla,
        phonetic: targetWord.phonetic,
        pos: targetWord.pos,
        example: targetWord.example,
        sourceMode: "typing",
      });
    }
    setSpotFeedback({ correct: isRight, picked });
  };

  const handleNextSpot = () => {
    if (spotCursor + 1 < spotOrder.length) {
      const nextC = spotCursor + 1;
      setSpotCursor(nextC);
      setSpotFeedback(null);
      setSpotOptions(buildSpotOptions(words, spotOrder[nextC]));
      playSound("next");
    } else {
      setTab("done");
    }
  };

  if (!parsed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <p className="text-sm font-bold text-rose-200">প্যাক পাওয়া যায়নি।</p>
        <Link href="/ielts-vocab" className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold">
          ← ফিরে যান
        </Link>
      </div>
    );
  }

  const modMeta = IELTS_VOCAB_MODULES.find((m) => m.id === parsed.module);
  const backHref = `/ielts-vocab?tab=${parsed.module}`;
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
      <PremiumLockedNotice message="IELTS 1000 Verified Band 8.0 Vocabulary (Pack 2–25) আনলক করতে প্রিমিয়াম অ্যাক্টিভ করুন।" />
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
              href={`/ielts-vocab/${parsed.module}-${parsed.packNumber - 1}`}
              className="rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-2.5 text-xs font-extrabold text-[#0f0f1a] sm:text-sm"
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

  const currentSpotWord = words[spotOrder[spotCursor]];

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col justify-center px-2.5 py-3.5 sm:px-6 sm:py-7">
        <section className="w-full rounded-2xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/14 via-[#0d1828]/95 to-[#070b14]/98 px-3 py-3.5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-6">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2">
            {tab === "challenge" ? (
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
                : tab === "challenge"
                  ? challengeStage === "match"
                    ? `জোড়া ${matchBoard + 1}/2`
                    : `কুইজ ${spotCursor + 1}/${spotOrder.length}`
                  : "✓"}
            </span>
          </div>

          {/* 2 Clean Tabs: 1. শিখো | 2. ব্যান্ড ৮ চ্যালেঞ্জ */}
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
                if (tab === "done") resetChallenge(words);
                setTab("challenge");
              }}
              className={`cursor-pointer rounded-lg px-2 py-1.5 text-xs font-extrabold transition sm:py-2 sm:text-sm ${
                tab === "challenge" || tab === "done"
                  ? "bg-gradient-to-r from-cyan-300 to-emerald-300 text-[#0f0f1a] shadow-sm"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              🎮 ২. ব্যান্ড ৮ চ্যালেঞ্জ
            </button>
          </div>

          {/* ================================================================
              TAB 1: 1-GLANCE BAND 5.5 -> BAND 8.0 STUDY CARD (FITS 1 PHONE SCREEN)
             ================================================================ */}
          {tab === "learn" && activeWord ? (
            <div className="mt-2 space-y-2 sm:mt-3 sm:space-y-3">
              {/* Main Upgrade Card */}
              <div className="rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/16 via-[#0c1a2a]/95 to-[#070b14]/98 p-2.5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:p-5">
                {/* Top Row: POS + IPA + Audio Controls */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0 rounded-md border border-cyan-300/35 bg-cyan-400/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-cyan-200">
                      {activeWord.pos}
                    </span>
                    {activeWord.phonetic ? (
                      <span className="truncate font-mono text-[11px] font-semibold text-cyan-200/85 sm:text-xs">
                        {activeWord.phonetic}
                      </span>
                    ) : null}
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
                      title="বাংলা অডিও স্পিড পরিবর্তন করুন (স্লো / স্বাভাবিক / ফাস্ট)"
                      className="cursor-pointer rounded-lg border border-amber-300/35 bg-amber-400/12 px-1.5 py-1 text-[10px] font-extrabold text-amber-200 hover:bg-amber-400/25 sm:px-2 sm:text-[11px]"
                    >
                      {bnSpeed === 0.85 ? "🐢 স্লো" : bnSpeed === 1.15 ? "⚡ ফাস্ট" : "1x"}
                    </button>
                    <SaveWordButton
                      mini
                      wordData={{
                        stage: audioStage,
                        file: audioFile,
                        wordIndex,
                        word: activeWord.word,
                        bangla: activeWord.bangla,
                        phonetic: activeWord.phonetic,
                        pos: activeWord.pos,
                        example: activeWord.example,
                        example_bn: activeWord.exampleBn,
                      }}
                    />
                  </div>
                </div>

                {/* Symmetrical Full-Width Band 5.5 -> Band 8.0 Upgrade (Zero Mid-Word Wrapping) */}
                <div className="mt-2.5 space-y-2">
                  {/* Band 5.5 Simple Row */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/25 bg-amber-400/[0.08] px-3 py-1.5">
                    <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider text-amber-200/90">
                      Band 5.5
                    </span>
                    <span className="min-w-0 text-right text-xs font-bold text-amber-100 sm:text-sm">
                      {activeWord.band6}
                    </span>
                  </div>

                  {/* Band 8.0 Hero Box (Full Width + Bangla Meaning Right Below) */}
                  <div className="rounded-xl border border-emerald-300/40 bg-emerald-400/[0.11] px-3 py-2.5 text-center sm:py-3.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-300">
                      ✨ Band 8.0 Upgrade
                    </p>
                    <h1 className="mt-1 text-xl font-black tracking-wide text-white sm:text-2xl">
                      {activeWord.word}
                    </h1>
                    <p className="mt-1 text-sm font-extrabold text-emerald-300 sm:text-base">
                      {activeWord.bangla}
                    </p>
                  </div>
                </div>

                {/* Short Power Phrase (Collocation) + Optional 1-Tap Example */}
                <div className="mt-2 rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 text-xs font-bold text-slate-100 sm:text-sm">
                      <span className="text-amber-300">📌</span> {activeWord.collocation}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowExample((v) => !v)}
                      className="shrink-0 cursor-pointer rounded-md border border-white/15 bg-white/8 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-white/15"
                    >
                      {showExample ? "লুকান ▴" : "বাক্য ▾"}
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

                {/* Compact Optional Spelling Practice */}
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
                        : "border-white/15 bg-slate-950/70 text-white placeholder:text-slate-400 focus:border-cyan-300"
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
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-3 py-2 text-xs font-extrabold text-[#0f0f1a] shadow-lg hover:brightness-110 sm:px-4 sm:py-2.5 sm:text-sm"
                >
                  {wordIndex < words.length - 1 ? "Next →" : "🎮 চ্যালেঞ্জ শুরু →"}
                </button>
              </div>
            </div>
          ) : null}

          {/* ================================================================
              TAB 2: BAND 8 CHALLENGE (PARAPHRASE SWAP + EXAMINER SPOT-FIX)
             ================================================================ */}
          {tab === "challenge" && challengeStage === "match" ? (
            <div className="mt-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-cyan-200">
                  🔗 Band 5.5 ↔ Band 8.0 জোড়া মেলাও
                </p>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                  বোর্ড {matchBoard + 1} / 2
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                {/* Left: Band 5.5 Simple */}
                <div className="space-y-1.5">
                  {leftOrder.map((idx) => {
                    const item = words[idx];
                    if (!item) return null;
                    const isMatched = matchedSet.has(idx);
                    const isSelected = selectedLeft === idx;
                    const isWrong = wrongPair?.left === idx;

                    let cls = "border-white/15 bg-slate-800/85 text-amber-100 hover:border-cyan-300/50";
                    if (isMatched) cls = "border-emerald-300/25 bg-emerald-400/10 text-emerald-300/40 opacity-45 cursor-default";
                    else if (isWrong) cls = "border-rose-400 bg-rose-500/25 text-rose-100";
                    else if (isSelected) cls = "border-cyan-300 bg-cyan-400/25 text-white ring-1 ring-cyan-300/60";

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
                        className={`flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-xl border border-b-2 px-2 py-1.5 text-center text-[11.5px] font-bold leading-snug transition sm:text-[13px] ${cls}`}
                      >
                        {isMatched ? "✓ " : ""}
                        {item.band6}
                      </button>
                    );
                  })}
                </div>

                {/* Right: Band 8.0 Upgrade */}
                <div className="space-y-1.5">
                  {rightOrder.map((idx) => {
                    const item = words[idx];
                    if (!item) return null;
                    const isMatched = matchedSet.has(idx);
                    const isSelected = selectedRight === idx;
                    const isWrong = wrongPair?.right === idx;

                    let cls = "border-white/15 bg-slate-800/85 text-white hover:border-cyan-300/50";
                    if (isMatched) cls = "border-emerald-300/25 bg-emerald-400/10 text-emerald-200/40 opacity-45 cursor-default";
                    else if (isWrong) cls = "border-rose-400 bg-rose-500/25 text-rose-100";
                    else if (isSelected) cls = "border-cyan-300 bg-cyan-400/25 text-white ring-1 ring-cyan-300/60";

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
                        className={`flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-xl border border-b-2 px-2 py-1.5 text-center text-[11.5px] font-extrabold leading-snug transition sm:text-[13px] ${cls}`}
                      >
                        {item.word}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {/* STAGE 2: EXAMINER SPOT-FIX (5 1-TAP QUESTIONS, IN-PLACE FEEDBACK) */}
          {tab === "challenge" && challengeStage === "spotfix" && currentSpotWord ? (
            <div className="mt-3.5 space-y-3">
              <div className="rounded-2xl border border-cyan-300/25 bg-slate-950/65 p-4 text-center">
                <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-200">
                  ⚡ Examiner Upgrade ({spotCursor + 1}/{spotOrder.length}) — নিচের হাইলাইট করা অংশটি Band 8.0-এ আপগ্রেড করো
                </p>
                <p className="mt-2.5 text-sm font-bold leading-relaxed text-white sm:text-base">
                  {currentSpotWord.upgradePrompt.split(/(\*\*.*?\*\*)/g).map((seg, i) =>
                    seg.startsWith("**") && seg.endsWith("**") ? (
                      <span
                        key={i}
                        className="mx-0.5 rounded bg-amber-400/25 px-1.5 py-0.5 font-extrabold text-amber-200 underline decoration-amber-300"
                      >
                        {seg.slice(2, -2)}
                      </span>
                    ) : (
                      <span key={i}>{seg}</span>
                    )
                  )}
                </p>
                <p className="mt-1.5 text-xs font-semibold text-emerald-300">
                  বাংলা অর্থ: {currentSpotWord.bangla}
                </p>
              </div>

              {!spotFeedback ? (
                <div className="space-y-2">
                  {spotOptions.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handlePickSpotOption(opt)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-b-2 border-white/15 bg-slate-800/85 px-4 py-3 text-left text-sm font-extrabold text-white transition hover:border-cyan-300/60 hover:bg-slate-800"
                    >
                      <span>{opt}</span>
                      <span className="text-xs font-bold text-cyan-300">→</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div
                  className={`rounded-2xl border p-3.5 ${
                    spotFeedback.correct
                      ? "border-emerald-300/50 bg-emerald-400/15"
                      : "border-rose-400/50 bg-rose-500/15"
                  }`}
                >
                  <p
                    className={`text-sm font-black ${
                      spotFeedback.correct ? "text-emerald-200" : "text-rose-200"
                    }`}
                  >
                    {spotFeedback.correct
                      ? "✅ দারুণ! একদম Band 8.0 আপগ্রেড!"
                      : `💡 সঠিক Band 8.0 শব্দ: "${currentSpotWord.word}"`}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-200">
                    {currentSpotWord.example}
                  </p>
                  <button
                    type="button"
                    onClick={handleNextSpot}
                    className="mt-3 w-full cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
                  >
                    {spotCursor + 1 < spotOrder.length ? "পরেরটি →" : "রেজাল্ট দেখুন 🏆"}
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
                  ? "border-emerald-300/35 bg-gradient-to-br from-emerald-400/15 via-cyan-400/10 to-slate-950/75"
                  : "border-amber-300/40 bg-gradient-to-br from-amber-400/15 via-rose-400/10 to-slate-950/75"
              }`}
            >
              <p className="text-4xl">{passedPack ? "🏆" : "🎯"}</p>
              <h1 className="mt-2 text-xl font-black text-white sm:text-2xl">
                {passedPack ? `Pack ${parsed.packNumber} Band 8.0 Cleared!` : "আরেকটু চেষ্টা করুন!"}
              </h1>
              <p className={`mt-1 text-xs font-semibold sm:text-sm ${passedPack ? "text-emerald-200" : "text-amber-200"}`}>
                {passedPack
                  ? nextPackNum
                    ? `স্কোর ${accuracy}% — +১০টি Band 8.0 শব্দ প্রগ্রেসে যোগ হয়েছে ও Pack ${nextPackNum} আনলক!`
                    : `স্কোর ${accuracy}% — এই মডিউলের সব ২৫টি প্যাক (২৫০ শব্দ) সম্পন্ন!`
                  : `পরের প্যাক আনলক করতে কমপক্ষে ৭০% স্কোর লাগবে (আপনার স্কোর: ${accuracy}%)।`}
              </p>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                {passedPack && nextPackNum ? (
                  <Link
                    href={`/ielts-vocab/${parsed.module}-${nextPackNum}`}
                    className="rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-xs font-extrabold text-[#0f0f1a] sm:text-sm"
                  >
                    পরের প্যাক (Pack {nextPackNum}) →
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    resetChallenge(words);
                    setTab("challenge");
                  }}
                  className="cursor-pointer rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-4 py-2.5 text-xs font-extrabold text-cyan-100 hover:bg-cyan-400/25 sm:text-sm"
                >
                  🔄 আবার চ্যালেঞ্জ দিন
                </button>
                <Link
                  href={backHref}
                  className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/20 sm:text-sm"
                >
                  সব প্যাক দেখুন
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
              <h3 className="text-sm font-extrabold text-rose-200">চ্যালেঞ্জ থেকে বের হবেন?</h3>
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
                এখন ব্যাক করলে চলমান চ্যালেঞ্জের স্কোর সেভ হবে না। আপনি কি বের হতে চান?
              </p>
            </div>
            <div className="flex shrink-0 gap-2 border-t border-white/10 bg-slate-950/50 p-3">
              <button
                type="button"
                onClick={() => setQuitOpen(false)}
                className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 py-2 text-xs font-black text-[#0f0f1a]"
              >
                চালিয়ে যান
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
