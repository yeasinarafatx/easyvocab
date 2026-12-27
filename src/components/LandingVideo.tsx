"use client";

import React, { KeyboardEvent, useEffect, useState } from "react";
import { extractYouTubeVideoId } from "@/lib/landingContent";

type LandingVideoProps = {
  videoId?: string;
  videoUrl?: string | null;
  title?: string;
  className?: string;
  compact?: boolean;
};

export default function LandingVideo({
  videoId = "bNAsFteCeJE",
  videoUrl,
  title = "বিস্তারিত জানতে ভিডিওটি দেখুন",
  className = "",
  compact = false,
}: LandingVideoProps) {
  const resolvedId = extractYouTubeVideoId(videoUrl) || extractYouTubeVideoId(videoId) || "bNAsFteCeJE";
  const [playing, setPlaying] = useState(false);
  const [thumbnailSrc, setThumbnailSrc] = useState(
    `https://img.youtube.com/vi/${resolvedId}/maxresdefault.jpg`,
  );

  useEffect(() => {
    setPlaying(false);
    setThumbnailSrc(`https://img.youtube.com/vi/${resolvedId}/maxresdefault.jpg`);
  }, [resolvedId]);

  const start = () => setPlaying(true);

  const onKey: (e: KeyboardEvent<HTMLButtonElement>) => void = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      start();
    }
  };

  const fallbackThumb = () => {
    if (thumbnailSrc.includes("maxresdefault")) {
      setThumbnailSrc(`https://img.youtube.com/vi/${resolvedId}/sddefault.jpg`);
    } else if (thumbnailSrc.includes("sddefault")) {
      setThumbnailSrc(`https://img.youtube.com/vi/${resolvedId}/hqdefault.jpg`);
    }
  };

  return (
    <div
      className={`w-full border border-cyan-300/30 bg-gradient-to-b from-cyan-400/12 via-[#0d192a]/95 to-[#070b14]/98 shadow-2xl shadow-black/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl ${
        compact ? "rounded-2xl p-2" : "rounded-3xl p-2.5 sm:p-3"
      } ${className}`}
    >
      {title ? (
        <p
          className={`text-center font-bold text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.25)] ${
            compact ? "mb-1.5 text-xs sm:text-sm" : "mb-2 text-sm sm:mb-2.5 sm:text-base"
          }`}
        >
          {title}
        </p>
      ) : null}

      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#070b14]">
        {!playing ? (
          <>
            <img
              src={thumbnailSrc}
              alt={title}
              className="absolute inset-0 h-full w-full scale-[1.01] object-cover"
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth <= 120) {
                  fallbackThumb();
                }
              }}
              onError={fallbackThumb}
            />

            <button
              type="button"
              aria-label="Play video"
              onClick={start}
              onKeyDown={onKey}
              className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-red-500/95 text-white shadow-lg transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:h-14 sm:w-14 cursor-pointer"
            >
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                <path d="M5 3v18l15-9L5 3z" fill="currentColor" />
              </svg>
            </button>

            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
          </>
        ) : (
          <iframe
            className="absolute left-0 top-0 h-full w-full border-0"
            src={`https://www.youtube.com/embed/${resolvedId}?autoplay=1&rel=0&modestbranding=1`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        )}
      </div>
    </div>
  );
}
