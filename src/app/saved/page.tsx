"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { playBanglaMeaning, preloadBanglaAudio, stopBanglaAudio } from "@/lib/banglaAudio";
import { dataLoader } from "@/lib/dataLoader";
import { playEnglishWord, preloadEnglishAudio, stopEnglishAudio } from "@/lib/englishAudio";
import {
  getSavedWordsSync,
  removeSavedWord,
  subscribeSavedWords,
  syncSavedWordsWithCloud,
  type SavedWordItem,
} from "@/lib/savedWords";
import { playSound } from "@/lib/sounds";

const STAGE_LABELS: Record<string, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  exam: "GRE • BCS",
  spoken: "Spoken",
};

function formatLevelLabel(stage: string, file: string): string {
  const stageName = STAGE_LABELS[stage.toLowerCase()] ?? stage;
  const match = file.match(/(\d+)/);
  const levelNum = match ? Number(match[1]) : null;
  return levelNum ? `${stageName} • L${levelNum}` : stageName;
}

export default function SavedWordsPage() {
  const [words, setWords] = useState<SavedWordItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStage, setSelectedStage] = useState<string>("all");
  const [activeWordKey, setActiveWordKey] = useState<string | null>(null);
  const [speakingChip, setSpeakingChip] = useState<string | null>(null);
  const [enrichedDetails, setEnrichedDetails] = useState<
    Record<string, { synonyms?: string[]; antonyms?: string[]; example_bn?: string; phonetic?: string }>
  >({});

  useEffect(() => {
    const refresh = () => {
      setWords(getSavedWordsSync());
      setHydrated(true);
    };

    refresh();
    const unsubscribe = subscribeSavedWords(refresh);

    void syncSavedWordsWithCloud().then((changed) => {
      if (changed) refresh();
    });

    return () => {
      unsubscribe();
      stopEnglishAudio();
      stopBanglaAudio();
    };
  }, []);

  const availableStages = useMemo(() => {
    const set = new Set<string>();
    for (const item of words) {
      if (item.stage) set.add(item.stage.toLowerCase());
    }
    return Array.from(set);
  }, [words]);

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return words.filter((item) => {
      if (selectedStage !== "all" && item.stage.toLowerCase() !== selectedStage) {
        return false;
      }
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.bangla.toLowerCase().includes(q) ||
        (item.synonyms ?? []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [words, searchQuery, selectedStage]);

  const activeIndex = useMemo(() => {
    if (!activeWordKey) return -1;
    return filteredWords.findIndex((item) => item.word_key === activeWordKey);
  }, [filteredWords, activeWordKey]);

  const activeWord = activeIndex >= 0 ? filteredWords[activeIndex] : null;

  // Preload audio and enrich synonyms/antonyms/example_bn if missing on an older saved item
  useEffect(() => {
    if (!activeWord) return;

    preloadEnglishAudio(activeWord.stage, activeWord.file, [activeWord.word_index]);
    preloadBanglaAudio(activeWord.stage, activeWord.file, [activeWord.word_index]);

    const needsEnrich =
      !enrichedDetails[activeWord.word_key] &&
      ((!activeWord.synonyms || activeWord.synonyms.length === 0) ||
        (!activeWord.antonyms || activeWord.antonyms.length === 0) ||
        !activeWord.example_bn);

    if (!needsEnrich) return;

    let cancelled = false;
    void dataLoader.loadData(activeWord.stage, activeWord.file).then((result) => {
      if (cancelled || !result.success) return;
      const found = result.data[activeWord.word_index];
      if (!found) return;
      setEnrichedDetails((prev) => ({
        ...prev,
        [activeWord.word_key]: {
          synonyms: found.synonyms ?? [],
          antonyms: found.antonyms ?? [],
          example_bn: found.example_bn ?? "",
          phonetic: found.phonetic ?? "",
        },
      }));
    });

    return () => {
      cancelled = true;
    };
  }, [activeWord, enrichedDetails]);

  // Keyboard navigation when detail modal is open
  useEffect(() => {
    if (!activeWord) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveWordKey(null);
      } else if (event.key === "ArrowRight" && activeIndex < filteredWords.length - 1) {
        playSound("next");
        setActiveWordKey(filteredWords[activeIndex + 1].word_key);
      } else if (event.key === "ArrowLeft" && activeIndex > 0) {
        playSound("prev");
        setActiveWordKey(filteredWords[activeIndex - 1].word_key);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeWord, activeIndex, filteredWords]);

  const handlePlayEnglish = (item: SavedWordItem, rate: 0.7 | 1 = 1) => {
    playEnglishWord({
      stage: item.stage,
      file: item.file,
      index: item.word_index,
      text: item.word,
      rate,
    });
  };

  const handlePlayBangla = (item: SavedWordItem) => {
    playBanglaMeaning({
      stage: item.stage,
      file: item.file,
      index: item.word_index,
      text: item.bangla,
    });
  };

  const handleSpeakChipWord = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    stopEnglishAudio();
    stopBanglaAudio();
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(trimmed);
    utterance.lang = "en-US";
    utterance.rate = 0.92;

    const voices = window.speechSynthesis.getVoices();
    const enVoice =
      voices.find(
        (v) =>
          v.lang === "en-US" &&
          (v.voiceURI.toLowerCase().includes("female") ||
            v.name.toLowerCase().includes("samantha"))
      ) ||
      voices.find((v) => v.lang === "en-US") ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
      null;
    if (enVoice) utterance.voice = enVoice;

    setSpeakingChip(trimmed);
    utterance.onend = () => setSpeakingChip((prev) => (prev === trimmed ? null : prev));
    utterance.onerror = () => setSpeakingChip((prev) => (prev === trimmed ? null : prev));
    window.speechSynthesis.speak(utterance);
  };

  const handleRemove = (wordKey: string) => {
    playSound("prev");
    if (activeWordKey === wordKey) {
      if (activeIndex >= 0 && filteredWords.length > 1) {
        const nextItem =
          filteredWords[activeIndex + 1] ?? filteredWords[activeIndex - 1] ?? null;
        setActiveWordKey(nextItem ? nextItem.word_key : null);
      } else {
        setActiveWordKey(null);
      }
    }
    removeSavedWord(wordKey);
  };

  const activeExtra = activeWord ? enrichedDetails[activeWord.word_key] : undefined;
  const activeSynonyms =
    activeWord?.synonyms && activeWord.synonyms.length > 0
      ? activeWord.synonyms
      : activeExtra?.synonyms ?? [];
  const activeAntonyms =
    activeWord?.antonyms && activeWord.antonyms.length > 0
      ? activeWord.antonyms
      : activeExtra?.antonyms ?? [];
  const activeExampleBn = activeWord?.example_bn || activeExtra?.example_bn || "";
  const activePhonetic = activeWord?.phonetic || activeExtra?.phonetic || "";

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-cyan-400/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-4xl px-2.5 py-4 sm:px-6 sm:py-8 lg:px-8">
        <section className="rounded-2xl border border-amber-300/30 bg-gradient-to-b from-amber-400/12 via-[#0f1320]/96 to-[#050811]/98 p-4 shadow-2xl shadow-black/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-7">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-amber-300/45 bg-amber-400/20 text-lg text-amber-300">
                  ★
                </span>
                <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  পছন্দের শব্দ
                </h1>
                <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-xs font-extrabold text-amber-200">
                  {words.length}টি
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                যেকোনো শব্দে ট্যাপ করলে উচ্চারণ, Synonym, Antonym ও উদাহরণ দেখতে পারবেন।
              </p>
            </div>

            <Link
              href="/dashboard"
              className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
            >
              ← ড্যাশবোর্ড
            </Link>
          </div>

          {/* Search & Stage Filter */}
          {words.length > 0 ? (
            <div className="mt-5 space-y-3">
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                  🔍
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="শব্দ বা বাংলা অর্থ খুঁজুন..."
                  className="w-full rounded-xl border border-white/15 bg-slate-950/65 py-2.5 pl-10 pr-9 text-sm text-white placeholder:text-slate-400 focus:border-amber-300/50 focus:outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                  >
                    ✕
                  </button>
                ) : null}
              </div>

              {availableStages.length > 1 ? (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedStage("all")}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                      selectedStage === "all"
                        ? "border border-amber-300/60 bg-amber-400/20 text-amber-100"
                        : "border border-white/15 bg-white/5 text-slate-300 hover:bg-white/12"
                    }`}
                  >
                    সব ({words.length})
                  </button>
                  {availableStages.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSelectedStage(st)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                        selectedStage === st
                          ? "border border-cyan-300/60 bg-cyan-400/20 text-cyan-100"
                          : "border border-white/15 bg-white/5 text-slate-300 hover:bg-white/12"
                      }`}
                    >
                      {STAGE_LABELS[st] ?? st}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Word List or Empty State */}
          {!hydrated ? (
            <div className="mt-8 py-12 text-center text-sm text-slate-400">
              লোড হচ্ছে...
            </div>
          ) : words.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-white/12 bg-slate-950/45 px-5 py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-400/15 text-3xl text-amber-300">
                ☆
              </div>
              <h2 className="mt-4 text-lg font-extrabold text-white">
                এখনো কোনো শব্দ সেভ করা হয়নি
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">
                যেকোনো লেভেলে (Typing, Flashcard বা Speak মোডে) পড়ার সময়{" "}
                <span className="font-bold text-amber-300">☆ সেভ</span> বাটনে ট্যাপ করলেই শব্দটি আপনার পছন্দের লিস্টে জমা হয়ে যাবে।
              </p>
              <Link
                href="/dashboard"
                className="mt-6 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-105"
              >
                শেখা শুরু করুন →
              </Link>
            </div>
          ) : filteredWords.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-white/10 bg-slate-950/40 px-5 py-8 text-center">
              <p className="text-sm font-semibold text-slate-300">
                &ldquo;{searchQuery}&rdquo; দিয়ে কোনো সেভড শব্দ পাওয়া যায়নি।
              </p>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/12 bg-slate-950/45">
              {filteredWords.map((item, idx) => (
                <div
                  key={item.word_key}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    playSound("next");
                    setActiveWordKey(item.word_key);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      playSound("next");
                      setActiveWordKey(item.word_key);
                    }
                  }}
                  className="group flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3 transition hover:bg-white/[0.06] active:bg-white/[0.09] sm:px-5 sm:py-3.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-[11px] font-extrabold text-slate-400">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-base font-extrabold text-white group-hover:text-amber-200 sm:text-lg">
                          {item.word}
                        </span>
                        {item.pos ? (
                          <span className="rounded-md border border-cyan-300/25 bg-cyan-400/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-cyan-200">
                            {item.pos}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                        <span className="truncate font-semibold text-emerald-300">
                          {item.bangla}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          • {formatLevelLabel(item.stage, item.file)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePlayEnglish(item, 1);
                      }}
                      aria-label={`Play ${item.word} pronunciation`}
                      title="ইংরেজি উচ্চারণ শুনুন"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 transition hover:border-cyan-300/45 hover:bg-cyan-400/20 active:scale-95 cursor-pointer"
                    >
                      <img
                        src="/icons/premium/megaphone-front-premium.svg"
                        alt="Play"
                        className="h-4 w-4"
                      />
                    </button>
                    <span className="text-lg font-bold text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-amber-300">
                      ›
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Word Detail Modal — Centered, Pinned Header & Footer, Fits Single Phone Screen */}
      {activeWord ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-sm sm:p-4"
          onClick={() => setActiveWordKey(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeWord.word}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-amber-300/35 bg-gradient-to-b from-amber-400/12 via-[#0e1524]/98 to-[#050811]/98 shadow-2xl shadow-black/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:max-w-lg sm:rounded-3xl"
          >
            {/* Pinned Top Bar (Never Scrolls Out of View) */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5 sm:px-5 sm:py-3.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200">
                  ★ {activeIndex + 1} / {filteredWords.length}
                </span>
                <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                  {formatLevelLabel(activeWord.stage, activeWord.file)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveWordKey(null)}
                aria-label="Close detail"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm font-bold text-slate-200 transition hover:bg-white/20 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Compact Scroll-Safe Middle Body */}
            <div className="flex-1 overflow-y-auto px-3.5 py-3 sm:px-5 sm:py-4">
              {/* Word & Pronunciation */}
              <div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h2 className="break-words text-2xl font-extrabold tracking-wide text-white sm:text-3xl">
                    {activeWord.word}
                  </h2>
                  {activeWord.pos ? (
                    <span className="rounded-full border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200 sm:text-xs">
                      {activeWord.pos}
                    </span>
                  ) : null}
                </div>

                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <p className="text-lg font-extrabold text-emerald-300 sm:text-2xl">
                    {activeWord.bangla}
                  </p>
                  {activePhonetic ? (
                    <p className="font-mono text-xs font-semibold text-cyan-200/85 sm:text-sm">
                      {activePhonetic}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Audio Controls */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePlayEnglish(activeWord, 1)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-300/35 bg-cyan-400/15 px-3 py-2 text-xs font-extrabold text-cyan-100 transition hover:bg-cyan-400/25 active:scale-95 cursor-pointer sm:py-2.5 sm:text-sm"
                >
                  <img
                    src="/icons/premium/megaphone-front-premium.svg"
                    alt="EN"
                    className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                  />
                  <span>EN শুনুন</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePlayBangla(activeWord)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-3 py-2 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-400/25 active:scale-95 cursor-pointer sm:py-2.5 sm:text-sm"
                >
                  <img
                    src="/icons/premium/megaphone-front-premium.svg"
                    alt="BN"
                    className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                  />
                  <span>বাংলা</span>
                </button>
              </div>

              {/* Synonyms & Antonyms — Side-by-Side Compact on Mobile to Fit Single Screen */}
              {activeSynonyms.length > 0 || activeAntonyms.length > 0 ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {activeSynonyms.length > 0 ? (
                    <div className="rounded-xl border border-emerald-300/25 bg-emerald-400/[0.07] p-2.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                        Synonyms • শুনুন
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {activeSynonyms.map((syn) => {
                          const isPlaying = speakingChip === syn.trim();
                          return (
                            <button
                              key={syn}
                              type="button"
                              onClick={() => handleSpeakChipWord(syn)}
                              aria-label={`Pronounce ${syn}`}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold transition active:scale-95 cursor-pointer sm:text-xs ${
                                isPlaying
                                  ? "border-emerald-200 bg-emerald-400/35 text-white shadow-sm"
                                  : "border-emerald-300/30 bg-emerald-400/15 text-emerald-100 hover:border-emerald-200/60 hover:bg-emerald-400/25"
                              }`}
                            >
                              <span>{syn}</span>
                              <span className="text-[10px] opacity-80">🔊</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {activeAntonyms.length > 0 ? (
                    <div className="rounded-xl border border-rose-300/25 bg-rose-400/[0.07] p-2.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                        Antonyms • শুনুন
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {activeAntonyms.map((ant) => {
                          const isPlaying = speakingChip === ant.trim();
                          return (
                            <button
                              key={ant}
                              type="button"
                              onClick={() => handleSpeakChipWord(ant)}
                              aria-label={`Pronounce ${ant}`}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold transition active:scale-95 cursor-pointer sm:text-xs ${
                                isPlaying
                                  ? "border-rose-200 bg-rose-400/35 text-white shadow-sm"
                                  : "border-rose-300/30 bg-rose-400/15 text-rose-100 hover:border-rose-200/60 hover:bg-rose-400/25"
                              }`}
                            >
                              <span>{ant}</span>
                              <span className="text-[10px] opacity-80">🔊</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Example Sentence + Bangla Translation */}
              {activeWord.example ? (
                <div className="mt-2.5 rounded-xl border border-cyan-300/25 bg-slate-950/55 p-2.5 sm:p-3.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">
                    Example Sentence
                  </p>
                  <p className="mt-1 text-xs font-bold leading-snug text-white sm:text-sm">
                    {activeWord.example}
                  </p>
                  {activeExampleBn ? (
                    <p className="mt-1.5 border-t border-white/10 pt-1.5 text-[11.5px] font-bold leading-snug text-cyan-200 sm:text-xs">
                      <span className="mr-1.5 inline-block rounded bg-cyan-400/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-cyan-100 align-middle">
                        অর্থ
                      </span>
                      <span>{activeExampleBn}</span>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Pinned Navigation & Remove Footer (Always Reachable Without Scrolling) */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-slate-950/40 px-3.5 py-2.5 sm:px-5 sm:py-3.5">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  onClick={() => {
                    if (activeIndex > 0) {
                      playSound("prev");
                      setActiveWordKey(filteredWords[activeIndex - 1].word_key);
                    }
                  }}
                  className="rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer sm:px-3.5 sm:py-2"
                >
                  ← আগের
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= filteredWords.length - 1}
                  onClick={() => {
                    if (activeIndex < filteredWords.length - 1) {
                      playSound("next");
                      setActiveWordKey(filteredWords[activeIndex + 1].word_key);
                    }
                  }}
                  className="rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer sm:px-3.5 sm:py-2"
                >
                  পরের →
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleRemove(activeWord.word_key)}
                className="rounded-xl border border-rose-300/35 bg-rose-500/15 px-2.5 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 cursor-pointer sm:px-3 sm:py-2"
              >
                🗑 সরিয়ে ফেলুন
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
