"use client";

import type { IeltsQuestionGroup } from "@/lib/ieltsMock";

type Props = {
  group: IeltsQuestionGroup;
  answers: Record<number, string>;
  flagged: Set<number>;
  onChangeAnswer: (qNum: number, value: string) => void;
  onToggleFlag: (qNum: number) => void;
  disabled?: boolean;
};

const TFNG_OPTIONS = ["TRUE", "FALSE", "NOT GIVEN"];
const YNNG_OPTIONS = ["YES", "NO", "NOT GIVEN"];

export default function IeltsQuestionBlock({
  group,
  answers,
  flagged,
  onChangeAnswer,
  onToggleFlag,
  disabled = false,
}: Props) {
  return (
    <div className="rounded-2xl border border-white/12 bg-slate-900/75 p-3.5 shadow-lg shadow-black/20 sm:p-5">
      {/* Official IELTS Group Header */}
      <div className="border-b border-white/10 pb-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-lg border border-cyan-300/35 bg-cyan-400/15 px-2.5 py-0.5 text-xs font-extrabold text-cyan-100">
            {group.rangeLabel}
          </span>
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            {group.type === "tfng"
              ? "True / False / Not Given"
              : group.type === "ynng"
                ? "Yes / No / Not Given"
                : group.type === "mcq"
                  ? "Multiple Choice"
                  : group.type === "match"
                    ? "Matching"
                    : "Completion"}
          </span>
        </div>
        <p className="mt-2 text-xs font-semibold leading-relaxed text-amber-200/95 sm:text-sm">
          {group.instruction}
        </p>

        {/* Shared Option Box (e.g. List of Headings / Features for Matching) */}
        {group.sharedOptions && group.sharedOptions.length > 0 ? (
          <div className="mt-2.5 rounded-xl border border-cyan-300/20 bg-slate-950/65 p-3">
            <ul className="space-y-1 text-xs font-semibold text-slate-200 sm:text-[13px]">
              {group.sharedOptions.map((opt) => (
                <li key={opt} className="leading-snug">
                  {opt}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Questions List */}
      <div className="mt-3.5 space-y-3.5">
        {group.questions.map((q) => {
          const currentVal = answers[q.number] ?? "";
          const isFlagged = flagged.has(q.number);

          return (
            <div
              key={q.number}
              id={`ielts-q-${q.number}`}
              className={`scroll-mt-24 rounded-xl border p-3 transition-colors sm:p-3.5 ${
                isFlagged
                  ? "border-amber-300/45 bg-amber-400/[0.06]"
                  : currentVal.trim()
                    ? "border-emerald-300/30 bg-emerald-400/[0.04]"
                    : "border-white/10 bg-slate-950/45"
              }`}
            >
              {/* Question Number + Flag Row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-cyan-300/35 bg-cyan-400/15 text-xs font-extrabold text-cyan-100">
                    {q.number}
                  </span>
                  <p className="min-w-0 flex-1 text-xs font-semibold leading-relaxed text-slate-100 sm:text-sm">
                    {q.prompt}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleFlag(q.number)}
                  title={isFlagged ? "Remove review flag" : "Flag for review"}
                  aria-label={`Flag question ${q.number}`}
                  className={`shrink-0 cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                    isFlagged
                      ? "border-amber-300/60 bg-amber-400/20 text-amber-200"
                      : "border-white/10 bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-slate-200"
                  }`}
                >
                  🚩
                </button>
              </div>

              {/* Answer Control by Question Type */}
              <div className="mt-2.5 pl-0 sm:pl-8">
                {q.type === "tfng" || q.type === "ynng" ? (
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                    {(q.type === "tfng" ? TFNG_OPTIONS : YNNG_OPTIONS).map((choice) => {
                      const active = currentVal === choice;
                      return (
                        <button
                          key={choice}
                          type="button"
                          disabled={disabled}
                          onClick={() => onChangeAnswer(q.number, choice)}
                          className={`cursor-pointer rounded-lg border px-2 py-2 text-center text-[11px] font-extrabold transition sm:text-xs ${
                            active
                              ? "border-cyan-300 bg-cyan-400/25 text-white shadow-sm"
                              : "border-white/15 bg-white/[0.05] text-slate-300 hover:border-cyan-300/40 hover:bg-white/10"
                          }`}
                        >
                          {choice}
                        </button>
                      );
                    })}
                  </div>
                ) : q.type === "mcq" ? (
                  <div className="space-y-1.5">
                    {(q.options ?? []).map((opt) => {
                      const active = currentVal === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={disabled}
                          onClick={() => onChangeAnswer(q.number, opt)}
                          className={`flex w-full cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition sm:text-[13px] ${
                            active
                              ? "border-cyan-300 bg-cyan-400/20 text-white"
                              : "border-white/12 bg-white/[0.04] text-slate-200 hover:border-cyan-300/35 hover:bg-white/[0.08]"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                              active
                                ? "border-cyan-200 bg-cyan-300 text-[#0f0f1a]"
                                : "border-white/30"
                            }`}
                          >
                            {active ? "✓" : ""}
                          </span>
                          <span className="min-w-0 flex-1 leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : q.type === "match" ? (
                  <select
                    value={currentVal}
                    disabled={disabled}
                    onChange={(e) => onChangeAnswer(q.number, e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-xs font-bold text-white focus:border-cyan-300 focus:outline-none sm:text-sm"
                  >
                    <option value="">-- Select an option --</option>
                    {(q.options ?? group.sharedOptions ?? []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={currentVal}
                    disabled={disabled}
                    onChange={(e) => onChangeAnswer(q.number, e.target.value)}
                    placeholder="Type your answer..."
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full rounded-xl border border-white/20 bg-slate-950/90 px-3 py-2 text-xs font-bold text-white placeholder:text-slate-500 focus:border-cyan-300 focus:outline-none sm:max-w-sm sm:text-sm"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
