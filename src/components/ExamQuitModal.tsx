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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
      onClick={onStay}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-rose-400/40 bg-slate-900 text-slate-100 shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
          <h3 className="text-sm font-extrabold text-rose-200">{title}</h3>
          <button
            type="button"
            onClick={onStay}
            aria-label="Close"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/10 text-xs font-bold text-slate-200 hover:bg-white/20"
          >
            ✕
          </button>
        </div>
        <div className="p-4 text-center">
          <p className="text-xs font-semibold leading-relaxed text-slate-200 sm:text-sm">
            {message}
          </p>
        </div>
        <div className="flex shrink-0 gap-2 border-t border-white/10 bg-slate-950/50 p-3">
          <button
            type="button"
            onClick={onStay}
            className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 py-2 text-xs font-black text-[#0f0f1a]"
          >
            {stayLabel}
          </button>
          <button
            type="button"
            onClick={onQuit}
            className="flex-1 cursor-pointer rounded-xl border border-rose-400/45 bg-rose-500/20 py-2 text-xs font-extrabold text-rose-100 hover:bg-rose-500/30"
          >
            {quitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
