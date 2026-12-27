"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type PersonalNote = {
  email: string;
  bannerText: string;
  bannerVisible?: boolean;
  popupId?: string;
  title: string;
  message: string;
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
  const [bannerHiddenByUser, setBannerHiddenByUser] = useState(false);
  const [popupMutedByUser, setPopupMutedByUser] = useState(false);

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

        const fetched = payload.note;
        setNote(fetched);

        if (typeof window !== "undefined") {
          const hideKey = `vocabspeak_note_hide_banner_${fetched.email}`;
          const popIdentifier = fetched.popupId || fetched.updatedAt;
          const muteKey = `vocabspeak_note_mute_popup_${popIdentifier}`;
          const isHidden = window.localStorage.getItem(hideKey) === "1";
          const isMuted = window.localStorage.getItem(muteKey) === "1";
          setBannerHiddenByUser(isHidden);
          setPopupMutedByUser(isMuted);

          const hasPopupMessage = Boolean(fetched.message?.trim());
          const isPopupEnabled = fetched.popupEnabled !== false && hasPopupMessage;
          const mode = fetched.popupMode === "every_visit" ? "every_visit" : "once";

          if (showPopup && isPopupEnabled && !isMuted) {
            const seenKey = `vocabspeak_personal_popup_seen_${popIdentifier}`;
            const storage = mode === "once" ? window.localStorage : window.sessionStorage;
            if (!storage.getItem(seenKey)) {
              setModalOpen(true);
              storage.setItem(seenKey, "1");
            }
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

  const hasBannerText = Boolean(note.bannerText?.trim());
  const isBannerAllowedByAdmin = note.bannerVisible !== false && hasBannerText;
  const popIdentifier = note.popupId || note.updatedAt;

  const handleToggleBannerHide = () => {
    const next = !bannerHiddenByUser;
    setBannerHiddenByUser(next);
    try {
      const hideKey = `vocabspeak_note_hide_banner_${note.email}`;
      if (next) window.localStorage.setItem(hideKey, "1");
      else window.localStorage.removeItem(hideKey);
    } catch {
      // ignore
    }
  };

  const handleTogglePopupMute = () => {
    const next = !popupMutedByUser;
    setPopupMutedByUser(next);
    try {
      const muteKey = `vocabspeak_note_mute_popup_${popIdentifier}`;
      if (next) window.localStorage.setItem(muteKey, "1");
      else window.localStorage.removeItem(muteKey);
    } catch {
      // ignore
    }
  };

  return (
    <>
      {/* 1. Calm Lifetime Permanent Text under Profile / Dashboard badges */}
      {isBannerAllowedByAdmin ? (
        bannerHiddenByUser ? (
          <div className={`mt-1.5 flex items-center gap-1.5 ${className}`}>
            <button
              type="button"
              onClick={handleToggleBannerHide}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-300/25 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 transition hover:border-amber-300/50 hover:bg-amber-400/20"
              title="নোট দেখান"
            >
              <span>✨</span>
              <span>নোট দেখুন</span>
            </button>
          </div>
        ) : (
          <div
            className={`mt-2 flex w-full items-center justify-between gap-2 rounded-xl border border-amber-300/30 bg-gradient-to-r from-amber-400/12 via-emerald-400/8 to-cyan-400/10 px-3 py-1.5 shadow-sm ${className}`}
          >
            <p className="min-w-0 flex-1 break-words text-[11px] font-semibold leading-snug text-amber-100 sm:text-xs">
              <span className="mr-1.5">✨</span>
              <span>{note.bannerText}</span>
            </p>
            <button
              type="button"
              onClick={handleToggleBannerHide}
              aria-label="নোট লুকান"
              title="লুকিয়ে রাখুন"
              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-[10px] font-bold text-slate-300 transition hover:bg-white/15 hover:text-white"
            >
              ✕
            </button>
          </div>
        )
      ) : null}

      {/* 2. Independent Admin Popup Modal (disappears once seen if mode='once') */}
      {modalOpen && note.message?.trim() ? (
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
              <div className="flex min-w-0 items-center gap-2">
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

            {/* Body */}
            <div className="overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
              <div className="rounded-xl border border-amber-300/20 bg-white/[0.04] p-3.5 sm:p-4">
                <p className="whitespace-pre-line break-words text-sm font-semibold leading-relaxed text-slate-100 sm:text-[15px]">
                  {note.message}
                </p>
              </div>

              {/* User Accessibility Controls */}
              {note.popupMode === "every_visit" ? (
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-300">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                    <input
                      type="checkbox"
                      checked={popupMutedByUser}
                      onChange={handleTogglePopupMute}
                      className="h-3.5 w-3.5 accent-amber-400"
                    />
                    <span>এই পপআপ আর দেখাবেন না</span>
                  </label>
                </div>
              ) : null}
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
