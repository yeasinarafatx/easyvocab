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

  const [activePart, setActivePart] = useState<1 | 2 | 3 | 4>(1);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(32 * 60);
  const [submitted, setSubmitted] = useState(false);
  const [timeSpent, setTimeSpent] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioCurrent, setAudioCurrent] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<0.9 | 1>(1);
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

  // Reset audio state cleanly when switching Part
  useEffect(() => {
    setIsPlaying(false);
    setAudioCurrent(0);
    setAudioDuration(0);
    setAudioError(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.load();
      audioRef.current.playbackRate = playbackRate;
    }
  }, [activePart, playbackRate]);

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
    },
    [testData, answers, allQuestions.length, testId]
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
      el.playbackRate = playbackRate;
      void el.play().catch(() => {
        setAudioError("অডিও প্লে করতে আবার ক্লিক করুন।");
      });
    } else {
      el.pause();
    }
  };

  const handleJumpToQuestion = (qNum: number) => {
    const part = questionToPart.get(qNum);
    if (part && part !== activePart) {
      setActivePart(part);
    }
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
    setShowTranscript(false);
    setAnswers({});
    setFlagged(new Set());
    setActivePart(1);
    setSecondsLeft((testData?.durationMinutes || 32) * 60);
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
        <p className="text-sm font-semibold">Listening Mock Test লোড হচ্ছে...</p>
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

        {/* Post-Submit Audio Transcript Review */}
        <div className="mx-auto w-full max-w-5xl px-2.5 sm:px-6">
          <div className="rounded-2xl border border-cyan-200/20 bg-slate-900/80 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-white sm:text-lg">
                📜 অডিও ট্রান্সক্রিপ্ট (Full Listening Script)
              </h2>
              <button
                type="button"
                onClick={() => setShowTranscript((prev) => !prev)}
                className="cursor-pointer rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-3.5 py-1.5 text-xs font-extrabold text-cyan-100 hover:bg-cyan-400/25"
              >
                {showTranscript ? "ট্রান্সক্রিপ্ট লুকান ▲" : "ট্রান্সক্রিপ্ট দেখুন ▼"}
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

  const currentPart = testData.parts.find((p) => p.part === activePart) ?? testData.parts[0];
  const answeredCount = Object.values(answers).filter((v) => v.trim()).length;
  const audioSrc = `/api/audio/ielts?test=${encodeURIComponent(meta.fileKey)}&part=${currentPart.part}`;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#0f0f1a] text-slate-100">
      {/* Official CDI Top Bar */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-cyan-300/20 bg-slate-950/95 px-2.5 py-2 backdrop-blur-xl sm:px-5">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/ielts-mock"
              className="shrink-0 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-100 hover:bg-white/20"
            >
              ← লবি
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-white sm:text-sm">
                🎧 {testData.title} · Listening
              </p>
              <p className="text-[10px] font-semibold text-slate-400">
                Answered: {answeredCount}/{allQuestions.length}
              </p>
            </div>
          </div>

          {/* Part 1-4 Switcher */}
          <div className="order-3 flex w-full items-center justify-center gap-1.5 pt-1 sm:order-2 sm:w-auto sm:pt-0">
            {testData.parts.map((p) => {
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
                  Part {p.part}
                </button>
              );
            })}
          </div>

          {/* Timer + Submit */}
          <div className="order-2 flex items-center gap-1.5 sm:order-3 sm:gap-2">
            <div
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-black sm:text-sm ${
                secondsLeft <= 180
                  ? "animate-pulse border-rose-400/70 bg-rose-500/20 text-rose-200"
                  : "border-cyan-300/35 bg-cyan-400/12 text-cyan-100"
              }`}
            >
              ⏱ {formatClock(secondsLeft)}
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

      {/* Studio Audio Player Bar (Sticky below header) */}
      <div className="sticky top-[88px] z-20 border-b border-white/10 bg-slate-900/95 px-3 py-2.5 backdrop-blur-xl sm:top-[53px] sm:px-5">
        <div className="mx-auto max-w-5xl">
          <audio
            ref={audioRef}
            src={audioSrc}
            preload="metadata"
            onPlay={() => {
              setIsPlaying(true);
              setAudioError(null);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => setAudioCurrent(e.currentTarget.currentTime || 0)}
            onError={() => {
              setIsPlaying(false);
              setAudioError("এই পার্টের স্টুডিও অডিও এখনো লোড হয়নি বা নেটওয়ার্ক স্লো।");
            }}
          />

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-3.5 py-2 text-xs font-extrabold text-[#0f0f1a] shadow-sm transition hover:brightness-110"
            >
              <span>{isPlaying ? "⏸ Pause" : "▶ Play Part " + currentPart.part}</span>
            </button>

            <div className="flex min-w-[160px] flex-1 items-center gap-2">
              <span className="font-mono text-[11px] font-bold text-cyan-200">
                {formatClock(audioCurrent)}
              </span>
              <input
                type="range"
                min={0}
                max={audioDuration || 1}
                step={0.5}
                value={audioCurrent}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (audioRef.current) audioRef.current.currentTime = val;
                  setAudioCurrent(val);
                }}
                aria-label="Audio progress"
                className="h-1.5 flex-1 cursor-pointer accent-cyan-300"
              />
              <span className="font-mono text-[11px] font-bold text-slate-400">
                {formatClock(audioDuration)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPlaybackRate((r) => (r === 1 ? 0.9 : 1))}
              className="shrink-0 cursor-pointer rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/15"
              title="Toggle playback speed"
            >
              {playbackRate === 1 ? "1.0x" : "0.9x"}
            </button>
          </div>

          {audioError ? (
            <p className="mt-1.5 text-[11px] font-semibold text-amber-200">{audioError}</p>
          ) : null}
        </div>
      </div>

      {/* Main Questions Content */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-2.5 py-4 sm:px-6 sm:py-6">
        <div className="mb-4 rounded-2xl border border-cyan-300/25 bg-cyan-400/[0.07] p-3.5 sm:p-4">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-200">
            Listening Part {currentPart.part}
          </p>
          <h1 className="mt-0.5 text-base font-extrabold text-white sm:text-xl">
            {currentPart.title}
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
            {currentPart.context}
          </p>
        </div>

        <div className="space-y-4">
          {currentPart.groups.map((group) => (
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

        {/* Next Part Helper Button */}
        {activePart < 4 ? (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setActivePart((p) => (p < 4 ? ((p + 1) as 1 | 2 | 3 | 4) : p));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="cursor-pointer rounded-xl border border-cyan-300/45 bg-cyan-400/15 px-4 py-2.5 text-xs font-extrabold text-cyan-100 hover:bg-cyan-400/25 sm:text-sm"
            >
              পরের পার্ট (Part {activePart + 1}) →
            </button>
          </div>
        ) : null}
      </main>

      {/* Bottom Official 1–40 Question Navigator */}
      <footer className="sticky bottom-0 z-20 shrink-0 border-t border-white/12 bg-slate-950/95 px-2.5 py-2 backdrop-blur-xl sm:px-5">
        <div className="mx-auto flex max-w-5xl items-center gap-1 overflow-x-auto pb-0.5">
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
