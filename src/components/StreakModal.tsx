"use client";

import React, { useMemo, useState } from "react";
import { computeBestStreak } from "@/lib/activityTracker";

interface StreakModalProps {
  open: boolean;
  onClose: () => void;
  currentStreak: number;
  studyDays: string[];
}

const BANGLA_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
];

const WEEKDAYS = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহ", "শুক্র", "শনি"];

type MilestoneTier = {
  days: number;
  label: string;
  tier: "bronze" | "silver" | "gold" | "crown";
};

const MILESTONES: MilestoneTier[] = [
  { days: 3, label: "৩ দিন", tier: "bronze" },
  { days: 7, label: "৭ দিন", tier: "silver" },
  { days: 14, label: "১৪ দিন", tier: "gold" },
  { days: 30, label: "৩০ দিন", tier: "crown" },
];

function Flame3DIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="flameOuter" x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE566" />
          <stop offset="42%" stopColor="#FF9124" />
          <stop offset="100%" stopColor="#FF3D1F" />
        </linearGradient>
        <linearGradient id="flameInner" x1="16" y1="12" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7B8" />
          <stop offset="100%" stopColor="#FFB020" />
        </linearGradient>
      </defs>
      <path
        d="M17.2 2.4c.5 4.2-2.6 6.8-4.7 9.4-1.2 1.5-2.1 3.3-2.1 5.3 0 1.4.5 2.7 1.3 3.7-.7-1.6-.2-3.4 1.2-4.6.2 2.2 1.4 3.5 3 4.4 2.4-1.3 4.3-4.1 3.9-7.4 3 2.1 5.2 5.4 5.2 9.2 0 5.4-4.1 9.6-9.5 9.6C9.9 32 6 27.6 6 21.8c0-4.9 2.9-8.8 5.9-12.1 2.2-2.4 4.4-4.6 5.3-7.3Z"
        fill="url(#flameOuter)"
      />
      <path
        d="M16 14.5c2.2 2.3 4.2 4.7 4.2 8 0 2.9-2 5.1-4.5 5.1-2.5 0-4.4-2.1-4.4-4.9 0-2.6 1.5-4.7 3.2-6.5.5-.6 1-1.1 1.5-1.7Z"
        fill="url(#flameInner)"
      />
    </svg>
  );
}

function VerifiedCheck3DIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="checkBadgeGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10.5" fill="url(#checkBadgeGrad)" />
      <circle cx="12" cy="12" r="9.5" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      <path
        d="M7.6 12.4 10.6 15.4 16.6 9.2"
        stroke="#06281E"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.6 12.1 10.6 15.1 16.6 8.9"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MilestoneIcon({ tier, unlocked }: { tier: MilestoneTier["tier"]; unlocked: boolean }) {
  const opacity = unlocked ? "opacity-100" : "opacity-40 grayscale";
  if (tier === "crown") {
    return (
      <svg viewBox="0 0 28 28" fill="none" className={`mx-auto h-5 w-5 sm:h-6 sm:w-6 ${opacity}`} aria-hidden="true">
        <defs>
          <linearGradient id="crownG" x1="4" y1="6" x2="24" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <path d="M4 20.5 6 9l5 4.5L14 6l3 7.5L22 9l2 11.5H4Z" fill="url(#crownG)" stroke="#FEF3C7" strokeWidth="1.1" strokeLinejoin="round" />
        <rect x="4.5" y="21.5" width="19" height="2.4" rx="1.2" fill="#FBBF24" />
      </svg>
    );
  }
  const colors =
    tier === "gold"
      ? ["#FEF08A", "#F59E0B", "#B45309"]
      : tier === "silver"
        ? ["#F1F5F9", "#94A3B8", "#475569"]
        : ["#FDBA74", "#EA580C", "#9A3412"];

  return (
    <svg viewBox="0 0 28 28" fill="none" className={`mx-auto h-5 w-5 sm:h-6 sm:w-6 ${opacity}`} aria-hidden="true">
      <defs>
        <linearGradient id={`medal-${tier}`} x1="6" y1="6" x2="22" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={colors[0]} />
          <stop offset="55%" stopColor={colors[1]} />
          <stop offset="100%" stopColor={colors[2]} />
        </linearGradient>
      </defs>
      <path d="M9.5 3h9l-2.5 7h-4L9.5 3Z" fill="#38BDF8" fillOpacity="0.85" />
      <circle cx="14" cy="17" r="7.5" fill={`url(#medal-${tier})`} stroke="rgba(255,255,255,0.45)" strokeWidth="1.1" />
      <path d="M14 12.8l1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4L14 12.8Z" fill="#FFFFFF" fillOpacity="0.92" />
    </svg>
  );
}

function toDateStr(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export default function StreakModal({
  open,
  onClose,
  currentStreak,
  studyDays,
}: StreakModalProps) {
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);

  const studySet = useMemo(() => new Set(studyDays), [studyDays]);
  const bestStreak = useMemo(
    () => Math.max(currentStreak, computeBestStreak(studyDays)),
    [currentStreak, studyDays]
  );

  const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());
  const studiedToday = studySet.has(todayStr);

  const nextMilestone =
    MILESTONES.find((m) => currentStreak < m.days) ?? { days: 100, label: "১০০ দিন", tier: "crown" as const };
  const milestonePercent = Math.min(100, Math.round((currentStreak / nextMilestone.days) * 100));

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr?: string }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, dateStr: toDateStr(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthStudiedCount = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-`;
    return studyDays.filter((d) => d.startsWith(prefix)).length;
  }, [studyDays, viewYear, viewMonth]);

  const selectedDayInfo = useMemo(() => {
    if (!selectedDateStr) return null;
    const parts = selectedDateStr.split("-");
    const dayNum = Number(parts[2]);
    const monthIdx = Number(parts[1]) - 1;
    const studied = studySet.has(selectedDateStr);
    const isFuture = selectedDateStr > todayStr;
    return {
      label: `${dayNum} ${BANGLA_MONTHS[monthIdx] ?? ""}`,
      status: studied
        ? "পড়া সম্পন্ন!"
        : isFuture
          ? "আসন্ন দিন"
          : selectedDateStr === todayStr
            ? "আজ এখনো পড়া হয়নি"
            : "মিস হয়েছে",
      studied,
    };
  }, [selectedDateStr, studySet, todayStr]);

  if (!open) return null;

  const handlePrevMonth = () => {
    setSelectedDateStr(null);
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    const isCurrentMonth =
      viewYear === today.getFullYear() && viewMonth === today.getMonth();
    if (isCurrentMonth) return;
    setSelectedDateStr(null);
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isViewingCurrentMonth =
    viewYear === today.getFullYear() && viewMonth === today.getMonth();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Daily Streak"
        className="flex max-h-[92dvh] w-full max-w-[330px] flex-col overflow-hidden rounded-2xl border border-amber-300/35 bg-gradient-to-b from-amber-400/12 via-[#0d1323]/98 to-[#050811]/98 text-slate-100 shadow-2xl shadow-black/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-xl sm:max-w-[440px] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Compact Top Bar */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-3.5 py-2 sm:px-5 sm:py-2.5">
          <div className="flex items-center gap-1.5">
            <Flame3DIcon className="h-4 w-4 drop-shadow-[0_0_8px_rgba(251,146,60,0.65)]" />
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.18em] text-amber-300 sm:text-xs">
              Daily Streak
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close streak modal"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-bold text-slate-200 transition hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        {/* Zero-Scroll Compact Interactive Body */}
        <div className="flex-1 overflow-y-auto px-3 py-2.5 sm:px-5 sm:py-3.5">
          {/* Hero Banner + 3 Stats Combined Tightly */}
          <div className="flex items-center justify-between gap-2.5 rounded-xl border border-amber-300/25 bg-gradient-to-r from-amber-400/14 via-orange-400/8 to-emerald-400/10 px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:rounded-2xl sm:px-4 sm:py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-gradient-to-b from-amber-400/25 to-orange-500/15 shadow-lg shadow-amber-500/20 sm:h-11 sm:w-11">
                <Flame3DIcon className="h-6 w-6 drop-shadow-[0_0_10px_rgba(251,146,60,0.8)] sm:h-7 sm:w-7" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-black leading-tight text-amber-200 sm:text-xl">
                  {currentStreak} দিন স্ট্রিক
                </h2>
                <div className="mt-0.5 flex items-center gap-1 text-[10.5px] font-bold text-emerald-200 sm:text-xs">
                  {studiedToday ? (
                    <>
                      <VerifiedCheck3DIcon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                      <span className="truncate">আজকের পড়া সম্পন্ন!</span>
                    </>
                  ) : (
                    <span className="truncate text-slate-300">আজকে ১টি শব্দ প্র্যাকটিস করুন!</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 gap-1.5 text-center">
              <div className="rounded-lg border border-white/10 bg-black/35 px-2 py-1">
                <p className="text-[8.5px] font-bold text-slate-400 sm:text-[10px]">সর্বোচ্চ</p>
                <p className="text-[11px] font-black text-emerald-300 sm:text-xs">{bestStreak} দিন</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/35 px-2 py-1">
                <p className="text-[8.5px] font-bold text-slate-400 sm:text-[10px]">মোট</p>
                <p className="text-[11px] font-black text-cyan-200 sm:text-xs">{studyDays.length} দিন</p>
              </div>
            </div>
          </div>

          {/* Interactive Monthly Calendar */}
          <div className="mt-2.5 rounded-xl border border-white/12 bg-[#070b15]/85 p-2.5 shadow-inner sm:mt-3 sm:rounded-2xl sm:p-3.5">
            <div className="mb-1.5 flex items-center justify-between sm:mb-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-200 transition hover:bg-white/20 sm:px-2.5 sm:text-xs"
              >
                ◀
              </button>
              <div className="text-center">
                <p className="text-xs font-extrabold leading-tight text-white sm:text-sm">
                  {BANGLA_MONTHS[viewMonth]} {viewYear}
                </p>
                <p className="text-[10px] font-semibold text-emerald-300 sm:text-[11px]">
                  {selectedDayInfo
                    ? `${selectedDayInfo.label} — ${selectedDayInfo.status}`
                    : `এই মাসে পড়েছেন: ${monthStudiedCount} দিন`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                disabled={isViewingCurrentMonth}
                className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-200 transition hover:bg-white/20 disabled:opacity-30 sm:px-2.5 sm:text-xs"
              >
                ▶
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[9px] font-bold text-slate-400 sm:text-[11px]">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-0.5">
                  {w}
                </div>
              ))}
            </div>

            <div className="mt-0.5 grid grid-cols-7 gap-1 text-center">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.dateStr) {
                  return <div key={`empty-${idx}`} className="h-6 sm:h-7" />;
                }
                const isStudied = studySet.has(cell.dateStr);
                const isToday = cell.dateStr === todayStr;
                const isSelected = cell.dateStr === selectedDateStr;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDateStr((prev) => (prev === cell.dateStr ? null : cell.dateStr ?? null))}
                    className={`flex h-6 cursor-pointer items-center justify-center rounded-md text-[10px] font-bold transition active:scale-95 sm:h-7 sm:rounded-lg sm:text-xs ${
                      isSelected ? "scale-105 ring-2 ring-cyan-300" : ""
                    } ${
                      isStudied
                        ? "bg-gradient-to-b from-amber-400/30 via-orange-500/20 to-emerald-500/25 text-amber-100 ring-1 ring-amber-300/55 shadow-[0_0_10px_rgba(251,146,60,0.2)] hover:brightness-115"
                        : isToday
                          ? "border border-cyan-300/70 bg-cyan-400/15 text-cyan-100 hover:bg-cyan-400/25"
                          : "bg-white/[0.04] text-slate-400 hover:bg-white/[0.1]"
                    }`}
                  >
                    {isStudied ? (
                      <Flame3DIcon className="h-4 w-4 drop-shadow-[0_0_6px_rgba(251,146,60,0.85)] sm:h-[18px] sm:w-[18px]" />
                    ) : (
                      cell.day
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Milestone Track + 4 Metallic 3D Badges */}
          <div className="mt-2.5 sm:mt-3">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300 sm:text-xs">
              <span>পরবর্তী লক্ষ্য: <strong className="text-amber-200">{nextMilestone.label}</strong></span>
              <span className="text-emerald-300">আর {Math.max(0, nextMilestone.days - currentStreak)} দিন</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.5)] transition-all duration-300"
                style={{ width: `${Math.max(milestonePercent, currentStreak > 0 ? 8 : 0)}%` }}
              />
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1.5 text-center sm:gap-2">
              {MILESTONES.map((m) => {
                const unlocked = bestStreak >= m.days;
                return (
                  <div
                    key={m.days}
                    className={`rounded-xl border px-1 py-1.5 text-[10px] font-extrabold transition sm:py-2 sm:text-xs ${
                      unlocked
                        ? "border-amber-300/45 bg-gradient-to-b from-amber-400/18 to-[#0b101d]/95 text-amber-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                        : "border-white/10 bg-white/[0.03] text-slate-500"
                    }`}
                  >
                    <MilestoneIcon tier={m.tier} unlocked={unlocked} />
                    <div className="mt-1 leading-none">{m.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
