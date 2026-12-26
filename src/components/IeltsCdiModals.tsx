"use client";

export type CdiContrast = "light" | "dark" | "yellow";
export type CdiTextSize = "standard" | "large" | "xlarge";

export type CdiThemeTokens = {
  pageBg: string;
  surfaceBg: string;
  subtleBg: string;
  headerBg: string;
  bannerBg: string;
  border: string;
  text: string;
  mutedText: string;
  inputBg: string;
  inputBorder: string;
  accentBg: string;
  accentText: string;
  highlightClass: string;
};

export function getCdiTheme(contrast: CdiContrast): CdiThemeTokens {
  if (contrast === "yellow") {
    return {
      pageBg: "bg-black text-[#fde047]",
      surfaceBg: "bg-[#0a0a0a] text-[#fde047]",
      subtleBg: "bg-[#141414] text-[#fef08a]",
      headerBg: "bg-[#111111] text-[#fde047] border-[#3f3f46]",
      bannerBg: "bg-[#18181b] text-[#fde047] border-[#3f3f46]",
      border: "border-[#3f3f46]",
      text: "text-[#fde047]",
      mutedText: "text-[#facc15]/80",
      inputBg: "bg-black text-[#fde047] placeholder:text-[#fde047]/40",
      inputBorder: "border-[#fde047]/60 focus:border-[#fde047]",
      accentBg: "bg-[#fde047] text-black",
      accentText: "text-[#fde047]",
      highlightClass: "bg-[#0284c7] text-white",
    };
  }

  if (contrast === "dark") {
    return {
      pageBg: "bg-[#111111] text-white",
      surfaceBg: "bg-[#18181b] text-white",
      subtleBg: "bg-[#27272a] text-zinc-100",
      headerBg: "bg-[#18181b] text-white border-zinc-700",
      bannerBg: "bg-[#222226] text-zinc-100 border-zinc-700",
      border: "border-zinc-700",
      text: "text-white",
      mutedText: "text-zinc-300",
      inputBg: "bg-[#111111] text-white placeholder:text-zinc-500",
      inputBorder: "border-zinc-500 focus:border-blue-400",
      accentBg: "bg-blue-600 text-white",
      accentText: "text-blue-300",
      highlightClass: "bg-yellow-400 text-black",
    };
  }

  // Default: Official IDP / British Council / Inspera Computer-Delivered IELTS Clinical Paper Theme
  return {
    pageBg: "bg-[#f3f4f6] text-[#111827]",
    surfaceBg: "bg-white text-[#111827]",
    subtleBg: "bg-[#f8fafc] text-[#1f2937]",
    headerBg: "bg-white text-[#111827] border-[#d1d5db]",
    bannerBg: "bg-[#eef2f6] text-[#111827] border-[#d1d5db]",
    border: "border-[#d1d5db]",
    text: "text-[#111827]",
    mutedText: "text-[#4b5563]",
    inputBg: "bg-white text-[#111827] placeholder:text-[#9ca3af]",
    inputBorder: "border-[#6b7280] focus:border-[#1d4ed8]",
    accentBg: "bg-[#1d4ed8] text-white",
    accentText: "text-[#1d4ed8]",
    highlightClass: "bg-[#fef08a] text-[#111827]",
  };
}

export function getCdiTextSizeClass(size: CdiTextSize): string {
  if (size === "large") return "text-[16px] leading-[1.7] sm:text-[17px]";
  if (size === "xlarge") return "text-[18px] leading-[1.75] sm:text-[19px]";
  return "text-[14px] leading-[1.65] sm:text-[15px]";
}

type OptionsModalProps = {
  open: boolean;
  onClose: () => void;
  contrast: CdiContrast;
  setContrast: (c: CdiContrast) => void;
  textSize: CdiTextSize;
  setTextSize: (s: CdiTextSize) => void;
};

export function IeltsCdiOptionsModal({
  open,
  onClose,
  contrast,
  setContrast,
  textSize,
  setTextSize,
}: OptionsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Exam Options"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-gray-300 bg-white text-gray-900 shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-3">
          <h2 className="text-sm font-bold text-gray-900">Options (Display Settings)</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close options"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-gray-300 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
              Contrast
            </p>
            <div className="mt-2 space-y-1.5">
              {(
                [
                  { id: "light", label: "Black on white (Standard IELTS)" },
                  { id: "dark", label: "White on black" },
                  { id: "yellow", label: "Yellow on black" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setContrast(opt.id)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-semibold transition sm:text-sm ${
                    contrast === opt.id
                      ? "border-blue-600 bg-blue-50 text-blue-900"
                      : "border-gray-300 bg-white text-gray-800 hover:bg-gray-50"
                  }`}
                >
                  <span>{opt.label}</span>
                  <span>{contrast === opt.id ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
              Text size
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  { id: "standard", label: "Standard" },
                  { id: "large", label: "Large" },
                  { id: "xlarge", label: "Extra large" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTextSize(opt.id)}
                  className={`cursor-pointer rounded-lg border px-2 py-2 text-center text-xs font-bold transition ${
                    textSize === opt.id
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-gray-300 bg-white text-gray-800 hover:bg-gray-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 justify-end border-t border-gray-200 bg-gray-50 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-[#111827] px-4 py-1.5 text-xs font-bold text-white hover:bg-black"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

type HelpModalProps = {
  open: boolean;
  onClose: () => void;
  module: "reading" | "listening";
};

export function IeltsCdiHelpModal({ open, onClose, module }: HelpModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Exam Help"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-gray-300 bg-white text-gray-900 shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-3">
          <h2 className="text-sm font-bold text-gray-900">
            IELTS Computer-Delivered Help ({module === "reading" ? "Reading" : "Listening"})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-gray-300 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-xs leading-relaxed text-gray-700 sm:text-sm">
          <p>
            <strong>1. Navigation:</strong> Use the bottom bar to switch between Parts or jump directly to any question (1–40). Answered questions show an underline; flagged questions show a yellow review mark.
          </p>
          {module === "reading" ? (
            <>
              <p>
                <strong>2. Highlight &amp; Notes:</strong> Select any text in the passage and click <strong>Highlight</strong> or <strong>Note</strong> from the toolbar (or right-click) to mark key evidence. Click any highlight to remove it.
              </p>
              <p>
                <strong>3. Split-Screen Resizer:</strong> On laptop/desktop, drag the center divider bar left or right to adjust the Passage and Questions widths.
              </p>
            </>
          ) : (
            <p>
              <strong>2. Audio Controls:</strong> Play each Part&apos;s recording using the top audio bar and adjust volume as needed. After submitting, you can inspect the full audio transcript.
            </p>
          )}
          <p>
            <strong>Word Limits:</strong> Pay close attention to instructions such as <em>ONE WORD ONLY</em> or <em>ONE WORD AND/OR A NUMBER</em>. Spelling counts in IELTS.
          </p>
        </div>

        <div className="flex shrink-0 justify-end border-t border-gray-200 bg-gray-50 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-[#111827] px-4 py-1.5 text-xs font-bold text-white hover:bg-black"
          >
            OK, Got it
          </button>
        </div>
      </div>
    </div>
  );
}
