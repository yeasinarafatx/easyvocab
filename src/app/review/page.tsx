"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import CustomKeyboard from "@/components/CustomKeyboard";
import { trackModuleActivity } from "@/lib/activityTracker";
import { playBanglaMeaning, preloadBanglaAudio, stopBanglaAudio } from "@/lib/banglaAudio";
import { playEnglishWord, preloadEnglishAudio, stopEnglishAudio } from "@/lib/englishAudio";
import { isEnglishTranscriptMatch } from "@/lib/speechMatch";
import { playSound } from "@/lib/sounds";
import {
  getActiveWeakWordsSync,
  getWeakWordCategory,
  getWeakWordCategoryLabel,
  markWeakWordMastered,
  resolveWeakWordMode,
  syncWeakWordsWithCloud,
  type WeakWordCategory,
  type WeakWordItem,
} from "@/lib/weakWords";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike extends ArrayLike<SpeechRecognitionAlternativeLike> {
  isFinal?: boolean;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart?: (() => void) | null;
  onresult?: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror?: ((event: { error: string }) => void) | null;
  onend?: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function WeakWordsReviewPage() {
  const [queue, setQueue] = useState<WeakWordItem[]>(() => getActiveWeakWordsSync());
  const [activeCategory, setActiveCategory] = useState<WeakWordCategory>("all");
  const [clearedCount, setClearedCount] = useState(0);
  const [typedValue, setTypedValue] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [showCustomKeyboard, setShowCustomKeyboard] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakStatus, setSpeakStatus] = useState<"idle" | "correct" | "wrong">("idle");
  const [supportsMic, setSupportsMic] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    let active = true;
    void syncWeakWordsWithCloud().then((changed) => {
      if (active && changed) {
        setQueue(getActiveWeakWordsSync());
      }
    });
    return () => {
      active = false;
      stopBanglaAudio();
      stopEnglishAudio();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as Window & {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSupportsMic(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));

    const media = window.matchMedia("(pointer: coarse) and (max-width: 767px)");
    const update = () => setIsTouchDevice(media.matches);
    update();
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      const voice =
        voices.find(
          (v) =>
            v.lang === "en-US" &&
            (v.voiceURI.toLowerCase().includes("female") ||
              v.name.toLowerCase().includes("samantha"))
        ) ||
        voices.find((v) => v.lang === "en-US") ||
        null;
      setSelectedVoiceURI(voice?.voiceURI ?? null);
    };
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<WeakWordCategory, number> = {
      all: queue.length,
      ielts: 0,
      bdexam: 0,
      spoken: 0,
      core: 0,
    };
    for (const item of queue) {
      counts[getWeakWordCategory(item.stage)] += 1;
    }
    return counts;
  }, [queue]);

  const filteredQueue = useMemo(() => {
    if (activeCategory === "all") return queue;
    return queue.filter((item) => getWeakWordCategory(item.stage) === activeCategory);
  }, [queue, activeCategory]);

  const activeWord = filteredQueue[0];
  const activeMode = resolveWeakWordMode(activeWord);
  const totalSession = clearedCount + queue.length;
  const progressPercent = useMemo(() => {
    if (totalSession === 0) return 100;
    return Math.round((clearedCount / totalSession) * 100);
  }, [clearedCount, totalSession]);

  useEffect(() => {
    if (queue.length === 0) return;
    for (const item of queue.slice(0, 3)) {
      preloadBanglaAudio(item.stage, item.file, [item.word_index]);
      preloadEnglishAudio(item.stage, item.file, [item.word_index]);
    }
  }, [queue]);

  // Hide typing custom keyboard if current item is speak or flashcard
  useEffect(() => {
    if (activeMode !== "typing") {
      setShowCustomKeyboard(false);
    }
  }, [activeMode]);

  const expected = activeWord?.word?.trim().toLowerCase() ?? "";
  const normalizedTyped = typedValue.trim().toLowerCase();
  const isTypingCorrect = expected.length > 0 && normalizedTyped === expected;

  const speakEnglish = (text?: string) => {
    if (!text && activeWord) {
      playEnglishWord({
        stage: activeWord.stage,
        file: activeWord.file,
        index: activeWord.word_index,
        text: activeWord.word,
        rate: 0.92,
        voiceURI: selectedVoiceURI,
      });
      return;
    }
    const target = (text ?? activeWord?.word ?? "").trim();
    if (!target || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    stopBanglaAudio();
    stopEnglishAudio();
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(target);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    if (selectedVoiceURI) {
      const matched = window.speechSynthesis.getVoices().find((v) => v.voiceURI === selectedVoiceURI);
      if (matched) utterance.voice = matched;
    }
    window.speechSynthesis.speak(utterance);
  };

  const speakBangla = () => {
    if (!activeWord) return;
    stopEnglishAudio();
    playBanglaMeaning({
      stage: activeWord.stage,
      file: activeWord.file,
      index: activeWord.word_index,
      text: activeWord.bangla,
    });
  };

  const advanceCleared = (sound: "correct" | "swipe" = "swipe") => {
    if (!activeWord) return;
    trackModuleActivity("review");
    markWeakWordMastered(activeWord.word_key);
    const remaining = queue.slice(1);
    setQueue(remaining);
    setClearedCount((prev) => prev + 1);
    setTypedValue("");
    setShowHint(false);
    setCardFlipped(false);
    setSpeakStatus("idle");
    if (remaining.length === 0) {
      playSound("winner");
      setShowCustomKeyboard(false);
    } else {
      playSound(sound);
    }
  };

  const handleTypingMastered = () => {
    if (!activeWord || !isTypingCorrect) return;
    advanceCleared("correct");
  };

  const handleSkip = () => {
    if (queue.length <= 1) return;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
    setQueue((prev) => [...prev.slice(1), prev[0]]);
    setTypedValue("");
    setShowHint(false);
    setCardFlipped(false);
    setSpeakStatus("idle");
  };

  const startVoiceCheck = () => {
    if (!activeWord || typeof window === "undefined") return;
    const win = window as Window & {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) return;

    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    stopBanglaAudio();
    stopEnglishAudio();

    const ua = window.navigator.userAgent || "";
    const isIOS = /iPad|iPhone|iPod/.test(ua);

    const rec = new RecognitionCtor();
    recognitionRef.current = rec;
    rec.lang = "en-US";
    rec.continuous = false;
    rec.interimResults = !isIOS;

    let matched = false;
    setSpeakStatus("idle");

    rec.onstart = () => {
      setListening(true);
    };

    rec.onresult = (event) => {
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        for (let j = 0; j < res.length; j++) {
          const transcript = res[j]?.transcript?.trim() ?? "";
          if (transcript && isEnglishTranscriptMatch(transcript, activeWord.word)) {
            matched = true;
            setSpeakStatus("correct");
            setListening(false);
            try {
              rec.stop();
            } catch {
              // ignore
            }
            window.setTimeout(() => {
              advanceCleared("swipe");
            }, 550);
            return;
          }
        }
      }
    };

    rec.onerror = () => {
      setListening(false);
      if (!matched) setSpeakStatus("wrong");
    };

    rec.onend = () => {
      setListening(false);
      if (!matched) setSpeakStatus((prev) => (prev === "correct" ? "correct" : "wrong"));
    };

    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const modeBadge =
    activeMode === "speak"
      ? { label: "🎤 Speaking Review", cls: "border-emerald-300/45 bg-emerald-400/15 text-emerald-100" }
      : activeMode === "flashcard"
        ? { label: "🃏 Flashcard Review", cls: "border-amber-300/45 bg-amber-400/15 text-amber-100" }
        : { label: "⌨️ Typing Review", cls: "border-cyan-300/45 bg-cyan-400/15 text-cyan-100" };

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-cyan-400/15 blur-3xl" />

      <main
        className={`relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col justify-center px-2.5 py-3 sm:px-6 sm:py-8 ${
          isTouchDevice && showCustomKeyboard ? "pb-64" : ""
        }`}
      >
        <section className="mx-auto w-full min-w-0 rounded-2xl border border-amber-300/30 bg-gradient-to-b from-amber-400/12 via-[#101524]/96 to-[#050811]/98 p-3.5 shadow-2xl shadow-black/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-7">
          <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-3.5">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300 sm:text-[11px]">
                Smart Mistake Review
              </p>
              <h1 className="mt-0.5 truncate text-lg font-black text-white sm:text-2xl">
                দুর্বল শব্দ ও ভুল রিভিউ
              </h1>
            </div>
            <Link
              href="/dashboard"
              className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:px-4 sm:py-2 sm:text-sm touch-feedback"
            >
              ← ড্যাশবোর্ড
            </Link>
          </div>

          {/* Always-visible Module Category Filter Tabs (Spoken, IELTS, Admission & Job, Core) */}
          <div className="mt-3.5 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
            {(["all", "spoken", "ielts", "bdexam", "core"] as WeakWordCategory[]).map((cat) => {
              const count = categoryCounts[cat];
              const isSelected = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat);
                    setTypedValue("");
                    setShowHint(false);
                    setCardFlipped(false);
                    setSpeakStatus("idle");
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition sm:px-3 sm:py-2 sm:text-xs ${
                    cat === "all" ? "col-span-2 sm:col-span-1" : ""
                  } ${
                    isSelected
                      ? "border-amber-300/70 bg-gradient-to-r from-amber-400 to-orange-400 text-[#090d16] shadow-md shadow-amber-500/20"
                      : "border-white/12 bg-white/[0.04] text-slate-200 hover:border-white/30 hover:bg-white/10"
                  }`}
                >
                  <span className="truncate">{getWeakWordCategoryLabel(cat)}</span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                      isSelected
                        ? "bg-black/20 text-[#090d16]"
                        : count > 0
                          ? "bg-amber-400/20 text-amber-200"
                          : "bg-white/10 text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {totalSession > 0 ? (
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-300">
                <span>ক্লিয়ার হয়েছে: {clearedCount} / {totalSession}</span>
                <span className="text-amber-300">বাকি: {queue.length}টি শব্দ</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          ) : null}

          {!activeWord ? (
            <div className="mt-5 rounded-2xl border border-emerald-300/30 bg-gradient-to-b from-emerald-400/12 to-[#070b14]/95 p-6 text-center sm:p-8">
              <p className="text-3xl sm:text-4xl">🎉</p>
              <h2 className="mt-2.5 text-lg font-extrabold text-emerald-200 sm:text-2xl">
                {activeCategory !== "all"
                  ? `${getWeakWordCategoryLabel(activeCategory)}-এ কোনো ভুল বাকি নেই!`
                  : clearedCount > 0
                    ? "অসাধারণ! সব দুর্বল শব্দ ক্লিয়ার!"
                    : "কোনো দুর্বল শব্দ বাকি নেই!"}
              </h2>
              <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
                {activeCategory !== "all" && queue.length > 0
                  ? "অন্যান্য মডিউলের ভুলগুলো দেখতে উপরের ট্যাব পরিবর্তন করুন।"
                  : clearedCount > 0
                    ? `আপনি আজ ${clearedCount}টি কঠিন শব্দ সফলভাবে আয়ত্ত করেছেন।`
                    : "Spoken, IELTS বা Admission/Job প্র্যাকটিস করার সময় যেসব প্রশ্নে ভুল হবে, সেগুলো নিজে থেকেই এখানে জমা হবে।"}
              </p>
              {activeCategory !== "all" && queue.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setActiveCategory("all")}
                  className="mt-5 inline-flex cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-5 py-2.5 text-xs font-extrabold text-[#0f0f1a] transition hover:brightness-110 sm:text-sm"
                >
                  সব ভুল দেখুন ({queue.length}) →
                </button>
              ) : (
                <Link
                  href="/dashboard"
                  className="mt-5 inline-flex rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-xs font-extrabold text-[#0f0f1a] transition hover:brightness-110 sm:text-sm"
                >
                  ড্যাশবোর্ডে ফিরে যান
                </Link>
              )}
            </div>
          ) : (
            <div className="mx-auto mt-6 w-full max-w-2xl">
              {/* Mode Badge + Mistake Counter */}
              <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
                <span className={`rounded-full border px-3 py-1 text-xs font-extrabold ${modeBadge.cls}`}>
                  {modeBadge.label}
                </span>
                <span className="rounded-full border border-rose-300/40 bg-rose-500/20 px-3 py-1 text-xs font-bold text-rose-100">
                  ভুল হয়েছে {activeWord.mistake_count} বার
                </span>
                <span className="rounded-full border border-cyan-200/30 bg-cyan-300/10 px-3 py-1 text-xs font-semibold uppercase text-cyan-100">
                  {activeWord.stage}
                </span>
              </div>

              {/* MODE 1: FLASHCARD REVIEW */}
              {activeMode === "flashcard" ? (
                <div className="space-y-4">
                  <div
                    onClick={() => {
                      playSound("swipe");
                      setCardFlipped((prev) => !prev);
                    }}
                    className="flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border border-amber-300/35 bg-gradient-to-br from-amber-400/12 via-[#202d3a]/95 to-emerald-400/12 p-6 text-center shadow-lg transition hover:border-amber-200/60"
                  >
                    {!cardFlipped ? (
                      <>
                        <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-amber-200">
                          বাংলা অর্থ
                        </p>
                        <h2 className="mt-3 text-3xl font-extrabold text-emerald-300 sm:text-4xl">
                          {activeWord.bangla}
                        </h2>
                        <p className="mt-4 text-xs font-semibold text-slate-300">
                          👆 কার্ডে ট্যাপ করে ইংরেজি শব্দটি মিলিয়ে নিন
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-cyan-200">
                          English Word
                        </p>
                        <h2 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
                          {activeWord.word}
                        </h2>
                        {activeWord.phonetic ? (
                          <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
                            {activeWord.phonetic}
                          </p>
                        ) : null}
                        {activeWord.example ? (
                          <p className="mt-3 max-w-md text-sm font-semibold italic text-slate-100">
                            {activeWord.example}
                          </p>
                        ) : null}
                        <div
                          className="mt-4 flex items-center justify-center gap-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => speakEnglish()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/12 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
                          >
                            <img src="/icons/premium/megaphone-front-premium.svg" alt="EN" className="h-4 w-4" />
                            EN শুনুন
                          </button>
                          <button
                            type="button"
                            onClick={speakBangla}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-400/25"
                          >
                            <img src="/icons/premium/megaphone-front-premium.svg" alt="BN" className="h-4 w-4" />
                            বাংলা
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => advanceCleared("swipe")}
                      className="cursor-pointer rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-md transition hover:brightness-110"
                    >
                      ✅ মনে পড়েছে, ক্লিয়ার করুন →
                    </button>
                    <button
                      type="button"
                      onClick={handleSkip}
                      disabled={queue.length <= 1}
                      className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/15 disabled:opacity-40"
                    >
                      🔁 পরে আবার দেখব
                    </button>
                  </div>
                </div>
              ) : (
                /* SHARED WORD CARD FOR TYPING & SPEAKING */
                <>
                  <div className="flex flex-col items-center rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-cyan-300/10 via-[#252c3b]/95 to-slate-900/95 p-5 text-center shadow-lg sm:p-7">
                    <h2 className="text-3xl font-extrabold text-emerald-300 sm:text-4xl">
                      {activeWord.bangla}
                    </h2>

                    {activeWord.example ? (
                      <p className="mt-3 max-w-lg text-sm font-semibold italic text-slate-200 sm:text-base">
                        {activeWord.example.replace(
                          new RegExp(`\\b${activeWord.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"),
                          "_______"
                        )}
                      </p>
                    ) : null}

                    {showHint ? (
                      <div className="mt-3 rounded-xl border border-amber-300/25 bg-amber-400/10 px-4 py-2">
                        <p className="text-xl font-extrabold tracking-wide text-amber-200 sm:text-2xl">
                          {activeWord.word}
                        </p>
                        {activeWord.phonetic ? (
                          <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
                            {activeWord.phonetic}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="mt-5 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => speakEnglish()}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/25 bg-white/12 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20 sm:text-sm touch-feedback"
                      >
                        <img src="/icons/premium/megaphone-front-premium.svg" alt="EN" className="h-4 w-4" />
                        EN শুনুন
                      </button>
                      <button
                        type="button"
                        onClick={speakBangla}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-4 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-400/25 sm:text-sm touch-feedback"
                      >
                        <img src="/icons/premium/megaphone-front-premium.svg" alt="BN" className="h-4 w-4" />
                        বাংলা
                      </button>
                    </div>
                  </div>

                  {/* MODE 2: SPEAKING REVIEW */}
                  {activeMode === "speak" ? (
                    <div className="mt-5 flex flex-col items-center rounded-2xl border border-emerald-300/25 bg-slate-900/75 p-5 text-center sm:p-6">
                      <p className="text-xs font-semibold text-emerald-200 sm:text-sm">
                        মাইক্রোফোনে ট্যাপ করে ইংরেজি বাক্য/শব্দটি বলুন:
                      </p>

                      <button
                        type="button"
                        onClick={startVoiceCheck}
                        disabled={!supportsMic}
                        className={`mt-4 flex h-20 w-20 cursor-pointer items-center justify-center rounded-full border-2 text-2xl shadow-lg transition active:scale-95 disabled:opacity-40 ${
                          listening
                            ? "animate-pulse border-rose-400 bg-rose-500/25 text-rose-200"
                            : speakStatus === "correct"
                              ? "border-emerald-400 bg-emerald-500/25 text-emerald-200"
                              : "border-cyan-300/60 bg-cyan-400/15 text-cyan-100 hover:bg-cyan-400/25"
                        }`}
                        aria-label="Start speaking"
                      >
                        {listening ? "🔴" : speakStatus === "correct" ? "✅" : "🎤"}
                      </button>

                      <p className="mt-3 text-xs font-bold sm:text-sm">
                        {listening ? (
                          <span className="text-rose-300">🔴 শুনছি... ইংরেজিতে বলুন!</span>
                        ) : speakStatus === "correct" ? (
                          <span className="text-emerald-300">✅ দারুণ! সঠিক উচ্চারণ!</span>
                        ) : speakStatus === "wrong" ? (
                          <span className="text-rose-300">❌ আবার চেষ্টা করুন অথবা উত্তর দেখুন</span>
                        ) : !supportsMic ? (
                          <span className="text-amber-200">এই ব্রাউজারে মাইক সাপোর্ট নেই—নিচে শুনে কনফার্ম করুন</span>
                        ) : (
                          <span className="text-slate-300">👆 মাইক্রোফোন চাপুন</span>
                        )}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setShowHint((prev) => !prev)}
                          className="cursor-pointer rounded-xl border border-amber-300/35 bg-amber-400/12 px-4 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20"
                        >
                          {showHint ? "উত্তর লুকান" : "উত্তর দেখুন"}
                        </button>
                        <button
                          type="button"
                          onClick={() => advanceCleared("swipe")}
                          className="cursor-pointer rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-4 py-2 text-xs font-bold text-emerald-100 transition hover:bg-emerald-400/25"
                        >
                          ✓ নিজে বলেছি, ক্লিয়ার করুন
                        </button>
                        {queue.length > 1 ? (
                          <button
                            type="button"
                            onClick={handleSkip}
                            className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
                          >
                            পরে করব
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    /* MODE 3: TYPING REVIEW */
                    <div className="mt-5 rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-5 text-center sm:p-6">
                      <label className="mb-2.5 block text-xs font-semibold text-slate-300">
                        ইংরেজি শব্দটি লিখে ক্লিয়ার করুন:
                      </label>
                      <input
                        ref={inputRef}
                        type="text"
                        value={typedValue}
                        readOnly={isTouchDevice}
                        onFocus={() => {
                          if (isTouchDevice) setShowCustomKeyboard(true);
                        }}
                        onClick={() => {
                          if (isTouchDevice) setShowCustomKeyboard(true);
                        }}
                        onChange={(e) => setTypedValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && isTypingCorrect) {
                            e.preventDefault();
                            handleTypingMastered();
                          }
                        }}
                        placeholder="Type the English word..."
                        className="mx-auto block w-full max-w-md rounded-xl border border-white/25 bg-[#0f1628] px-4 py-3 text-center text-base font-bold text-white outline-none focus:border-cyan-300"
                      />

                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleTypingMastered}
                          disabled={!isTypingCorrect}
                          className="cursor-pointer rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {isTypingCorrect ? "✅ সঠিক! পরের শব্দে যান →" : "সঠিক বানান লিখুন"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowHint((prev) => !prev)}
                          className="cursor-pointer rounded-xl border border-amber-300/35 bg-amber-400/12 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20"
                        >
                          {showHint ? "উত্তর লুকান" : "উত্তর দেখুন"}
                        </button>
                        {queue.length > 1 ? (
                          <button
                            type="button"
                            onClick={handleSkip}
                            className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
                          >
                            পরে করব
                          </button>
                        ) : null}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      </main>

      {isTouchDevice && showCustomKeyboard && activeWord && activeMode === "typing" ? (
        <CustomKeyboard
          onKeyPress={(key) => setTypedValue((prev) => prev + key)}
          onBackspace={() => setTypedValue((prev) => prev.slice(0, -1))}
          onEnter={() => {
            if (isTypingCorrect) handleTypingMastered();
          }}
        />
      ) : null}
    </div>
  );
}
