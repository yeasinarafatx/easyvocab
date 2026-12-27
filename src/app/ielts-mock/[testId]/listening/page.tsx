"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getCdiTheme,
  IeltsCdiHelpModal,
  IeltsCdiOptionsModal,
  IeltsCdiSubmitModal,
  type CdiContrast,
  type CdiTextSize,
} from "@/components/IeltsCdiModals";
import ExamQuitModal from "@/components/ExamQuitModal";
import IeltsQuestionBlock from "@/components/IeltsQuestionBlock";
import IeltsResultPanel from "@/components/IeltsResultPanel";
import PremiumLockedNotice from "@/components/PremiumLockedNotice";
import {
  calculateIeltsBand,
  getIeltsMockMetaBySlug,
  isIeltsAnswerCorrect,
  type IeltsListeningTest,
  type IeltsQuestion,
} from "@/lib/ieltsMock";
import { saveIeltsMockAttempt } from "@/lib/ieltsMockProgress";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";
import { playSound } from "@/lib/sounds";

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function IeltsListeningExamPage() {
  const params = useParams<{ testId: string }>();
  const router = useRouter();
  const testId = params?.testId ?? "test-1";
  const meta = getIeltsMockMetaBySlug(testId);

  const initialSnap = getCachedPremiumSnapshotSync();
  const [accessReady, setAccessReady] = useState(() => Boolean(meta?.isFree || initialSnap?.hasSession));
  const [hasSession, setHasSession] = useState(() => Boolean(initialSnap?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialSnap?.isPremium));

  const [testData, setTestData] = useState<IeltsListeningTest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Official CDI State
  const [activePart, setActivePart] = useState<1 | 2 | 3 | 4>(1);
  const [activeQuestion, setActiveQuestion] = useState<number>(1);
  const [contrast, setContrast] = useState<CdiContrast>("light");
  const [textSize, setTextSize] = useState<CdiTextSize>("standard");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [quitModalOpen, setQuitModalOpen] = useState(false);
  const [strictExamMode, setStrictExamMode] = useState(false);
  const [playedParts, setPlayedParts] = useState<Set<number>>(new Set());

  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(32 * 60);
  const [submitted, setSubmitted] = useState(false);
  const [timeSpent, setTimeSpent] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);

  // Official Listening Audio Controls
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioCurrent, setAudioCurrent] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [audioError, setAudioError] = useState<string | null>(null);

  const startedAtRef = useRef<number>(Date.now());
  const submittedRef = useRef(false);

  useEffect(() => {
    let active = true;
    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      if (!snap.hasSession) {
        router.replace(`/login?redirect=${encodeURIComponent(`/ielts-mock/${testId}/listening`)}`);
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

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    void fetch(`/api/ielts-mock/${encodeURIComponent(testId)}?module=listening`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Listening test ডাটা পাওয়া যায়নি।");
        return (await res.json()) as IeltsListeningTest;
      })
      .then((data) => {
        if (!active) return;
        setTestData(data);
        setSecondsLeft((data.durationMinutes || 32) * 60);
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
    return testData.parts.flatMap((p) => p.groups.flatMap((g) => g.questions));
  }, [testData]);

  const questionToPart = useMemo(() => {
    const map = new Map<number, 1 | 2 | 3 | 4>();
    if (!testData) return map;
    for (const p of testData.parts) {
      for (const g of p.groups) {
        for (const q of g.questions) {
          map.set(q.number, p.part);
        }
      }
    }
    return map;
  }, [testData]);

  useEffect(() => {
    setIsPlaying(false);
    setAudioCurrent(0);
    setAudioDuration(0);
    setAudioError(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.load();
      audioRef.current.volume = volume;
    }
  }, [activePart, volume]);

  const executeSubmit = useCallback(() => {
    if (!testData || submittedRef.current) return;
    if (audioRef.current) audioRef.current.pause();
    submittedRef.current = true;
    const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    setTimeSpent(elapsed);
    setSubmitted(true);
    playSound("winner");

    const partScores = testData.parts.map((p) => {
      const qs = p.groups.flatMap((g) => g.questions);
      return qs.filter((q) => isIeltsAnswerCorrect(q, answers[q.number])).length;
    });
    const totalCorrect = partScores.reduce((a, b) => a + b, 0);
    const band = calculateIeltsBand("listening", totalCorrect);

    void saveIeltsMockAttempt({
      testSlug: testId,
      module: "listening",
      correctCount: totalCorrect,
      totalQuestions: allQuestions.length,
      bandScore: band,
      partScores,
      timeSpentSeconds: elapsed,
    });
  }, [testData, answers, allQuestions.length, testId]);

  const handleSubmit = useCallback(
    (auto = false) => {
      if (!testData || submittedRef.current) return;
      if (auto) {
        executeSubmit();
      } else {
        setSubmitModalOpen(true);
      }
    },
    [testData, executeSubmit]
  );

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

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      if (strictExamMode && playedParts.has(activePart)) return;
      el.volume = volume;
      void el.play().catch(() => {
        setAudioError("Click Play again to start audio.");
      });
    } else {
      if (strictExamMode) return;
      el.pause();
    }
  };

  const handleJumpToQuestion = (qNum: number) => {
    const safeQ = Math.min(allQuestions.length || 40, Math.max(1, qNum));
    setActiveQuestion(safeQ);
    const part = questionToPart.get(safeQ);
    if (part && part !== activePart) {
      setActivePart(part);
    }
    window.setTimeout(() => {
      document.getElementById(`ielts-q-${safeQ}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  };

  const handleRetry = () => {
    submittedRef.current = false;
    setSubmitted(false);
    setShowTranscript(false);
    setAnswers({});
    setFlagged(new Set());
    setActivePart(1);
    setActiveQuestion(1);
    setSecondsLeft((testData?.durationMinutes || 32) * 60);
    startedAtRef.current = Date.now();
  };

  if (!meta) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f3f4f6] px-4 text-center text-gray-900">
        <p className="text-lg font-bold text-red-700">Mock Test not found</p>
        <Link href="/ielts-mock" className="mt-4 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-bold">
          ← Back to Mock Tests
        </Link>
      </div>
    );
  }

  if (!accessReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f4f6] text-gray-800">
        <p className="text-sm font-semibold">Checking access...</p>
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
      <div className="flex min-h-screen items-center justify-center bg-[#f3f4f6] text-gray-800">
        <p className="text-sm font-semibold">Loading Computer-Delivered IELTS Listening...</p>
      </div>
    );
  }

  if (loadError || !testData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f3f4f6] px-4 text-center text-gray-900">
        <p className="text-sm font-bold text-red-700">{loadError || "Failed to load test."}</p>
        <Link href="/ielts-mock" className="mt-4 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-bold">
          ← Back to Mock Tests
        </Link>
      </div>
    );
  }

  if (submitted) {
    const partSummaries = testData.parts.map((p) => {
      const qs = p.groups.flatMap((g) => g.questions);
      const correct = qs.filter((q) => isIeltsAnswerCorrect(q, answers[q.number])).length;
      return { label: `Part ${p.part}`, correct, total: qs.length };
    });
    const totalCorrect = partSummaries.reduce((acc, s) => acc + s.correct, 0);
    const bandScore = calculateIeltsBand("listening", totalCorrect);

    return (
      <div className="min-h-[100dvh] bg-[#0f0f1a] pb-10 text-slate-100">
        <IeltsResultPanel
          testTitle={testData.title}
          module="listening"
          questions={allQuestions}
          answers={answers}
          bandScore={bandScore}
          correctCount={totalCorrect}
          timeSpentSeconds={timeSpent}
          partSummaries={partSummaries}
          onRetry={handleRetry}
        />

        {/* Post-Submit Transcript Viewer */}
        <div className="mx-auto w-full max-w-5xl px-2.5 sm:px-6">
          <div className="rounded-2xl border border-cyan-200/20 bg-slate-900/80 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-white sm:text-lg">
                📜 Audio Transcript (Full Listening Script)
              </h2>
              <button
                type="button"
                onClick={() => setShowTranscript((prev) => !prev)}
                className="cursor-pointer rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-3.5 py-1.5 text-xs font-extrabold text-cyan-100 hover:bg-cyan-400/25"
              >
                {showTranscript ? "Hide Transcript ▲" : "Show Transcript ▼"}
              </button>
            </div>

            {showTranscript ? (
              <div className="mt-4 space-y-5">
                {testData.parts.map((p) => (
                  <div key={p.part} className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                      Part {p.part}: {p.title}
                    </p>
                    <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-200 sm:text-sm">
                      {p.transcript.map((line, i) => (
                        <p key={i}>
                          <strong className="text-cyan-200">{line.speaker}:</strong> {line.text}
                        </p>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const theme = getCdiTheme(contrast);
  const currentPart = testData.parts.find((p) => p.part === activePart) ?? testData.parts[0];
  const currentPartQuestions = currentPart.groups.flatMap((g) => g.questions);
  const partFirstQ = currentPartQuestions[0]?.number ?? 1;
  const partLastQ = currentPartQuestions[currentPartQuestions.length - 1]?.number ?? 10;
  const audioSrc = `/api/audio/ielts?test=${encodeURIComponent(meta.fileKey)}&part=${currentPart.part}`;

  return (
    <div className={`flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-hidden font-[Arial,Helvetica,sans-serif] ${theme.pageBg}`}>
      {/* 1. OFFICIAL IDP / BRITISH COUNCIL TOP EXAM HEADER */}
      <header className={`sticky top-0 z-30 shrink-0 border-b px-3 py-2 sm:px-5 ${theme.headerBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {!submitted ? (
              <button
                type="button"
                onClick={() => setQuitModalOpen(true)}
                className={`cursor-pointer rounded border px-2 py-1 text-xs font-bold transition hover:opacity-80 ${theme.border} ${theme.subtleBg}`}
              >
                ← Exit
              </button>
            ) : (
              <Link
                href="/ielts-mock"
                className={`rounded border px-2 py-1 text-xs font-bold transition hover:opacity-80 ${theme.border} ${theme.subtleBg}`}
              >
                ← Exit
              </Link>
            )}
            <span className="rounded bg-[#e11d48] px-2 py-0.5 text-sm font-black tracking-tight text-white">
              IELTS
            </span>
            <p className="hidden truncate text-xs font-bold sm:block">
              {testData.title} — Listening
            </p>
          </div>

          <div
            className={`rounded border px-3 py-1 text-xs font-bold tabular-nums sm:text-sm ${
              secondsLeft <= 180
                ? "animate-pulse border-red-600 bg-red-600 text-white"
                : `${theme.border} ${theme.subtleBg} ${theme.text}`
            }`}
          >
            ⏱ {formatClock(secondsLeft)}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Official Volume Slider */}
            <div className="hidden items-center gap-1.5 md:flex">
              <span className="text-xs">🔊</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  if (audioRef.current) audioRef.current.volume = v;
                }}
                aria-label="Audio volume"
                className="w-16 cursor-pointer accent-[#1d4ed8]"
              />
            </div>

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className={`cursor-pointer rounded border px-2.5 py-1 text-xs font-bold transition hover:opacity-85 ${theme.border} ${theme.subtleBg}`}
            >
              Help ?
            </button>
            <button
              type="button"
              onClick={() => setOptionsOpen(true)}
              className={`cursor-pointer rounded border px-2.5 py-1 text-xs font-bold transition hover:opacity-85 ${theme.border} ${theme.subtleBg}`}
            >
              ⚙ Options
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              className="cursor-pointer rounded bg-[#111827] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-black sm:px-4"
            >
              Submit
            </button>
          </div>
        </div>
      </header>

      {/* 2. OFFICIAL PART BANNER + AUDIO PLAYER BAR */}
      <div className={`sticky top-[45px] z-20 shrink-0 border-b px-3 py-2 sm:px-5 ${theme.bannerBg}`}>
        <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs sm:text-sm">
            <strong className="font-bold">Part {currentPart.part}</strong>
            <span className="ml-2">
              Listen and answer questions {partFirstQ}–{partLastQ}.
            </span>
          </div>

          <div className="flex flex-1 items-center gap-2 sm:max-w-md">
            <audio
              ref={audioRef}
              src={audioSrc}
              preload="metadata"
              onPlay={() => {
                setIsPlaying(true);
                setAudioError(null);
              }}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                setIsPlaying(false);
                setPlayedParts((prev) => new Set(prev).add(currentPart.part));
              }}
              onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
              onTimeUpdate={(e) => setAudioCurrent(e.currentTarget.currentTime || 0)}
              onError={() => {
                setIsPlaying(false);
                setAudioError("Audio failed to load. Check connection and retry.");
              }}
            />
            <button
              type="button"
              disabled={strictExamMode && (isPlaying || playedParts.has(currentPart.part))}
              onClick={togglePlay}
              className={`shrink-0 cursor-pointer rounded px-3 py-1 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${theme.accentBg}`}
            >
              {strictExamMode && isPlaying
                ? "● LIVE EXAM"
                : strictExamMode && playedParts.has(currentPart.part)
                  ? "✓ Played (1x)"
                  : isPlaying
                    ? "⏸ Pause"
                    : `▶ Play Part ${currentPart.part}`}
            </button>
            <span className="font-mono text-[11px] font-bold tabular-nums">
              {formatClock(audioCurrent)}
            </span>
            <input
              type="range"
              min={0}
              max={audioDuration || 1}
              step={0.5}
              disabled={strictExamMode}
              value={audioCurrent}
              onChange={(e) => {
                if (strictExamMode) return;
                const val = Number(e.target.value);
                if (audioRef.current) audioRef.current.currentTime = val;
                setAudioCurrent(val);
              }}
              aria-label="Audio progress"
              className="h-1.5 flex-1 cursor-pointer accent-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-60"
            />
            <span className={`font-mono text-[11px] font-bold tabular-nums ${theme.mutedText}`}>
              {formatClock(audioDuration)}
            </span>
            <button
              type="button"
              onClick={() => setStrictExamMode((v) => !v)}
              title="Toggle between Strict Real Exam (1x play, no pause) and Practice Mode"
              className={`shrink-0 cursor-pointer rounded border px-2 py-1 text-[10.5px] font-bold transition ${
                strictExamMode
                  ? "border-red-600 bg-red-600 text-white"
                  : `${theme.border} ${theme.surfaceBg} ${theme.text}`
              }`}
            >
              {strictExamMode ? "🎯 Exam (1x)" : "🔁 Practice"}
            </button>
          </div>
        </div>
        {audioError ? (
          <p className="mx-auto mt-1 max-w-5xl text-[11px] font-bold text-red-600">{audioError}</p>
        ) : null}
      </div>

      {/* 3. OFFICIAL LISTENING QUESTION SHEET */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-3 py-5 sm:px-6 sm:py-6">
        <div className={`rounded-md border p-4 shadow-xs sm:p-6 ${theme.surfaceBg} ${theme.border}`}>
          <div className={`mb-5 border-b pb-3 ${theme.border}`}>
            <h1 className="text-base font-bold sm:text-xl">
              Part {currentPart.part}: {currentPart.title}
            </h1>
            <p className={`mt-1 text-xs sm:text-sm ${theme.mutedText}`}>
              {currentPart.context}
            </p>
          </div>

          <div className="space-y-6">
            {currentPart.groups.map((group) => (
              <IeltsQuestionBlock
                key={group.id}
                group={group}
                answers={answers}
                flagged={flagged}
                activeQuestion={activeQuestion}
                onFocusQuestion={(qNum) => setActiveQuestion(qNum)}
                onChangeAnswer={(qNum, val) => {
                  setActiveQuestion(qNum);
                  setAnswers((prev) => ({ ...prev, [qNum]: val }));
                }}
                onToggleFlag={(qNum) =>
                  setFlagged((prev) => {
                    const next = new Set(prev);
                    if (next.has(qNum)) next.delete(qNum);
                    else next.add(qNum);
                    return next;
                  })
                }
                contrast={contrast}
                textSize={textSize}
              />
            ))}
          </div>
        </div>
      </main>

      {/* 4. OFFICIAL INSPERA / IDP BOTTOM NAVIGATION BAR */}
      <footer className={`sticky bottom-0 z-20 shrink-0 border-t px-2.5 py-2 sm:px-4 ${theme.headerBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {testData.parts.map((p) => {
              const qs = p.groups.flatMap((g) => g.questions);
              const doneInPart = qs.filter((q) => Boolean(answers[q.number]?.trim())).length;
              const isActive = p.part === activePart;
              return (
                <button
                  key={p.part}
                  type="button"
                  onClick={() => {
                    setActivePart(p.part);
                    setActiveQuestion(qs[0]?.number ?? 1);
                  }}
                  className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-bold transition sm:px-2.5 sm:text-xs ${
                    isActive
                      ? `${theme.accentBg} border-transparent`
                      : `${theme.subtleBg} ${theme.border} hover:opacity-85`
                  }`}
                >
                  Part {p.part} <span className="opacity-80">({doneInPart}/{qs.length})</span>
                </button>
              );
            })}
          </div>

          <div className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 lg:order-2 lg:w-auto lg:flex-1 lg:justify-center">
            {allQuestions.map((q) => {
              const isAnswered = Boolean(answers[q.number]?.trim());
              const isFlagged = flagged.has(q.number);
              const isCurrent = activeQuestion === q.number;

              return (
                <button
                  key={q.number}
                  type="button"
                  onClick={() => handleJumpToQuestion(q.number)}
                  className={`relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-sm border text-[11px] font-bold transition ${
                    isCurrent
                      ? "border-2 border-[#1d4ed8] bg-[#dbeafe] text-[#1e3a8a]"
                      : isAnswered
                        ? contrast === "light"
                          ? "border-[#111827] bg-[#111827] text-white"
                          : "border-blue-400 bg-blue-600 text-white"
                        : `${theme.border} ${theme.surfaceBg} ${theme.text} hover:opacity-80`
                  }`}
                >
                  {q.number}
                  {isFlagged ? (
                    <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400 ring-1 ring-black" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="order-2 flex shrink-0 items-center gap-1 lg:order-3">
            <button
              type="button"
              disabled={activeQuestion <= 1}
              onClick={() => handleJumpToQuestion(activeQuestion - 1)}
              aria-label="Previous question"
              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded border text-sm font-bold disabled:opacity-35 ${theme.border} ${theme.subtleBg}`}
            >
              ←
            </button>
            <button
              type="button"
              disabled={activeQuestion >= allQuestions.length}
              onClick={() => handleJumpToQuestion(activeQuestion + 1)}
              aria-label="Next question"
              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded border text-sm font-bold disabled:opacity-35 ${theme.border} ${theme.subtleBg}`}
            >
              →
            </button>
          </div>
        </div>
      </footer>

      <IeltsCdiOptionsModal
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        contrast={contrast}
        setContrast={setContrast}
        textSize={textSize}
        setTextSize={setTextSize}
      />
      <IeltsCdiHelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        module="listening"
      />
      <IeltsCdiSubmitModal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        onConfirmSubmit={executeSubmit}
        module="listening"
        totalQuestions={allQuestions.length}
        answeredCount={Object.values(answers).filter((v) => v.trim()).length}
        unansweredNumbers={allQuestions
          .filter((q) => !answers[q.number]?.trim())
          .map((q) => q.number)}
        flaggedNumbers={Array.from(flagged).sort((a, b) => a - b)}
        onJumpToQuestion={handleJumpToQuestion}
      />
      <ExamQuitModal
        open={quitModalOpen}
        title="IELTS Listening এক্সাম থেকে বের হবেন?"
        onStay={() => setQuitModalOpen(false)}
        onQuit={() => {
          setQuitModalOpen(false);
          router.push("/ielts-mock");
        }}
      />
    </div>
  );
}
