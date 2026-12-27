"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PremiumLockedNotice from "@/components/PremiumLockedNotice";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync, requiresPremium } from "@/lib/premium";
import { useWordData } from "@/lib/useWordData";
import { trackModuleActivity } from "@/lib/activityTracker";
import { playBanglaMeaning, preloadBanglaAudio, stopBanglaAudio } from "@/lib/banglaAudio";
import { playEnglishWord, preloadEnglishAudio, stopEnglishAudio } from "@/lib/englishAudio";
import { playSound } from "@/lib/sounds";
import { recordWeakWord } from "@/lib/weakWords";
import SaveWordButton from "@/components/SaveWordButton";

interface Word {
  word: string;
  pos: string;
  phonetic: string;
  bangla: string;
  example: string;
  example_bn?: string;
}

type CardMode = "english-to-bangla" | "bangla-to-english";

export default function FlashcardLevelPage() {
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
  const backHref = returnToDashboard
    ? "/dashboard"
    : stage === "demo"
      ? "/demo"
      : stage === "patterns"
        ? "/stage/spoken"
        : `/stage/${stage}`;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [slideDirection, setSlideDirection] = useState<"none" | "next" | "prev">("none");
  const [markedWeakIdx, setMarkedWeakIdx] = useState<number | null>(null);
  const [cardMode, setCardMode] = useState<CardMode>("english-to-bangla");
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);
  const needsPremium = stage === "patterns" ? false : requiresPremium(levelNumber, isDemoLevel);
  const initialPremium = needsPremium ? getCachedPremiumSnapshotSync() : null;
  const [accessReady, setAccessReady] = useState(() => !needsPremium || Boolean(initialPremium));
  const [hasSession, setHasSession] = useState(() => Boolean(initialPremium?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialPremium?.isPremium));
  const [isPatternLocked, setIsPatternLocked] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (stage === "patterns" && levelNumber > 1) {
      const prevDone =
        window.localStorage.getItem(`completed_patterns-${levelNumber - 1}`) === "true";
      setIsPatternLocked(!prevDone);
    } else {
      setIsPatternLocked(false);
    }
  }, [stage, levelNumber]);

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

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) {
        return;
      }

      const preferredVoice =
        voices.find(
          (voice) =>
            voice.lang === "en-US" &&
            (voice.voiceURI.toLowerCase().includes("female") ||
              voice.name.toLowerCase().includes("samantha")),
        ) ||
        voices.find((voice) => voice.name.toLowerCase().includes("samantha")) ||
        voices.find((voice) => voice.lang === "en-US") ||
        null;

      setSelectedVoiceURI(preferredVoice?.voiceURI ?? null);
    };

    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const totalWords = words.length;
  const isCompleted = totalWords > 0 && currentIndex >= totalWords;
  const activeWord = !isCompleted ? words[currentIndex] : undefined;

  const progressPercent = useMemo(() => {
    if (totalWords === 0) {
      return 0;
    }

    return (Math.min(currentIndex + 1, totalWords) / totalWords) * 100;
  }, [currentIndex, totalWords]);

  useEffect(() => {
    if (!isDemoLevel || typeof window === "undefined") {
      return;
    }

    try {
      window.localStorage.removeItem(`completed_${levelId}`);
    } catch (e) {
      console.warn("localStorage cleanup error", e);
    }
  }, [isDemoLevel, levelId]);

  useEffect(() => {
    if (!isDemoLevel || !isCompleted) {
      return;
    }

    let mounted = true;
    const t = window.setTimeout(() => {
      if (mounted) router.replace(backHref);
    }, 1200);
    return () => {
      mounted = false;
      window.clearTimeout(t);
    };
  }, [isDemoLevel, isCompleted, router, backHref]);

  const speakWord = () => {
    if (!activeWord) return;
    playEnglishWord({
      stage,
      file,
      index: currentIndex,
      text: activeWord.word,
      rate: 0.92,
      voiceURI: selectedVoiceURI,
    });
  };

  useEffect(() => {
    if (isCompleted || totalWords === 0) return;
    const upcoming = [currentIndex, currentIndex + 1, currentIndex + 2].filter((i) => i < totalWords);
    preloadBanglaAudio(stage, file, upcoming);
    preloadEnglishAudio(stage, file, upcoming);
  }, [stage, file, currentIndex, totalWords, isCompleted]);

  const speakTerm = (term: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !term.trim()) return;
    stopBanglaAudio();
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(term);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    if (selectedVoiceURI) {
      const matchedVoice = window.speechSynthesis
        .getVoices()
        .find((voice) => voice.voiceURI === selectedVoiceURI);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }
    }
    window.speechSynthesis.speak(utterance);
  };

  const speakBangla = () => {
    if (!activeWord) return;
    stopEnglishAudio();
    playBanglaMeaning({
      stage,
      file,
      index: currentIndex,
      text: activeWord.bangla,
    });
  };

  const handleFlip = useCallback(() => {
    playSound("flip");
    if (!isDemoLevel) trackModuleActivity("flashcard");
    setIsFlipped((prev) => !prev);
  }, [isDemoLevel]);

  const handleGoPrev = useCallback(() => {
    if (currentIndex <= 0) return;
    playSound("prev");
    setSlideDirection("prev");
    setIsFlipped(false);
    setMarkedWeakIdx(null);
    setCurrentIndex((prev) => Math.max(prev - 1, 0));
  }, [currentIndex]);

  const handleGoNext = useCallback(() => {
    if (currentIndex >= totalWords - 1) return;
    playSound("next");
    setSlideDirection("next");
    setIsFlipped(false);
    setMarkedWeakIdx(null);
    setCurrentIndex((prev) => Math.min(prev + 1, totalWords));
  }, [currentIndex, totalWords]);

  // Laptop keyboard shortcuts (Quizlet / Anki style): Space flips, Left/Right navigates
  useEffect(() => {
    if (typeof window === "undefined" || isCompleted || !activeWord) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (event.code === "Space") {
        event.preventDefault();
        handleFlip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleGoNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        handleGoPrev();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCompleted, activeWord, handleFlip, handleGoNext, handleGoPrev]);

  if (isLoading) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
        <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />
        <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl items-center justify-center">
          <p className="text-slate-300">Loading flashcards...</p>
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

  if (isPatternLocked) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0f0f1a] px-4 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-amber-300/35 bg-slate-900/90 p-6 text-center shadow-2xl">
          <p className="text-3xl">🔒</p>
          <h1 className="mt-2 text-xl font-extrabold text-white">
            Pack {levelNumber} এখনো লক করা আছে
          </h1>
          <p className="mt-2 text-sm font-medium text-slate-300">
            এই প্যাকটি আনলক করতে আগে <strong className="text-amber-200">Pack {levelNumber - 1}</strong>-এর গেমে কমপক্ষে{" "}
            <strong className="text-emerald-300">৭০% স্কোর</strong> অর্জন করুন।
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              href={`/play/patterns-${levelNumber - 1}`}
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
            >
              Pack {levelNumber - 1} খেলুন →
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

  if (needsPremium && !isPremium) {
    return (
      <PremiumLockedNotice
        message="এই Flashcard level unlock করতে payment submit করুন। Approval হলেই access পাবেন।"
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

  const frontLabel = cardMode === "english-to-bangla" ? "English Word" : "বাংলা অর্থ";
  const backLabel = cardMode === "english-to-bangla" ? "বাংলা অর্থ" : "English Word";
  const frontValue = cardMode === "english-to-bangla" ? activeWord.word : activeWord.bangla;
  const backValue = cardMode === "english-to-bangla" ? activeWord.bangla : activeWord.word;
  const frontValueClass =
    cardMode === "bangla-to-english"
      ? "mt-2 break-words text-2xl font-extrabold leading-tight text-emerald-300 sm:mt-4 sm:text-4xl"
      : "mt-2 break-words text-2xl font-extrabold leading-tight text-slate-50 sm:mt-4 sm:text-4xl";
  const backValueClass =
    cardMode === "english-to-bangla"
      ? "mt-2 break-words text-2xl font-extrabold leading-tight text-emerald-300 sm:mt-4 sm:text-4xl"
      : "mt-2 break-words text-2xl font-extrabold leading-tight text-emerald-200 sm:mt-4 sm:text-4xl";

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col justify-center px-3 py-4 sm:px-6 sm:py-8">
        <section className="w-full rounded-2xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/14 via-[#0d192a]/95 to-[#070b14]/98 p-3.5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-6">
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
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Compact Mode + Audio + Save Row */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:mt-4">
            <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 p-1">
              <button
                type="button"
                onClick={() => {
                  setSlideDirection("none");
                  setCardMode("english-to-bangla");
                  setIsFlipped(false);
                }}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition sm:px-3 sm:py-1.5 sm:text-xs ${
                  cardMode === "english-to-bangla"
                    ? "bg-cyan-300/25 text-cyan-100"
                    : "text-slate-200 hover:bg-white/12"
                }`}
              >
                EN → BN
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlideDirection("none");
                  setCardMode("bangla-to-english");
                  setIsFlipped(false);
                }}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition sm:px-3 sm:py-1.5 sm:text-xs ${
                  cardMode === "bangla-to-english"
                    ? "bg-emerald-300/25 text-emerald-100"
                    : "text-slate-200 hover:bg-white/12"
                }`}
              >
                BN → EN
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={speakWord}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/20 bg-white/12 px-2.5 text-xs font-bold text-white transition-colors hover:bg-white/20 cursor-pointer sm:h-10 sm:px-3 sm:text-sm"
                aria-label="Play English pronunciation"
              >
                <img src="/icons/premium/megaphone-front-premium.svg" alt="English" className="h-4 w-4" />
                <span>EN</span>
              </button>
              <button
                type="button"
                onClick={speakBangla}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-2.5 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-400/25 cursor-pointer sm:h-10 sm:px-3 sm:text-sm"
                aria-label="Play Bangla meaning"
              >
                <img src="/icons/premium/megaphone-front-premium.svg" alt="Bangla" className="h-4 w-4" />
                <span>বাংলা</span>
              </button>
              {activeWord ? (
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
              ) : null}
            </div>
          </div>

          {/* World-Class Silky 3D Flip Deck (Quizlet/Anki Feel — Visible Stacked Deck Rising Forward) */}
          <div className="relative mt-4 pb-6 sm:mt-5 sm:pb-7">
            {/* 3rd card in deck (visible when 2+ cards remain) */}
            {currentIndex < totalWords - 2 ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-7 bottom-0 h-14 rounded-b-2xl border border-cyan-300/22 bg-gradient-to-b from-[#132536]/80 to-[#0e1c2b]/90 shadow-lg shadow-black/30 transition-all duration-300 sm:inset-x-12 sm:rounded-b-3xl"
              />
            ) : null}

            {/* 2nd card in deck (next card peeking underneath — rises to front on Next!) */}
            {currentIndex < totalWords - 1 ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3.5 bottom-3 h-16 rounded-b-2xl border border-cyan-300/32 bg-gradient-to-b from-[#183044]/95 to-[#122536]/95 shadow-xl shadow-black/35 transition-all duration-300 sm:inset-x-6 sm:bottom-3.5 sm:rounded-b-3xl"
              />
            ) : null}

            <div
              key={`${levelId}-${currentIndex}-${cardMode}`}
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
                  className={`fc-face col-start-1 row-start-1 flex min-h-[225px] w-full flex-col items-center justify-center rounded-2xl border border-cyan-300/30 bg-gradient-to-br from-[#193042] via-[#142333] to-[#132b34] p-4 text-center shadow-2xl shadow-black/40 sm:min-h-[285px] sm:rounded-3xl sm:p-8 ${
                    isFlipped ? "pointer-events-none" : ""
                  }`}
                >
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-cyan-200/90 sm:text-xs">
                    {frontLabel}
                  </p>
                  <h1 className={frontValueClass}>{frontValue}</h1>
                  <p className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-slate-200 sm:text-xs">
                    <span>🔄</span>
                    <span>ট্যাপ করে ফ্লিপ করুন</span>
                    <span className="hidden text-slate-400 sm:inline">· Space</span>
                  </p>
                </div>

                {/* BACK FACE */}
                <div
                  className={`fc-face-back col-start-1 row-start-1 flex min-h-[225px] w-full flex-col items-center justify-center rounded-2xl border border-emerald-300/40 bg-gradient-to-br from-[#16383d] via-[#152d38] to-[#13323a] p-4 text-center shadow-2xl shadow-black/40 sm:min-h-[285px] sm:rounded-3xl sm:p-8 ${
                    !isFlipped ? "pointer-events-none" : ""
                  }`}
                >
                <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-emerald-200 sm:text-xs">
                  {backLabel}
                </p>
                <h1 className={backValueClass}>{backValue}</h1>
                {cardMode === "english-to-bangla" ? null : (
                  <p className="mt-1 text-xs text-slate-300 sm:text-sm">{activeWord.phonetic}</p>
                )}
                {activeWord.patternTip ? (
                  <div className="mt-2.5 w-full max-w-lg rounded-xl border border-amber-300/30 bg-amber-400/12 px-3 py-1.5 text-center text-[11.5px] font-bold leading-snug text-amber-100 sm:text-xs">
                    💡 {activeWord.patternTip}
                  </div>
                ) : null}
                <div className="mt-2.5 w-full max-w-lg rounded-xl border border-cyan-300/20 bg-slate-950/45 px-3 py-2 text-center sm:mt-3.5 sm:px-4 sm:py-2.5">
                  <p className="text-xs font-bold leading-snug text-white sm:text-sm">{activeWord.example}</p>
                  {activeWord.example_bn ? (
                    <p className="mt-1 border-t border-white/10 pt-1 text-[11.5px] font-bold leading-snug text-cyan-200 sm:text-xs">
                      {activeWord.example_bn}
                    </p>
                  ) : null}
                </div>
                {stage !== "spoken" &&
                stage !== "patterns" &&
                ((activeWord.synonyms && activeWord.synonyms.length > 0) ||
                  (activeWord.antonyms && activeWord.antonyms.length > 0)) ? (
                  <div
                    className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-t border-white/15 pt-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {activeWord.synonyms && activeWord.synonyms.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                          Syn:
                        </span>
                        {activeWord.synonyms.map((syn) => (
                          <button
                            key={syn}
                            type="button"
                            onClick={() => speakTerm(syn)}
                            className="cursor-pointer rounded-full border border-amber-300/50 bg-amber-400/18 px-2 py-0.5 text-[11px] font-bold text-amber-100 transition hover:bg-amber-400/30 active:scale-95 sm:px-2.5 sm:text-xs"
                          >
                            {syn}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {activeWord.antonyms && activeWord.antonyms.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                          Ant:
                        </span>
                        {activeWord.antonyms.map((ant) => (
                          <button
                            key={ant}
                            type="button"
                            onClick={() => speakTerm(ant)}
                            className="cursor-pointer rounded-full border border-rose-400/55 bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-100 transition hover:bg-rose-500/35 active:scale-95 sm:px-2.5 sm:text-xs"
                          >
                            {ant}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {!isDemoLevel ? (
                  <div className="mt-2.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        recordWeakWord({
                          stage,
                          file,
                          wordIndex: currentIndex,
                          word: activeWord.word,
                          bangla: activeWord.bangla,
                          phonetic: activeWord.phonetic,
                          pos: activeWord.pos,
                          example: activeWord.example,
                          synonyms: activeWord.synonyms,
                          antonyms: activeWord.antonyms,
                          sourceMode: "flashcard",
                        });
                        setMarkedWeakIdx(currentIndex);
                      }}
                      className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition sm:text-xs ${
                        markedWeakIdx === currentIndex
                          ? "border-amber-300/60 bg-amber-400/20 text-amber-100"
                          : "border-white/20 bg-white/10 text-slate-200 hover:border-amber-300/45 hover:bg-amber-400/15 hover:text-amber-100"
                      }`}
                    >
                      {markedWeakIdx === currentIndex
                        ? "✓ রিভিউ লিস্টে যোগ হয়েছে"
                        : "🔁 মনে নেই — রিভিউ লিস্টে রাখুন"}
                    </button>
                  </div>
                ) : null}
              </div>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={handleGoPrev}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/[0.08] px-4 py-3.5 text-sm font-extrabold text-slate-100 shadow-md shadow-black/20 transition-colors hover:border-cyan-200/40 hover:bg-white/[0.14] disabled:cursor-not-allowed disabled:opacity-35 sm:text-base"
            >
              <span>←</span>
              <span>Previous</span>
            </button>

            {stage === "patterns" && currentIndex >= totalWords - 1 ? (
              <Link
                href={`/play/${levelId}`}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-300 via-emerald-300 to-teal-300 px-3 py-3.5 text-center text-xs font-extrabold text-[#0f0f1a] shadow-lg shadow-cyan-500/25 transition hover:brightness-110 sm:px-4 sm:text-sm"
              >
                <span>🎮</span>
                <span>এবার প্র্যাকটিস গেম খেলুন →</span>
              </Link>
            ) : stage === "spoken" && currentIndex >= totalWords - 1 ? (
              <Link
                href={`/speak/${levelId}`}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-300 via-cyan-300 to-emerald-300 px-3 py-3.5 text-center text-xs font-extrabold text-[#0f0f1a] shadow-lg shadow-cyan-500/25 transition hover:brightness-110 sm:px-4 sm:text-sm"
              >
                <span>🎤</span>
                <span>এবার মুখে বলে প্র্যাকটিস →</span>
              </Link>
            ) : (
              <button
                type="button"
                disabled={currentIndex >= totalWords - 1}
                onClick={handleGoNext}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-3.5 text-sm font-extrabold text-[#0f0f1a] shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35 sm:text-base"
              >
                <span>Next</span>
                <span>→</span>
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
