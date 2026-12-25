"use client";

import Link from "next/link";
import { trackMetaEvent } from "@/lib/metaPixel";

type PremiumUpgradeModalProps = {
  open: boolean;
  onClose: () => void;
};

export default function PremiumUpgradeModal({ open, onClose }: PremiumUpgradeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Upgrade to Premium"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-t-3xl border border-amber-300/40 bg-gradient-to-br from-[#12182b] via-[#172338] to-[#10292d] p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-slate-100 shadow-2xl shadow-black/75 sm:rounded-3xl sm:p-6"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-amber-400/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-12 h-36 w-36 rounded-full bg-emerald-400/15 blur-2xl" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-bold text-slate-300 transition hover:bg-white/20"
        >
          ✕
        </button>

        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/50 bg-amber-400/15 px-3 py-1 text-[11px] font-extrabold text-amber-200">
            ⚡ পেমেন্টের ১ সেকেন্ডেই অটো-আনলক
          </span>

          <h2 className="mt-3 text-xl font-extrabold leading-snug text-white sm:text-2xl">
            সব ১০০+ লেভেল ও ২০০০+ শব্দ আনলক করুন!
          </h2>

          <p className="mt-1.5 text-xs font-medium leading-relaxed text-slate-300 sm:text-sm">
            ফ্রি অ্যাকাউন্টে শুধু Level 1 খোলা আছে। একবার প্রিমিয়াম নিলেই লাইফটাইম সব মডিউল ও প্রিমিয়াম রিসোর্স আনলক হয়ে যাবে।
          </p>

          <div className="mt-4 flex items-baseline gap-2.5 rounded-2xl border border-emerald-300/30 bg-slate-950/60 px-4 py-3">
            <span className="text-sm font-bold text-slate-400 line-through">৳৯৯৯</span>
            <span className="text-3xl font-black text-emerald-300">৳৪৯৯</span>
            <span className="rounded-full border border-emerald-300/35 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-100">
              এককালীন • লাইফটাইম
            </span>
          </div>

          <ul className="mt-4 space-y-2 text-xs font-semibold text-slate-200 sm:text-sm">
            <li className="flex items-start gap-2">
              <span className="text-emerald-300">✓</span>
              <span>IELTS, GRE, BCS, Admission ও Spoken-এর সব ১০০+ লেভেল</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-300">✓</span>
              <span>স্টুডিও ইংলিশ-বাংলা অডিও, ভয়েস স্পিকিং ও পছন্দের শব্দ লিস্ট</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-300">✓</span>
              <span>bKash বা Nagad-এ পেমেন্ট করলেই ১ সেকেন্ডে অটো-অ্যাক্টিভ</span>
            </li>
          </ul>

          <div className="mt-5 flex flex-col gap-2.5">
            <Link
              href="/payment"
              onClick={() => {
                trackMetaEvent("Lead", { content_name: "Login Upgrade Popup CTA", value: 499, currency: "BDT" });
                onClose();
              }}
              className="flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-5 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-lg shadow-amber-500/20 transition hover:brightness-105 active:scale-[0.99]"
            >
              ⚡ এখনই প্রিমিয়াম কিনুন (৳৪৯৯) →
            </Link>

            <button
              type="button"
              onClick={onClose}
              className="w-full cursor-pointer rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/12 sm:text-sm"
            >
              পরে কিনব, আগে ফ্রি লেভেল দেখি
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
