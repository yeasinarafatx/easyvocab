type Avatar = {
  letter: string;
  className: string;
};

const avatars: Avatar[] = [
  { letter: "R", className: "bg-emerald-500" },
  { letter: "S", className: "bg-indigo-500" },
  { letter: "A", className: "bg-orange-500" },
  { letter: "+", className: "bg-sky-500" },
];

export default function TrustStrip() {
  return (
    <div className="mt-4 rounded-xl border border-cyan-200/20 bg-white/[0.04] p-3 transition-colors duration-300 hover:border-cyan-200/35 sm:rounded-2xl sm:p-4">
      {/* Row 1: social proof + rating */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex shrink-0 -space-x-2">
            {avatars.map((avatar) => (
              <span
                key={avatar.letter}
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white ring-2 ring-slate-900 sm:h-8 sm:w-8 sm:text-xs ${avatar.className}`}
              >
                {avatar.letter}
              </span>
            ))}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold leading-tight text-white sm:text-sm">২৫০+ শিক্ষার্থী</p>
            <p className="truncate text-[11px] font-semibold leading-tight text-slate-300 sm:text-xs">প্রতিদিন প্র্যাকটিস করছে</p>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div className="flex justify-end gap-0.5">
            {[0, 1, 2, 3, 4].map((star) => (
              <img
                key={star}
                src="/icons/premium/star-front-premium.svg"
                alt=""
                aria-hidden="true"
                width={18}
                height={18}
                className="h-4 w-4 object-contain sm:h-[18px] sm:w-[18px]"
              />
            ))}
          </div>
          <p className="mt-0.5 text-[11px] font-bold text-amber-200 sm:mt-1 sm:text-xs">৪.৮/৫ রেটিং</p>
        </div>
      </div>

      {/* Divider */}
      <div className="my-2.5 h-px w-full bg-white/10 sm:my-3" />

      {/* Row 2: assurance pills */}
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/35 bg-cyan-300/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-100 sm:gap-1.5 sm:px-3 sm:text-xs">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5">
            <path d="M12.516 2.17a.75.75 0 0 0-1.032 0 11.209 11.209 0 0 1-7.877 3.08.75.75 0 0 0-.722.515A12.74 12.74 0 0 0 2.25 9.75c0 5.942 4.064 10.933 9.563 12.348a.749.749 0 0 0 .374 0c5.499-1.415 9.563-6.406 9.563-12.348 0-1.39-.223-2.73-.635-3.985a.75.75 0 0 0-.722-.516 11.209 11.209 0 0 1-7.877-3.08ZM15.61 10.186a.75.75 0 0 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z" />
          </svg>
          bKash · Nagad
        </span>

        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-amber-300/10 px-2.5 py-1 text-[11px] font-semibold text-amber-100 sm:gap-1.5 sm:px-3 sm:text-xs">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5">
            <path d="M8.603 3.799A4.49 4.49 0 0 1 12 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 0 1 3.498 1.307 4.491 4.491 0 0 1 1.307 3.497A4.49 4.49 0 0 1 21.75 12a4.49 4.49 0 0 1-1.549 3.397 4.491 4.491 0 0 1-1.307 3.497 4.491 4.491 0 0 1-3.497 1.307A4.49 4.49 0 0 1 12 21.75a4.49 4.49 0 0 1-3.397-1.549 4.49 4.49 0 0 1-3.498-1.306 4.491 4.491 0 0 1-1.307-3.498A4.49 4.49 0 0 1 2.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 0 1 1.307-3.497 4.49 4.49 0 0 1 3.497-1.307Zm7.007 6.387a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z" />
          </svg>
          Lifetime Access
        </span>

        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-emerald-400/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 sm:gap-1.5 sm:px-3 sm:text-xs">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5">
            <path d="M14.615 1.595a.75.75 0 0 1 .359.852L12.982 9.75h7.268a.75.75 0 0 1 .548 1.262l-10.5 11.25a.75.75 0 0 1-1.272-.71l1.992-7.302H3.75a.75.75 0 0 1-.548-1.262l10.5-11.25a.75.75 0 0 1 .913-.143Z" />
          </svg>
          Instant Access
        </span>
      </div>
    </div>
  );
}
