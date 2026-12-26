"use client";

import Link from "next/link";
import { useState } from "react";
import {
  formatBand,
  isIeltsAnswerCorrect,
  type IeltsModule,
  type IeltsQuestion,
} from "@/lib/ieltsMock";

type PartSummary = {
  label: string;
  correct: number;
  total: number;
};

type Props = {
  testTitle: string;
  module: IeltsModule;
  questions: IeltsQuestion[];
  answers: Record<number, string>;
  bandScore: number;
  correctCount: number;
  timeSpentSeconds: number;
  partSummaries: PartSummary[];
  onRetry: () => void;
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

export default function IeltsResultPanel({
  testTitle,
  module,
  questions,
  answers,
  bandScore,
  correctCount,
  timeSpentSeconds,
  partSummaries,
  onRetry,
}: Props) {
  const [filter, setFilter] = useState<"all" | "wrong" | "correct">("all");

  const total = questions.length;
  const wrongCount = total - correctCount;
  const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  const filteredQuestions = questions.filter((q) => {
    const ok = isIeltsAnswerCorrect(q, answers[q.number]);
    if (filter === "wrong") return !ok;
    if (filter === "correct") return ok;
    return true;
  });

  const bandColor =
    bandScore >= 7.5
      ? "text-emerald-300 border-emerald-300/50 bg-emerald-400/15"
      : bandScore >= 6.0
        ? "text-cyan-200 border-cyan-300/50 bg-cyan-400/15"
        : "text-amber-200 border-amber-300/50 bg-amber-400/15";

  return (
    <div className="mx-auto w-full max-w-5xl px-2.5 py-4 sm:px-6 sm:py-8">
      <section className="rounded-2xl border border-cyan-200/25 bg-gradient-to-br from-slate-900/90 via-slate-900/80 to-[#122531]/85 p-4 shadow-2xl shadow-black/45 backdrop-blur-xl sm:rounded-3xl sm:p-7">
        {/* Top Hero Result */}
        <div className="flex flex-col items-center justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center">
          <div className="text-center sm:text-left">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-cyan-200">
              {module === "reading" ? "📖 Academic Reading Result" : "🎧 Listening Result"}
            </p>
            <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">{testTitle}</h1>
            <p className="mt-1 text-xs font-semibold text-slate-300 sm:text-sm">
              সময় লেগেছে: <strong className="text-cyan-200">{formatDuration(timeSpentSeconds)}</strong> ·
              সঠিক উত্তর: <strong className="text-emerald-300">{correctCount}/{total}</strong> ({accuracy}%)
            </p>
          </div>

          <div
            className={`flex h-24 w-28 shrink-0 flex-col items-center justify-center rounded-2xl border shadow-lg ${bandColor}`}
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
              IELTS BAND
            </span>
            <span className="mt-0.5 text-4xl font-black leading-none">{formatBand(bandScore)}</span>
          </div>
        </div>

        {/* Part-by-Part Breakdown */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {partSummaries.map((p) => {
            const pct = p.total > 0 ? Math.round((p.correct / p.total) * 100) : 0;
            return (
              <div
                key={p.label}
                className="rounded-xl border border-white/12 bg-slate-950/55 p-3"
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-300">{p.label}</span>
                  <span className="text-emerald-300">
                    {p.correct}/{p.total}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-2.5 text-xs font-extrabold text-[#0f0f1a] shadow-md transition hover:brightness-110 sm:text-sm"
          >
            🔄 আবার টেস্ট দিন
          </button>
          <Link
            href="/ielts-mock"
            className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
          >
            ← সব মক টেস্ট
          </Link>
        </div>

        {/* Detailed Answer Review */}
        <div className="mt-6 border-t border-white/10 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-white sm:text-lg">
              উত্তরপত্র ও ব্যাখ্যা (Answer Review)
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  filter === "all"
                    ? "border-cyan-300/60 bg-cyan-400/20 text-cyan-100"
                    : "border-white/15 bg-white/5 text-slate-300"
                }`}
              >
                সব ({total})
              </button>
              <button
                type="button"
                onClick={() => setFilter("wrong")}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  filter === "wrong"
                    ? "border-rose-400/60 bg-rose-500/20 text-rose-100"
                    : "border-white/15 bg-white/5 text-slate-300"
                }`}
              >
                ভুল ({wrongCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter("correct")}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  filter === "correct"
                    ? "border-emerald-300/60 bg-emerald-400/20 text-emerald-100"
                    : "border-white/15 bg-white/5 text-slate-300"
                }`}
              >
                সঠিক ({correctCount})
              </button>
            </div>
          </div>

          <div className="mt-3.5 space-y-2.5">
            {filteredQuestions.map((q) => {
              const userAns = answers[q.number]?.trim() || "";
              const ok = isIeltsAnswerCorrect(q, userAns);
              return (
                <div
                  key={q.number}
                  className={`rounded-xl border p-3 sm:p-3.5 ${
                    ok
                      ? "border-emerald-300/30 bg-emerald-400/[0.06]"
                      : "border-rose-400/35 bg-rose-500/[0.07]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">
                      Q{q.number}. {ok ? "✅ সঠিক" : "❌ ভুল / ফাঁকা"}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="rounded-md border border-white/15 bg-slate-950/60 px-2 py-0.5 text-slate-300">
                        আপনার উত্তর:{" "}
                        <strong className={ok ? "text-emerald-300" : "text-rose-300"}>
                          {userAns || "—"}
                        </strong>
                      </span>
                      {!ok ? (
                        <span className="rounded-md border border-emerald-300/35 bg-emerald-400/15 px-2 py-0.5 text-emerald-200">
                          সঠিক উত্তর: <strong>{q.answer}</strong>
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs font-medium leading-relaxed text-slate-300">
                    {q.prompt}
                  </p>
                  {q.explanation ? (
                    <p className="mt-1.5 text-[11.5px] font-semibold leading-relaxed text-cyan-200/95">
                      💡 {q.explanation}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
