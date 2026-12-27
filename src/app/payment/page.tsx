"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { trackMetaEvent } from "@/lib/metaPixel";

type PaymentMethod = "bkash" | "nagad";
type RequestStatus = "pending" | "approved" | "rejected";
type CheckoutStep = "select" | "pay";

type LatestRequest = {
  id: number;
  method: PaymentMethod;
  sender_mobile: string;
  trx_id: string;
  referral_code: string | null;
  amount: number;
  status: RequestStatus;
  review_note: string | null;
  created_at: string;
};

type AppliedReferral = {
  code: string;
  codeId: string;
  discountPercent: number;
  payableAmount: number;
};

const paymentLogoMap: Record<
  PaymentMethod,
  {
    alt: string;
    main: string;
    main2x: string;
    compact: string;
    compact2x: string;
  }
> = {
  bkash: {
    alt: "bKash",
    main: "/logos/payments/bkash-logo.png",
    main2x: "/logos/payments/bkash-logo@2x.png",
    compact: "/logos/payments/bkash-logo-compact.png",
    compact2x: "/logos/payments/bkash-logo-compact@2x.png",
  },
  nagad: {
    alt: "Nagad",
    main: "/logos/payments/nagad-logo.png",
    main2x: "/logos/payments/nagad-logo@2x.png",
    compact: "/logos/payments/nagad-logo-compact.png",
    compact2x: "/logos/payments/nagad-logo-compact@2x.png",
  },
};

const whatsappSupportUrl = "https://wa.me/message/GEWPOC6N6XFQC1";
const BASE_AMOUNT = 499;
const PAYMENT_NUMBER = "01540568375";

export default function PaymentPage() {
  const router = useRouter();
  const [sessionReady, setSessionReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [isPremiumUser, setIsPremiumUser] = useState(false);

  const [step, setStep] = useState<CheckoutStep>("select");
  const [method, setMethod] = useState<PaymentMethod>("bkash");
  const [senderMobile, setSenderMobile] = useState("");
  const [trxId, setTrxId] = useState("");

  const [referralCode, setReferralCode] = useState("");
  const [appliedReferral, setAppliedReferral] = useState<AppliedReferral | null>(null);
  const [applyingReferral, setApplyingReferral] = useState(false);
  const [referralError, setReferralError] = useState<string | null>(null);

  const amount = appliedReferral ? appliedReferral.payableAmount : BASE_AMOUNT;
  const savedAmount = Math.max(0, BASE_AMOUNT - amount);

  const [latestRequest, setLatestRequest] = useState<LatestRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [autoVerifying, setAutoVerifying] = useState(false);
  const [unlockedSuccess, setUnlockedSuccess] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logoUnavailable, setLogoUnavailable] = useState<Record<PaymentMethod, boolean>>({
    bkash: false,
    nagad: false,
  });

  const loadLatestRequest = useCallback(async (currentUserId: string) => {
    const { data: req } = await supabase
      .from("payment_requests")
      .select("id, method, sender_mobile, trx_id, referral_code, amount, status, review_note, created_at")
      .eq("user_id", currentUserId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    setLatestRequest((req as LatestRequest | null) ?? null);
  }, []);

  const triggerAutoVerifyOnce = useCallback(async (): Promise<"approved" | "pending" | "rejected" | "none"> => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) return "none";

      const res = await fetch("/api/gateway/verify", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!res.ok) return "pending";
      const payload = (await res.json()) as { ok?: boolean; status?: string };
      if (payload.status === "approved") {
        setUnlockedSuccess(true);
        setAutoVerifying(false);
        trackMetaEvent("Purchase", { content_name: "VocabSpeak Lifetime Premium", value: amount, currency: "BDT" });
        window.setTimeout(() => {
          router.replace("/dashboard");
        }, 1800);
        return "approved";
      }
      if (payload.status === "rejected") return "rejected";
      return "pending";
    } catch {
      return "pending";
    }
  }, [amount, router]);

  const hasPending = latestRequest?.status === "pending";

  const handleCopyPaymentNumber = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT_NUMBER);
      setCopiedNumber(true);
      setError(null);
      window.setTimeout(() => setCopiedNumber(false), 2000);
    } catch {
      setError(`কপি করা যায়নি। ম্যানুয়ালি লিখুন: ${PAYMENT_NUMBER}`);
    }
  };

  const handleApplyReferral = async () => {
    const code = referralCode.trim();
    setReferralError(null);

    if (!code) {
      setReferralError("রেফারেল কোড দিন।");
      return;
    }

    setApplyingReferral(true);
    try {
      // Prefer dynamic percentage RPC (013_auto_payment_and_dynamic_referrals.sql)
      const { data: detailsData, error: detailsError } = await supabase.rpc(
        "resolve_referral_code_details",
        { p_referral_code: code }
      );

      if (!detailsError && Array.isArray(detailsData) && detailsData.length > 0) {
        const row = detailsData[0] as {
          code_id: string;
          code: string;
          discount_percent: number;
          payable_amount: number;
        };
        setAppliedReferral({
          code: row.code || code,
          codeId: row.code_id,
          discountPercent: Number(row.discount_percent ?? 10),
          payableAmount: Number(row.payable_amount ?? Math.round(BASE_AMOUNT * 0.9)),
        });
        return;
      }

      // Fallback to legacy resolve_referral_code (10% discount -> ৳449)
      const { data: legacyId, error: legacyError } = await supabase.rpc("resolve_referral_code", {
        p_referral_code: code,
      });

      if (legacyError) {
        setReferralError("কোড চেক করা গেল না। আবার চেষ্টা করুন।");
        return;
      }

      if (typeof legacyId === "string" && legacyId.length > 0) {
        setAppliedReferral({
          code,
          codeId: legacyId,
          discountPercent: 10,
          payableAmount: Math.round(BASE_AMOUNT * 0.9),
        });
      } else {
        setAppliedReferral(null);
        setReferralError("এই রেফারেল কোডটি সঠিক নয় বা অ্যাক্টিভ নেই।");
      }
    } finally {
      setApplyingReferral(false);
    }
  };

  const handleRemoveReferral = () => {
    setAppliedReferral(null);
    setReferralCode("");
    setReferralError(null);
  };

  const statusBadge = useMemo(() => {
    if (!latestRequest) return null;
    if (latestRequest.status === "pending") return "Processing";
    if (latestRequest.status === "approved") return "Approved";
    return "Rejected";
  }, [latestRequest]);

  useEffect(() => {
    let mounted = true;

    const boot = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      const user = data.session?.user;
      setHasSession(Boolean(user));
      setUserId(user?.id ?? null);

      if (!user) {
        setSessionReady(true);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_premium")
        .eq("id", user.id)
        .maybeSingle();

      if (!mounted) return;

      setIsPremiumUser(Boolean(profile?.is_premium));
      setSessionReady(true);
      await loadLatestRequest(user.id);
    };

    void boot();
    return () => {
      mounted = false;
    };
  }, [router, loadLatestRequest]);

  useEffect(() => {
    trackMetaEvent("InitiateCheckout", { content_name: "Instant MFS Checkout", value: amount, currency: "BDT" });
  }, [amount]);

  // Background check when user has a pending request
  useEffect(() => {
    if (!userId || !hasPending || unlockedSuccess) return;

    let mounted = true;
    const timer = window.setInterval(async () => {
      if (!mounted) return;
      const st = await triggerAutoVerifyOnce();
      if (st !== "approved" && mounted) {
        await loadLatestRequest(userId);
      }
    }, 4000);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [userId, hasPending, unlockedSuccess, triggerAutoVerifyOnce, loadLatestRequest]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    setError(null);

    if (!userId) {
      setError("আগে লগইন করুন।");
      return;
    }

    const cleanMobile = senderMobile.trim();
    const cleanTrx = trxId.trim().toUpperCase();

    if (!cleanMobile || !cleanTrx) {
      setError("আপনার মোবাইল নাম্বার এবং Transaction ID (TrxID) দিন।");
      return;
    }

    if (referralCode.trim() && !appliedReferral) {
      setError("রেফারেল কোড দিয়েছেন — 'Apply' বাটনে ট্যাপ করুন অথবা ঘরটি খালি করুন।");
      return;
    }

    if (hasPending) {
      setError("আপনার একটি পেমেন্ট রিকোয়েস্ট ইতিমধ্যেই যাচাই হচ্ছে।");
      return;
    }

    const lastSubmitKey = `payment_submit_${userId}`;
    const lastSubmitTime = parseInt(localStorage.getItem(lastSubmitKey) || "0", 10);
    const secondsSinceLastSubmit = (Date.now() - lastSubmitTime) / 1000;

    if (secondsSinceLastSubmit < 45 && lastSubmitTime > 0) {
      const secondsToWait = Math.ceil(45 - secondsSinceLastSubmit);
      setError(`আরও ${secondsToWait} সেকেন্ড পরে চেষ্টা করুন।`);
      return;
    }

    setSubmitting(true);

    const { data, error: insertError } = await supabase
      .from("payment_requests")
      .insert({
        user_id: userId,
        method,
        sender_mobile: cleanMobile,
        trx_id: cleanTrx,
        referral_code: appliedReferral?.code || null,
        referral_code_id: appliedReferral?.codeId || null,
        amount,
        status: "pending",
      })
      .select("id, method, sender_mobile, trx_id, referral_code, amount, status, review_note, created_at")
      .single();

    setSubmitting(false);

    if (insertError) {
      if (insertError.code === "23505") {
        setError("এই TrxID ইতিমধ্যেই ব্যবহৃত হয়েছে অথবা একটি পেন্ডিং রিকোয়েস্ট আছে।");
        return;
      }
      setError(insertError.message);
      return;
    }

    trackMetaEvent("Lead", { content_name: "Payment Request Submitted", value: amount, currency: "BDT" });
    localStorage.setItem(lastSubmitKey, Date.now().toString());
    setLatestRequest(data as LatestRequest);
    setSenderMobile("");
    setTrxId("");

    // Instant 1-second auto-verification loop (tries immediately + up to 5 times every 2s)
    setAutoVerifying(true);
    setNotice("বিকাশ/নগদ SMS-এর সাথে স্বয়ংক্রিয়ভাবে মিলিয়ে দেখা হচ্ছে...");

    for (let attempt = 0; attempt < 6; attempt++) {
      const result = await triggerAutoVerifyOnce();
      if (result === "approved") {
        return;
      }
      if (attempt < 5) {
        await new Promise((resolve) => window.setTimeout(resolve, 2000));
      }
    }

    setAutoVerifying(false);
    setNotice("আপনার পেমেন্ট রিকোয়েস্ট জমা হয়েছে। SMS ভেরিফাই হওয়া মাত্রই প্রিমিয়াম অটো-আনলক হয়ে যাবে!");
  };

  if (!sessionReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-100">
        <p className="text-sm font-semibold text-slate-300">চেকআউট লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!hasSession) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
        <main className="mx-auto flex min-h-screen w-full max-w-2xl items-center px-4 sm:px-6">
          <section className="w-full rounded-3xl border border-cyan-200/25 bg-gradient-to-br from-slate-900/85 via-slate-900/75 to-[#122531]/75 p-6 text-center shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-8">
            <h1 className="text-2xl font-extrabold">প্রিমিয়াম আনলক করতে Login করুন</h1>
            <p className="mt-3 text-sm text-slate-300">
              সব ১০০+ লেভেল ও ২০০০+ শব্দ আনলক করতে আগে আপনার অ্যাকাউন্টে লগইন করুন।
            </p>
            <Link
              href="/login?redirect=%2Fpayment"
              className="mt-6 inline-flex rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-6 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
            >
              Login করুন →
            </Link>
          </section>
        </main>
      </div>
    );
  }

  if (unlockedSuccess) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0f0f1a] px-4 text-slate-100">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.22),transparent_60%)]" />
        <section className="relative z-10 w-full max-w-md rounded-3xl border border-emerald-300/45 bg-slate-900/90 p-7 text-center shadow-2xl shadow-emerald-950/50 backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-emerald-300/60 bg-emerald-400/20 text-3xl">
            🎉
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-emerald-200">
            পেমেন্ট ভেরিফাইড!
          </h1>
          <p className="mt-2 text-sm font-medium text-slate-200">
            আপনার লাইফটাইম প্রিমিয়াম এক্সেস সাথে সাথে আনলক হয়ে গেছে। আপনাকে ড্যাশবোর্ডে নেওয়া হচ্ছে...
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex rounded-xl bg-gradient-to-r from-emerald-300 to-cyan-300 px-6 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
          >
            ড্যাশবোর্ডে যান →
          </Link>
        </section>
      </div>
    );
  }

  const isBkash = method === "bkash";
  const brandGradient = isBkash
    ? "from-[#E2136E] via-[#C91162] to-[#980A49]"
    : "from-[#F7941D] via-[#E5531B] to-[#B83214]";
  const brandBorder = isBkash ? "border-[#E2136E]/55" : "border-[#F7941D]/55";

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-24 top-8 h-72 w-72 rounded-full bg-cyan-400/18 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/14 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-2xl px-3 py-5 sm:px-6 sm:py-8">
        <section className="overflow-hidden rounded-3xl border border-cyan-300/25 bg-gradient-to-b from-[#0a1220]/98 via-[#0c1526]/96 to-[#060912]/98 shadow-2xl shadow-black/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl">
          {/* Gateway Top Bar */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#050811]/90 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <img
                src="/logos/vocabspeak-mark.png"
                alt="Vocab Speak"
                className="h-8 w-auto object-contain"
              />
              <div>
                <p className="text-sm font-extrabold leading-tight text-white">VocabSpeak Pay</p>
                <p className="text-[11px] font-semibold text-emerald-300">⚡ Instant Auto-Verify</p>
              </div>
            </div>
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-white/20"
            >
              ← ড্যাশবোর্ড
            </Link>
          </div>

          <div className="p-4 sm:p-6">
            {isPremiumUser ? (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400/14 via-[#0a1a1f]/95 to-[#060912]/98 px-4 py-3 shadow-lg">
                <div>
                  <p className="text-xs font-extrabold text-emerald-200 sm:text-sm">
                    ✓ আপনার Lifetime Premium অ্যাক্টিভ আছে
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    আপনি চাইলে নিচ থেকে পেমেন্ট গেটওয়ে ও আপনার পেমেন্ট তথ্য দেখতে পারবেন।
                  </p>
                </div>
                <Link
                  href="/dashboard"
                  className="rounded-xl bg-emerald-400 px-3.5 py-1.5 text-xs font-black text-[#090d16] transition hover:bg-emerald-300"
                >
                  অ্যাপে যান →
                </Link>
              </div>
            ) : null}

            {/* Order Summary Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-300/20 bg-gradient-to-b from-cyan-400/10 via-[#0b1525]/95 to-[#060a14]/98 px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-200/90">
                  Lifetime Premium Access
                </p>
                <p className="mt-0.5 text-xs font-extrabold text-white sm:text-sm">
                  ৩০টি IELTS Mock · ৪,০০০+ শব্দ ও প্রশ্ন · Spoken + Admission/Job
                </p>
              </div>
              <div className="text-right">
                {appliedReferral ? (
                  <p className="text-xs font-bold text-slate-400 line-through">৳{BASE_AMOUNT}</p>
                ) : null}
                <p className="text-2xl font-black text-amber-300">৳{amount}</p>
                {appliedReferral ? (
                  <p className="text-[11px] font-extrabold text-emerald-300">
                    {appliedReferral.discountPercent}% ছাড় (৳{savedAmount} সাশ্রয়!)
                  </p>
                ) : (
                  <p className="text-[10px] font-semibold text-slate-400">এককালীন পেমেন্ট</p>
                )}
              </div>
            </div>

            {/* Step 1: Method Selection + Referral Code */}
            {step === "select" ? (
              <div className="mt-5 space-y-5">
                {/* Referral Code Card */}
                <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200">
                    🎁 রেফারেল / প্রোমো কোড (যদি থাকে)
                  </label>
                  {appliedReferral ? (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300/45 bg-emerald-400/15 px-3.5 py-2.5">
                      <p className="text-xs font-extrabold text-emerald-100 sm:text-sm">
                        ✓ কোড <span className="font-mono uppercase text-white">{appliedReferral.code}</span> অ্যাপ্লাই হয়েছে —{" "}
                        {appliedReferral.discountPercent}% ছাড়ে মাত্র ৳{appliedReferral.payableAmount}!
                      </p>
                      <button
                        type="button"
                        onClick={handleRemoveReferral}
                        className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-100 hover:bg-white/20"
                      >
                        সরান
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={referralCode}
                        onChange={(e) => {
                          setReferralCode(e.target.value);
                          setReferralError(null);
                        }}
                        placeholder="কোড লিখুন (যেমন: FRIEND10)"
                        className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white uppercase placeholder:normal-case placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleApplyReferral()}
                        disabled={applyingReferral || !referralCode.trim()}
                        className="shrink-0 cursor-pointer rounded-xl border border-amber-300/45 bg-amber-400/20 px-4 py-2.5 text-xs font-extrabold text-amber-100 transition hover:bg-amber-400/30 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                      >
                        {applyingReferral ? "..." : "Apply"}
                      </button>
                    </div>
                  )}
                  {referralError ? (
                    <p className="mt-2 text-xs font-bold text-rose-300">{referralError}</p>
                  ) : null}
                </div>

                {/* SSLCommerz-style Gateway Cards */}
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    পেমেন্ট মাধ্যম বেছে নিন
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(["bkash", "nagad"] as const).map((item) => {
                      const active = method === item;
                      const isItemBkash = item === "bkash";
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => {
                            setMethod(item);
                            setStep("pay");
                          }}
                          className={`group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition active:scale-[0.99] ${
                            active
                              ? isItemBkash
                                ? "border-[#E2136E]/70 bg-[#E2136E]/15 shadow-lg shadow-[#E2136E]/15"
                                : "border-[#F7941D]/70 bg-[#F7941D]/15 shadow-lg shadow-[#F7941D]/15"
                              : "border-white/15 bg-white/[0.05] hover:border-white/35 hover:bg-white/[0.09]"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-xl bg-white px-2.5 py-1.5 shadow-sm">
                              {!logoUnavailable[item] ? (
                                <img
                                  src={paymentLogoMap[item].compact}
                                  srcSet={`${paymentLogoMap[item].compact} 1x, ${paymentLogoMap[item].compact2x} 2x`}
                                  alt={paymentLogoMap[item].alt}
                                  className="h-7 w-auto max-w-full object-contain"
                                  onError={() =>
                                    setLogoUnavailable((prev) => ({ ...prev, [item]: true }))
                                  }
                                />
                              ) : (
                                <span className="text-xs font-black text-slate-900">
                                  {paymentLogoMap[item].alt}
                                </span>
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-extrabold text-white">
                                Pay with {paymentLogoMap[item].alt}
                              </p>
                              <p className="text-[11px] font-semibold text-slate-300">
                                Send Money • Instant Verify
                              </p>
                            </div>
                          </div>
                          <span className="text-lg font-extrabold text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-white">
                            →
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* Step 2: Branded bKash / Nagad Instant Checkout */
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep("select")}
                    className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:bg-white/20"
                  >
                    ← মাধ্যম পরিবর্তন করুন
                  </button>
                  <span className="text-xs font-bold text-slate-300">
                    {isBkash ? "bKash Personal" : "Nagad Personal"}
                  </span>
                </div>

                {/* Branded Header Card */}
                <div className={`overflow-hidden rounded-2xl border ${brandBorder} bg-gradient-to-br ${brandGradient} p-4 text-white shadow-xl sm:p-5`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-20 items-center justify-center rounded-xl bg-white px-2.5 py-1.5 shadow">
                        {!logoUnavailable[method] ? (
                          <img
                            src={paymentLogoMap[method].compact}
                            srcSet={`${paymentLogoMap[method].compact} 1x, ${paymentLogoMap[method].compact2x} 2x`}
                            alt={paymentLogoMap[method].alt}
                            className="h-7 w-auto max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-xs font-black text-slate-900">
                            {paymentLogoMap[method].alt}
                          </span>
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-white/85">
                          Send Money করুন
                        </p>
                        <p className="text-xl font-black tracking-wide">৳{amount}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl bg-black/25 px-3 py-2 backdrop-blur-sm">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-white/75">
                          {isBkash ? "bKash Number" : "Nagad Number"}
                        </p>
                        <p className="font-mono text-base font-black tracking-wider text-white">
                          {PAYMENT_NUMBER}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyPaymentNumber()}
                        className="cursor-pointer rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-slate-900 shadow transition hover:bg-slate-100 active:scale-95"
                      >
                        {copiedNumber ? "✓ কপি হয়েছে" : "Copy"}
                      </button>
                    </div>
                  </div>

                  <ol className="mt-3.5 space-y-1 rounded-xl bg-black/20 p-3 text-xs font-semibold leading-relaxed text-white/95">
                    <li>
                      ১. আপনার {isBkash ? "bKash" : "Nagad"} অ্যাপ থেকে{" "}
                      <strong className="underline">Send Money</strong>-তে যান
                    </li>
                    <li>
                      ২. <strong>{PAYMENT_NUMBER}</strong> নাম্বারে ঠিক{" "}
                      <strong>৳{amount}</strong> পাঠান
                    </li>
                    <li>
                      ৩. পেমেন্ট হয়ে গেলে নিচে আপনার নাম্বার ও <strong>TrxID</strong> দিয়ে{" "}
                      <strong>Verify</strong> চাপুন — সাথে সাথে আনলক হবে!
                    </li>
                  </ol>
                </div>

                {/* Verification Form */}
                <form onSubmit={handleSubmit} className="space-y-3.5 rounded-2xl border border-white/12 bg-slate-950/55 p-4 sm:p-5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-200">
                      যে নাম্বার থেকে টাকা পাঠিয়েছেন (আপনার {isBkash ? "bKash" : "Nagad"} নাম্বার)
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      value={senderMobile}
                      onChange={(e) => setSenderMobile(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      disabled={submitting || autoVerifying || hasPending}
                      className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-4 py-3 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-cyan-300/60 focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-200">
                      Transaction ID ({isBkash ? "TrxID" : "TxnID"})
                    </label>
                    <input
                      type="text"
                      required
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                      placeholder={isBkash ? "যেমন: DGH78K2LM9" : "যেমন: 73ABCDEF"}
                      disabled={submitting || autoVerifying || hasPending}
                      className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-4 py-3 font-mono text-sm font-bold uppercase tracking-wider text-white placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 focus:border-cyan-300/60 focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  {/* Polite, Positive Policy Consent Checkbox */}
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-cyan-300/20 bg-slate-950/65 p-3 text-xs leading-relaxed text-slate-200 transition hover:border-cyan-300/45">
                    <input
                      type="checkbox"
                      checked={agreedToTerms}
                      onChange={(e) => setAgreedToTerms(e.target.checked)}
                      disabled={submitting || autoVerifying || hasPending}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-cyan-400"
                    />
                    <span>
                      আমি VocabSpeak-এর{" "}
                      <Link href="/terms" target="_blank" className="font-bold text-cyan-300 underline hover:text-cyan-200">
                        শর্তাবলী (Terms)
                      </Link>
                      ,{" "}
                      <Link href="/refund" target="_blank" className="font-bold text-cyan-300 underline hover:text-cyan-200">
                        রিফান্ড নীতি
                      </Link>{" "}
                      এবং{" "}
                      <Link href="/privacy" target="_blank" className="font-bold text-cyan-300 underline hover:text-cyan-200">
                        প্রাইভেসি পলিসি
                      </Link>{" "}
                      পড়েছি ও সম্মত হচ্ছি — আমার ব্যক্তিগত লাইফটাইম প্রিমিয়াম অ্যাকাউন্ট চালু করতে প্রস্তুত।
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting || autoVerifying || hasPending || !agreedToTerms}
                    className="w-full cursor-pointer rounded-xl bg-cyan-400 px-5 py-3.5 text-sm font-black text-[#090d16] shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {submitting
                      ? "সাবমিট হচ্ছে..."
                      : autoVerifying
                        ? "⚡ অটো-ভেরিফাই হচ্ছে (কয়েক সেকেন্ড অপেক্ষা করুন)..."
                        : "⚡ ভেরিফাই ও ইনস্ট্যান্ট আনলক করুন"}
                  </button>
                </form>
              </div>
            )}

            {/* Alerts */}
            {error ? (
              <div className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs font-bold text-rose-200 sm:text-sm">
                ❌ {error}
              </div>
            ) : null}

            {notice ? (
              <div className="mt-4 rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-4 py-3 text-xs font-bold text-cyan-100 sm:text-sm">
                {autoVerifying ? "⏳ " : "✓ "}
                {notice}
              </div>
            ) : null}

            {/* Latest Request Status Card */}
            {latestRequest ? (
              <div className="mt-5 rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    সর্বশেষ পেমেন্ট স্ট্যাটাস
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                      latestRequest.status === "approved"
                        ? "border border-emerald-300/50 bg-emerald-400/20 text-emerald-200"
                        : latestRequest.status === "rejected"
                          ? "border border-rose-300/50 bg-rose-400/20 text-rose-200"
                          : "border border-amber-300/50 bg-amber-400/20 text-amber-200"
                    }`}
                  >
                    {statusBadge}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-300 sm:grid-cols-4">
                  <div>
                    <span className="text-slate-400">মাধ্যম:</span>{" "}
                    <strong className="uppercase text-white">{latestRequest.method}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">টাকা:</span>{" "}
                    <strong className="text-emerald-300">৳{latestRequest.amount}</strong>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">TrxID:</span>{" "}
                    <strong className="font-mono text-white">{latestRequest.trx_id}</strong>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">মোবাইল:</span>{" "}
                    <strong className="text-white">{latestRequest.sender_mobile}</strong>
                  </div>
                </div>
                {latestRequest.review_note ? (
                  <p className="mt-2 text-xs font-semibold text-amber-200">
                    নোট: {latestRequest.review_note}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Support Footer */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-slate-400">
              <span>কোনো সমস্যা হলে সরাসরি যোগাযোগ করুন</span>
              <a
                href={whatsappSupportUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/35 bg-emerald-400/15 px-3 py-1.5 font-bold text-emerald-200 transition hover:bg-emerald-400/25"
              >
                💬 WhatsApp Support
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
