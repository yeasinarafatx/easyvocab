"use client";

import { useEffect, useState } from "react";
import {
  consumeJustSignedUp,
  getDeferredInstallPrompt,
  isIOSDevice,
  isStandaloneApp,
  subscribePwaInstall,
  triggerNativeInstall,
} from "@/lib/pwaInstall";

type InstallAppBannerProps = {
  placement: "landing" | "dashboard";
  /** Optional external trigger (e.g. from Hamburger Menu "Install App" button) */
  forceOpen?: boolean;
  onForceClose?: () => void;
};

const LANDING_DISMISS_KEY = "vocabspeak_install_banner_dismissed_landing_v1";

export default function InstallAppBanner({
  placement,
  forceOpen = false,
  onForceClose,
}: InstallAppBannerProps) {
  const [visible, setVisible] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [showManualHint, setShowManualHint] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);

  useEffect(() => {
    if (isStandaloneApp()) return;

    const updateState = () => {
      if (isStandaloneApp()) {
        setVisible(false);
        return;
      }
      const ready = Boolean(getDeferredInstallPrompt()) || isIOSDevice();
      setCanPrompt(ready);
    };

    updateState();
    const unsub = subscribePwaInstall(updateState);

    let timer: number | undefined;
    if (placement === "landing") {
      const wantsInstall =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("install") === "1";
      const dismissed =
        !wantsInstall &&
        typeof window !== "undefined" &&
        window.sessionStorage.getItem(LANDING_DISMISS_KEY) === "1";
      if (wantsInstall && !isStandaloneApp()) {
        timer = window.setTimeout(() => {
          if (!isStandaloneApp()) setVisible(true);
        }, 400);
      } else if (!dismissed) {
        timer = window.setTimeout(() => {
          if (!isStandaloneApp() && (Boolean(getDeferredInstallPrompt()) || isIOSDevice())) {
            setVisible(true);
          }
        }, 2200);
      }
    } else if (placement === "dashboard") {
      // Show right after signup even if user previously closed it on landing page
      if (consumeJustSignedUp()) {
        timer = window.setTimeout(() => {
          if (!isStandaloneApp()) {
            setVisible(true);
          }
        }, 1200);
      }
    }

    return () => {
      unsub();
      if (timer) window.clearTimeout(timer);
    };
  }, [placement]);

  // Also show on landing as soon as beforeinstallprompt fires if not dismissed
  useEffect(() => {
    if (placement !== "landing" || !canPrompt || isStandaloneApp()) return;
    const dismissed =
      typeof window !== "undefined" &&
      window.sessionStorage.getItem(LANDING_DISMISS_KEY) === "1";
    if (!dismissed) {
      const t = window.setTimeout(() => setVisible(true), 1800);
      return () => window.clearTimeout(t);
    }
  }, [placement, canPrompt]);

  const isOpen = (forceOpen || visible) && !isStandaloneApp();

  if (!isOpen) return null;

  const handleClose = () => {
    setVisible(false);
    setShowIosGuide(false);
    setShowManualHint(false);
    if (placement === "landing" && typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(LANDING_DISMISS_KEY, "1");
      } catch {
        // ignore
      }
    }
    onForceClose?.();
  };

  const handleInstallClick = async () => {
    setInstalling(true);
    const result = await triggerNativeInstall();
    setInstalling(false);

    if (result === "accepted") {
      handleClose();
    } else if (result === "ios") {
      setShowIosGuide(true);
    } else if (result === "unavailable") {
      setShowManualHint(true);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-3 z-40 mx-auto w-full max-w-md px-3 sm:bottom-5">
      <div className="relative overflow-hidden rounded-2xl border border-cyan-300/40 bg-gradient-to-br from-[#0d1628]/96 via-[#132436]/96 to-[#0e2a30]/96 p-4 text-white shadow-[0_16px_45px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        <button
          type="button"
          onClick={handleClose}
          aria-label="বন্ধ করুন"
          className="absolute right-3 top-3 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-bold text-slate-300 transition hover:bg-white/20"
        >
          ✕
        </button>

        <div className="flex items-center gap-3 pr-7">
          <img
            src="/logos/vocabspeak-mark.png"
            alt="Vocab Speak"
            className="h-10 w-auto shrink-0 object-contain drop-shadow-[0_0_10px_rgba(56,189,248,0.35)]"
          />
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-white">
              Vocab Speak অ্যাপ ডাউনলোড করুন
            </p>
            <p className="mt-0.5 text-xs font-semibold text-cyan-100/85">
              হোম স্ক্রিনে ইনস্টল করে নেটিভ অ্যাপের মতো দ্রুত ব্যবহার করুন
            </p>
          </div>
        </div>

        {showIosGuide ? (
          <div className="mt-3 rounded-xl border border-cyan-300/30 bg-cyan-400/10 p-3 text-xs font-semibold leading-5 text-cyan-50">
            <p className="font-extrabold text-cyan-200">iPhone / Safari-তে ইনস্টল করার নিয়ম:</p>
            <p className="mt-1">১. নিচের <strong>Share (⬆️)</strong> আইকনে ট্যাপ করুন</p>
            <p>২. নিচে স্ক্রল করে <strong>&ldquo;Add to Home Screen&rdquo;</strong> সিলেক্ট করে <strong>Add</strong> দিন।</p>
          </div>
        ) : showManualHint ? (
          <div className="mt-3 rounded-xl border border-cyan-300/30 bg-cyan-400/10 p-3 text-xs font-semibold leading-5 text-cyan-50">
            <p className="font-extrabold text-cyan-200">Chrome-এ ইনস্টল করার নিয়ম:</p>
            <p className="mt-1">উপরের ডান কোনায় <strong>⋮ (Menu)</strong> চাপুন → <strong>&ldquo;Install App&rdquo;</strong> বা <strong>&ldquo;Add to Home screen&rdquo;</strong> সিলেক্ট করুন।</p>
          </div>
        ) : (
          <div className="mt-3.5 flex items-center gap-2">
            <button
              type="button"
              onClick={handleInstallClick}
              disabled={installing}
              className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-2.5 text-xs font-extrabold text-[#0f0f1a] shadow-md shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-60 sm:text-sm"
            >
              {installing ? "ইনস্টল হচ্ছে..." : "⬇️ এখনই ইনস্টল করুন"}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="cursor-pointer rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/15"
            >
              পরে
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
