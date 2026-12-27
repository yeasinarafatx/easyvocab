"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";

export default function IeltsHubPage() {
  const router = useRouter();
  const initial = getCachedPremiumSnapshotSync();
  const [hasSession, setHasSession] = useState(() => Boolean(initial?.hasSession));

  useEffect(() => {
    let active = true;
    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      if (!snap.hasSession) {
        router.replace("/login?redirect=%2Fielts");
        return;
      }
      setHasSession(true);
    });
    return () => {
      active = false;
    };
  }, [router]);

  if (!hasSession) {
    return <div className="min-h-screen bg-[#0f0f1a]" />;
  }

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-4xl flex-col justify-center px-3 py-6 sm:px-6 sm:py-10">
        <section className="rounded-3xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/90 via-slate-900/80 to-[#122531]/85 p-5 shadow-2xl shadow-black/45 backdrop-blur-xl sm:p-8">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-5">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-cyan-200">
                IELTS Master
              </p>
              <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">
                Complete IELTS Preparation
              </h1>
              <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
                আসল কম্পিউটার-ডেলিভারড মক টেস্ট ও রিসার্চ-ভিত্তিক Band 8.0 ভোকাবুলারি।
              </p>
            </div>
            <Link
              href="/dashboard"
              className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
            >
              ← ড্যাশবোর্ড
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
            {/* 1. 30 Computer-Delivered IELTS Mock Tests */}
            <Link
              href="/ielts-mock"
              className="group flex flex-col justify-between rounded-2xl border border-cyan-300/40 bg-gradient-to-b from-cyan-400/22 via-[#0d192b]/94 to-[#070b14]/98 p-5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:border-cyan-200/80 hover:from-cyan-400/30 sm:p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-cyan-300/45 bg-[#0b1526] shadow-lg transition-transform duration-300 group-hover:scale-105">
                    <img
                      src="/icons/tracks/cdi-mock-track.jpg"
                      alt="CDI Mock Tests"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <span className="rounded-full border border-cyan-300/45 bg-cyan-400/18 px-2.5 py-0.5 text-[10.5px] font-extrabold text-cyan-100">
                    30 FULL TESTS
                  </span>
                </div>
                <h2 className="mt-4 text-xl font-black text-white sm:text-2xl">
                  CDI Mock Tests
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  IDP / Cambridge স্ট্যান্ডার্ড রিডিং ও লিসেনিং — টাইমার, হাইলাইটার, নোটস ও ব্যান্ড স্কোরসহ।
                </p>
              </div>
              <div className="mt-6 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 py-2.5 text-center text-xs font-black text-[#0f0f1a] shadow-md transition group-hover:brightness-110 sm:text-sm">
                মক টেস্ট শুরু করুন →
              </div>
            </Link>

            {/* 2. IELTS 1000 Verified Band 8.0 Vocab */}
            <Link
              href="/ielts-vocab"
              className="group flex flex-col justify-between rounded-2xl border border-emerald-300/40 bg-gradient-to-b from-emerald-400/22 via-[#0c1f24]/94 to-[#070b14]/98 p-5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:border-emerald-200/80 hover:from-emerald-400/30 sm:p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-emerald-300/45 bg-[#0a1d20] shadow-lg transition-transform duration-300 group-hover:scale-105">
                    <img
                      src="/icons/tracks/band8-vocab-track.jpg"
                      alt="Band 8.0 Vocabulary"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <span className="rounded-full border border-emerald-300/45 bg-emerald-400/18 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-100">
                    1,000 WORDS
                  </span>
                </div>
                <h2 className="mt-4 text-xl font-black text-white sm:text-2xl">
                  Band 8.0 Vocabulary
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  Reading, Writing, Listening ও Speaking — ২৫টি সিকোয়েন্সিয়াল প্যাক, অডিও ও চ্যালেঞ্জ।
                </p>
              </div>
              <div className="mt-6 rounded-xl bg-gradient-to-r from-emerald-300 to-cyan-300 py-2.5 text-center text-xs font-black text-[#0f0f1a] shadow-md transition group-hover:brightness-110 sm:text-sm">
                ভোকাবুলারি শুরু করুন →
              </div>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
