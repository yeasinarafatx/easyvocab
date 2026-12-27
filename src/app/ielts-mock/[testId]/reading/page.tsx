"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getCdiTextSizeClass,
  getCdiTheme,
  IeltsCdiHelpModal,
  IeltsCdiNoteModal,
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
  type IeltsQuestion,
  type IeltsReadingTest,
} from "@/lib/ieltsMock";
import { saveIeltsMockAttempt } from "@/lib/ieltsMockProgress";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";
import { playSound } from "@/lib/sounds";

function formatClock(seconds: number, showExact: boolean): string {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (!showExact && safe >= 60) {
    return `${Math.ceil(safe / 60)} minutes left`;
  }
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

  // Official CDI Exam State
  const [activePart, setActivePart] = useState<1 | 2 | 3>(1);
  const [activeQuestion, setActiveQuestion] = useState<number>(1);
  const [mobilePane, setMobilePane] = useState<"passage" | "questions">("passage");
  const [contrast, setContrast] = useState<CdiContrast>("light");
  const [textSize, setTextSize] = useState<CdiTextSize>("standard");
  const [showExactClock, setShowExactClock] = useState(true);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [quitModalOpen, setQuitModalOpen] = useState(false);
  const [noteModalState, setNoteModalState] = useState<{ open: boolean; quote: string }>({
    open: false,
    quote: "",
  });
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    targetMark: HTMLElement | null;
    hasSelection: boolean;
  } | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState<Array<{ id: string; quote: string; text: string }>>([]);

  // Draggable 50/50 split-screen ratio (desktop)
  const [splitPercent, setSplitPercent] = useState(50);
  const isDraggingRef = useRef(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(60 * 60);
  const [submitted, setSubmitted] = useState(false);
  const [timeSpent, setTimeSpent] = useState(0);

  const passageRef = useRef<HTMLDivElement | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const submittedRef = useRef(false);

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

  // Drag-to-resize split pane listeners (official CDI desktop feature)
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!isDraggingRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(70, Math.max(30, Math.round(pct))));
    };
    const onUp = () => {
      isDraggingRef.current = false;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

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

  const executeSubmit = useCallback(() => {
    if (!testData || submittedRef.current) return;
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

  const theme = getCdiTheme(contrast);
  const textSizeClass = getCdiTextSizeClass(textSize);

  const handleHighlightSelection = () => {
    if (typeof window === "undefined" || !passageRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!passageRef.current.contains(range.commonAncestorContainer)) return;

    try {
      const mark = document.createElement("mark");
      mark.className = `ielts-hl cursor-pointer rounded-xs px-0.5 ${theme.highlightClass}`;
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
      // Multi-paragraph selection — ignore safely
    }
  };

  const handleAddNoteFromSelection = () => {
    if (typeof window === "undefined") return;
    const selectedText = window.getSelection()?.toString().trim() ?? "";
    if (selectedText) handleHighlightSelection();
    setNoteModalState({ open: true, quote: selectedText.slice(0, 120) });
  };

  const handlePassageContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    const hasSelection = Boolean(sel && !sel.isCollapsed && sel.toString().trim().length > 0);
    const targetEl = e.target as HTMLElement | null;
    const markEl = targetEl?.closest("mark.ielts-hl") as HTMLElement | null;

    if (!hasSelection && !markEl) return;
    e.preventDefault();
    const maxX = typeof window !== "undefined" ? window.innerWidth - 190 : e.clientX;
    const maxY = typeof window !== "undefined" ? window.innerHeight - 150 : e.clientY;
    setContextMenu({
      x: Math.max(8, Math.min(e.clientX, maxX)),
      y: Math.max(8, Math.min(e.clientY, maxY)),
      targetMark: markEl,
      hasSelection,
    });
  };

  const removeSingleMark = (mark: HTMLElement | null) => {
    if (!mark || !mark.parentNode) return;
    const parent = mark.parentNode;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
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
    const safeQ = Math.min(allQuestions.length || 40, Math.max(1, qNum));
    setActiveQuestion(safeQ);
    const part = questionToPart.get(safeQ);
    if (part && part !== activePart) {
      setActivePart(part);
    }
    setMobilePane("questions");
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
    setAnswers({});
    setFlagged(new Set());
    setNotes([]);
    setActivePart(1);
    setActiveQuestion(1);
    setSecondsLeft((testData?.durationMinutes || 60) * 60);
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
        <p className="text-sm font-semibold">Loading Computer-Delivered IELTS Reading...</p>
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
  const currentPartQuestions = currentPassage.groups.flatMap((g) => g.questions);
  const partFirstQ = currentPartQuestions[0]?.number ?? 1;
  const partLastQ = currentPartQuestions[currentPartQuestions.length - 1]?.number ?? 13;

  return (
    <div
      className={`flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-hidden font-[Arial,Helvetica,sans-serif] lg:h-[100dvh] lg:overflow-hidden ${theme.pageBg}`}
    >
      {/* 1. OFFICIAL IDP / BRITISH COUNCIL TOP EXAM HEADER */}
      <header className={`sticky top-0 z-30 shrink-0 border-b px-3 py-2 sm:px-5 ${theme.headerBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Official IELTS Badge + Candidate / Test Info */}
          <div className="flex min-w-0 items-center gap-2.5">
            {!submitted ? (
              <button
                type="button"
                onClick={() => setQuitModalOpen(true)}
                title="Exit to Mock Test Center"
                className={`cursor-pointer rounded border px-2 py-1 text-xs font-bold transition hover:opacity-80 ${theme.border} ${theme.subtleBg}`}
              >
                ← Exit
              </button>
            ) : (
              <Link
                href="/ielts-mock"
                title="Exit to Mock Test Center"
                className={`rounded border px-2 py-1 text-xs font-bold transition hover:opacity-80 ${theme.border} ${theme.subtleBg}`}
              >
                ← Exit
              </Link>
            )}
            <span className="rounded bg-[#e11d48] px-2 py-0.5 text-sm font-black tracking-tight text-white">
              IELTS
            </span>
            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-xs font-bold leading-tight">
                {testData.title} — Academic Reading
              </p>
            </div>
          </div>

          {/* Center: Official Countdown Timer */}
          <button
            type="button"
            onClick={() => setShowExactClock((v) => !v)}
            title="Click to toggle minutes / exact seconds"
            className={`cursor-pointer rounded border px-3 py-1 text-xs font-bold tabular-nums sm:text-sm ${
              secondsLeft <= 300
                ? "animate-pulse border-red-600 bg-red-600 text-white"
                : secondsLeft <= 600
                  ? "border-amber-500 bg-amber-100 text-amber-950"
                  : `${theme.border} ${theme.subtleBg} ${theme.text}`
            }`}
          >
            ⏱ {formatClock(secondsLeft, showExactClock)}
          </button>

          {/* Right: Official Options, Help, Notes, Submit */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className={`hidden cursor-pointer rounded border px-2.5 py-1 text-xs font-bold transition hover:opacity-85 sm:inline-flex sm:items-center sm:gap-1 ${theme.border} ${theme.subtleBg}`}
            >
              <span>📝</span>
              <span>Notes{notes.length > 0 ? ` (${notes.length})` : ""}</span>
            </button>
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

      {/* 2. OFFICIAL PART INSTRUCTION BANNER */}
      <div className={`shrink-0 border-b px-3 py-2 sm:px-5 ${theme.bannerBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs sm:text-sm">
            <strong className="font-bold">Part {currentPassage.part}</strong>
            <span className="ml-2">
              Read the text and answer questions {partFirstQ}–{partLastQ}.
            </span>
          </div>

          {/* Highlight & Note Tools */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleHighlightSelection}
              className={`cursor-pointer rounded border px-2.5 py-0.5 text-[11px] font-bold transition hover:opacity-85 ${theme.border} ${theme.surfaceBg}`}
              title="Select passage text, then click Highlight"
            >
              🖍 Highlight
            </button>
            <button
              type="button"
              onClick={handleAddNoteFromSelection}
              className={`cursor-pointer rounded border px-2.5 py-0.5 text-[11px] font-bold transition hover:opacity-85 ${theme.border} ${theme.surfaceBg}`}
              title="Select passage text, then click Note"
            >
              📝 Note
            </button>
            <button
              type="button"
              onClick={handleClearHighlights}
              className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-semibold transition hover:opacity-85 ${theme.border} ${theme.surfaceBg}`}
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Optional Notes Drawer */}
      {notesOpen ? (
        <div className={`shrink-0 border-b px-4 py-2.5 ${theme.subtleBg} ${theme.border}`}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold">📝 Your Exam Notes ({notes.length})</p>
            <button
              type="button"
              onClick={() => setNotesOpen(false)}
              className="cursor-pointer text-xs font-bold underline"
            >
              Close
            </button>
          </div>
          {notes.length === 0 ? (
            <p className={`mt-1 text-xs ${theme.mutedText}`}>
              Select text in the passage and click &ldquo;📝 Note&rdquo; to save a note.
            </p>
          ) : (
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className={`min-w-[200px] max-w-xs shrink-0 rounded border p-2 text-xs ${theme.surfaceBg} ${theme.border}`}
                >
                  {n.quote ? (
                    <p className={`truncate italic ${theme.mutedText}`}>&ldquo;{n.quote}&rdquo;</p>
                  ) : null}
                  <p className="mt-0.5 font-semibold">{n.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Mobile 2-Tab Switcher (< 1024px) */}
      <div className={`grid shrink-0 grid-cols-2 gap-1.5 border-b p-2 lg:hidden ${theme.bannerBg}`}>
        <button
          type="button"
          onClick={() => setMobilePane("passage")}
          className={`cursor-pointer rounded border py-1.5 text-xs font-bold ${
            mobilePane === "passage"
              ? `${theme.accentBg} border-transparent`
              : `${theme.surfaceBg} ${theme.border}`
          }`}
        >
          📖 Passage {activePart}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("questions")}
          className={`cursor-pointer rounded border py-1.5 text-xs font-bold ${
            mobilePane === "questions"
              ? `${theme.accentBg} border-transparent`
              : `${theme.surfaceBg} ${theme.border}`
          }`}
        >
          ✍️ Questions ({partFirstQ}–{partLastQ})
        </button>
      </div>

      {/* 3. AUTHENTIC DRAGGABLE 50/50 SPLIT-SCREEN AREA */}
      <div
        ref={splitContainerRef}
        className="flex flex-1 flex-col lg:min-h-0 lg:flex-row"
      >
        {/* LEFT PANE: Academic Passage */}
        <section
          style={{ flexBasis: `${splitPercent}%` }}
          className={`flex-col lg:min-h-0 lg:flex-none ${
            mobilePane === "passage" ? "flex flex-1" : "hidden lg:flex"
          } ${theme.surfaceBg}`}
        >
          <div
            ref={passageRef}
            onContextMenu={handlePassageContextMenu}
            onClick={() => {
              if (contextMenu) setContextMenu(null);
            }}
            className="flex-1 overflow-y-auto px-4 py-5 sm:px-7 sm:py-6"
          >
            <h1 className="text-lg font-bold leading-snug sm:text-2xl">
              {currentPassage.title}
            </h1>
            {currentPassage.subtitle ? (
              <p className={`mt-1.5 text-xs italic sm:text-sm ${theme.mutedText}`}>
                {currentPassage.subtitle}
              </p>
            ) : null}

            <div className={`mt-4 space-y-4 ${textSizeClass}`}>
              {currentPassage.paragraphs.map((para, idx) => (
                <p key={idx}>
                  {para.label ? (
                    <strong className="mr-2 font-bold">{para.label}</strong>
                  ) : null}
                  {para.text}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* OFFICIAL DRAGGABLE VERTICAL RESIZER (Desktop Only) */}
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag left or right to resize panes"
          onMouseDown={() => {
            isDraggingRef.current = true;
          }}
          className={`hidden w-2.5 shrink-0 cursor-col-resize items-center justify-center border-x select-none lg:flex ${theme.bannerBg} ${theme.border}`}
        >
          <span className="text-[10px] font-bold opacity-60">⋮</span>
        </div>

        {/* RIGHT PANE: Official Questions Sheet */}
        <section
          style={{ flexBasis: `${100 - splitPercent}%` }}
          className={`flex-col lg:min-h-0 lg:flex-1 ${
            mobilePane === "questions" ? "flex flex-1" : "hidden lg:flex"
          } ${theme.subtleBg}`}
        >
          <div className="flex-1 space-y-6 overflow-y-auto px-3.5 py-5 sm:px-6 sm:py-6">
            {currentPassage.groups.map((group) => (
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
        </section>
      </div>

      {/* 4. OFFICIAL INSPERA / IDP BOTTOM NAVIGATION BAR */}
      <footer className={`sticky bottom-0 z-20 shrink-0 border-t px-2.5 py-2 sm:px-4 ${theme.headerBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Part Tabs with Answered Count */}
          <div className="flex items-center gap-1">
            {testData.passages.map((p) => {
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

          {/* Official 1-40 Question Squares */}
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

          {/* Official Previous / Next Question Arrows */}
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

      {/* Official Right-Click Context Menu (IDP / Cambridge CDI Feature) */}
      {contextMenu ? (
        <div
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-44 overflow-hidden rounded-lg border border-gray-300 bg-white py-1 text-xs font-bold text-gray-900 shadow-2xl"
          onMouseLeave={() => setContextMenu(null)}
        >
          {contextMenu.hasSelection ? (
            <>
              <button
                type="button"
                onClick={() => {
                  handleHighlightSelection();
                  setContextMenu(null);
                }}
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left hover:bg-amber-50"
              >
                <span>🖍</span>
                <span>Highlight</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleAddNoteFromSelection();
                  setContextMenu(null);
                }}
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left hover:bg-blue-50"
              >
                <span>📝</span>
                <span>Add Note</span>
              </button>
            </>
          ) : null}
          {contextMenu.targetMark ? (
            <button
              type="button"
              onClick={() => {
                removeSingleMark(contextMenu.targetMark);
                setContextMenu(null);
              }}
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-rose-700 hover:bg-rose-50"
            >
              <span>✕</span>
              <span>Clear Highlight</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              handleClearHighlights();
              setContextMenu(null);
            }}
            className="flex w-full cursor-pointer items-center gap-2 border-t border-gray-100 px-3 py-2 text-left text-gray-600 hover:bg-gray-50"
          >
            <span>🧹</span>
            <span>Clear All</span>
          </button>
        </div>
      ) : null}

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
        module="reading"
      />
      <IeltsCdiNoteModal
        open={noteModalState.open}
        quote={noteModalState.quote}
        onClose={() => setNoteModalState({ open: false, quote: "" })}
        onSave={(noteText) => {
          setNotes((prev) => [
            { id: String(Date.now()), quote: noteModalState.quote, text: noteText },
            ...prev,
          ]);
          setNotesOpen(true);
        }}
      />
      <IeltsCdiSubmitModal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        onConfirmSubmit={executeSubmit}
        module="reading"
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
        title="IELTS Reading এক্সাম থেকে বের হবেন?"
        onStay={() => setQuitModalOpen(false)}
        onQuit={() => {
          setQuitModalOpen(false);
          router.push("/ielts-mock");
        }}
      />
    </div>
  );
}
