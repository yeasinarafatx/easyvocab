"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import IeltsQuestionBlock from "@/components/IeltsQuestionBlock";
import IeltsResultPanel from "@/components/IeltsResultPanel";
import PremiumLockedNotice from "@/components/PremiumLockedNotice";
import {
  calculateIeltsBand,
  getIeltsMockMetaBySlug,
  isIeltsAnswerCorrect,
  type IeltsQuestion,
  type IeltsReadingTest,
} from "@/lib/ieltsMock";
import { saveIeltsMockAttempt } from "@/lib/ieltsMockProgress";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";
import { playSound } from "@/lib/sounds";

function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function IeltsReadingExamPage() {
  const params = useParams<{ testId: string }>();
  const router = useRouter();
  const testId = params?.testId ?? "test-1";
  const meta = getIeltsMockMetaBySlug(testId);

  const initialSnap = getCachedPremiumSnapshotSync();
  const [accessReady, setAccessReady] = useState(() => Boolean(meta?.isFree || initialSnap?.hasSession));
  const [hasSession, setHasSession] = useState(() => Boolean(initialSnap?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialSnap?.isPremium));

  const [testData, setTestData] = useState<IeltsReadingTest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activePart, setActivePart] = useState<1 | 2 | 3>(1);
  const [mobilePane, setMobilePane] = useState<"passage" | "questions">("passage");
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(60 * 60);
  const [submitted, setSubmitted] = useState(false);
  const [timeSpent, setTimeSpent] = useState(0);

  const passageRef = useRef<HTMLDivElement | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const submittedRef = useRef(false);

  // Auth & Premium check
  useEffect(() => {
    let active = true;
    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      if (!snap.hasSession) {
        router.replace(`/login?redirect=${encodeURIComponent(`/ielts-mock/${testId}/reading`)}`);
        return;
      }
      setHasSession(true);
      setIsPremium(snap.isPremium);
      setAccessReady(true);
    });
    return () => {
      active = false;
    };
  }, [router, testId]);

  // Fetch Reading JSON on demand
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    void fetch(`/api/ielts-mock/${encodeURIComponent(testId)}?module=reading`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Reading test ডাটা পাওয়া যায়নি।");
        return (await res.json()) as IeltsReadingTest;
      })
      .then((data) => {
        if (!active) return;
        setTestData(data);
        setSecondsLeft((data.durationMinutes || 60) * 60);
        startedAtRef.current = Date.now();
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "টেস্ট লোড করা যায়নি।");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [testId]);

  const allQuestions = useMemo<IeltsQuestion[]>(() => {
    if (!testData) return [];
    return testData.passages.flatMap((p) => p.groups.flatMap((g) => g.questions));
  }, [testData]);

  const questionToPart = useMemo(() => {
    const map = new Map<number, 1 | 2 | 3>();
    if (!testData) return map;
    for (const p of testData.passages) {
      for (const g of p.groups) {
        for (const q of g.questions) {
          map.set(q.number, p.part);
        }
      }
    }
    return map;
  }, [testData]);

  const handleSubmit = useCallback(
    (auto = false) => {
      if (!testData || submittedRef.current) return;
      if (!auto) {
        const answeredCount = Object.values(answers).filter((v) => v.trim()).length;
        const ok = window.confirm(
          `আপনি ${answeredCount}/${allQuestions.length}টি প্রশ্নের উত্তর দিয়েছেন। টেস্ট সাবমিট করতে চান?`
        );
        if (!ok) return;
      }

      submittedRef.current = true;
      const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      setTimeSpent(elapsed);
      setSubmitted(true);
      playSound("winner");

      const partScores = testData.passages.map((p) => {
        const qs = p.groups.flatMap((g) => g.questions);
        return qs.filter((q) => isIeltsAnswerCorrect(q, answers[q.number])).length;
      });
      const totalCorrect = partScores.reduce((a, b) => a + b, 0);
      const band = calculateIeltsBand("reading", totalCorrect);

      void saveIeltsMockAttempt({
        testSlug: testId,
        module: "reading",
        correctCount: totalCorrect,
        totalQuestions: allQuestions.length,
        bandScore: band,
        partScores,
        timeSpentSeconds: elapsed,
      });
    },
    [testData, answers, allQuestions.length, testId]
  );

  // Live 60-minute countdown timer
  useEffect(() => {
    if (!testData || submitted || loading) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [testData, submitted, loading, handleSubmit]);

  // Authentic CDI Yellow Text Highlighter
  const handleHighlightSelection = () => {
    if (typeof window === "undefined" || !passageRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!passageRef.current.contains(range.commonAncestorContainer)) return;

    try {
      const mark = document.createElement("mark");
      mark.className = "ielts-hl cursor-pointer rounded bg-amber-300/40 px-0.5 text-amber-50";
      mark.title = "Click to remove highlight";
      mark.onclick = () => {
        const parent = mark.parentNode;
        if (!parent) return;
        while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
        parent.removeChild(mark);
      };
      range.surroundContents(mark);
      sel.removeAllRanges();
    } catch {
      // Selection spans across multiple paragraphs — ignore safely
    }
  };

  const handleClearHighlights = () => {
    if (!passageRef.current) return;
    const marks = passageRef.current.querySelectorAll("mark.ielts-hl");
    marks.forEach((mark) => {
      const parent = mark.parentNode;
      if (!parent) return;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
    });
  };

  const handleJumpToQuestion = (qNum: number) => {
    const part = questionToPart.get(qNum);
    if (part && part !== activePart) {
      setActivePart(part);
    }
    setMobilePane("questions");
    window.setTimeout(() => {
      document.getElementById(`ielts-q-${qNum}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  };

  const handleRetry = () => {
    submittedRef.current = false;
    setSubmitted(false);
    setAnswers({});
    setFlagged(new Set());
    setActivePart(1);
    setSecondsLeft((testData?.durationMinutes || 60) * 60);
    startedAtRef.current = Date.now();
  };

  if (!meta) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f1a] px-4 text-center text-slate-100">
        <p className="text-lg font-extrabold text-rose-300">Mock Test পাওয়া যায়নি</p>
        <Link href="/ielts-mock" className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold">
          ← সব মক টেস্ট
        </Link>
      </div>
    );
  }

  if (!accessReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">অ্যাক্সেস যাচাই হচ্ছে...</p>
      </div>
    );
  }

  if (!meta.isFree && hasSession && !isPremium) {
    return (
      <PremiumLockedNotice message={`${meta.title} আনলক করতে প্রিমিয়াম অ্যাক্টিভ করুন (লাইফটাইম ফ্রি IELTS মক টেস্ট)।`} />
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">Reading Mock Test লোড হচ্ছে...</p>
      </div>
    );
  }

  if (loadError || !testData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f1a] px-4 text-center text-slate-100">
        <p className="text-sm font-bold text-rose-200">{loadError || "ডাটা লোড করা যায়নি।"}</p>
        <Link href="/ielts-mock" className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold">
          ← সব মক টেস্ট
        </Link>
      </div>
    );
  }

  if (submitted) {
    const partSummaries = testData.passages.map((p) => {
      const qs = p.groups.flatMap((g) => g.questions);
      const correct = qs.filter((q) => isIeltsAnswerCorrect(q, answers[q.number])).length;
      return { label: `Passage ${p.part}`, correct, total: qs.length };
    });
    const totalCorrect = partSummaries.reduce((acc, s) => acc + s.correct, 0);
    const bandScore = calculateIeltsBand("reading", totalCorrect);

    return (
      <div className="min-h-[100dvh] bg-[#0f0f1a] text-slate-100">
        <IeltsResultPanel
          testTitle={testData.title}
          module="reading"
          questions={allQuestions}
          answers={answers}
          bandScore={bandScore}
          correctCount={totalCorrect}
          timeSpentSeconds={timeSpent}
          partSummaries={partSummaries}
          onRetry={handleRetry}
        />
      </div>
    );
  }

  const currentPassage = testData.passages.find((p) => p.part === activePart) ?? testData.passages[0];
  const answeredCount = Object.values(answers).filter((v) => v.trim()).length;
  const textSizeClass =
    fontSize === "sm"
      ? "text-xs leading-relaxed sm:text-[13px]"
      : fontSize === "lg"
        ? "text-base leading-relaxed sm:text-[17px]"
        : "text-sm leading-relaxed sm:text-[15px]";

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#0f0f1a] text-slate-100 lg:h-[100dvh] lg:overflow-hidden">
      {/* Official CDI Top Bar */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-cyan-300/20 bg-slate-950/95 px-2.5 py-2 backdrop-blur-xl sm:px-5">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/ielts-mock"
              className="shrink-0 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-100 hover:bg-white/20"
            >
              ← লবি
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-white sm:text-sm">
                📖 {testData.title} · Reading
              </p>
              <p className="text-[10px] font-semibold text-slate-400">
                Answered: {answeredCount}/{allQuestions.length}
              </p>
            </div>
          </div>

          {/* Passage Switcher Tabs */}
          <div className="order-3 flex w-full items-center justify-center gap-1.5 pt-1 sm:order-2 sm:w-auto sm:pt-0">
            {testData.passages.map((p) => {
              const qs = p.groups.flatMap((g) => g.questions);
              const firstQ = qs[0]?.number ?? 1;
              const lastQ = qs[qs.length - 1]?.number ?? 13;
              const isActive = p.part === activePart;
              return (
                <button
                  key={p.part}
                  type="button"
                  onClick={() => setActivePart(p.part)}
                  className={`flex-1 cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold transition sm:flex-none sm:text-xs ${
                    isActive
                      ? "border-cyan-300/65 bg-cyan-400/20 text-cyan-100"
                      : "border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/10"
                  }`}
                >
                  P{p.part} <span className="hidden opacity-80 sm:inline">(Q{firstQ}–{lastQ})</span>
                </button>
              );
            })}
          </div>

          {/* Timer + Font Size + Submit */}
          <div className="order-2 flex items-center gap-1.5 sm:order-3 sm:gap-2">
            <div
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-black sm:text-sm ${
                secondsLeft <= 300
                  ? "animate-pulse border-rose-400/70 bg-rose-500/20 text-rose-200"
                  : secondsLeft <= 600
                    ? "border-amber-300/60 bg-amber-400/20 text-amber-200"
                    : "border-cyan-300/35 bg-cyan-400/12 text-cyan-100"
              }`}
            >
              ⏱ {formatClock(secondsLeft)}
            </div>

            <div className="hidden items-center rounded-lg border border-white/15 bg-white/5 p-0.5 md:flex">
              {(["sm", "md", "lg"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontSize(sz)}
                  className={`cursor-pointer rounded px-2 py-1 text-[11px] font-bold ${
                    fontSize === sz ? "bg-cyan-400/25 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {sz === "sm" ? "A-" : sz === "md" ? "A" : "A+"}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleSubmit(false)}
              className="cursor-pointer rounded-lg bg-gradient-to-r from-cyan-300 to-emerald-300 px-3 py-1.5 text-xs font-extrabold text-[#0f0f1a] shadow-sm transition hover:brightness-110 sm:px-4"
            >
              Submit ✓
            </button>
          </div>
        </div>
      </header>

      {/* Mobile 2-Tab Switcher (Hidden on Desktop where Split-Screen is active) */}
      <div className="grid shrink-0 grid-cols-2 gap-1.5 border-b border-white/10 bg-slate-900/90 p-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane("passage")}
          className={`cursor-pointer rounded-lg py-2 text-xs font-extrabold transition ${
            mobilePane === "passage"
              ? "bg-cyan-400/25 text-cyan-100"
              : "bg-white/5 text-slate-300"
          }`}
        >
          📖 Passage {activePart}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("questions")}
          className={`cursor-pointer rounded-lg py-2 text-xs font-extrabold transition ${
            mobilePane === "questions"
              ? "bg-emerald-400/25 text-emerald-100"
              : "bg-white/5 text-slate-300"
          }`}
        >
          ✍️ Questions
        </button>
      </div>

      {/* Authentic 50/50 CDI Split-Screen Main Area */}
      <div className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-2">
        {/* LEFT PANE: Reading Passage + Yellow Highlighter */}
        <section
          className={`flex flex-col border-white/10 lg:min-h-0 lg:border-r ${
            mobilePane === "passage" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Highlighter Toolbar */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-900/60 px-3.5 py-2 sm:px-5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-200">
              Reading Passage {currentPassage.part}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleHighlightSelection}
                className="cursor-pointer rounded-lg border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-400/25"
                title="Select text in passage then click to highlight"
              >
                🖍️ Highlight
              </button>
              <button
                type="button"
                onClick={handleClearHighlights}
                className="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/15"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Scrollable Passage Content */}
          <div
            ref={passageRef}
            className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
          >
            <h1 className="text-lg font-black leading-snug text-white sm:text-2xl">
              {currentPassage.title}
            </h1>
            {currentPassage.subtitle ? (
              <p className="mt-1.5 text-xs font-semibold italic text-cyan-200/90 sm:text-sm">
                {currentPassage.subtitle}
              </p>
            ) : null}

            <div className={`mt-4 space-y-4 text-slate-200 ${textSizeClass}`}>
              {currentPassage.paragraphs.map((para, idx) => (
                <p key={idx} className="leading-relaxed">
                  {para.label ? (
                    <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded bg-cyan-400/20 text-xs font-black text-cyan-200">
                      {para.label}
                    </span>
                  ) : null}
                  {para.text}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT PANE: Questions */}
        <section
          className={`flex flex-col lg:min-h-0 ${
            mobilePane === "questions" ? "flex" : "hidden lg:flex"
          }`}
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5">
            {currentPassage.groups.map((group) => (
              <IeltsQuestionBlock
                key={group.id}
                group={group}
                answers={answers}
                flagged={flagged}
                onChangeAnswer={(qNum, val) =>
                  setAnswers((prev) => ({ ...prev, [qNum]: val }))
                }
                onToggleFlag={(qNum) =>
                  setFlagged((prev) => {
                    const next = new Set(prev);
                    if (next.has(qNum)) next.delete(qNum);
                    else next.add(qNum);
                    return next;
                  })
                }
              />
            ))}
          </div>
        </section>
      </div>

      {/* Official Bottom 1–40 Question Navigator Bar */}
      <footer className="sticky bottom-0 z-20 shrink-0 border-t border-white/12 bg-slate-950/95 px-2.5 py-2 backdrop-blur-xl sm:px-5">
        <div className="mx-auto flex max-w-[1600px] items-center gap-1 overflow-x-auto pb-0.5">
          {allQuestions.map((q) => {
            const isAnswered = Boolean(answers[q.number]?.trim());
            const isFlagged = flagged.has(q.number);
            const inActivePart = questionToPart.get(q.number) === activePart;

            return (
              <button
                key={q.number}
                type="button"
                onClick={() => handleJumpToQuestion(q.number)}
                className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border text-[11px] font-extrabold transition ${
                  isFlagged
                    ? "border-amber-300 bg-amber-400/25 text-amber-100"
                    : isAnswered
                      ? "border-emerald-300/60 bg-emerald-400/25 text-emerald-100"
                      : inActivePart
                        ? "border-cyan-300/35 bg-white/10 text-slate-200 hover:bg-white/20"
                        : "border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10"
                }`}
              >
                {q.number}
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
}
