"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
  const backHref = returnToDashboard ? "/dashboard" : stage === "demo" ? "/demo" : `/stage/${stage}`;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [markedWeakIdx, setMarkedWeakIdx] = useState<number | null>(null);
  const [cardMode, setCardMode] = useState<CardMode>("english-to-bangla");
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);
  const needsPremium = requiresPremium(levelNumber, isDemoLevel);
  const initialPremium = needsPremium ? getCachedPremiumSnapshotSync() : null;
  const [accessReady, setAccessReady] = useState(() => !needsPremium || Boolean(initialPremium));
  const [hasSession, setHasSession] = useState(() => Boolean(initialPremium?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialPremium?.isPremium));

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
      ? "mt-4 break-words text-3xl font-extrabold leading-tight text-emerald-300 sm:text-5xl"
      : "mt-4 break-words text-2xl font-extrabold leading-tight text-slate-50 sm:text-4xl";
  const backValueClass =
    cardMode === "english-to-bangla"
      ? "mt-4 break-words text-3xl font-extrabold leading-tight text-emerald-300 sm:text-5xl"
      : "mt-4 break-words text-3xl font-extrabold leading-tight text-emerald-200 sm:text-5xl";

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <section className="rounded-3xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/80 via-slate-900/72 to-[#122531]/70 p-6 shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-[220px] flex-1">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-300 sm:text-sm">
                <p>Progress</p>
                <p>
                  {Math.min(currentIndex + 1, totalWords)} / {totalWords}
                </p>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-200/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <Link
              href={backHref}
              className="rounded-lg border border-white/25 bg-white/15 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:bg-white/20"
            >
              {stage === "demo" ? "Back to Demo" : "Back to Stage"}
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 p-1">
              <button
                type="button"
                onClick={() => {
                  setCardMode("english-to-bangla");
                  setIsFlipped(false);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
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
                  setCardMode("bangla-to-english");
                  setIsFlipped(false);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  cardMode === "bangla-to-english"
                    ? "bg-emerald-300/25 text-emerald-100"
                    : "text-slate-200 hover:bg-white/12"
                }`}
              >
                BN → EN
              </button>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={speakWord}
                  className="rounded-xl border border-white/25 bg-white/15 px-3 py-2 text-lg transition-all duration-200 hover:bg-white/20 active:scale-95 active:bg-white/25 cursor-pointer sm:hover:scale-105 sm:active:scale-95 touch-feedback"
                  aria-label="Play English pronunciation"
                >
                  <img src="/icons/premium/megaphone-front-premium.svg" alt="English" className="h-5 w-5" />
                </button>
                <p className="text-xs font-semibold text-white">EN শুনুন</p>
              </div>
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={speakBangla}
                  className="rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-3 py-2 text-lg transition-all duration-200 hover:bg-emerald-400/25 active:scale-95 cursor-pointer sm:hover:scale-105 sm:active:scale-95 touch-feedback"
                  aria-label="Play Bangla meaning"
                >
                  <img src="/icons/premium/megaphone-front-premium.svg" alt="Bangla" className="h-5 w-5" />
                </button>
                <p className="text-xs font-semibold text-emerald-300">বাংলা</p>
              </div>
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

          <div
            className="mt-6 cursor-pointer select-none [perspective:1200px]"
            onClick={() => {
              playSound("flip");
              if (!isDemoLevel) trackModuleActivity("flashcard");
              setIsFlipped((prev) => !prev);
            }}
          >
            <div
              className="relative grid w-full transition-transform duration-300 ease-out"
              style={{
                transformStyle: "preserve-3d",
                transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
              }}
            >
              {/* FRONT FACE */}
              <div
                className="col-start-1 row-start-1 flex min-h-72 w-full flex-col items-center justify-center rounded-3xl border border-cyan-300/30 bg-gradient-to-br from-cyan-400/18 via-[#1d3444]/95 to-emerald-400/15 p-6 text-center shadow-xl shadow-black/25 sm:min-h-80 sm:p-8"
                style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
              >
                <p className="text-xs font-extrabold uppercase tracking-[0.25em] text-cyan-200 sm:text-sm">
                  {frontLabel}
                </p>
                <h1 className={frontValueClass}>{frontValue}</h1>
                <p className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1 text-xs font-semibold text-slate-200">
                  <span>🔄</span>
                  <span>ট্যাপ করে ফ্লিপ করুন</span>
                </p>
              </div>

              {/* BACK FACE */}
              <div
                className="col-start-1 row-start-1 flex min-h-72 w-full flex-col items-center justify-center rounded-3xl border border-emerald-300/40 bg-gradient-to-br from-emerald-400/20 via-[#1f4247]/95 to-cyan-400/18 p-6 text-center shadow-xl shadow-black/25 sm:min-h-80 sm:p-8"
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
              >
                <p className="text-xs font-extrabold uppercase tracking-[0.25em] text-emerald-200 sm:text-sm">
                  {backLabel}
                </p>
                <h1 className={backValueClass}>{backValue}</h1>
                {cardMode === "english-to-bangla" ? null : (
                  <p className="mt-2.5 text-sm text-slate-300">{activeWord.phonetic}</p>
                )}
                <div className="mt-4 w-full max-w-lg rounded-xl border border-cyan-300/25 bg-slate-950/40 px-3.5 py-2.5 text-center sm:px-4 sm:py-3">
                  <p className="text-[13.5px] font-bold leading-snug text-white sm:text-base">{activeWord.example}</p>
                  {activeWord.example_bn ? (
                    <p className="mt-1.5 border-t border-white/10 pt-1.5 text-[13px] font-bold leading-snug text-cyan-200 sm:text-sm">
                      {activeWord.example_bn}
                    </p>
                  ) : null}
                </div>
                {stage !== "spoken" &&
                ((activeWord.synonyms && activeWord.synonyms.length > 0) ||
                  (activeWord.antonyms && activeWord.antonyms.length > 0)) ? (
                  <div
                    className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-white/15 pt-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {activeWord.synonyms && activeWord.synonyms.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          Synonym:
                        </span>
                        {activeWord.synonyms.map((syn) => (
                          <button
                            key={syn}
                            type="button"
                            onClick={() => speakTerm(syn)}
                            className="cursor-pointer rounded-full border border-amber-300/60 bg-amber-400/20 px-3 py-1 text-sm font-bold text-amber-100 shadow-sm transition hover:bg-amber-400/30 active:scale-95"
                          >
                            {syn}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {activeWord.antonyms && activeWord.antonyms.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                          Antonym:
                        </span>
                        {activeWord.antonyms.map((ant) => (
                          <button
                            key={ant}
                            type="button"
                            onClick={() => speakTerm(ant)}
                            className="cursor-pointer rounded-full border border-rose-400/65 bg-rose-500/25 px-3 py-1 text-sm font-bold text-rose-100 shadow-sm transition hover:bg-rose-500/35 active:scale-95"
                          >
                            {ant}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {!isDemoLevel ? (
                  <div className="mt-4" onClick={(e) => e.stopPropagation()}>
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
                      className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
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

          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => {
                playSound("prev");
                setCurrentIndex((prev) => Math.max(prev - 1, 0));
                setIsFlipped(false);
                setMarkedWeakIdx(null);
              }}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/[0.08] px-4 py-3.5 text-sm font-extrabold text-slate-100 shadow-md shadow-black/20 transition hover:border-cyan-200/40 hover:bg-white/[0.14] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 sm:text-base"
            >
              <span>←</span>
              <span>Previous</span>
            </button>

            <button
              type="button"
              disabled={currentIndex >= totalWords - 1}
              onClick={() => {
                playSound("next");
                setCurrentIndex((prev) => Math.min(prev + 1, totalWords));
                setIsFlipped(false);
                setMarkedWeakIdx(null);
              }}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-3.5 text-sm font-extrabold text-[#0f0f1a] shadow-lg shadow-cyan-500/20 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 sm:text-base"
            >
              <span>Next</span>
              <span>→</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
