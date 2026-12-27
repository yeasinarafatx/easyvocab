"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type PersonalNote = {
  email: string;
  title: string;
  message: string;
  bannerText: string;
  popupEnabled?: boolean;
  popupMode?: "once" | "every_visit";
  updatedAt: string;
};

export default function PersonalNoteBannerAndModal({
  showPopup = true,
  className = "",
}: {
  showPopup?: boolean;
  className?: string;
}) {
  const [note, setNote] = useState<PersonalNote | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    let active = true;

    const loadNote = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token || !active) return;

        const res = await fetch("/api/user-note", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;

        const payload = (await res.json()) as { ok?: boolean; note?: PersonalNote | null };
        if (!active || !payload.note) return;

        setNote(payload.note);

        const isPopupEnabled = payload.note.popupEnabled !== false;
        const mode = payload.note.popupMode === "once" ? "once" : "every_visit";

        if (showPopup && isPopupEnabled && typeof window !== "undefined") {
          const seenKey = `vocabspeak_personal_note_seen_${payload.note.updatedAt}`;
          const storage = mode === "once" ? window.localStorage : window.sessionStorage;
          if (!storage.getItem(seenKey)) {
            setModalOpen(true);
            storage.setItem(seenKey, "1");
          }
        }
      } catch {
        // Silent — never block dashboard
      }
    };

    void loadNote();
    return () => {
      active = false;
    };
  }, [showPopup]);

  if (!note) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className={`mt-2 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-amber-300/35 bg-gradient-to-r from-amber-400/14 via-rose-400/10 to-cyan-400/10 px-2.5 py-1.5 text-left shadow-sm transition hover:border-amber-300/60 hover:brightness-110 active:scale-[0.99] ${className}`}
      >
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold leading-snug text-amber-100 sm:text-xs">
          <span className="shrink-0">💌</span>
          <span className="truncate">{note.bannerText || note.message}</span>
        </span>
        <span className="shrink-0 rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
          পড়ুন
        </span>
      </button>

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-sm sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-amber-300/40 bg-gradient-to-b from-[#161224] via-[#0d1322] to-[#060912] text-slate-100 shadow-2xl shadow-black/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
          >
            {/* Pinned Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-400/15 text-base">
                  💌
                </span>
                <h3 className="truncate text-sm font-black text-amber-200 sm:text-base">
                  {note.title || "তোমার জন্য একটি স্পেশাল নোট"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 text-xs font-bold text-slate-200 transition hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            {/* Scrollable Body (compact so fits 1 screen on phones) */}
            <div className="overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
              <div className="rounded-xl border border-amber-300/20 bg-white/[0.04] p-3.5 sm:p-4">
                <p className="whitespace-pre-line break-words text-sm font-semibold leading-relaxed text-slate-100 sm:text-[15px]">
                  {note.message}
                </p>
              </div>
            </div>

            {/* Pinned Footer */}
            <div className="shrink-0 border-t border-white/10 bg-black/25 px-4 py-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-4 py-2.5 text-sm font-black text-[#0f0f1a] shadow-lg shadow-amber-500/20 transition hover:brightness-110 active:scale-[0.98]"
              >
                ধন্যবাদ 💛
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
