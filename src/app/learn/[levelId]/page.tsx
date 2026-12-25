"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import PremiumLockedNotice from "@/components/PremiumLockedNotice";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync, requiresPremium } from "@/lib/premium";
import { useWordData } from "@/lib/useWordData";
import { trackModuleActivity } from "@/lib/activityTracker";
import { playBanglaMeaning, preloadBanglaAudio, stopBanglaAudio } from "@/lib/banglaAudio";
import { playEnglishWord, preloadEnglishAudio, stopEnglishAudio } from "@/lib/englishAudio";
import { dataLoader } from "@/lib/dataLoader";
import { saveLevelProgress } from "@/lib/progressSync";
import { playSound } from "@/lib/sounds";
import { recordWeakWord } from "@/lib/weakWords";
import CustomKeyboard from "@/components/CustomKeyboard";
import SaveWordButton from "@/components/SaveWordButton";

interface Word {
  word: string;
  pos: string;
  phonetic: string;
  bangla: string;
  example: string;
  example_bn?: string;
}

export default function LearnLevelPage() {
  const params = useParams<{ levelId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const levelId = params?.levelId ?? "beginner-1";

  const parts = levelId.split("-");
  const stage = parts[0] ?? "beginner";
  const levelNumber = Number(parts[1] ?? "1");
  const file = `level_${String(Number.isFinite(levelNumber) ? levelNumber : 1).padStart(2, "0")}`;
  const isDemoLevel = stage === "demo";
  const returnToDashboard = searchParams.get("from") === "dashboard";
  const backHref = returnToDashboard ? "/dashboard" : stage === "demo" ? "/demo" : `/stage/${stage}`;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [typedValue, setTypedValue] = useState("");
  const [showCustomKeyboard, setShowCustomKeyboard] = useState(false);
  const [examMode, setExamMode] = useState(false);
  const [restartNotice, setRestartNotice] = useState(false);
  const [examAttempts, setExamAttempts] = useState(0);
  const [examFeedback, setExamFeedback] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const lastAutoSpokenKeyRef = useRef<string | null>(null);
  const [speechRate, setSpeechRate] = useState<0.7 | 1>(1);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);
  const needsPremium = requiresPremium(levelNumber, isDemoLevel);
  const initialPremium = needsPremium ? getCachedPremiumSnapshotSync() : null;
  const [accessReady, setAccessReady] = useState(() => !needsPremium || Boolean(initialPremium));
  const [hasSession, setHasSession] = useState(() => Boolean(initialPremium?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialPremium?.isPremium));
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(pointer: coarse) and (max-width: 767px)");
    const update = () => setIsTouchDevice(media.matches);
    update();
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
    }
  }, []);

  useEffect(() => {
    if (!isTouchDevice) {
      setShowCustomKeyboard(false);
    }
  }, [isTouchDevice]);

  const { words, isLoading, error, retry } = useWordData(stage, file);

  useEffect(() => {
    let mounted = true;

    const loadPremiumState = async () => {
      if (!needsPremium) {
        setAccessReady(true);
        return;
      }

      const snapshot = await fetchPremiumSnapshot();
      if (!mounted) return;
      setHasSession(snapshot.hasSession);
      setIsPremium(snapshot.isPremium);
      setAccessReady(true);
    };

    loadPremiumState();
    return () => {
      mounted = false;
    };
  }, [needsPremium]);

  const totalWords = words.length;
  const isCompleted = currentIndex >= totalWords && totalWords > 0;
  const activeWord = words[currentIndex % Math.max(words.length, 1)];
  const expectedWord = activeWord?.word?.toLowerCase() ?? "";
  const normalizedTyped = typedValue.toLowerCase();
  // expectedWord non-empty na hole (word pack load howar age) isCorrect false thakbe.
  // Nahole load-er shomoy "" === "" true hoye mount-eই correct sound baje uthto.
  const isCorrect = expectedWord.length > 0 && normalizedTyped === expectedWord;

  // Sound effects: play a positive chime the moment a word becomes correct,
  // and a winner sound when the whole level is completed. Refs track the
  // previous value so each sound fires once per transition (not every render).
  const prevCorrectRef = useRef(false);
  const prevCompletedRef = useRef(false);

  useEffect(() => {
    if (isCorrect && !prevCorrectRef.current && !isCompleted) {
      playSound("correct");
    }
    prevCorrectRef.current = isCorrect;
  }, [isCorrect, isCompleted]);

  useEffect(() => {
    if (isCompleted && !prevCompletedRef.current) {
      playSound("winner");
    }
    prevCompletedRef.current = isCompleted;
  }, [isCompleted]);

  const handleCustomKeyPress = (key: string) => {
    setTypedValue((prev) => (prev + key).slice(0, expectedWord.length));
  };

  const handleCustomBackspace = () => {
    setTypedValue((prev) => prev.slice(0, -1));
  };

  const handleCustomEnter = () => {
    if (isCorrect && !isCompleted) {
      handleNext();
    }
  };

  const progressPercent = useMemo(() => {
    return (Math.min(currentIndex + 1, totalWords) / totalWords) * 100;
  }, [currentIndex, totalWords]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return;
      const preferredVoice =
        voices.find((v) => v.lang === "en-US" && (v.voiceURI.toLowerCase().includes("female") || v.name.toLowerCase().includes("samantha"))) ||
        voices.find((v) => v.name.toLowerCase().includes("samantha")) ||
        voices.find((v) => v.lang === "en-US") ||
        null;
      setSelectedVoiceURI(preferredVoice?.voiceURI ?? null);
    };
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
    return () => { window.speechSynthesis.onvoiceschanged = null; };
  }, []);

  const speakWord = () => {
    if (isCompleted || !activeWord) return;
    playEnglishWord({
      stage,
      file,
      index: currentIndex % Math.max(words.length, 1),
      text: activeWord.word,
      rate: speechRate,
      voiceURI: selectedVoiceURI,
    });
    // Immediately refocus to prevent keyboard dismissal
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  useEffect(() => {
    if (isCompleted || words.length === 0) return;
    const idx = currentIndex % words.length;
    const upcoming = [idx, idx + 1, idx + 2].filter((i) => i < words.length);
    preloadBanglaAudio(stage, file, upcoming);
    preloadEnglishAudio(stage, file, upcoming);
    // Warm next level JSON when nearing completion so "Next Level" is instant
    if (!isDemoLevel && idx >= words.length - 4 && Number.isFinite(levelNumber)) {
      const nextFile = `level_${String(levelNumber + 1).padStart(2, "0")}`;
      void dataLoader.loadData(stage, nextFile).catch(() => {});
    }
  }, [stage, file, currentIndex, words.length, isCompleted, isDemoLevel, levelNumber]);

  const speakTerm = (term: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !term.trim()) return;
    stopBanglaAudio();
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(term);
    utterance.lang = "en-US";
    utterance.rate = speechRate;
    if (selectedVoiceURI) {
      const matchedVoice = window.speechSynthesis.getVoices().find((v) => v.voiceURI === selectedVoiceURI);
      if (matchedVoice) utterance.voice = matchedVoice;
    }
    window.speechSynthesis.speak(utterance);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const speakBangla = () => {
    if (isCompleted || !activeWord) return;
    stopEnglishAudio();
    playBanglaMeaning({
      stage,
      file,
      index: currentIndex % Math.max(words.length, 1),
      text: activeWord.bangla,
    });
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  useEffect(() => {
    if (!restartNotice) return;
    const t = window.setTimeout(() => setRestartNotice(false), 1800);
    return () => window.clearTimeout(t);
  }, [restartNotice]);

  useEffect(() => {
    if (!isDemoLevel || typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(`completed_${levelId}`);
      window.localStorage.removeItem(`speak_completed_${levelId}`);
    } catch (e) {
      console.warn("localStorage cleanup error", e);
    }
  }, [isDemoLevel, levelId]);

  useEffect(() => {
    if (!isDemoLevel || !isCompleted) return;
    let mounted = true;
    const t = window.setTimeout(() => {
      if (mounted) router.replace(backHref);
    }, 1200);
    return () => {
      mounted = false;
      window.clearTimeout(t);
    };
  }, [isDemoLevel, isCompleted, router, backHref]);

  // Auto-play English pronunciation from word #2 onwards in Practice Mode only.
  // Never auto-plays on word #1 (currentIndex === 0) and never in Exam Mode.
  useEffect(() => {
    if (examMode || isCompleted || currentIndex < 1 || !activeWord) return;
    const key = `${levelId}:${currentIndex}:${activeWord.word}`;
    if (lastAutoSpokenKeyRef.current === key) return;
    lastAutoSpokenKeyRef.current = key;

    const timer = window.setTimeout(() => {
      stopBanglaAudio();
      stopEnglishAudio();
      playEnglishWord({
        stage,
        file,
        index: currentIndex % Math.max(words.length, 1),
        text: activeWord.word,
        rate: speechRate,
        voiceURI: selectedVoiceURI,
      });
    }, 180);

    return () => {
      window.clearTimeout(timer);
    };
  }, [examMode, isCompleted, currentIndex, activeWord, levelId, stage, file, words.length, speechRate, selectedVoiceURI]);

  // Reset per-word exam attempt counter when moving to a new word or toggling Exam Mode
  useEffect(() => {
    setExamAttempts(0);
    setExamFeedback(null);
  }, [currentIndex, examMode]);

  const handleNext = () => {
    if (!activeWord) return;
    if (!isCorrect) {
      if (!isDemoLevel) {
        recordWeakWord({
          stage,
          file,
          wordIndex: currentIndex % Math.max(words.length, 1),
          word: activeWord.word,
          bangla: activeWord.bangla,
          phonetic: activeWord.phonetic,
          pos: activeWord.pos,
          example: activeWord.example,
          synonyms: activeWord.synonyms,
          antonyms: activeWord.antonyms,
          sourceMode: "typing",
        });
      }
      if (examMode) {
        const nextAttempts = examAttempts + 1;
        setTypedValue("");
        if (nextAttempts < 3) {
          setExamAttempts(nextAttempts);
          setExamFeedback(`ভুল হয়েছে (${nextAttempts}/3) — আরও ${3 - nextAttempts} বার চেষ্টা বাকি`);
          return;
        }
        // 3rd wrong attempt: save to Review list (already recorded above) & advance to next word
        setExamAttempts(0);
        setExamFeedback(`৩ বার ভুল — "${activeWord.word}" রিভিউ লিস্টে যোগ হয়েছে`);
        const nextIndex = currentIndex + 1;
        if (nextIndex >= totalWords) {
          if (!isDemoLevel && typeof window !== "undefined") {
            const now = new Date().getTime();
            window.localStorage.setItem(`study_timestamp_${levelId}`, now.toString());
            window.localStorage.setItem(`completed_${levelId}`, "true");
            void saveLevelProgress(levelId, { completed: true, studiedAtMs: now });
          }
          setShowSuccessModal(true);
          setCurrentIndex(nextIndex);
        } else {
          setCurrentIndex(nextIndex);
        }
      }
      return;
    }
    // Record a study timestamp whenever the user answers correctly (counts as practice).
    // Do not record for demo levels. This ensures "Last Studied" reflects actual practice,
    // not just opening/unlocking a level.
    if (!isDemoLevel && typeof window !== "undefined") {
      trackModuleActivity("learn");
      try {
        const now = new Date().getTime();
        window.localStorage.setItem(`study_timestamp_${levelId}`, now.toString());
      } catch (e) {
        console.warn("Could not write study timestamp", e);
      }
    }

    const nextIndex = currentIndex + 1;
    const isLevelComplete = nextIndex >= totalWords;

    if (isLevelComplete && examMode) {
      if (!isDemoLevel && typeof window !== "undefined") {
        // Set completion timestamp
        const now = new Date().getTime();
        window.localStorage.setItem(`study_timestamp_${levelId}`, now.toString());
        window.localStorage.setItem(`completed_${levelId}`, "true");
        void saveLevelProgress(levelId, { completed: true, studiedAtMs: now });
        
        // Track exam attempt as correct
        const attemptKey = `exam_attempt_${Date.now()}`;
        window.localStorage.setItem(attemptKey, JSON.stringify({ correct: true, timestamp: now }));
      }
      // Show success modal and update index
      setShowSuccessModal(true);
      setCurrentIndex(nextIndex);
      setTypedValue("");
    } else if (isLevelComplete && !examMode && !isDemoLevel && typeof window !== "undefined") {
      // Track for regular practice mode
      const now = new Date().getTime();
      window.localStorage.setItem(`study_timestamp_${levelId}`, now.toString());
      void saveLevelProgress(levelId, { studiedAtMs: now });
      setTypedValue("");
      setCurrentIndex(nextIndex);
    } else {
      // Normal progression
      setTypedValue("");
      setCurrentIndex(nextIndex);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && isCorrect && !isCompleted) {
      e.preventDefault();
      handleNext();
    }
  };

  const handleRetry = () => { if (!examMode) setTypedValue(""); };

  const handleGoToNextLevel = () => {
    const nextLevelNumber = levelNumber + 1;
    const nextLevelId = `${stage}-${nextLevelNumber}`;
    router.push(`/learn/${nextLevelId}`);
  };

  const toggleExamMode = () => {
    setExamMode((prev) => !prev);
    setCurrentIndex(0);
    setTypedValue("");
    setRestartNotice(false);
    setShowSuccessModal(false);
  };

  useEffect(() => {
    if (!examMode || typeof window === "undefined") return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    const handleClickCapture = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");

      if (!anchor) return;

      event.preventDefault();

      const confirmed = window.confirm("আপনি কি পরীক্ষাটি ছেড়ে যেতে চান? আপনার progress হারাতে পারেন.");
      if (!confirmed) return;

      const href = anchor.getAttribute("href");
      if (href) {
        router.push(href);
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleClickCapture, true);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleClickCapture, true);
    };
  }, [examMode, router]);

  // Refs and handlers to make the input keyboard-safe on mobile.
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const iv = inputRef.current;
    if (!iv) return;

    const onFocus = () => {
      // If visualViewport exists, adjust bottom padding so keyboard doesn't cover input
      const vv: any = (typeof window !== "undefined" && (window as any).visualViewport) || null;
      let resizeHandler: (() => void) | null = null;

      if (vv && mainRef.current) {
        resizeHandler = () => {
          const bottomPad = Math.max(0, window.innerHeight - vv.height);
          // apply padding to the main container so content is pushed above keyboard
          mainRef.current!.style.paddingBottom = `${bottomPad + 20}px`;
        };
        vv.addEventListener("resize", resizeHandler);
        // initial adjust
        resizeHandler();
      }

      // scroll input into view
      setTimeout(() => {
        try { iv.scrollIntoView({ behavior: "smooth", block: "center" }); } catch { /* ignore */ }
      }, 50);

      const onBlur = () => {
        if (vv && resizeHandler && mainRef.current) {
          vv.removeEventListener("resize", resizeHandler!);
          mainRef.current.style.paddingBottom = "";
        }
      };

      iv.addEventListener("blur", onBlur, { once: true });
    };

    iv.addEventListener("focus", onFocus);
    return () => iv.removeEventListener("focus", onFocus);
  }, [inputRef, mainRef]);

  if (isLoading) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
        <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />
        <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl items-center justify-center">
          <p className="text-slate-300">Loading words...</p>
        </main>
      </div>
    );
  }

  if (error && words.length === 0) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
        <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />
        <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl items-center justify-center px-4">
          <div className="rounded-2xl border border-rose-300/30 bg-rose-300/10 p-6 text-center">
            <p className="text-rose-100">{error}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-4 rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-slate-100"
            >
              Retry
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (needsPremium && !accessReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-100">
        <p className="text-sm">Checking access...</p>
      </div>
    );
  }

  if (needsPremium && !hasSession) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
        <main className="mx-auto flex min-h-screen w-full max-w-2xl items-center px-4 sm:px-6">
          <section className="w-full rounded-3xl border border-cyan-200/25 bg-gradient-to-br from-slate-900/80 via-slate-900/72 to-[#122531]/70 p-6 text-center shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-8">
            <h1 className="text-2xl font-extrabold">Level 2+ এর জন্য Login করুন</h1>
            <p className="mt-3 text-sm text-slate-300">এই level unlock করতে আগে account এ login করতে হবে।</p>
            <div className="mt-6 flex justify-center gap-3">
              <Link href="/login" className="inline-flex rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a]">
                Login
              </Link>
              <Link href="/" className="inline-flex rounded-xl border border-white/25 bg-white/15 px-5 py-2.5 text-sm font-semibold text-slate-100">
                ← ল্যান্ডিং পেজে ফিরে যান
              </Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (needsPremium && !isPremium) {
    return (
      <PremiumLockedNotice
        message="এই Learn level unlock করতে payment submit করুন। Approval হলেই access পাবেন।"
      />
    );
  }

  if (!activeWord) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
        <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl items-center justify-center">
          <p className="text-slate-300">কোনো শব্দ পাওয়া যায়নি।</p>
        </main>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main ref={mainRef} className="relative z-10 mx-auto w-full max-w-4xl px-2.5 py-2.5 pb-[calc(env(safe-area-inset-bottom)+14rem)] sm:px-6 sm:py-6 lg:px-8">
        <section className="rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/85 via-slate-900/75 to-[#122531]/75 p-3 shadow-2xl shadow-black/35 backdrop-blur-xl sm:rounded-3xl sm:p-6">
          {/* Compact Single-Row Top Bar */}
          <div className="flex items-center gap-2.5 sm:gap-4">
            <Link
              href={backHref}
              className="shrink-0 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-white/20 active:scale-95 sm:px-3.5 sm:py-2 sm:text-sm"
            >
              ← <span className="hidden sm:inline">{stage === "demo" ? "Demo" : "Stage"}</span>
            </Link>

            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-300 sm:text-xs">
                <span>{Math.min(currentIndex + 1, totalWords)} / {totalWords}</span>
                <span>{Math.round(progressPercent)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200/15 sm:h-2.5">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all" style={{ width: `${progressPercent}%` }} />
              </div>
            </div>

            <button
              type="button"
              onClick={toggleExamMode}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold transition active:scale-95 cursor-pointer sm:px-3.5 sm:py-2 sm:text-sm ${
                examMode
                  ? "border border-rose-300/50 bg-rose-400/25 text-rose-100"
                  : "border border-cyan-200/35 bg-cyan-200/15 text-cyan-100 hover:bg-cyan-200/24"
              }`}
            >
              {examMode ? "Exam: ON" : "Exam"}
            </button>
          </div>

          {examMode && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200 sm:text-xs">
              <span>Exam Mode: প্রতি শব্দে ৩ বার চেষ্টা</span>
              <span className="rounded-full border border-amber-300/40 bg-amber-400/20 px-2 py-0.5 text-[11px] font-extrabold text-amber-100">
                চেষ্টা: {examAttempts} / 3
              </span>
            </div>
          )}
          {examFeedback && <p className="mt-1.5 text-xs font-bold text-rose-300 sm:text-sm">{examFeedback}</p>}
          {restartNotice && <p className="mt-1.5 text-xs font-semibold text-rose-300 sm:text-sm">ভুল হয়েছে। আবার চেষ্টা করুন।</p>}

          {!isCompleted ? (
            <>
              <div className="mt-3 rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-cyan-300/14 to-[#2d3240]/92 p-3 shadow-lg shadow-black/20 sm:mt-5 sm:p-5">
                {/* Word + Compact Action Bar */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {!examMode ? (
                      <h1 className="max-w-full break-words text-2xl font-extrabold leading-tight tracking-wide text-white sm:text-4xl">
                        {activeWord.word}
                      </h1>
                    ) : (
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-200">
                        ইংরেজি বানানটি লিখুন
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-cyan-200/35 bg-cyan-200/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-100 sm:text-xs">
                        {activeWord.pos}
                      </span>
                      {!examMode && activeWord.phonetic ? (
                        <span className="text-xs text-slate-300 sm:text-sm">{activeWord.phonetic}</span>
                      ) : null}
                    </div>
                  </div>

                  {/* Compact Inline Audio + Save Buttons */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={speakWord}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/20 bg-white/12 px-2.5 text-xs font-bold text-white transition hover:bg-white/20 active:scale-95 cursor-pointer sm:h-10 sm:px-3 sm:text-sm touch-feedback"
                      aria-label="Play English pronunciation"
                    >
                      <img src="/icons/premium/megaphone-front-premium.svg" alt="English" className="h-4 w-4" />
                      <span>EN</span>
                    </button>
                    <button
                      type="button"
                      onClick={speakBangla}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-2.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-400/25 active:scale-95 cursor-pointer sm:h-10 sm:px-3 sm:text-sm touch-feedback"
                      aria-label="Play Bangla meaning"
                    >
                      <img src="/icons/premium/megaphone-front-premium.svg" alt="Bangla" className="h-4 w-4" />
                      <span>বাংলা</span>
                    </button>
                    <SaveWordButton
                      compact
                      wordData={{
                        stage,
                        file,
                        wordIndex: currentIndex,
                        word: activeWord.word,
                        bangla: activeWord.bangla,
                        phonetic: activeWord.phonetic,
                        pos: activeWord.pos,
                        example: activeWord.example,
                        example_bn: activeWord.example_bn,
                        synonyms: activeWord.synonyms,
                        antonyms: activeWord.antonyms,
                      }}
                    />
                  </div>
                </div>

                {/* Bangla Meaning */}
                <p className="mt-2 text-lg font-extrabold leading-snug text-emerald-300 sm:mt-3 sm:text-2xl">
                  {activeWord.bangla}
                </p>

                {/* Example Sentence (compact on mobile so main word + keyboard stay visible) */}
                <div className="mt-2 rounded-xl border border-cyan-300/20 bg-slate-950/45 px-2.5 py-2 sm:mt-3 sm:px-3.5 sm:py-2.5">
                  <p className="text-xs font-bold italic leading-snug text-white sm:text-sm">
                    {
                      (() => {
                        const example = activeWord.example || "";
                        if (!examMode) return example;
                        if (/_{2,}/.test(example)) return example;
                        return example.replace(new RegExp(`\\b${activeWord.word}\\b`, "gi"), "_".repeat(activeWord.word.length));
                      })()
                    }
                  </p>
                  {!examMode && activeWord.example_bn ? (
                    <p className="mt-1 border-t border-white/10 pt-1 text-[11.5px] font-bold leading-snug text-cyan-200 sm:text-xs">
                      <span className="mr-1 inline-block rounded bg-cyan-400/20 px-1 py-0.5 text-[9px] font-extrabold text-cyan-100 align-middle">
                        অর্থ
                      </span>
                      <span>{activeWord.example_bn}</span>
                    </p>
                  ) : null}
                </div>

                {/* Compact Synonyms & Antonyms */}
                {stage !== "spoken" &&
                !examMode &&
                ((activeWord.synonyms && activeWord.synonyms.length > 0) ||
                  (activeWord.antonyms && activeWord.antonyms.length > 0)) ? (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-white/10 pt-2">
                    {activeWord.synonyms && activeWord.synonyms.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                          Syn:
                        </span>
                        {activeWord.synonyms.map((syn) => (
                          <button
                            key={syn}
                            type="button"
                            onClick={() => speakTerm(syn)}
                            className="rounded-full border border-amber-300/50 bg-amber-400/18 px-2 py-0.5 text-[11px] font-bold text-amber-100 transition hover:bg-amber-400/30 active:scale-95 cursor-pointer sm:px-2.5 sm:text-xs"
                            title="উচ্চারণ শুনুন"
                          >
                            {syn}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {activeWord.antonyms && activeWord.antonyms.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                          Ant:
                        </span>
                        {activeWord.antonyms.map((ant) => (
                          <button
                            key={ant}
                            type="button"
                            onClick={() => speakTerm(ant)}
                            className="rounded-full border border-rose-400/55 bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-100 transition hover:bg-rose-500/35 active:scale-95 cursor-pointer sm:px-2.5 sm:text-xs"
                            title="উচ্চারণ শুনুন"
                          >
                            {ant}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Compact Typing Card */}
              <div className="mt-3 rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-cyan-300/10 to-[#2b303d]/92 p-3 shadow-lg shadow-black/20 sm:mt-5 sm:p-5">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-200 sm:text-sm">শব্দটি লিখুন:</p>
                  <button
                    type="button"
                    onClick={() => setSpeechRate((prev) => (prev === 1 ? 0.7 : 1))}
                    className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-200 hover:bg-white/20 cursor-pointer"
                  >
                    {speechRate === 0.7 ? "🐢 Slow" : "⚡ Normal"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1 sm:gap-1.5">
                  {activeWord.word.split("").map((char: string, index: number) => {
                    const typedChar = normalizedTyped[index];
                    let boxClass = "border-white/20 bg-white/10 text-slate-300";
                    if (typedChar !== undefined) {
                      boxClass = typedChar === char.toLowerCase()
                        ? "border-emerald-300/45 bg-emerald-300/20 text-emerald-100"
                        : "border-rose-300/45 bg-rose-300/20 text-rose-100";
                    }
                    return (
                      <div key={`${char}-${index}`} className={`flex h-8 w-8 items-center justify-center rounded-lg border text-sm font-bold uppercase sm:h-11 sm:w-11 sm:rounded-xl sm:text-lg ${boxClass}`}>
                        {typedChar ?? ""}
                      </div>
                    );
                  })}
                </div>

                {isTouchDevice ? (
                  <div className="relative mt-2.5 sm:mt-3.5">
                    <input
                      ref={inputRef}
                      type="text"
                      value={typedValue}
                      readOnly
                      inputMode="none"
                      className="absolute inset-0 h-full w-full opacity-0 pointer-events-none"
                      aria-hidden="true"
                      tabIndex={-1}
                    />
                    <button
                      type="button"
                      onPointerDown={() => setShowCustomKeyboard(true)}
                      onClick={() => setShowCustomKeyboard(true)}
                      onTouchStart={() => setShowCustomKeyboard(true)}
                      className="w-full rounded-xl border border-white/25 bg-[#0f1730] px-3 py-2.5 text-center text-sm font-bold tracking-[0.14em] text-slate-100 outline-none focus:border-cyan-200/60 sm:px-4 sm:py-3 sm:text-lg sm:tracking-[0.2em]"
                    >
                      {typedValue ? typedValue.toUpperCase() : "এখানে ট্যাপ করে টাইপ করুন"}
                    </button>
                  </div>
                ) : (
                  <input
                    ref={inputRef}
                    type="text"
                    value={typedValue}
                    onChange={(e) => setTypedValue(e.target.value)}
                    onKeyPress={handleKeyPress}
                    inputMode="text"
                    enterKeyHint="done"
                    autoComplete="off"
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="off"
                    className="mt-4 w-full rounded-xl border border-white/25 bg-[#0f1730] px-3 py-3 text-center text-base tracking-[0.12em] text-slate-100 outline-none caret-transparent placeholder:text-slate-500 focus:border-cyan-200/60 sm:px-4 sm:text-xl sm:tracking-[0.2em]"
                    placeholder="Type here"
                  />
                )}
              </div>

              <div className="mt-2.5 flex items-center justify-end gap-2.5 sm:mt-5 sm:gap-3">
                {!examMode && (
                  <button type="button" onClick={handleRetry} className="rounded-xl border border-white/25 bg-white/15 px-4 py-2 text-xs font-bold text-slate-100 transition-all duration-200 hover:bg-white/20 active:scale-95 active:bg-white/25 cursor-pointer sm:px-5 sm:py-2.5 sm:text-sm">Retry</button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={examMode ? typedValue.trim().length === 0 : !isCorrect}
                  className="rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-bold text-[#0f0f1a] transition-all duration-200 enabled:hover:brightness-110 enabled:active:scale-95 enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {examMode ? "Submit / Next" : "Next"}
                </button>
              </div>
            </>
          ) : (
            <div className="mt-8 rounded-2xl border border-emerald-300/30 bg-emerald-300/10 p-6 text-center">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-200">Completed</p>
              <h2 className="mt-2 text-3xl font-extrabold text-emerald-100">দারুণ! ২০টি শব্দ শেষ।</h2>
              <p className="mt-3 text-slate-100">
                {isDemoLevel ? `Demo সম্পন্ন হয়েছে, ${returnToDashboard ? "dashboard" : "landing page"} এ নেওয়া হচ্ছে...` : "সবগুলো ধাপ সফলভাবে সম্পন্ন হয়েছে।"}
              </p>
            </div>
          )}
        </section>
      </main>

      {isTouchDevice && showCustomKeyboard && (
        <CustomKeyboard
          onKeyPress={handleCustomKeyPress}
          onBackspace={handleCustomBackspace}
          onEnter={handleCustomEnter}
        />
      )}

      {showSuccessModal && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-3xl border border-emerald-300/40 bg-gradient-to-br from-emerald-500/15 to-[#16162a]/95 p-8 text-center shadow-2xl backdrop-blur-xl">
            <div className="text-5xl mb-4">🎉</div>
            <h3 className="text-3xl font-extrabold text-emerald-200">অভিনন্দন!</h3>
            <p className="mt-3 text-lg font-semibold text-emerald-100">পরের লেভেল আনলক হয়েছে</p>
            <p className="mt-2 text-sm text-slate-300">আপনি Exam Mode সফলভাবে পাস করেছেন।</p>
            <div className="mt-6 flex flex-col gap-3">
              {stage === "demo" ? (
                <>
                  <Link
                    href="/signup?redirect=%2Fdashboard"
                    className="inline-block w-full rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-3 text-sm font-bold text-[#0f0f1a] transition hover:brightness-110"
                  >
                    ফ্রি অ্যাকাউন্ট খুলে সব লেভেল দেখুন →
                  </Link>
                  <Link
                    href="/"
                    className="inline-block w-full rounded-xl border border-white/25 bg-white/15 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:bg-white/20"
                  >
                    ← ল্যান্ডিং পেজে ফিরে যান
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleGoToNextLevel}
                    className="w-full rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-3 text-sm font-bold text-[#0f0f1a] transition hover:brightness-110"
                  >
                    পরের লেভেল শুরু করুন →
                  </button>
                  <Link
                    href="/dashboard"
                    className="inline-block w-full rounded-xl border border-white/25 bg-white/15 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:bg-white/20"
                  >
                    Dashboard এ ফিরে যান
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
