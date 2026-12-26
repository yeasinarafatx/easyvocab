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

const MILESTONES = [
  { days: 3, label: "৩ দিন", icon: "🥉" },
  { days: 7, label: "৭ দিন", icon: "🥈" },
  { days: 14, label: "১৪ দিন", icon: "🥇" },
  { days: 30, label: "৩০ দিন", icon: "👑" },
];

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

  const studySet = useMemo(() => new Set(studyDays), [studyDays]);
  const bestStreak = useMemo(
    () => Math.max(currentStreak, computeBestStreak(studyDays)),
    [currentStreak, studyDays]
  );

  const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());
  const studiedToday = studySet.has(todayStr);

  const nextMilestone =
    MILESTONES.find((m) => currentStreak < m.days) ?? { days: 100, label: "১০০ দিন", icon: "🏆" };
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

  if (!open) return null;

  const handlePrevMonth = () => {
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
        className="flex max-h-[92dvh] w-full max-w-[390px] flex-col overflow-hidden rounded-2xl border border-amber-300/35 bg-gradient-to-b from-[#171d2e] via-[#121826] to-[#0f1420] text-slate-100 shadow-2xl shadow-black/60 sm:max-w-md sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Top Bar (Always Reachable on All Phones) */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-3.5 py-2 sm:px-5 sm:py-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300 sm:text-xs">
            Daily Streak
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close streak modal"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-bold text-slate-200 transition hover:bg-white/20 cursor-pointer sm:h-8 sm:w-8 sm:text-sm"
          >
            ✕
          </button>
        </div>

        {/* Compact Single-Screen Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-2.5 sm:px-5 sm:py-4">
          {/* Compact Hero Streak Row */}
          <div className="flex items-center gap-3 rounded-xl border border-amber-300/20 bg-amber-400/[0.06] px-3 py-2 sm:flex-col sm:border-0 sm:bg-transparent sm:p-0 sm:text-center">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-gradient-to-br from-amber-400/25 to-orange-500/20 text-2xl shadow-md shadow-amber-500/15 sm:h-14 sm:w-14 sm:rounded-2xl sm:text-3xl">
              🔥
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-extrabold leading-tight text-amber-200 sm:mt-1.5 sm:text-2xl">
                {currentStreak} দিন স্ট্রিক
              </h2>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-300 sm:text-xs">
                {studiedToday
                  ? "✅ আজকের পড়া সম্পন্ন হয়েছে!"
                  : "আজকে অন্তত ১টি শব্দ প্র্যাকটিস করুন!"}
              </p>
            </div>
          </div>

          {/* 3 Compact Stats */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center sm:mt-3.5 sm:gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-1.5 py-1.5 sm:px-2 sm:py-2">
              <p className="text-[10px] text-slate-400 sm:text-[11px]">বর্তমান</p>
              <p className="text-sm font-extrabold text-amber-200 sm:mt-0.5 sm:text-base">{currentStreak} দিন</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-1.5 py-1.5 sm:px-2 sm:py-2">
              <p className="text-[10px] text-slate-400 sm:text-[11px]">সর্বোচ্চ</p>
              <p className="text-sm font-extrabold text-emerald-200 sm:mt-0.5 sm:text-base">{bestStreak} দিন</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-1.5 py-1.5 sm:px-2 sm:py-2">
              <p className="text-[10px] text-slate-400 sm:text-[11px]">মোট পড়া</p>
              <p className="text-sm font-extrabold text-cyan-200 sm:mt-0.5 sm:text-base">{studyDays.length} দিন</p>
            </div>
          </div>

          {/* Compact Monthly Calendar */}
          <div className="mt-2.5 rounded-xl border border-white/10 bg-slate-950/60 p-2.5 sm:mt-3.5 sm:rounded-2xl sm:p-3">
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-200 hover:bg-white/20 cursor-pointer sm:px-2.5 sm:py-1 sm:text-xs"
              >
                ◀
              </button>
              <div className="text-center">
                <p className="text-xs font-bold text-white sm:text-sm">
                  {BANGLA_MONTHS[viewMonth]} {viewYear}
                </p>
                <p className="text-[10px] text-emerald-300 sm:text-[11px]">
                  এই মাসে পড়েছেন: {monthStudiedCount} দিন
                </p>
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                disabled={isViewingCurrentMonth}
                className="rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-200 hover:bg-white/20 disabled:opacity-30 cursor-pointer sm:px-2.5 sm:py-1 sm:text-xs"
              >
                ▶
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[9.5px] font-bold text-slate-400 sm:text-[10px]">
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

                return (
                  <div
                    key={cell.dateStr}
                    className={`flex h-6 items-center justify-center rounded-md text-[10.5px] font-bold transition sm:h-7 sm:rounded-lg sm:text-xs ${
                      isStudied
                        ? "bg-gradient-to-br from-amber-400/35 to-emerald-400/30 text-amber-100 ring-1 ring-amber-300/60"
                        : isToday
                          ? "border border-cyan-300/70 bg-cyan-400/15 text-cyan-100"
                          : "bg-white/[0.03] text-slate-400"
                    }`}
                  >
                    {isStudied ? "🔥" : cell.day}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Compact Milestones */}
          <div className="mt-2.5 sm:mt-3.5">
            <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold text-slate-300 sm:text-[11px]">
              <span>পরবর্তী মাইলস্টোন: {nextMilestone.icon} {nextMilestone.label}</span>
              <span>আর {Math.max(0, nextMilestone.days - currentStreak)} দিন বাকি</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 sm:h-2">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${Math.max(milestonePercent, currentStreak > 0 ? 8 : 0)}%` }}
              />
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1.5 text-center sm:mt-2.5">
              {MILESTONES.map((m) => {
                const unlocked = bestStreak >= m.days;
                return (
                  <div
                    key={m.days}
                    className={`rounded-xl border px-1 py-1.5 text-[10px] font-bold sm:px-1.5 sm:py-2 sm:text-[11px] ${
                      unlocked
                        ? "border-amber-300/50 bg-amber-400/15 text-amber-100"
                        : "border-white/10 bg-white/[0.03] text-slate-500"
                    }`}
                  >
                    <div className="text-sm sm:text-base">{m.icon}</div>
                    <div className="mt-0.5">{m.label}</div>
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
