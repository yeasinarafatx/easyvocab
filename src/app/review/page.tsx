"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import CustomKeyboard from "@/components/CustomKeyboard";
import { trackModuleActivity } from "@/lib/activityTracker";
import { playBanglaMeaning, preloadBanglaAudio, stopBanglaAudio } from "@/lib/banglaAudio";
import { playEnglishWord, preloadEnglishAudio, stopEnglishAudio } from "@/lib/englishAudio";
import { playSound } from "@/lib/sounds";
import {
  getActiveWeakWordsSync,
  markWeakWordMastered,
  syncWeakWordsWithCloud,
  type WeakWordItem,
} from "@/lib/weakWords";

export default function WeakWordsReviewPage() {
  const [queue, setQueue] = useState<WeakWordItem[]>(() => getActiveWeakWordsSync());
  const [clearedCount, setClearedCount] = useState(0);
  const [typedValue, setTypedValue] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [showCustomKeyboard, setShowCustomKeyboard] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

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
    };
  }, []);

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
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      const voice =
        voices.find((v) => v.lang === "en-US" && (v.voiceURI.toLowerCase().includes("female") || v.name.toLowerCase().includes("samantha"))) ||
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

  const activeWord = queue[0];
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

  const expected = activeWord?.word?.trim().toLowerCase() ?? "";
  const normalizedTyped = typedValue.trim().toLowerCase();
  const isCorrect = expected.length > 0 && normalizedTyped === expected;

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

  const handleMastered = () => {
    if (!activeWord || !isCorrect) return;
    trackModuleActivity("review");
    markWeakWordMastered(activeWord.word_key);
    const remaining = queue.slice(1);
    setQueue(remaining);
    setClearedCount((prev) => prev + 1);
    setTypedValue("");
    setShowHint(false);
    if (remaining.length === 0) {
      playSound("winner");
      setShowCustomKeyboard(false);
    } else {
      playSound("swipe");
    }
  };

  const handleSkip = () => {
    if (queue.length <= 1) return;
    setQueue((prev) => [...prev.slice(1), prev[0]]);
    setTypedValue("");
    setShowHint(false);
  };

  return (
    <div
      className={`relative flex min-h-screen w-full flex-col overflow-hidden bg-[#0f0f1a] text-slate-100 ${
        isTouchDevice && showCustomKeyboard ? "justify-start pb-64" : "justify-center py-6"
      }`}
    >
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-amber-400/12 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-10 h-72 w-72 rounded-full bg-emerald-400/12 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-2xl px-4 sm:px-6">
        <section className="rounded-3xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/90 via-slate-900/80 to-[#122531]/80 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
                Smart Mistake Review
              </p>
              <h1 className="mt-0.5 text-xl font-extrabold sm:text-2xl">কঠিন শব্দ রিভিশন</h1>
            </div>
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-slate-100 transition hover:bg-white/20 sm:text-sm touch-feedback"
            >
              ← Dashboard
            </Link>
          </div>

          {totalSession > 0 ? (
            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300">
                <span>ক্লিয়ার হয়েছে: {clearedCount} / {totalSession}</span>
                <span>বাকি: {queue.length}টি</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-400 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          ) : null}

          {!activeWord ? (
            <div className="mt-7 rounded-2xl border border-emerald-300/30 bg-emerald-400/10 p-7 text-center sm:p-9">
              <div className="text-5xl">🎉</div>
              <h2 className="mt-3 text-2xl font-extrabold text-emerald-200">
                {clearedCount > 0 ? "সব কঠিন শব্দ ক্লিয়ার হয়েছে!" : "কোনো ভুল শব্দ বাকি নেই!"}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-300">
                {clearedCount > 0
                  ? `অসাধারণ! আপনি ${clearedCount}টি কঠিন শব্দ সফলভাবে রিভিশন শেষ করেছেন।`
                  : "Learn বা Speak-এ কোনো শব্দ ভুল করলে সেটি এখানে অটোমেটিক জমা হবে।"}
              </p>
              <Link
                href="/dashboard"
                className="mt-6 inline-flex rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-6 py-2.5 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-105 touch-feedback"
              >
                Dashboard-এ ফিরে যান
              </Link>
            </div>
          ) : (
            <>
              {/* Centered Word Card */}
              <div className="mt-6 flex flex-col items-center rounded-2xl border border-amber-300/25 bg-gradient-to-b from-amber-400/10 via-[#252b3b]/90 to-[#1d2433]/95 px-5 py-6 text-center shadow-lg shadow-black/25 sm:px-8 sm:py-8">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="rounded-full border border-rose-400/45 bg-rose-500/20 px-3 py-0.5 text-xs font-bold text-rose-200">
                    ভুল হয়েছে {activeWord.mistake_count} বার
                  </span>
                  {activeWord.pos ? (
                    <span className="rounded-full border border-cyan-200/35 bg-cyan-300/15 px-3 py-0.5 text-xs font-semibold uppercase tracking-wider text-cyan-100">
                      {activeWord.pos}
                    </span>
                  ) : null}
                </div>

                <p className="mt-4 text-3xl font-extrabold leading-snug text-emerald-300 sm:text-4xl">
                  {activeWord.bangla}
                </p>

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

                {/* Symmetrical centered Audio Buttons */}
                <div className="mt-5 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => speakEnglish()}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/12 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20 cursor-pointer sm:text-sm touch-feedback"
                    aria-label="Play English pronunciation"
                  >
                    <img src="/icons/premium/megaphone-front-premium.svg" alt="EN" className="h-4 w-4" />
                    EN শুনুন
                  </button>
                  <button
                    type="button"
                    onClick={speakBangla}
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-4 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-400/25 cursor-pointer sm:text-sm touch-feedback"
                    aria-label="Play Bangla meaning"
                  >
                    <img src="/icons/premium/megaphone-front-premium.svg" alt="BN" className="h-4 w-4" />
                    বাংলা
                  </button>
                </div>

                {showHint &&
                activeWord.stage !== "spoken" &&
                ((activeWord.synonyms && activeWord.synonyms.length > 0) ||
                  (activeWord.antonyms && activeWord.antonyms.length > 0)) ? (
                  <div className="mt-5 flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-white/10 pt-4">
                    {activeWord.synonyms && activeWord.synonyms.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          Synonym:
                        </span>
                        {activeWord.synonyms.map((syn) => (
                          <button
                            key={syn}
                            type="button"
                            onClick={() => speakEnglish(syn)}
                            className="rounded-full border border-amber-300/60 bg-amber-400/20 px-3 py-0.5 text-xs font-bold text-amber-100 transition hover:bg-amber-400/30 cursor-pointer"
                          >
                            {syn}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {activeWord.antonyms && activeWord.antonyms.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                          Antonym:
                        </span>
                        {activeWord.antonyms.map((ant) => (
                          <button
                            key={ant}
                            type="button"
                            onClick={() => speakEnglish(ant)}
                            className="rounded-full border border-rose-400/65 bg-rose-500/25 px-3 py-0.5 text-xs font-bold text-rose-100 transition hover:bg-rose-500/35 cursor-pointer"
                          >
                            {ant}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Centered Typing Box */}
              <div className="mt-5 rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-5 text-center sm:p-6">
                <label className="mb-2.5 block text-xs font-semibold text-slate-300">
                  ইংরেজি শব্দটি লিখে ক্লিয়ার করুন:
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  value={typedValue}
                  readOnly={isTouchDevice}
                  inputMode={isTouchDevice ? "none" : "text"}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder="এখানে টাইপ করুন..."
                  onPointerDown={() => isTouchDevice && setShowCustomKeyboard(true)}
                  onChange={(e) => setTypedValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && isCorrect) {
                      e.preventDefault();
                      handleMastered();
                    }
                  }}
                  className={`mx-auto block w-full max-w-md rounded-xl border px-4 py-3 text-center text-lg font-bold tracking-wide text-white placeholder-slate-500 focus:outline-none ${
                    isCorrect
                      ? "border-emerald-400 bg-emerald-500/15 text-emerald-100"
                      : "border-white/20 bg-slate-950/80 focus:border-cyan-300"
                  }`}
                />

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowHint((prev) => !prev)}
                    className="rounded-xl border border-amber-300/35 bg-amber-400/15 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25 cursor-pointer touch-feedback"
                  >
                    {showHint ? "হিন্ট লুকান" : "শব্দটি দেখুন (Hint)"}
                  </button>
                  {queue.length > 1 ? (
                    <button
                      type="button"
                      onClick={handleSkip}
                      className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/15 cursor-pointer touch-feedback"
                    >
                      পরে দেখব
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={!isCorrect}
                    onClick={handleMastered}
                    className="rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-6 py-2.5 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-105 disabled:opacity-40 cursor-pointer touch-feedback"
                  >
                    ক্লিয়ার হয়েছে ✓
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {isTouchDevice && showCustomKeyboard && activeWord ? (
        <CustomKeyboard
          onKeyPress={(k) => setTypedValue((prev) => prev + k)}
          onBackspace={() => setTypedValue((prev) => prev.slice(0, -1))}
          onEnter={() => {
            if (isCorrect) handleMastered();
          }}
        />
      ) : null}
    </div>
  );
}
