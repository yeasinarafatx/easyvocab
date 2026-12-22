"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type TestimonialItem = {
  id: string;
  author_name: string;
  author_role: string;
  quote: string;
  rating: number;
  photo_key: string | null;
};

const STARTER_TESTIMONIALS: TestimonialItem[] = [
  {
    id: "starter-1",
    author_name: "রাফিউল ইসলাম",
    author_role: "CSE Department, DU · Session 2021-22",
    quote: "টাইপ করে বানান শেখা আর সাথে সাথে বাংলা-ইংরেজি উচ্চারণ শোনার কারণে IELTS-এর শব্দগুলো এখন সহজেই মনে থাকে।",
    rating: 5,
    photo_key: null,
  },
  {
    id: "starter-2",
    author_name: "তাসনিম তাবাসসুম",
    author_role: "IELTS Candidate · Band 7.5",
    quote: "ভয়েস স্পিকিং আর Smart Mistake Review ফিচারটা অসাধারণ। যেসব শব্দে ভুল হয় সেগুলো আলাদা করে প্র্যাকটিস করা যায়।",
    rating: 5,
    photo_key: null,
  },
  {
    id: "starter-3",
    author_name: "মাহমুদুল হাসান",
    author_role: "BCS & Bank Job Candidate",
    quote: "আগে বই মুখস্থ করে ভুলে যেতাম। Vocab Speak-এর ফ্ল্যাশকার্ড ও ডেইলি স্ট্রিক আমাকে প্রতিদিন প্র্যাকটিসে ধরে রাখে।",
    rating: 5,
    photo_key: null,
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "VS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function TestimonialsMarquee() {
  const [items, setItems] = useState<TestimonialItem[]>(STARTER_TESTIMONIALS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase
      .from("landing_testimonials")
      .select("id, author_name, author_role, quote, rating, photo_key")
      .eq("visible", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (!error && Array.isArray(data) && data.length > 0) {
          setItems(data as TestimonialItem[]);
        }
        setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Duplicate list seamlessly for continuous infinite marquee loop
  const trackItems = items.length >= 2 ? [...items, ...items] : [...items, ...items, ...items, ...items];
  const durationSeconds = Math.max(22, items.length * 7);

  return (
    <section
      aria-label="Learner reviews"
      className="mt-8 border-t border-cyan-200/15 pt-8 sm:mt-14 sm:pt-12"
      data-loaded={loaded ? "true" : "false"}
    >
      <div className="relative overflow-hidden rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-slate-900/85 via-[#172434]/90 to-[#102930]/88 py-6 shadow-2xl shadow-black/30 backdrop-blur-xl sm:rounded-[2rem] sm:py-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.12),transparent_48%)]" />

        <div className="relative px-4 text-center sm:px-6">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-cyan-200 sm:text-xs">
            Student Reviews
          </p>
          <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-white sm:text-3xl">
            শিক্ষার্থীরা Vocab Speak নিয়ে যা বলছেন
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-[13px] font-semibold text-slate-300 sm:text-sm">
            কার্ডে টাচ বা হোভার করলে স্ক্রল থেমে যাবে—আরামে পড়ে দেখুন।
          </p>
        </div>

        {/* Auto-scrolling infinite marquee track */}
        <div className="group relative mt-6 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#111c2c] to-transparent sm:w-16" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[#10242c] to-transparent sm:w-16" />

          <div
            className="testimonial-marquee-track flex w-max gap-3.5 px-3 sm:gap-5 sm:px-5"
            style={{ animationDuration: `${durationSeconds}s` }}
          >
            {trackItems.map((item, idx) => {
              const photoSrc = item.photo_key
                ? `/api/testimonials/photo?key=${encodeURIComponent(item.photo_key)}`
                : null;
              const starCount = Math.min(5, Math.max(1, item.rating || 5));

              return (
                <article
                  key={`${item.id}-${idx}`}
                  className="flex w-[275px] shrink-0 flex-col justify-between rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-slate-900/92 via-[#192838]/92 to-[#102b32]/90 p-4 text-left shadow-lg shadow-black/30 transition hover:border-cyan-200/50 sm:w-[330px] sm:p-5"
                >
                  <div>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: starCount }).map((_, sIdx) => (
                        <img
                          key={sIdx}
                          src="/icons/premium/star-front-premium.svg"
                          alt=""
                          aria-hidden="true"
                          width={16}
                          height={16}
                          className="h-4 w-4 object-contain"
                        />
                      ))}
                    </div>

                    <p className="mt-3 text-[13.5px] font-semibold leading-6 text-slate-100 sm:text-sm sm:leading-6">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-3 border-t border-white/10 pt-3.5">
                    {photoSrc ? (
                      <img
                        src={photoSrc}
                        alt={item.author_name}
                        loading="lazy"
                        className="h-11 w-11 shrink-0 rounded-full border-2 border-cyan-300/55 object-cover bg-slate-900"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-cyan-300/45 bg-gradient-to-br from-cyan-400/25 to-emerald-400/25 text-xs font-extrabold text-cyan-100">
                        {getInitials(item.author_name)}
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-white">
                        {item.author_name}
                      </p>
                      <p className="truncate text-[11px] font-bold text-cyan-200/90 sm:text-xs">
                        {item.author_role}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
