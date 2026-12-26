"use client";

import type { IeltsQuestionGroup } from "@/lib/ieltsMock";
import IeltsMapDiagram from "@/components/IeltsMapDiagram";
import {
  getCdiTextSizeClass,
  getCdiTheme,
  type CdiContrast,
  type CdiTextSize,
} from "@/components/IeltsCdiModals";

type Props = {
  group: IeltsQuestionGroup;
  answers: Record<number, string>;
  flagged: Set<number>;
  activeQuestion: number | null;
  onFocusQuestion: (qNum: number) => void;
  onChangeAnswer: (qNum: number, value: string) => void;
  onToggleFlag: (qNum: number) => void;
  contrast?: CdiContrast;
  textSize?: CdiTextSize;
  disabled?: boolean;
};

const TFNG_OPTIONS = ["TRUE", "FALSE", "NOT GIVEN"];
const YNNG_OPTIONS = ["YES", "NO", "NOT GIVEN"];

export default function IeltsQuestionBlock({
  group,
  answers,
  flagged,
  activeQuestion,
  onFocusQuestion,
  onChangeAnswer,
  onToggleFlag,
  contrast = "light",
  textSize = "standard",
  disabled = false,
}: Props) {
  const theme = getCdiTheme(contrast);
  const sizeClass = getCdiTextSizeClass(textSize);

  return (
    <div className={`border-b pb-6 last:border-b-0 ${theme.border}`}>
      {/* Official Cambridge / IDP Question Group Heading */}
      <div className="mb-3.5">
        <h3 className={`text-sm font-bold sm:text-base ${theme.text}`}>
          {group.rangeLabel}
        </h3>
        <p className={`mt-1 text-xs leading-relaxed sm:text-[13.5px] ${theme.mutedText}`}>
          {group.instruction}
        </p>

        {/* Official Cambridge Visual Map / Floor Plan / Diagram */}
        {group.mapDiagram ? (
          <IeltsMapDiagram diagram={group.mapDiagram} contrast={contrast} />
        ) : null}

        {/* Official Boxed Options Frame (e.g. List of Headings / Matching Features) */}
        {group.sharedOptions && group.sharedOptions.length > 0 ? (
          <div className={`mt-3 rounded border p-3 ${theme.subtleBg} ${theme.border}`}>
            <ul className={`space-y-1 text-xs font-medium sm:text-[13.5px] ${theme.text}`}>
              {group.sharedOptions.map((opt) => (
                <li key={opt} className="leading-snug">
                  {opt}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Official CDI Questions */}
      <div className="space-y-4">
        {group.questions.map((q) => {
          const currentVal = answers[q.number] ?? "";
          const isFlagged = flagged.has(q.number);
          const isFocused = activeQuestion === q.number;

          // Inline gap-fill rendering when prompt contains `___`
          const hasInlineBlank = q.type === "fill" && q.prompt.includes("___");
          const [beforeBlank, afterBlank] = hasInlineBlank
            ? q.prompt.split(/_{3,}/, 2)
            : [q.prompt, ""];

          return (
            <div
              key={q.number}
              id={`ielts-q-${q.number}`}
              onClick={() => onFocusQuestion(q.number)}
              className={`scroll-mt-28 rounded-md border p-3 transition-colors sm:p-3.5 ${
                isFocused
                  ? contrast === "light"
                    ? "border-[#1d4ed8] bg-[#eff6ff]/60"
                    : "border-blue-400 bg-white/[0.06]"
                  : `${theme.border} ${theme.surfaceBg}`
              }`}
            >
              {/* Question Header + Review Flag */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span
                    className={`mt-0.5 inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded border px-1 text-xs font-bold ${
                      isFocused
                        ? theme.accentBg + " border-transparent"
                        : `${theme.subtleBg} ${theme.border} ${theme.text}`
                    }`}
                  >
                    {q.number}
                  </span>

                  {hasInlineBlank ? (
                    <div className={`min-w-0 flex-1 ${sizeClass} ${theme.text}`}>
                      <span>{beforeBlank}</span>
                      <input
                        type="text"
                        value={currentVal}
                        disabled={disabled}
                        onFocus={() => onFocusQuestion(q.number)}
                        onChange={(e) => onChangeAnswer(q.number, e.target.value)}
                        aria-label={`Answer for question ${q.number}`}
                        autoComplete="off"
                        spellCheck={false}
                        className={`mx-1.5 inline-block w-36 rounded border px-2 py-0.5 text-sm font-bold focus:outline-none sm:w-44 ${theme.inputBg} ${theme.inputBorder}`}
                      />
                      <span>{afterBlank}</span>
                    </div>
                  ) : (
                    <p className={`min-w-0 flex-1 font-medium ${sizeClass} ${theme.text}`}>
                      {q.prompt}
                    </p>
                  )}
                </div>

                {/* Official Review Flag Button */}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFlag(q.number);
                  }}
                  title={isFlagged ? "Remove review flag" : "Mark for review"}
                  aria-label={`Review flag for question ${q.number}`}
                  className={`shrink-0 cursor-pointer rounded border px-2 py-0.5 text-[11px] font-bold transition ${
                    isFlagged
                      ? "border-amber-500 bg-amber-300 text-black"
                      : `${theme.border} ${theme.subtleBg} ${theme.mutedText} hover:opacity-80`
                  }`}
                >
                  {isFlagged ? "⚑ Review" : "⚐"}
                </button>
              </div>

              {/* Official Radio / Select / Input Controls */}
              {!hasInlineBlank ? (
                <div className="mt-2.5 pl-0 sm:pl-8">
                  {q.type === "tfng" || q.type === "ynng" ? (
                    <div className="space-y-1.5">
                      {(q.type === "tfng" ? TFNG_OPTIONS : YNNG_OPTIONS).map((choice) => {
                        const checked = currentVal === choice;
                        return (
                          <label
                            key={choice}
                            className={`flex cursor-pointer items-center gap-2.5 rounded border px-3 py-1.5 text-xs font-semibold transition sm:text-[13.5px] ${
                              checked
                                ? contrast === "light"
                                  ? "border-[#1d4ed8] bg-[#dbeafe] text-[#1e3a8a]"
                                  : "border-blue-400 bg-blue-500/25"
                                : `${theme.border} ${theme.surfaceBg} hover:opacity-90`
                            }`}
                          >
                            <input
                              type="radio"
                              name={`ielts-q-${q.number}`}
                              value={choice}
                              checked={checked}
                              disabled={disabled}
                              onChange={() => onChangeAnswer(q.number, choice)}
                              className="h-4 w-4 accent-[#1d4ed8]"
                            />
                            <span>{choice}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : q.type === "mcq" ? (
                    <div className="space-y-1.5">
                      {(q.options ?? []).map((opt) => {
                        const checked = currentVal === opt;
                        return (
                          <label
                            key={opt}
                            className={`flex cursor-pointer items-start gap-2.5 rounded border px-3 py-2 text-xs font-medium leading-snug transition sm:text-[13.5px] ${
                              checked
                                ? contrast === "light"
                                  ? "border-[#1d4ed8] bg-[#dbeafe] text-[#1e3a8a] font-semibold"
                                  : "border-blue-400 bg-blue-500/25 font-semibold"
                                : `${theme.border} ${theme.surfaceBg} hover:opacity-90`
                            }`}
                          >
                            <input
                              type="radio"
                              name={`ielts-q-${q.number}`}
                              value={opt}
                              checked={checked}
                              disabled={disabled}
                              onChange={() => onChangeAnswer(q.number, opt)}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[#1d4ed8]"
                            />
                            <span className="min-w-0 flex-1">{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : q.type === "match" ? (
                    <select
                      value={currentVal}
                      disabled={disabled}
                      onFocus={() => onFocusQuestion(q.number)}
                      onChange={(e) => onChangeAnswer(q.number, e.target.value)}
                      className={`w-full rounded border px-2.5 py-2 text-xs font-semibold focus:outline-none sm:max-w-md sm:text-sm ${theme.inputBg} ${theme.inputBorder}`}
                    >
                      <option value="">-- Choose an answer --</option>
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
                      onFocus={() => onFocusQuestion(q.number)}
                      onChange={(e) => onChangeAnswer(q.number, e.target.value)}
                      placeholder="Type answer here"
                      autoComplete="off"
                      spellCheck={false}
                      className={`w-full rounded border px-2.5 py-1.5 text-sm font-bold focus:outline-none sm:max-w-xs ${theme.inputBg} ${theme.inputBorder}`}
                    />
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
