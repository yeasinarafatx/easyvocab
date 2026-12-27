"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  getIeltsVocabStorageKey,
  IELTS_SCIENTIFIC_EVIDENCE,
  IELTS_VOCAB_MODULES,
  IELTS_VOCAB_PACK_CATALOG,
  type IeltsVocabModule,
} from "@/lib/ieltsVocab";
import { trackMetaEvent } from "@/lib/metaPixel";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync } from "@/lib/premium";
import { syncProgressWithCloud } from "@/lib/progressSync";

export default function IeltsVocabLobbyPage() {
  const router = useRouter();
  const initialPremium = getCachedPremiumSnapshotSync();
  const [hasSession, setHasSession] = useState(() => Boolean(initialPremium?.hasSession));
  const [isPremium, setIsPremium] = useState(() => Boolean(initialPremium?.isPremium));
  const [premiumReady, setPremiumReady] = useState(() => Boolean(initialPremium?.hasSession));
  const [activeModule, setActiveModule] = useState<IeltsVocabModule>("reading");
  const [completedKeys, setCompletedKeys] = useState<Set<string>>(new Set());
  const [scienceOpen, setScienceOpen] = useState(false);

  const selectModule = (mod: IeltsVocabModule) => {
    setActiveModule(mod);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem("vocabspeak_ielts_vocab_tab", mod);
      } catch {
        // ignore
      }
      window.history.replaceState(null, "", `/ielts-vocab?tab=${mod}`);
    }
  };

  useEffect(() => {
    let active = true;

    if (typeof window !== "undefined") {
      const urlTab = new URLSearchParams(window.location.search).get("tab");
      if (urlTab === "reading" || urlTab === "writing" || urlTab === "listening" || urlTab === "speaking") {
        setActiveModule(urlTab);
      } else {
        try {
          const saved = window.sessionStorage.getItem("vocabspeak_ielts_vocab_tab");
          if (saved === "reading" || saved === "writing" || saved === "listening" || saved === "speaking") {
            setActiveModule(saved);
          }
        } catch {
          // ignore
        }
      }
    }

    void fetchPremiumSnapshot().then((snap) => {
      if (!active) return;
      if (!snap.hasSession) {
        router.replace("/login?redirect=%2Fielts-vocab");
        return;
      }
      setHasSession(true);
      setIsPremium(snap.isPremium);
      setPremiumReady(true);
    });

    const refreshCompleted = () => {
      if (typeof window === "undefined") return;
      const done = new Set<string>();
      for (const m of IELTS_VOCAB_MODULES) {
        for (let i = 1; i <= m.totalPacks; i += 1) {
          const key = getIeltsVocabStorageKey(m.id, i);
          if (window.localStorage.getItem(`completed_${key}`) === "true") {
            done.add(key);
          }
        }
      }
      setCompletedKeys(done);
    };

    refreshCompleted();
    void syncProgressWithCloud().then((updated) => {
      if (active && updated) refreshCompleted();
    });

    return () => {
      active = false;
    };
  }, [router]);

  const moduleMeta = useMemo(
    () => IELTS_VOCAB_MODULES.find((m) => m.id === activeModule) ?? IELTS_VOCAB_MODULES[0],
    [activeModule]
  );

  const packs = IELTS_VOCAB_PACK_CATALOG[activeModule];
  const totalWordsMastered = completedKeys.size * 10;

  if (!hasSession) {
    return <div className="min-h-screen bg-[#0f0f1a]" />;
  }

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-6xl px-2.5 py-3.5 sm:px-6 sm:py-8 lg:px-10">
        <section className="rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/85 via-slate-900/75 to-[#122531]/75 p-3.5 shadow-2xl shadow-black/40 backdrop-blur-xl sm:rounded-3xl sm:p-8">
          {/* Header — Clean Top-Right Action Alignment */}
          <div className="flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:items-start sm:justify-between sm:pb-6">
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-extrabold uppercase tracking-[0.2em] text-cyan-200 sm:text-xs">
                Dedicated IELTS Band 8.0 Vault
              </p>
              <h1 className="mt-1 text-xl font-black leading-tight text-white sm:text-2xl lg:text-3xl">
                IELTS 1000 Band 8.0 Vocabulary
              </h1>
              <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
                ৪টি মডিউল × ২৫ সিকোয়েন্সিয়াল কনটেক্সট প্যাক · Band 5.5 → Band 8.0 আপগ্রেড।
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setScienceOpen(true)}
                className="cursor-pointer rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-3 py-1.5 text-xs font-extrabold text-cyan-100 transition hover:bg-cyan-400/25 sm:px-3.5 sm:py-2"
              >
                রিসার্চ ও সোর্স
              </button>
              <Link
                href="/dashboard"
                className="rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:px-4 sm:py-2 sm:text-sm"
              >
                ← ড্যাশবোর্ড
              </Link>
            </div>
          </div>

          {/* Compact Progress Strip */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/12 bg-slate-950/55 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200 sm:text-sm">
              <span>শেখা হয়েছে:</span>
              <span className="font-black text-emerald-300">{totalWordsMastered} / 1000 শব্দ</span>
            </div>
            <Link
              href="/ielts-mock"
              className="rounded-lg bg-cyan-400 px-3 py-1.5 text-[11px] font-black text-[#090d16] transition hover:bg-cyan-300"
            >
              ৩০টি IELTS Mock Test →
            </Link>
          </div>

          {/* 4-Module Switcher (2x2 on Mobile, 4-col on Desktop) */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {IELTS_VOCAB_MODULES.map((m) => {
              const isSelected = m.id === activeModule;
              let doneInMod = 0;
              for (let i = 1; i <= m.totalPacks; i += 1) {
                if (completedKeys.has(getIeltsVocabStorageKey(m.id, i))) doneInMod += 1;
              }
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectModule(m.id)}
                  className={`flex cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-left transition sm:rounded-2xl sm:p-3.5 ${
                    isSelected
                      ? `${m.accentBorder} bg-gradient-to-b from-cyan-400/24 via-[#0d192a]/94 to-[#070b14]/98 shadow-lg shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]`
                      : "border-white/14 bg-gradient-to-b from-white/[0.08] to-[#070b14]/90 hover:border-white/25 hover:from-white/[0.12]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-base sm:text-xl">{m.emoji}</span>
                    <span className="rounded-full border border-white/15 bg-black/25 px-2 py-0.5 text-[10px] font-extrabold text-slate-200">
                      {doneInMod}/{m.totalPacks}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-extrabold text-white sm:text-sm">
                    {m.label} ({m.totalWords})
                  </p>
                  <p className="mt-0.5 truncate text-[10.5px] font-medium text-slate-300">
                    {m.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active Module Source & Unlock Rule */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-200/95">
            <span>
              🎯 প্রতিটি প্যাকে ৭০%+ স্কোর করলেই পরের প্যাক আনলক।
              {premiumReady && !isPremium ? (
                <span className="ml-1.5 text-amber-200">(Pack 1 ফ্রি · ২–২৫ প্রিমিয়াম)</span>
              ) : null}
            </span>
            <span className="text-[11px] font-bold text-cyan-200/90">
              Source: {moduleMeta.sourceFramework}
            </span>
          </div>

          {/* 25 Sequential Packs Grid */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {packs.map((pack) => {
              const key = getIeltsVocabStorageKey(activeModule, pack.packNumber);
              const prevKey = getIeltsVocabStorageKey(activeModule, pack.packNumber - 1);
              const isDone = completedKeys.has(key);
              const isPremiumLocked = pack.packNumber > 1 && (!premiumReady || !isPremium);
              const isSeqUnlocked = pack.packNumber === 1 || completedKeys.has(prevKey);

              if (isPremiumLocked) {
                return (
                  <Link
                    key={key}
                    href="/payment"
                    onClick={() =>
                      trackMetaEvent("Lead", { content_name: `Locked IELTS Vocab ${key}` })
                    }
                    className="group flex h-full flex-col justify-between rounded-2xl border border-amber-300/35 bg-gradient-to-b from-amber-400/18 via-[#1e1a12]/94 to-[#070b14]/98 p-3.5 shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:border-amber-200/75 hover:from-amber-400/26"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-200">
                          Pack {pack.packNumber}
                        </span>
                        <span className="text-xs">👑</span>
                      </div>
                      <h3 className="mt-2 text-sm font-extrabold leading-snug text-white">
                        {pack.title}
                      </h3>
                      <p className="mt-0.5 text-[11.5px] font-semibold text-amber-200/85">
                        {pack.banglaSubtitle}
                      </p>
                    </div>
                    <div className="mt-3 rounded-xl border border-amber-300/35 bg-amber-400/15 py-1.5 text-center text-[11px] font-extrabold text-amber-100 group-hover:bg-amber-400/25">
                      প্রিমিয়াম আনলক →
                    </div>
                  </Link>
                );
              }

              if (!isSeqUnlocked) {
                return (
                  <div
                    key={key}
                    aria-disabled="true"
                    className="flex h-full flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/65 p-3.5 opacity-60"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-extrabold uppercase text-slate-400">
                          Pack {pack.packNumber}
                        </span>
                        <span className="text-xs">🔒</span>
                      </div>
                      <h3 className="mt-2 text-sm font-extrabold leading-snug text-slate-200">
                        {pack.title}
                      </h3>
                      <p className="mt-0.5 text-[11.5px] font-medium text-slate-400">
                        {pack.banglaSubtitle}
                      </p>
                    </div>
                    <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] py-1.5 text-center text-[11px] font-bold text-slate-400">
                      Pack {pack.packNumber - 1}-এ ৭০%+ প্রয়োজন
                    </div>
                  </div>
                );
              }

              return (
                <Link
                  key={key}
                  href={`/ielts-vocab/${activeModule}-${pack.packNumber}`}
                  className="group flex h-full flex-col justify-between rounded-2xl border border-cyan-300/40 bg-gradient-to-b from-cyan-400/20 via-[#0d192b]/94 to-[#070b14]/98 p-3.5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:border-cyan-200/80 hover:from-cyan-400/28"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase text-cyan-100">
                        {pack.packNumber === 1 ? "FREE · Pack 1" : `Pack ${pack.packNumber}`}
                      </span>
                      {isDone ? (
                        <span className="rounded-full border border-emerald-300/40 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                          ✓ পাস
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-2 text-sm font-extrabold leading-snug text-white">
                      {pack.title}
                    </h3>
                    <p className="mt-0.5 text-[11.5px] font-semibold text-emerald-300">
                      {pack.banglaSubtitle}
                    </p>
                  </div>

                  <div className="mt-3 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 py-1.5 text-center text-xs font-extrabold text-[#0f0f1a] shadow-sm transition group-hover:brightness-110">
                    {isDone ? "আবার প্র্যাকটিস →" : "শুরু করুন →"}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      {/* Scientific Research & Evidence Modal (Centered, Pinned Header & Footer per AGENTS.md) */}
      {scienceOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-sm sm:p-4"
          onClick={() => setScienceOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Scientific Evidence & Research Sources"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-cyan-300/35 bg-gradient-to-br from-[#121829] via-[#152235] to-[#11282d] text-slate-100 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
              <h2 className="text-sm font-extrabold text-cyan-200 sm:text-base">
                🔬 রিসার্চ ও সায়েন্টিফিক এভিডেন্স
              </h2>
              <button
                type="button"
                onClick={() => setScienceOpen(false)}
                aria-label="Close"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-bold text-slate-200 hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5 sm:p-5">
              {IELTS_SCIENTIFIC_EVIDENCE.map((ev) => (
                <div
                  key={ev.title}
                  className="rounded-xl border border-white/10 bg-slate-950/55 p-3"
                >
                  <p className="text-xs font-extrabold text-emerald-300 sm:text-sm">{ev.title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-200 sm:text-xs">
                    {ev.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex shrink-0 justify-end border-t border-white/10 bg-slate-950/40 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setScienceOpen(false)}
                className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-1.5 text-xs font-extrabold text-[#0f0f1a]"
              >
                বুঝেছি ✓
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
