"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { OfferCountdownConfig } from "@/lib/landingContent";
import { trackMetaEvent } from "@/lib/metaPixel";

type OfferCountdownBannerProps = {
  config: OfferCountdownConfig;
  userTier?: "guest" | "free" | "premium";
  preview?: boolean;
};

type TimeLeft = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
};

function computeTimeLeft(endsAtIso: string): TimeLeft | null {
  if (!endsAtIso) return null;
  const target = Date.parse(endsAtIso);
  if (!Number.isFinite(target)) return null;
  const diff = target - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, totalMs: diff };
}

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, "0");
}

const THEME_STYLES = {
  amber: {
    container:
      "border-amber-300/45 bg-gradient-to-r from-amber-500/18 via-orange-500/12 to-slate-900/90 shadow-amber-500/10",
    badge: "border-amber-300/50 bg-amber-400/20 text-amber-100",
    box: "border-amber-300/35 bg-slate-950/75 text-amber-200",
    cta: "bg-gradient-to-r from-amber-300 to-emerald-300 text-[#0f0f1a]",
  },
  rose: {
    container:
      "border-rose-400/45 bg-gradient-to-r from-rose-500/20 via-fuchsia-500/12 to-slate-900/90 shadow-rose-500/10",
    badge: "border-rose-300/50 bg-rose-400/20 text-rose-100",
    box: "border-rose-300/35 bg-slate-950/75 text-rose-200",
    cta: "bg-gradient-to-r from-rose-300 to-amber-300 text-[#0f0f1a]",
  },
  emerald: {
    container:
      "border-emerald-300/45 bg-gradient-to-r from-emerald-500/18 via-cyan-500/12 to-slate-900/90 shadow-emerald-500/10",
    badge: "border-emerald-300/50 bg-emerald-400/20 text-emerald-100",
    box: "border-emerald-300/35 bg-slate-950/75 text-emerald-200",
    cta: "bg-gradient-to-r from-cyan-300 to-emerald-300 text-[#0f0f1a]",
  },
} as const;

export default function OfferCountdownBanner({
  config,
  userTier = "guest",
  preview = false,
}: OfferCountdownBannerProps) {
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(() =>
    computeTimeLeft(config.endsAt)
  );

  useEffect(() => {
    setTimeLeft(computeTimeLeft(config.endsAt));
    if (!config.endsAt) return;

    const timer = window.setInterval(() => {
      setTimeLeft(computeTimeLeft(config.endsAt));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [config.endsAt]);

  const resolvedHref = useMemo(() => {
    const raw = config.ctaHref || "/payment";
    if (raw === "/payment" && userTier === "guest") {
      return "/signup?redirect=/payment";
    }
    if (raw === "/payment" && userTier === "premium") {
      return "/dashboard";
    }
    return raw;
  }, [config.ctaHref, userTier]);

  if (!preview && (!config.enabled || !timeLeft || timeLeft.totalMs <= 0)) {
    return null;
  }

  const displayTime = timeLeft ?? { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };
  const styles = THEME_STYLES[config.theme] ?? THEME_STYLES.amber;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-4 shadow-xl backdrop-blur-md sm:p-5 ${styles.container}`}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          {config.badge ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide sm:text-xs ${styles.badge}`}
            >
              {config.badge}
            </span>
          ) : null}

          <h2 className="mt-2 text-base font-extrabold leading-snug text-white sm:text-xl">
            {config.title || "স্পেশাল অফার চলছে!"}
          </h2>

          {config.subtitle ? (
            <p className="mt-1 text-xs font-medium leading-relaxed text-slate-200/90 sm:text-sm">
              {config.subtitle}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
          {/* 4-unit Countdown Digits */}
          <div className="grid w-full grid-cols-4 gap-1.5 sm:w-auto sm:gap-2" aria-label="Countdown timer">
            {[
              { value: pad2(displayTime.days), label: "দিন" },
              { value: pad2(displayTime.hours), label: "ঘণ্টা" },
              { value: pad2(displayTime.minutes), label: "মিনিট" },
              { value: pad2(displayTime.seconds), label: "সেকেন্ড" },
            ].map((unit) => (
              <div
                key={unit.label}
                className={`flex min-w-0 flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center sm:min-w-[60px] sm:px-2 sm:py-2 ${styles.box}`}
              >
                <span className="font-mono text-lg font-black leading-none tracking-tight sm:text-2xl">
                  {unit.value}
                </span>
                <span className="mt-1 text-[10px] font-bold text-slate-300">
                  {unit.label}
                </span>
              </div>
            ))}
          </div>

          {config.ctaText && userTier !== "premium" ? (
            preview ? (
              <span
                className={`inline-flex w-full shrink-0 items-center justify-center rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-md sm:w-auto sm:text-sm ${styles.cta}`}
              >
                {config.ctaText}
              </span>
            ) : (
              <Link
                href={resolvedHref}
                onClick={() =>
                  trackMetaEvent("Lead", {
                    content_name: `Landing Countdown CTA: ${config.badge || config.title}`,
                  })
                }
                className={`inline-flex w-full shrink-0 items-center justify-center rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-md transition hover:brightness-110 active:scale-95 sm:w-auto sm:px-5 sm:py-3 sm:text-sm ${styles.cta}`}
              >
                {config.ctaText}
              </Link>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
