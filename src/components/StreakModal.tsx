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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-3 py-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl border border-amber-300/35 bg-gradient-to-b from-[#171d2e] via-[#121826] to-[#0f1420] p-5 text-slate-100 shadow-2xl shadow-black/60 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
            Daily Streak
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close streak modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm font-bold text-slate-200 transition hover:bg-white/20 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Hero Streak Flame */}
        <div className="mt-3 flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/40 bg-gradient-to-br from-amber-400/25 to-orange-500/20 text-4xl shadow-lg shadow-amber-500/15">
            🔥
          </div>
          <h2 className="mt-2.5 text-3xl font-extrabold text-amber-200">
            {currentStreak} দিন স্ট্রিক
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            {studiedToday
              ? "✅ আজকের পড়া সম্পন্ন হয়েছে — দারুণ ধারাবাহিকতা!"
              : "আজকে অন্তত ১টি শব্দ প্র্যাকটিস করে স্ট্রিক চালু রাখুন!"}
          </p>
        </div>

        {/* 3 Compact Stats */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-2 py-2.5">
            <p className="text-[11px] text-slate-400">বর্তমান</p>
            <p className="mt-0.5 text-lg font-extrabold text-amber-200">{currentStreak} দিন</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-2 py-2.5">
            <p className="text-[11px] text-slate-400">সর্বোচ্চ</p>
            <p className="mt-0.5 text-lg font-extrabold text-emerald-200">{bestStreak} দিন</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-2 py-2.5">
            <p className="text-[11px] text-slate-400">মোট পড়া</p>
            <p className="mt-0.5 text-lg font-extrabold text-cyan-200">{studyDays.length} দিন</p>
          </div>
        </div>

        {/* Monthly Calendar */}
        <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-white/20 cursor-pointer"
            >
              ◀
            </button>
            <div className="text-center">
              <p className="text-sm font-bold text-white">
                {BANGLA_MONTHS[viewMonth]} {viewYear}
              </p>
              <p className="text-[11px] text-emerald-300">
                এই মাসে পড়েছেন: {monthStudiedCount} দিন
              </p>
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={isViewingCurrentMonth}
              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
            >
              ▶
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1 text-center">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.dateStr) {
                return <div key={`empty-${idx}`} className="h-8" />;
              }
              const isStudied = studySet.has(cell.dateStr);
              const isToday = cell.dateStr === todayStr;

              return (
                <div
                  key={cell.dateStr}
                  className={`flex h-8 items-center justify-center rounded-lg text-xs font-bold transition ${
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

        {/* Milestones */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-300">
            <span>পরবর্তী মাইলস্টোন: {nextMilestone.icon} {nextMilestone.label}</span>
            <span>আর {Math.max(0, nextMilestone.days - currentStreak)} দিন বাকি</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${Math.max(milestonePercent, currentStreak > 0 ? 8 : 0)}%` }}
            />
          </div>

          <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
            {MILESTONES.map((m) => {
              const unlocked = bestStreak >= m.days;
              return (
                <div
                  key={m.days}
                  className={`rounded-xl border px-1.5 py-2 text-[11px] font-bold ${
                    unlocked
                      ? "border-amber-300/50 bg-amber-400/15 text-amber-100"
                      : "border-white/10 bg-white/[0.03] text-slate-500"
                  }`}
                >
                  <div className="text-base">{m.icon}</div>
                  <div className="mt-0.5">{m.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
