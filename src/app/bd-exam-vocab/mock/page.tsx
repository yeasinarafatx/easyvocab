"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import SaveWordButton from "@/components/SaveWordButton";
import { trackModuleActivity } from "@/lib/activityTracker";
import { BD_EXAM_MODULES, type BdExamModule } from "@/lib/bdExamVocab";
import { trackMetaEvent } from "@/lib/metaPixel";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";
import { playSound } from "@/lib/sounds";
import { recordWeakWord } from "@/lib/weakWords";

interface MockQuestion {
  id: string;
  module: BdExamModule;
  word: string;
  bangla: string;
  examTags: string[];
  question: string;
  options: string[];
  answer: string;
  example: string;
  exampleBn: string;
  primaryNote: string;
}

interface MockHistoryEntry {
  id: string;
  dateMs: number;
  count: 25 | 50 | 100;
  negativeMarking: boolean;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
  accuracy: number;
}

type ExamSize = 25 | 50 | 100;
type Phase = "setup" | "exam" | "result";
type ReviewFilter = "all" | "wrong" | "correct";

const HISTORY_KEY = "vocabspeak_bd_mock_history_v1";

function loadHistory(): MockHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MockHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function saveHistory(entries: MockHistoryEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 30)));
  } catch {
    // ignore
  }
}

function formatTimer(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export default function BdExamMockTestPage() {
  const router = useRouter();
  const initialSnap = getCachedPremiumSnapshotSync();
  const [hasSession, setHasSession] = useState(() => Boolean(initialSnap?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialSnap?.isPremium));

  const [phase, setPhase] = useState<Phase>("setup");
  const [examSize, setExamSize] = useState<ExamSize>(50);
  const [negativeMarking, setNegativeMarking] = useState(true);
  const [loadingExam, setLoadingExam] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [questions, setQuestions] = useState<MockQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [cursor, setCursor] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [omrOpen, setOmrOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [quitOpen, setQuitOpen] = useState(false);

  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [history, setHistory] = useState<MockHistoryEntry[]>([]);

  useEffect(() => {
    setHistory(loadHistory());
    let active = true;
    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      if (!snap.hasSession) {
        router.replace("/login?redirect=%2Fbd-exam-vocab%2Fmock");
        return;
      }
      setHasSession(true);
      setIsPremium(snap.isPremium);
      if (!snap.isPremium) {
        setExamSize(25);
      }
    });
    return () => {
      active = false;
    };
  }, [router]);

  const computeResult = useCallback(
    (qs: MockQuestion[], ans: Record<number, string>, neg: boolean) => {
      let correct = 0;
      let wrong = 0;
      let skipped = 0;
      qs.forEach((q, idx) => {
        const picked = ans[idx];
        if (!picked) {
          skipped += 1;
        } else if (picked.trim().toLowerCase() === q.answer.trim().toLowerCase()) {
          correct += 1;
        } else {
          wrong += 1;
        }
      });
      const rawScore = neg ? correct - wrong * 0.25 : correct;
      const score = Math.round(Math.max(0, rawScore) * 100) / 100;
      const accuracy = qs.length > 0 ? Math.round((correct / qs.length) * 100) : 0;
      return { correct, wrong, skipped, score, accuracy };
    },
    []
  );

  const finalizeSubmit = useCallback(() => {
    setConfirmOpen(false);
    const res = computeResult(questions, answers, negativeMarking);
    // Automatically save missed questions to Smart Mistake Review (Admission & Job category)
    questions.forEach((q, idx) => {
      const picked = answers[idx];
      if (picked && picked.trim().toLowerCase() !== q.answer.trim().toLowerCase()) {
        recordWeakWord({
          stage: `bdexam_${q.module}`,
          file: "mock_01",
          wordIndex: idx,
          word: q.word,
          bangla: q.bangla,
          example: q.example,
          sourceMode: "typing",
        });
      }
    });
    const entry: MockHistoryEntry = {
      id: `${Date.now()}`,
      dateMs: Date.now(),
      count: (questions.length === 25 || questions.length === 100 ? questions.length : 50) as ExamSize,
      negativeMarking,
      correct: res.correct,
      wrong: res.wrong,
      skipped: res.skipped,
      score: res.score,
      accuracy: res.accuracy,
    };
    const nextHistory = [entry, ...loadHistory()].slice(0, 30);
    saveHistory(nextHistory);
    setHistory(nextHistory);
    trackModuleActivity("learn");
    playSound(res.accuracy >= 70 ? "winner" : "next");
    setReviewFilter("all");
    setPhase("result");
  }, [questions, answers, negativeMarking, computeResult]);

  // Live countdown timer during exam
  useEffect(() => {
    if (phase !== "exam") return;
    if (secondsLeft <= 0) {
      finalizeSubmit();
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, secondsLeft, finalizeSubmit]);

  const startExam = async (size: ExamSize) => {
    if (!isPremium && size > 25) {
      trackMetaEvent("Lead", { content_name: `BD Mock ${size} Locked` });
      router.push("/payment");
      return;
    }
    setLoadingExam(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/bd-exam-vocab/mock?count=${size}`, { cache: "no-store" });
      if (!res.ok) throw new Error("মডেল টেস্ট লোড করা যায়নি।");
      const data = (await res.json()) as { questions: MockQuestion[] };
      if (!data.questions || data.questions.length === 0) {
        throw new Error("কোনো প্রশ্ন পাওয়া যায়নি।");
      }
      setExamSize(size);
      setQuestions(data.questions);
      setAnswers({});
      setCursor(0);
      setOmrOpen(false);
      setConfirmOpen(false);
      setSecondsLeft(size === 25 ? 12 * 60 : size === 50 ? 25 * 60 : 50 * 60);
      setPhase("exam");
      playSound("next");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "মডেল টেস্ট শুরু করা যায়নি।");
    } finally {
      setLoadingExam(false);
    }
  };

  const answeredCount = Object.keys(answers).length;
  const currentQ = questions[cursor];

  const resultStats = useMemo(
    () => computeResult(questions, answers, negativeMarking),
    [questions, answers, negativeMarking, computeResult]
  );

  const moduleBreakdown = useMemo(() => {
    return BD_EXAM_MODULES.map((m) => {
      let total = 0;
      let correct = 0;
      questions.forEach((q, idx) => {
        if (q.module !== m.id) return;
        total += 1;
        const picked = answers[idx];
        if (picked && picked.trim().toLowerCase() === q.answer.trim().toLowerCase()) {
          correct += 1;
        }
      });
      return {
        ...m,
        total,
        correct,
        percent: total > 0 ? Math.round((correct / total) * 100) : 0,
      };
    });
  }, [questions, answers]);

  if (!hasSession) {
    return <div className="min-h-screen bg-[#0f0f1a]" />;
  }

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-amber-400/18 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main
        className={`relative z-10 mx-auto w-full max-w-3xl px-2.5 py-3.5 sm:px-6 sm:py-8 ${
          phase !== "result" ? "flex min-h-[100dvh] flex-col justify-center" : ""
        }`}
      >
        {/* ================================================================
            PHASE 1: MODEL TEST SETUP LOBBY + ATTEMPT HISTORY
           ================================================================ */}
        {phase === "setup" ? (
          <section className="rounded-2xl border border-amber-200/25 bg-gradient-to-br from-slate-900/90 via-slate-900/80 to-[#1a2230]/85 p-3.5 shadow-2xl backdrop-blur-xl sm:rounded-3xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-white/10 pb-4">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                  Live Model Test · ১,০০০ প্রশ্ন ব্যাংক
                </p>
                <h1 className="mt-1 text-xl font-black text-white sm:text-2xl">
                  BD Admission &amp; Job Live Mock Test
                </h1>
                <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
                  প্রতিবার ৪টি মডিউল থেকে নতুন করে শাফেল করা প্রশ্ন — আসল টাইমার ও নেগেটিভ মার্কিংসহ।
                </p>
              </div>
              <Link
                href="/bd-exam-vocab"
                className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-white/20 sm:px-4 sm:py-2"
              >
                ← ভোকাব লবি
              </Link>
            </div>

            {/* 3 Exam Size Presets */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
              {[
                { size: 25 as ExamSize, title: "২৫ মার্ক কুইক টেস্ট", time: "১২ মিনিট", badge: "FREE DEMO", free: true },
                { size: 50 as ExamSize, title: "৫০ মার্ক ফুল মডেল টেস্ট", time: "২৫ মিনিট", badge: "জনপ্রিয়", free: false },
                { size: 100 as ExamSize, title: "১০০ মার্ক মেগা টেস্ট", time: "৫০ মিনিট", badge: "BCS / DU FULL", free: false },
              ].map((opt) => {
                const locked = !isPremium && !opt.free;
                const active = examSize === opt.size;
                return (
                  <button
                    key={opt.size}
                    type="button"
                    onClick={() => setExamSize(opt.size)}
                    className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                      active
                        ? "border-amber-300/70 bg-gradient-to-b from-amber-400/24 via-[#1f1a12]/94 to-[#070b14]/98 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                        : "border-white/14 bg-gradient-to-b from-white/[0.08] to-[#070b14]/92 hover:border-white/25 hover:from-white/[0.12]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="rounded-md border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                        {opt.badge}
                      </span>
                      {locked ? <span className="text-xs">👑</span> : null}
                    </div>
                    <p className="mt-2 text-sm font-black text-white">{opt.title}</p>
                    <p className="mt-0.5 text-xs font-semibold text-slate-300">
                      ⏱️ {opt.time} · ৪ মডিউল মিক্সড
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Negative Marking Toggle */}
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-slate-950/60 px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white sm:text-sm">
                  −০.২৫ নেগেটিভ মার্কিং (আসল BCS / DU / Bank নিয়ম)
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  প্রতিটি ভুল উত্তরে ০.২৫ মার্ক কাটা যাবে (চাইলে অফ করে প্র্যাকটিস করতে পারবেন)।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNegativeMarking((v) => !v)}
                className={`shrink-0 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                  negativeMarking
                    ? "border-emerald-300/60 bg-emerald-400/20 text-emerald-100"
                    : "border-white/20 bg-white/10 text-slate-300"
                }`}
              >
                {negativeMarking ? "চালু আছে ✓" : "বন্ধ আছে"}
              </button>
            </div>

            {errorMsg ? (
              <p className="mt-3 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200">
                {errorMsg}
              </p>
            ) : null}

            <button
              type="button"
              disabled={loadingExam}
              onClick={() => void startExam(examSize)}
              className="mt-4 w-full cursor-pointer rounded-xl bg-amber-400 py-3.5 text-sm font-black text-[#090d16] shadow-lg transition hover:bg-amber-300 disabled:opacity-60 sm:text-base"
            >
              {loadingExam
                ? "নতুন শাফেল্ড প্রশ্ন তৈরি হচ্ছে..."
                : !isPremium && examSize > 25
                  ? `প্রিমিয়াম নিয়ে ${examSize} মার্কের এক্সাম শুরু করুন →`
                  : `${examSize} মার্কের লাইভ মডেল টেস্ট শুরু করুন →`}
            </button>

            {/* Personal Attempt History */}
            {history.length > 0 ? (
              <div className="mt-6 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-200 sm:text-sm">
                    আপনার আগের মডেল টেস্ট রেজাল্ট ({history.length}টি)
                  </h2>
                </div>
                <div className="mt-2.5 space-y-2">
                  {history.slice(0, 6).map((h, i) => (
                    <div
                      key={h.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-white/10 px-2 py-0.5 font-extrabold text-slate-200">
                          Mock #{history.length - i}
                        </span>
                        <span className="font-bold text-slate-300">
                          {h.count} মার্ক {h.negativeMarking ? "(−0.25)" : ""}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-black text-emerald-300">
                          {h.score} / {h.count}
                        </span>
                        <span className="rounded-md border border-cyan-300/30 bg-cyan-400/12 px-2 py-0.5 text-[11px] font-extrabold text-cyan-200">
                          {h.accuracy}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* ================================================================
            PHASE 2: LIVE TIMED EXAM INTERFACE (0-SCROLL MOBILE FRIENDLY)
           ================================================================ */}
        {phase === "exam" && currentQ ? (
          <section className="rounded-2xl border border-amber-200/25 bg-gradient-to-br from-slate-900/90 via-slate-900/85 to-[#1a2230]/90 p-3 shadow-2xl backdrop-blur-xl sm:rounded-3xl sm:p-6">
            {/* Pinned Exam Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setQuitOpen(true)}
                  className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-bold text-slate-100 hover:bg-white/20 sm:px-2.5"
                >
                  ← ব্যাক
                </button>
                <span
                  className={`rounded-lg border px-2 py-1 font-mono text-xs font-black sm:px-2.5 sm:text-sm ${
                    secondsLeft <= 120
                      ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                      : "border-amber-300/40 bg-amber-400/15 text-amber-200"
                  }`}
                >
                  ⏱️ {formatTimer(secondsLeft)}
                </span>
                <span className="text-xs font-extrabold text-slate-200 sm:text-sm">
                  {cursor + 1}/{questions.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOmrOpen((v) => !v)}
                  className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-100 hover:bg-white/20"
                >
                  OMR ({answeredCount}/{questions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="cursor-pointer rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-black text-[#090d16] hover:bg-amber-300"
                >
                  সাবমিট ✓
                </button>
              </div>
            </div>

            {/* Collapsible OMR Question Navigator Grid */}
            {omrOpen ? (
              <div className="mt-2.5 rounded-xl border border-white/10 bg-slate-950/75 p-2.5">
                <p className="mb-2 text-[11px] font-bold text-slate-300">
                  যেকোনো প্রশ্নে যেতে নম্বরে ট্যাপ করুন (সবুজ = দাগানো হয়েছে):
                </p>
                <div className="grid max-h-40 grid-cols-10 gap-1 overflow-y-auto">
                  {questions.map((_, idx) => {
                    const isAns = Boolean(answers[idx]);
                    const isCurr = idx === cursor;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCursor(idx);
                          setOmrOpen(false);
                        }}
                        className={`cursor-pointer rounded py-1 text-[11px] font-extrabold ${
                          isCurr
                            ? "border border-amber-300 bg-amber-400/30 text-white"
                            : isAns
                              ? "bg-emerald-400/25 text-emerald-200"
                              : "bg-white/8 text-slate-400"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Question Card */}
            <div className="mt-3 rounded-2xl border border-white/12 bg-slate-950/60 p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="rounded-md border border-cyan-300/30 bg-cyan-400/12 px-2 py-0.5 text-[10px] font-extrabold uppercase text-cyan-200">
                  {BD_EXAM_MODULES.find((m) => m.id === currentQ.module)?.banglaLabel}
                </span>
                <div className="flex flex-wrap gap-1">
                  {currentQ.examTags.slice(0, 3).map((t) => (
                    <span
                      key={t}
                      className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              <h2 className="mt-2.5 text-sm font-extrabold leading-relaxed text-white sm:text-lg">
                {cursor + 1}. {currentQ.question}
              </h2>
            </div>

            {/* 4 OMR Options (A, B, C, D) */}
            <div className="mt-3 space-y-2">
              {currentQ.options.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                const selected = answers[cursor] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      playSound("next");
                      setAnswers((prev) => ({ ...prev, [cursor]: opt }));
                    }}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border border-b-2 px-3.5 py-2.5 text-left text-xs font-extrabold transition sm:py-3 sm:text-sm ${
                      selected
                        ? "border-emerald-300 bg-emerald-400/20 text-white ring-1 ring-emerald-300/60"
                        : "border-white/15 bg-slate-800/85 text-slate-100 hover:border-amber-300/50"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-black ${
                        selected
                          ? "border-emerald-300 bg-emerald-300 text-[#0f0f1a]"
                          : "border-white/25 bg-white/10 text-amber-200"
                      }`}
                    >
                      {letter}
                    </span>
                    <span className="min-w-0 flex-1">{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Navigation */}
            <div className="mt-3.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={cursor === 0}
                onClick={() => setCursor((c) => Math.max(0, c - 1))}
                className="cursor-pointer rounded-xl border border-white/20 bg-white/10 py-2.5 text-xs font-bold text-slate-100 hover:bg-white/20 disabled:opacity-35 sm:text-sm"
              >
                ← আগের প্রশ্ন
              </button>
              {cursor < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCursor((c) => Math.min(questions.length - 1, c + 1))}
                  className="cursor-pointer rounded-xl bg-amber-400 py-2.5 text-xs font-black text-[#090d16] hover:bg-amber-300 sm:text-sm"
                >
                  পরের প্রশ্ন →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="cursor-pointer rounded-xl bg-emerald-400 py-2.5 text-xs font-black text-[#090d16] hover:bg-emerald-300 sm:text-sm"
                >
                  এক্সাম সাবমিট করুন ✓
                </button>
              )}
            </div>
          </section>
        ) : null}

        {/* ================================================================
            PHASE 3: OFFICIAL RESULT CARD + 4-MODULE ANALYSIS + ANSWER SHEET
           ================================================================ */}
        {phase === "result" ? (
          <section className="space-y-4">
            <div className="rounded-2xl border border-emerald-300/35 bg-gradient-to-br from-emerald-400/15 via-slate-900/90 to-amber-400/10 p-4 text-center shadow-2xl sm:rounded-3xl sm:p-6">
              <p className="text-3xl sm:text-4xl">
                {resultStats.accuracy >= 80 ? "🏆" : resultStats.accuracy >= 60 ? "🔥" : "🎯"}
              </p>
              <h1 className="mt-1.5 text-xl font-black text-white sm:text-2xl">
                আপনার স্কোর: {resultStats.score} / {questions.length}
              </h1>
              <p className="mt-1 text-xs font-bold text-emerald-200 sm:text-sm">
                {resultStats.accuracy >= 80
                  ? "🌟 মেধা তালিকা লেভেলের প্রস্তুতি! অসাধারণ!"
                  : resultStats.accuracy >= 60
                    ? "🔥 দারুণ প্রস্তুতি! ভুলগুলো রিভিশন করলে ৮০%+ নিশ্চিত।"
                    : "🎯 ভালো শুরু! নিচের দুর্বল মডিউলগুলো রিভিশন করে আবার দিন।"}
              </p>

              {/* 4 Stat Pills */}
              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                <div className="rounded-xl border border-emerald-300/30 bg-emerald-400/12 p-2">
                  <p className="text-[10px] font-bold text-emerald-200">সঠিক</p>
                  <p className="text-base font-black text-white sm:text-lg">{resultStats.correct}</p>
                </div>
                <div className="rounded-xl border border-rose-300/30 bg-rose-500/12 p-2">
                  <p className="text-[10px] font-bold text-rose-200">ভুল</p>
                  <p className="text-base font-black text-white sm:text-lg">{resultStats.wrong}</p>
                </div>
                <div className="rounded-xl border border-white/15 bg-white/8 p-2">
                  <p className="text-[10px] font-bold text-slate-300">বাদ</p>
                  <p className="text-base font-black text-white sm:text-lg">{resultStats.skipped}</p>
                </div>
                <div className="rounded-xl border border-amber-300/30 bg-amber-400/12 p-2">
                  <p className="text-[10px] font-bold text-amber-200">নেগেটিভ</p>
                  <p className="text-base font-black text-white sm:text-lg">
                    {negativeMarking ? `-${(resultStats.wrong * 0.25).toFixed(2)}` : "0"}
                  </p>
                </div>
              </div>

              {/* 4-Module Weak Area Analysis */}
              <div className="mt-4 grid grid-cols-2 gap-2 text-left sm:grid-cols-4">
                {moduleBreakdown.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5"
                  >
                    <p className="truncate text-[10.5px] font-extrabold text-slate-200">
                      {m.emoji} {m.banglaLabel}
                    </p>
                    <p className="mt-1 text-sm font-black text-emerald-300">
                      {m.correct}/{m.total}{" "}
                      <span className="text-[11px] font-bold text-slate-400">({m.percent}%)</span>
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => void startExam(examSize)}
                  className="cursor-pointer rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-[#090d16] hover:bg-amber-300 sm:text-sm"
                >
                  নতুন শাফেল্ড এক্সাম দিন →
                </button>
                <button
                  type="button"
                  onClick={() => setPhase("setup")}
                  className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-bold text-slate-100 sm:text-sm"
                >
                  ← মডেল টেস্ট মেনু
                </button>
              </div>
            </div>

            {/* Full Answer Sheet Review */}
            <div className="rounded-2xl border border-white/15 bg-slate-900/85 p-3.5 sm:rounded-3xl sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <h2 className="text-sm font-extrabold text-white sm:text-base">
                  সম্পূর্ণ উত্তরপত্র ও ব্যাখ্যা
                </h2>
                <div className="flex items-center gap-1">
                  {(
                    [
                      ["all", "সব"],
                      ["wrong", "শুধু ভুল"],
                      ["correct", "সঠিক"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setReviewFilter(key)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        reviewFilter === key
                          ? "bg-amber-300 text-[#0f0f1a]"
                          : "bg-white/10 text-slate-300"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 space-y-2.5">
                {questions.map((q, idx) => {
                  const picked = answers[idx];
                  const isCorrect =
                    Boolean(picked) &&
                    picked.trim().toLowerCase() === q.answer.trim().toLowerCase();
                  if (reviewFilter === "wrong" && isCorrect) return null;
                  if (reviewFilter === "correct" && !isCorrect) return null;

                  return (
                    <div
                      key={`${q.id}-${idx}`}
                      className={`rounded-xl border p-3 ${
                        isCorrect
                          ? "border-emerald-300/30 bg-emerald-400/[0.06]"
                          : "border-rose-400/35 bg-rose-500/[0.08]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 flex-1 text-xs font-extrabold text-white sm:text-sm">
                          {idx + 1}. {q.question}
                        </p>
                        <SaveWordButton
                          mini
                          wordData={{
                            stage: `bdexam_${q.module}`,
                            file: "mock_01",
                            wordIndex: idx,
                            word: q.word,
                            bangla: q.bangla,
                            example: q.example,
                            example_bn: q.exampleBn,
                          }}
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] font-bold">
                        <span className="text-emerald-300">✅ সঠিক উত্তর: {q.answer}</span>
                        {!isCorrect ? (
                          <span className="text-rose-200">
                            {picked ? `❌ আপনার উত্তর: ${picked}` : "⚪ উত্তর দেননি"}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-300">
                        <strong className="text-amber-200">{q.word}</strong> ({q.bangla}) — {q.example}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}
      </main>

      {/* Centered Quit Exam Confirmation Modal (Prevents Accidental Mobile Back Taps) */}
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
              <h3 className="text-sm font-extrabold text-rose-200">এক্সাম থেকে বের হবেন?</h3>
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
                এখন ব্যাক করলে চলমান এক্সামের উত্তরগুলো সেভ হবে না। আপনি কি সত্যিই বের হতে চান?
              </p>
            </div>
            <div className="flex shrink-0 gap-2 border-t border-white/10 bg-slate-950/50 p-3">
              <button
                type="button"
                onClick={() => setQuitOpen(false)}
                className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 py-2 text-xs font-black text-[#0f0f1a]"
              >
                এক্সাম চালিয়ে যান
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuitOpen(false);
                  setPhase("setup");
                }}
                className="flex-1 cursor-pointer rounded-xl border border-rose-400/45 bg-rose-500/20 py-2 text-xs font-extrabold text-rose-100"
              >
                হ্যাঁ, বের হন
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Centered Submit Confirmation Modal (per AGENTS.md) */}
      {confirmOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-amber-300/40 bg-slate-900 text-slate-100 shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
              <h3 className="text-sm font-extrabold text-amber-200">এক্সাম সাবমিট করবেন?</h3>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/10 text-xs font-bold"
              >
                ✕
              </button>
            </div>
            <div className="p-4 text-center">
              <p className="text-xs font-semibold text-slate-200 sm:text-sm">
                আপনি <strong className="text-emerald-300">{answeredCount}টি</strong> প্রশ্নের উত্তর দিয়েছেন এবং{" "}
                <strong className="text-amber-200">{questions.length - answeredCount}টি</strong> বাকি আছে।
              </p>
            </div>
            <div className="flex shrink-0 gap-2 border-t border-white/10 bg-slate-950/50 p-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="flex-1 cursor-pointer rounded-xl border border-white/20 bg-white/10 py-2 text-xs font-bold text-slate-100"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={finalizeSubmit}
                className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 py-2 text-xs font-black text-[#0f0f1a]"
              >
                সাবমিট করুন ✓
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
