"use client";

interface ExamQuitModalProps {
  open: boolean;
  title?: string;
  message?: string;
  stayLabel?: string;
  quitLabel?: string;
  onStay: () => void;
  onQuit: () => void;
}

export default function ExamQuitModal({
  open,
  title = "এক্সাম থেকে বের হবেন?",
  message = "এখন বের হয়ে গেলে চলমান এক্সামের প্রগ্রেস সেভ হবে না। আপনি কি সত্যিই বের হতে চান?",
  stayLabel = "এক্সাম চালিয়ে যান",
  quitLabel = "হ্যাঁ, বের হন",
  onStay,
  onQuit,
}: ExamQuitModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-4"
      onClick={onStay}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-[310px] flex-col overflow-hidden rounded-2xl border border-rose-400/35 bg-gradient-to-b from-rose-400/12 via-[#0e1424]/98 to-[#050811]/98 text-slate-100 shadow-2xl shadow-black/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:max-w-sm sm:rounded-3xl"
      >
        {/* Pinned Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-400/40 bg-rose-500/15 text-xs font-black text-rose-200">
              !
            </span>
            <h3 className="truncate text-sm font-black text-white">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onStay}
            aria-label="Close"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-bold text-slate-200 transition hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        {/* Clean Compact Body */}
        <div className="px-4 py-4 text-center sm:px-5 sm:py-5">
          <p className="break-words text-xs font-semibold leading-relaxed text-slate-200 sm:text-sm">
            {message}
          </p>
        </div>

        {/* Pinned Footer */}
        <div className="flex shrink-0 gap-2 border-t border-white/10 bg-black/30 p-3 sm:p-3.5">
          <button
            type="button"
            onClick={onStay}
            className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 py-2.5 text-xs font-black text-[#0f0f1a] shadow-md shadow-emerald-500/20 transition hover:brightness-110 active:scale-[0.98]"
          >
            {stayLabel}
          </button>
          <button
            type="button"
            onClick={onQuit}
            className="flex-1 cursor-pointer rounded-xl border border-rose-400/45 bg-rose-500/15 py-2.5 text-xs font-extrabold text-rose-100 transition hover:bg-rose-500/25 active:scale-[0.98]"
          >
            {quitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
