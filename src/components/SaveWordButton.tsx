"use client";

import { useEffect, useState } from "react";
import {
  isWordSavedSync,
  subscribeSavedWords,
  toggleSavedWord,
  type SaveWordInput,
} from "@/lib/savedWords";
import { playSound } from "@/lib/sounds";

interface SaveWordButtonProps {
  wordData: SaveWordInput;
  compact?: boolean;
  mini?: boolean;
  className?: string;
}

export default function SaveWordButton({
  wordData,
  compact = false,
  mini = false,
  className = "",
}: SaveWordButtonProps) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const sync = () => {
      setSaved(isWordSavedSync(wordData.stage, wordData.file, wordData.wordIndex));
    };
    sync();
    return subscribeSavedWords(sync);
  }, [wordData.stage, wordData.file, wordData.wordIndex]);

  if (wordData.stage === "demo") {
    return null;
  }

  const handleToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const nextSaved = toggleSavedWord(wordData);
    setSaved(nextSaved);
    playSound(nextSaved ? "next" : "prev");
  };

  const BookmarkIcon = ({ size = "h-3.5 w-3.5" }: { size?: string }) => (
    <svg
      viewBox="0 0 24 24"
      fill={saved ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={2.2}
      className={size}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z"
      />
    </svg>
  );

  if (mini) {
    return (
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleToggle}
        aria-label={saved ? "পছন্দের লিস্ট থেকে সরান" : "পছন্দের লিস্টে সেভ করুন"}
        title={saved ? "সেভ করা আছে" : "পছন্দের শব্দে সেভ করুন"}
        className={`inline-flex h-7 min-w-[68px] items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition-colors duration-150 cursor-pointer sm:h-9 sm:min-w-[82px] sm:px-3 sm:text-xs ${
          saved
            ? "border-amber-300/60 bg-amber-400/20 text-amber-200"
            : "border-white/20 bg-white/10 text-slate-200 hover:border-amber-300/45 hover:bg-amber-400/12"
        } ${className}`}
      >
        <BookmarkIcon size="h-3.5 w-3.5" />
        <span>{saved ? "সেভড" : "সেভ"}</span>
      </button>
    );
  }

  if (compact) {
    return (
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleToggle}
        aria-label={saved ? "পছন্দের লিস্ট থেকে সরান" : "পছন্দের লিস্টে সেভ করুন"}
        title={saved ? "সেভ করা আছে (সরাতে ট্যাপ করুন)" : "পছন্দের শব্দে সেভ করুন"}
        className={`inline-flex h-9 min-w-[78px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-colors duration-150 cursor-pointer sm:h-10 sm:min-w-[92px] sm:px-3 sm:text-sm ${
          saved
            ? "border-amber-300/60 bg-amber-400/20 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.2)]"
            : "border-white/20 bg-white/10 text-slate-200 hover:border-amber-300/45 hover:bg-amber-400/12 hover:text-amber-100"
        } ${className}`}
      >
        <BookmarkIcon size="h-4 w-4" />
        <span>{saved ? "সেভড" : "সেভ"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={saved ? "পছন্দের লিস্ট থেকে সরান" : "পছন্দের লিস্টে সেভ করুন"}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all duration-200 active:scale-95 cursor-pointer touch-feedback sm:text-sm ${
        saved
          ? "border-amber-300/60 bg-amber-400/20 text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.2)]"
          : "border-white/20 bg-white/10 text-slate-200 hover:border-amber-300/45 hover:bg-amber-400/12 hover:text-amber-100"
      } ${className}`}
    >
      <BookmarkIcon size="h-4 w-4" />
      <span>{saved ? "সেভ করা আছে" : "পছন্দে সেভ করুন"}</span>
    </button>
  );
}
