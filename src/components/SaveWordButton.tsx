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
  className?: string;
}

export default function SaveWordButton({
  wordData,
  compact = false,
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

  if (compact) {
    return (
      <div className={`flex flex-col items-center gap-1 ${className}`}>
        <button
          type="button"
          onClick={handleToggle}
          aria-label={saved ? "পছন্দের লিস্ট থেকে সরান" : "পছন্দের লিস্টে সেভ করুন"}
          title={saved ? "সেভ করা আছে (সরাতে ট্যাপ করুন)" : "পছন্দের শব্দে সেভ করুন"}
          className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border text-xl transition-all duration-200 active:scale-95 cursor-pointer sm:hover:scale-105 touch-feedback ${
            saved
              ? "border-amber-300/60 bg-amber-400/20 text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.22)]"
              : "border-white/25 bg-white/15 text-slate-200 hover:border-amber-300/45 hover:bg-amber-400/12 hover:text-amber-200"
          }`}
        >
          {saved ? "★" : "☆"}
        </button>
        <p className={`text-xs font-semibold ${saved ? "text-amber-300" : "text-slate-200"}`}>
          {saved ? "সেভড" : "সেভ"}
        </p>
      </div>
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
      <span className="text-base leading-none">{saved ? "★" : "☆"}</span>
      <span>{saved ? "সেভ করা আছে" : "পছন্দে সেভ করুন"}</span>
    </button>
  );
}
