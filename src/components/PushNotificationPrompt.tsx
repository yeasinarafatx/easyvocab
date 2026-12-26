"use client";

import { useEffect, useState } from "react";
import {
  detectPushEnvironment,
  disableWebPushNotifications,
  enableWebPushNotifications,
  getCurrentPushSubscription,
  sendSelfTestPush,
  type PushEnvironment,
} from "@/lib/pushClient";

const DISMISS_STORAGE_KEY = "vocabspeak_push_prompt_dismissed_until";
const DISMISS_DAYS = 7;

type Props = {
  variant?: "banner" | "settings";
};

export default function PushNotificationPrompt({ variant = "banner" }: Props) {
  const [ready, setReady] = useState(false);
  const [env, setEnv] = useState<PushEnvironment | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let active = true;

    async function init() {
      const detected = detectPushEnvironment();
      if (!active) return;
      setEnv(detected);

      if (variant === "banner") {
        try {
          const until = Number(window.localStorage.getItem(DISMISS_STORAGE_KEY) || "0");
          if (until > Date.now()) {
            setDismissed(true);
          }
        } catch {
          // Ignore storage errors
        }
      }

      if (detected.supported && detected.permission === "granted") {
        const sub = await getCurrentPushSubscription();
        if (active && sub) {
          setSubscribed(true);
        }
      }

      if (active) setReady(true);
    }

    void init();
    return () => {
      active = false;
    };
  }, [variant]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(
        DISMISS_STORAGE_KEY,
        String(Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000)
      );
    } catch {
      // Ignore storage errors
    }
  };

  const handleEnable = async () => {
    setBusy(true);
    setFeedback(null);
    const res = await enableWebPushNotifications();
    setBusy(false);

    if (!res.ok) {
      setFeedback({ type: "err", text: res.reason || "রিমাইন্ডার চালু করা যায়নি।" });
      return;
    }

    setSubscribed(true);
    setEnv(detectPushEnvironment());
    if (variant === "banner") {
      // On Dashboard: show a brief confirmation and auto-hide cleanly (user can manage OFF/ON from Profile Analytics)
      setFeedback({
        type: "ok",
        text: "✅ ডেইলি রিমাইন্ডার চালু হয়েছে! বন্ধ করতে My Profile (Analytics) থেকে পারবেন।",
      });
      window.setTimeout(() => {
        setFeedback(null);
      }, 2800);
    } else {
      setFeedback({
        type: "ok",
        text: "✅ ডেইলি রিমাইন্ডার চালু হয়েছে! এখন প্রতিদিন সময়মতো স্ট্রিক আপডেট পাবেন।",
      });
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setFeedback(null);
    await disableWebPushNotifications();
    setBusy(false);
    setSubscribed(false);
    setFeedback({ type: "ok", text: "🔕 এই ডিভাইসে রিমাইন্ডার বন্ধ করা হয়েছে।" });
  };

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    const res = await sendSelfTestPush();
    setTesting(false);
    setFeedback({ type: res.ok ? "ok" : "err", text: res.message });
  };

  if (!ready || !env || !env.vapidConfigured) {
    return null;
  }

  // Banner mode: Super compact Soft-Ask on Dashboard — disappears permanently once permission is granted/subscribed
  // (Users can turn notifications OFF/ON anytime from My Profile / Analytics)
  if (variant === "banner") {
    if (dismissed) return null;
    if (env.permission === "denied") return null;
    if ((subscribed || env.permission === "granted") && !feedback) return null;
    if ((subscribed || env.permission === "granted") && feedback) {
      return (
        <div className="mt-3 rounded-2xl border border-emerald-300/35 bg-emerald-400/12 px-3.5 py-2.5 text-xs font-bold text-emerald-100 shadow-sm sm:px-4">
          {feedback.text}
        </div>
      );
    }

    if (!env.supported) {
      if (env.isIos && !env.isStandalone) {
        return (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-cyan-300/25 bg-cyan-400/[0.08] px-3.5 py-2.5 text-xs text-cyan-100 sm:px-4">
            <p className="min-w-0 leading-5">
              🔔 <strong className="font-bold">iPhone রিমাইন্ডার:</strong> ডেইলি স্ট্রিক নোটিফিকেশন পেতে Safari থেকে{" "}
              <strong>Add to Home Screen</strong> করে ওপেন করুন।
            </p>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close"
              className="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              ✕
            </button>
          </div>
        );
      }
      return null;
    }

    return (
      <div className="mt-4 rounded-2xl border border-cyan-300/30 bg-gradient-to-r from-cyan-400/[0.10] via-slate-900/80 to-emerald-400/[0.10] px-3.5 py-3 shadow-md shadow-black/20 sm:px-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-white sm:text-sm">
              🔔 প্রতিদিন প্র্যাকটিস মনে করিয়ে দিই?
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-300 sm:text-xs">
              স্ট্রিক ভেঙে যাওয়ার আগেই প্রতিদিন মাত্র ১টি স্মার্ট রিমাইন্ডার পাবেন (ফ্রি)।
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!subscribed ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnable()}
                className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-3.5 py-1.5 text-xs font-extrabold text-[#0f0f1a] shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-60"
              >
                {busy ? "চালু হচ্ছে..." : "হ্যাঁ, চালু করুন"}
              </button>
            ) : (
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleTest()}
                className="cursor-pointer rounded-xl border border-emerald-300/50 bg-emerald-400/20 px-3 py-1.5 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-400/30 disabled:opacity-60"
              >
                {testing ? "পাঠানো হচ্ছে..." : "🔔 টেস্ট নোটিফিকেশন"}
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss reminder prompt"
              className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs font-bold text-slate-300 transition hover:bg-white/15 hover:text-white"
            >
              {subscribed ? "বন্ধ" : "পরে"}
            </button>
          </div>
        </div>

        {feedback ? (
          <p
            className={`mt-2 text-xs font-semibold ${
              feedback.type === "ok" ? "text-emerald-200" : "text-rose-200"
            }`}
          >
            {feedback.text}
          </p>
        ) : null}
      </div>
    );
  }

  // Settings mode: Full control card inside /profile
  return (
    <section className="mt-5 rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 shadow-xl backdrop-blur-xl sm:rounded-3xl sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold text-white sm:text-lg">
            🔔 ডেইলি স্ট্রিক ও রিভিশন রিমাইন্ডার
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-slate-300 sm:text-sm">
            {subscribed
              ? "এই ডিভাইসে নোটিফিকেশন চালু আছে — স্ট্রিক বা কঠিন শব্দ রিভিশনের সময়মতো রিমাইন্ডার পাবেন।"
              : env.isIos && !env.isStandalone
                ? "iPhone-এ নোটিফিকেশন পেতে আগে Safari থেকে 'Add to Home Screen' করে অ্যাপটি ওপেন করুন।"
                : env.permission === "denied"
                  ? "ব্রাউজারে নোটিফিকেশন ব্লক করা আছে — চালু করতে ব্রাউজারের Site Settings থেকে Allow দিন।"
                  : "অ্যাপ বন্ধ থাকলেও ফোনে/ল্যাপটপে প্রতিদিন ১টি স্মার্ট রিমাইন্ডার পাবেন।"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {env.supported && env.permission !== "denied" ? (
            subscribed ? (
              <>
                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTest()}
                  className="cursor-pointer rounded-xl border border-cyan-300/45 bg-cyan-400/15 px-3.5 py-2 text-xs font-extrabold text-cyan-100 transition hover:bg-cyan-400/25 disabled:opacity-60"
                >
                  {testing ? "পাঠানো হচ্ছে..." : "🔔 টেস্ট পাঠান"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDisable()}
                  className="cursor-pointer rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs font-extrabold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-60"
                >
                  {busy ? "বন্ধ হচ্ছে..." : "বন্ধ করুন"}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnable()}
                className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-2 text-xs font-extrabold text-[#0f0f1a] transition hover:brightness-105 active:scale-95 disabled:opacity-60"
              >
                {busy ? "চালু হচ্ছে..." : "🔔 রিমাইন্ডার চালু করুন"}
              </button>
            )
          ) : null}
        </div>
      </div>

      {feedback ? (
        <p
          className={`mt-3 rounded-xl border px-3.5 py-2 text-xs font-bold ${
            feedback.type === "ok"
              ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-100"
              : "border-rose-400/35 bg-rose-500/15 text-rose-200"
          }`}
        >
          {feedback.text}
        </p>
      ) : null}
    </section>
  );
}
