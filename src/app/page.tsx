"use client";

import Link from "next/link";
import Script from "next/script";
import type { User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import LandingVideo from "@/components/LandingVideo";
import InstallAppBanner from "@/components/InstallAppBanner";
import OfferCountdownBanner from "@/components/OfferCountdownBanner";
import TestimonialsMarquee from "@/components/TestimonialsMarquee";
import TrustStrip from "@/components/TrustStrip";
import {
  DEFAULT_HERO_VIDEO,
  DEFAULT_LANDING_FAQS,
  DEFAULT_OFFER_COUNTDOWN,
  extractYouTubeVideoId,
  fetchLandingContent,
  type HeroVideoConfig,
  type LandingFaqItem,
  type OfferCountdownConfig,
} from "@/lib/landingContent";
import { supabase } from "@/lib/supabase";
import { trackMetaEvent } from "@/lib/metaPixel";
import {
  isAndroidDevice,
  isInAppBrowser,
  isIOSDevice,
  isStandaloneApp,
  openInAndroidChrome,
  triggerNativeInstall,
} from "@/lib/pwaInstall";

// iOS Safari only applies :active styles when the element has a touch handler.
const handleTapActivate = () => {
  /* no-op: attaching this enables tap/press feedback on touch devices */
};

const APP_INSTALL_FAQ: LandingFaqItem = {
  id: "faq-app-install",
  question: "আপনাদের কি কোনো Android বা iOS অ্যাপ আছে?",
  answer:
    "হ্যাঁ! Vocab Speak একটি ফাস্ট ওয়েব অ্যাপ (PWA) — Play Store বা App Store ছাড়াই মাত্র ১ ক্লিকে আপনার Android বা iPhone-এর হোম স্ক্রিনে ইনস্টল করে সাধারণ অ্যাপের মতোই ব্যবহার করতে পারবেন।",
  video_url: null,
  video_title: null,
  sort_order: 999,
};

function isAppInstallFaq(item: LandingFaqItem): boolean {
  if (item.id === APP_INSTALL_FAQ.id) return true;
  const q = item.question.toLowerCase();
  return q.includes("android") || q.includes("ios") || q.includes("এন্ড্রয়েড") || q.includes("অ্যান্ড্রয়েড");
}

export default function Home() {
  const [sessionReady, setSessionReady] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [userTier, setUserTier] = useState<"guest" | "free" | "premium">("guest");
  const [heroVideo, setHeroVideo] = useState<HeroVideoConfig>(DEFAULT_HERO_VIDEO);
  const [offerCountdown, setOfferCountdown] = useState<OfferCountdownConfig>(DEFAULT_OFFER_COUNTDOWN);
  const [faqItems, setFaqItems] = useState<LandingFaqItem[]>(DEFAULT_LANDING_FAQS);
  const [faqInstalling, setFaqInstalling] = useState(false);
  const [faqInstallStatus, setFaqInstallStatus] = useState<"idle" | "installed" | "android-guide" | "ios-guide">("idle");

  useEffect(() => {
    let active = true;
    void fetchLandingContent().then(({ heroVideo: hv, offerCountdown: oc, faqs }) => {
      if (!active) return;
      setHeroVideo(hv);
      setOfferCountdown(oc);
      setFaqItems(faqs);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    const resolveUserState = async (user: User | null | undefined) => {
      if (!mounted) return;

      if (!user) {
        setDisplayName("");
        setUserTier("guest");
        return;
      }

      const name =
        (user.user_metadata?.full_name as string | undefined)?.trim() ||
        (user.user_metadata?.name as string | undefined)?.trim() ||
        user.email?.split("@")[0] ||
        "";

      setDisplayName(name);

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_premium")
        .eq("id", user.id)
        .maybeSingle();

      if (!mounted) return;
      setUserTier(profile?.is_premium ? "premium" : "free");
    };

    const loadSession = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      await resolveUserState(data.session?.user);
      setSessionReady(true);
    };

    loadSession();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      void resolveUserState(session?.user);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const examBadges = ["IELTS MOCK", "SPOKEN", "DU · MEDICAL", "BCS · BANK", "GRE · SAT"];
  const examCategories = [
    { name: "IELTS Master", tag: "30 CDI Mocks · Band 8+", href: "/ielts" },
    { name: "BCS & Bank Job", tag: "1,000 Qs · Live Mock", href: "/bd-exam-vocab" },
    { name: "University Admission", tag: "DU · Medical · GST", href: "/bd-exam-vocab" },
    { name: "Spoken English", tag: "200 Patterns · 20 Missions", href: "/stage/spoken" },
    { name: "GRE & IBA", tag: "600 Core Words", href: "/stage/exam" },
    { name: "Academic Core", tag: "800 SAT / Base Words", href: "/core" },
  ];
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const displayFaqItems = faqItems.some(isAppInstallFaq)
    ? faqItems
    : [...faqItems, APP_INSTALL_FAQ];

  const handleFaqInstallApp = async () => {
    if (isStandaloneApp()) {
      setFaqInstallStatus("installed");
      return;
    }
    // If Android user opened the link inside Facebook/Messenger/Instagram in-app browser,
    // jump straight into Google Chrome with ?install=1 so Chrome can install the web app.
    if (isAndroidDevice() && isInAppBrowser()) {
      openInAndroidChrome();
      setFaqInstallStatus("android-guide");
      return;
    }
    setFaqInstalling(true);
    const result = await triggerNativeInstall();
    setFaqInstalling(false);
    if (result === "accepted") {
      setFaqInstallStatus("installed");
    } else if (result === "ios" || isIOSDevice()) {
      setFaqInstallStatus("ios-guide");
    } else if (result === "unavailable") {
      setFaqInstallStatus("android-guide");
    }
  };

  const faqStructuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: displayFaqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  const primaryHref = !sessionReady
    ? "/login?redirect=%2Fpayment"
    : userTier === "guest"
      ? "/login?redirect=%2Fpayment"
      : "/dashboard";

  const primaryLabel = userTier === "guest" ? "এখনই শুরু করুন ৫০% ছাড়ে →" : "এখনই App এ যান →";
  const examTrackHref = sessionReady && displayName ? "/stage/exam" : "/demo";

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl items-start px-3 py-5 sm:px-6 sm:py-10 lg:px-10">
        <section className="w-full min-w-0 rounded-2xl border border-cyan-300/25 bg-gradient-to-b from-cyan-400/[0.09] via-[#0c1626]/94 to-[#070b14]/98 p-4 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-8 lg:p-10">
          {/* logo: show on mobile here (hidden on lg); desktop logo is inside pricing card */}
          <div className="mb-4 flex justify-center sm:mb-6 lg:hidden">
            <img
              src="/og/og-image.png"
              alt="Vocab Speak"
              className="block h-auto"
              style={{ maxWidth: '175px', width: 'auto', filter: 'drop-shadow(0 0 18px rgba(99, 179, 237, 0.28))' }}
            />
          </div>

          {/* Admin-managed Offer / Sale Countdown Banner (only visible when enabled & active) */}
          {offerCountdown.enabled && offerCountdown.endsAt ? (
            <div className="mb-5 sm:mb-7">
              <OfferCountdownBanner config={offerCountdown} userTier={userTier} />
            </div>
          ) : null}

          <div className="grid grid-cols-1 items-start gap-6 sm:gap-8 lg:grid-cols-2 lg:gap-10">
            <div className="min-w-0 lg:pr-4">
              <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-cyan-400/12 px-3 py-1 text-[11px] font-bold text-cyan-100 sm:mb-3 sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] sm:h-2 sm:w-2" />
                <span>All-in-One Spoken, IELTS Mock &amp; Admission/Job অ্যাপ</span>
              </div>

              <h1 className="mt-0 text-[1.65rem] font-extrabold leading-[1.28] tracking-tight text-white sm:text-4xl sm:leading-[1.2] lg:text-[2.75rem] lg:leading-[1.18]">
                ইংরেজিতে{" "}
                <span className="bg-gradient-to-r from-cyan-200 via-teal-200 to-emerald-200 bg-clip-text text-transparent">
                  Master হও
                </span>
                , প্রতিটা{" "}
                <span className="bg-gradient-to-r from-cyan-200 via-teal-200 to-emerald-200 bg-clip-text text-transparent">
                  Exam Crack করো।
                </span>
              </h1>

              <p className="mt-3 max-w-xl text-sm font-semibold leading-6 text-slate-200 sm:mt-4 sm:text-base sm:leading-7">
                Spoken English, ৩০টি আসল Computer-Delivered IELTS Mock Test, ১,০০০ Band 8.0 Vocab এবং DU · Medical · BCS · Bank লাইভ মডেল টেস্ট — সব এক অ্যাপেই।
              </p>

              <div className="mt-4 flex flex-wrap gap-1.5 sm:mt-5 sm:gap-2">
                {examBadges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-full border border-cyan-300/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-bold tracking-wide text-cyan-50 transition-colors duration-200 hover:border-cyan-200/60 hover:bg-cyan-400/20 sm:px-3.5 sm:py-1.5 sm:text-xs"
                  >
                    {badge}
                  </span>
                ))}
              </div>

              <LandingVideo
                videoUrl={heroVideo.videoUrl}
                title={heroVideo.title}
                className="mt-5 sm:mt-7 lg:max-w-full"
              />
            </div>

            <div className="flex min-w-0 flex-col rounded-2xl border border-cyan-300/40 bg-gradient-to-b from-cyan-400/16 via-[#0d192a]/95 to-[#070b14]/98 px-4 py-5 shadow-2xl shadow-black/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-xl sm:px-7 sm:py-7">
              <div className="mb-3 hidden justify-center lg:flex">
                <img
                  src="/og/og-image.png"
                  alt="Vocab Speak"
                  className="block h-auto"
                  style={{ maxWidth: '160px', width: 'auto', filter: 'drop-shadow(0 0 12px rgba(99, 179, 237, 0.22))' }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full border border-amber-300/45 bg-amber-400/15 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-amber-200 sm:px-3 sm:text-xs">
                  🔥 Early Bird Offer
                </span>
                <span className="rounded-full border border-emerald-300/35 bg-emerald-400/12 px-2.5 py-1 text-[11px] font-bold text-emerald-100 sm:text-xs">
                  ⚡ Instant · Lifetime Access
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-baseline gap-2">
                <span className="text-lg font-bold text-rose-400 line-through sm:text-xl">৳৯৯৯</span>
                <span className="text-3xl font-extrabold text-amber-300 sm:text-[2.6rem]">৳৪৯৯</span>
                <span className="rounded-md border border-amber-300/40 bg-amber-300/20 px-2 py-0.5 text-[11px] font-extrabold text-amber-100 sm:px-2.5 sm:py-1 sm:text-xs">
                  ৫০% ছাড়
                </span>
              </div>

              <ul className="mt-3.5 space-y-2 rounded-xl border border-cyan-200/18 bg-white/[0.04] p-3 text-[13px] font-semibold leading-5 text-white sm:mt-4 sm:p-3.5 sm:text-sm sm:leading-6">
                <li className="flex items-start gap-2">
                  <span className="font-extrabold text-emerald-300">✓</span>
                  <span>
                    <strong className="font-extrabold text-cyan-200">৩০টি আসল IELTS Mock Test</strong> (IDP/Cambridge CDI ইন্টারফেস)
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-extrabold text-emerald-300">✓</span>
                  <span>
                    <strong className="font-extrabold text-emerald-200">৪,০০০+ ভেরিফাইড শব্দ ও প্রশ্ন</strong> (IELTS Band 8 + DU/BCS/Bank)
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-extrabold text-emerald-300">✓</span>
                  <span>Spoken English (২০০ প্যাটার্ন + ২০ রিয়েল-লাইফ মিশন) ও লাইভ মডেল টেস্ট</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-extrabold text-amber-300">✓</span>
                  <span>
                    ফ্রি <strong className="font-extrabold text-amber-200">IELTS Course</strong> ও PDF (৳৫,০০০ মূল্য) · আজীবন অ্যাক্সেস
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-extrabold text-cyan-300">⚡</span>
                  <span>
                    bKash / Nagad পেমেন্টেই <strong className="font-extrabold text-cyan-200">সাথে সাথে Instant Access</strong>
                  </span>
                </li>
              </ul>

              {sessionReady && displayName ? (
                <div className="mt-3 rounded-xl border border-cyan-200/25 bg-gradient-to-br from-slate-900/80 via-[#162430]/90 to-[#102c31]/80 px-3.5 py-2.5 text-sm text-white shadow-lg shadow-black/20">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-200">Signed in as</p>
                  <p className="mt-0.5 break-words text-sm font-extrabold leading-tight text-amber-200 sm:text-base">{displayName}</p>
                </div>
              ) : null}

              <Link href={primaryHref} className="mt-4 block">
                <button
                  type="button"
                  onClick={() =>
                    trackMetaEvent("Lead", {
                      content_name: userTier === "premium" ? "Home App Entry CTA" : "Home Primary CTA",
                    })
                  }
                  className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-lg shadow-amber-500/30 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f0f1a] sm:px-5 sm:py-3.5 sm:text-base"
                >
                  {primaryLabel}
                </button>
              </Link>

              <Link
                href={sessionReady && displayName ? "/dashboard" : "/login?redirect=%2Fdashboard"}
                className="mt-2.5 inline-flex w-full items-center justify-center rounded-xl border border-cyan-300/40 bg-cyan-400/10 px-4 py-2.5 text-xs font-bold text-cyan-50 transition hover:bg-cyan-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f0f1a] sm:text-sm"
              >
                {sessionReady && displayName ? "Dashboard-এ প্রবেশ করুন" : "Login / ফ্রি লেভেল ট্রাই করুন"}
              </Link>

              <TrustStrip />
            </div>
          </div>

          {/* 3 Flagship Pillars Showcase (Top-Lit Obsidian Glass) */}
          <div className="mt-8 grid grid-cols-1 gap-4 sm:mt-12 lg:grid-cols-3">
            <div className="rounded-2xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400/18 via-[#0c1e22]/94 to-[#070b14]/98 p-5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <div className="mb-4 flex items-center justify-between">
                <img
                  src="/icons/tracks/spoken-track.jpg?v=2"
                  alt="Spoken English"
                  className="h-12 w-12 rounded-xl border border-emerald-300/40 object-cover"
                />
                <span className="rounded-full border border-emerald-300/40 bg-emerald-400/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-200">
                  01 · SPOKEN
                </span>
              </div>
              <h2 className="text-lg font-black text-white sm:text-xl">Spoken English</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                শূন্য থেকে কথা বলার ২০০টি মূল প্যাটার্ন, ইন্টারেক্টিভ গেম ও ২০টি বাস্তব সিচুয়েশন (Airport, Doctor, Office, Interview)।
              </p>
            </div>

            <div className="rounded-2xl border border-cyan-300/40 bg-gradient-to-b from-cyan-400/18 via-[#0d192b]/94 to-[#070b14]/98 p-5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <div className="mb-4 flex items-center justify-between">
                <img
                  src="/icons/tracks/cdi-mock-track.jpg"
                  alt="IELTS Master"
                  className="h-12 w-12 rounded-xl border border-cyan-300/40 object-cover"
                />
                <span className="rounded-full border border-cyan-300/40 bg-cyan-400/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-cyan-100">
                  02 · IELTS
                </span>
              </div>
              <h2 className="text-lg font-black text-white sm:text-xl">IELTS Master (30 Mocks)</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                আসল কম্পিউটার-ডেলিভারড ৩০টি Reading ও Listening মক টেস্ট (Split-screen, Highlight, Notes) + ১,০০০ Band 8.0 শব্দ।
              </p>
            </div>

            <div className="rounded-2xl border border-amber-300/40 bg-gradient-to-b from-amber-400/18 via-[#1f1a11]/94 to-[#070b14]/98 p-5 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <div className="mb-4 flex items-center justify-between">
                <img
                  src="/icons/tracks/career-track.jpg?v=2"
                  alt="Admission and Job"
                  className="h-12 w-12 rounded-xl border border-amber-300/40 object-cover"
                />
                <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-200">
                  03 · ADMISSION &amp; JOB
                </span>
              </div>
              <h2 className="text-lg font-black text-amber-100 sm:text-xl">Admission &amp; Job</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                DU, Medical, GST, BCS ও Bank-এর ১,০০০ কমন প্রশ্ন ব্যাংক (Synonyms, Prepositions, Idioms, Spelling) + ২৫/৫০/১০০ মার্ক লাইভ মডেল টেস্ট।
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400/14 via-[#0c1e22]/94 to-[#070b14]/98 p-4 shadow-2xl shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:mt-10 sm:rounded-3xl sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <div className="max-w-2xl">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-emerald-200 sm:text-xs">Free Study Material</p>
                <h2 className="mt-1.5 text-lg font-extrabold leading-snug text-white sm:text-2xl lg:text-3xl">
                  IELTS, GRE ও TOEFL Strategy PDF — ফ্রি
                </h2>
                <p className="mt-2 max-w-xl text-[13.5px] font-semibold leading-6 text-slate-200 sm:text-base">
                  ফ্রি অ্যাকাউন্ট খুলেই বাছাই করা Word List ও Exam গাইড সাথে সাথে ডাউনলোড করুন।
                </p>
                <p className="mt-2.5 text-xs font-bold text-emerald-200">
                  ✓ ১০০% ফ্রি &nbsp;·&nbsp; ✓ কোনো পেমেন্ট নেই &nbsp;·&nbsp; ✓ ইনস্ট্যান্ট ডাউনলোড
                </p>
              </div>
              <Link
                href={sessionReady && displayName ? "/resources/free" : "/signup?redirect=%2Fresources%2Ffree"}
                className="inline-flex w-full flex-shrink-0 sm:w-auto"
              >
                <button
                  type="button"
                  onClick={() => trackMetaEvent("Lead", { content_name: "Free Resource CTA" })}
                  className="w-full cursor-pointer whitespace-nowrap rounded-xl bg-emerald-400 px-5 py-3 text-sm font-black text-[#090d16] shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f0f1a] sm:w-auto sm:rounded-2xl sm:px-7 sm:py-4 sm:text-base"
                >
                  ফ্রি PDF ডাউনলোড করুন →
                </button>
              </Link>
            </div>
          </div>

          <section className="mt-6 rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/14 via-[#0d192a]/94 to-[#070b14]/98 p-4 shadow-2xl shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:mt-8 sm:rounded-[1.75rem] sm:px-7 sm:py-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
              <div className="max-w-2xl">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-200 sm:text-xs">Free Live Trial</p>
                <h2 className="mt-1.5 text-lg font-extrabold leading-snug tracking-tight text-white sm:text-2xl">
                  ২০টি Exam Word দিয়ে Live Demo
                </h2>
                <p className="mt-1.5 max-w-xl text-[13.5px] font-semibold leading-6 text-slate-200 sm:text-base">
                  সাইন-আপ ছাড়াই এখনই Typing, Speaking ও Flashcard চালিয়ে দেখুন।
                </p>
              </div>
              <Link
                href="/demo"
                className="inline-flex w-full shrink-0 items-center justify-center rounded-xl bg-cyan-400 px-5 py-3 text-sm font-black text-[#090d16] shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f0f1a] sm:w-auto sm:rounded-2xl sm:px-6 sm:py-3.5 sm:text-base"
              >
                ফ্রি Demo শুরু করুন →
              </Link>
            </div>
          </section>

          <section className="mt-8 border-t border-cyan-200/15 pt-8 sm:mt-14 sm:pt-12">
            <div className="mx-auto max-w-3xl rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/14 via-[#0d192b]/95 to-[#070b14]/98 p-4 text-white shadow-2xl shadow-black/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-[2rem] sm:p-7">
              <div className="flex items-center gap-3 border-b border-cyan-200/20 pb-4 sm:gap-4 sm:pb-5">
                <img
                  src="/logos/vocabspeak-mark.png"
                  alt="Vocab Speak"
                  width={56}
                  height={39}
                  className="h-9 w-auto shrink-0 object-contain drop-shadow-[0_0_12px_rgba(56,189,248,0.35)] sm:h-11"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-200 sm:text-xs">
                    শেখার পদ্ধতি
                  </p>
                  <h2 className="mt-0.5 text-lg font-extrabold leading-snug tracking-tight text-white sm:text-2xl">
                    বানান শিখুন · উচ্চারণ করুন · মনে রাখুন
                  </h2>
                </div>
              </div>

              <ul className="mt-4 space-y-2 text-[13px] font-semibold leading-5 text-slate-100 sm:mt-5 sm:space-y-3 sm:text-[15px] sm:leading-6">
                <li className="flex items-center gap-2.5 rounded-xl border border-cyan-200/20 bg-gradient-to-r from-slate-800/70 to-[#17363d]/50 px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3">
                  <img src="/icons/premium/star-front-premium.svg" alt="Star" width={22} height={22} className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
                  <span><strong className="font-extrabold text-cyan-200">৪,০০০+ শব্দ ও প্রশ্ন:</strong> IELTS, DU, Medical, BCS, Bank, GRE ও Spoken</span>
                </li>
                <li className="flex items-center gap-2.5 rounded-xl border border-cyan-200/20 bg-gradient-to-r from-slate-800/70 to-[#17363d]/50 px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3">
                  <img src="/icons/premium/star-front-premium.svg" alt="Star" width={22} height={22} className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
                  <span><strong className="font-extrabold text-cyan-200">৩০টি IELTS Mock + লাইভ মডেল টেস্ট:</strong> আসল টাইমার ও নেগেটিভ মার্কিংসহ</span>
                </li>
                <li className="flex items-center gap-2.5 rounded-xl border border-cyan-200/20 bg-gradient-to-r from-slate-800/70 to-[#17363d]/50 px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3">
                  <img src="/icons/premium/star-front-premium.svg" alt="Star" width={22} height={22} className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
                  <span><strong className="font-extrabold text-cyan-200">৩ ধাপে প্র্যাকটিস:</strong> বানান টাইপ → ভয়েস স্পিকিং → ফ্ল্যাশকার্ড</span>
                </li>
                <li className="flex items-center gap-2.5 rounded-xl border border-cyan-200/20 bg-gradient-to-r from-slate-800/70 to-[#17363d]/50 px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3">
                  <img src="/icons/premium/star-front-premium.svg" alt="Star" width={22} height={22} className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
                  <span><strong className="font-extrabold text-cyan-200">Mistake Review:</strong> ভুল হওয়া শব্দগুলো আলাদাভাবে রিভিশন</span>
                </li>
                <li className="flex items-center gap-2.5 rounded-xl border border-cyan-200/20 bg-gradient-to-r from-slate-800/70 to-[#17363d]/50 px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3">
                  <img src="/icons/premium/star-front-premium.svg" alt="Star" width={22} height={22} className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
                  <span><strong className="font-extrabold text-cyan-200">ক্লাউড সিঙ্ক:</strong> মোবাইল বা ল্যাপটপ — সব ডিভাইসে লেভেল সেভ থাকে</span>
                </li>
              </ul>

              <div className="mt-5 flex justify-center sm:mt-6">
                <Link
                  href="/demo"
                  className="inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-6 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-md shadow-cyan-500/20 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f0f1a] sm:w-auto sm:text-base"
                >
                  ফ্রি Demo দিয়ে শুরু করুন →
                </Link>
              </div>
            </div>
          </section>

          <section className="mt-8 border-t border-cyan-200/15 pt-8 sm:mt-14 sm:pt-12">
            <div className="relative overflow-hidden rounded-2xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/12 via-[#0d192a]/94 to-[#070b14]/98 px-3.5 py-5 shadow-2xl shadow-black/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-[2rem] sm:px-6 sm:py-8 lg:px-8">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.16),transparent_45%)]" />
              <div className="relative">
                <div className="mx-auto max-w-2xl text-center">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-cyan-200 sm:text-xs">Browse by Goal</p>
                  <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-white sm:text-3xl">Exam Categories</h2>
                  <p className="mx-auto mt-2 max-w-md text-[13px] font-semibold leading-5 text-slate-200 sm:text-base sm:leading-6">
                    টার্গেট Exam বেছে নিয়ে ফ্রি প্র্যাকটিস শুরু করুন।
                  </p>
                </div>

                <div className="mt-5 flex justify-center sm:mt-6">
                  <div className="grid w-full max-w-5xl grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
                    {examCategories.map((exam, idx) => (
                      <Link
                        key={`${exam.name}-${idx}`}
                        href={sessionReady && displayName ? exam.href : examTrackHref}
                        onTouchStart={handleTapActivate}
                        className="group relative flex min-h-[88px] cursor-pointer select-none flex-col items-center justify-center overflow-hidden rounded-xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/14 via-[#0d192b]/94 to-[#070b14]/98 px-2.5 py-3 text-center text-white shadow-lg shadow-black/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-all duration-300 [-webkit-tap-highlight-color:transparent] hover:-translate-y-1 hover:border-cyan-200/70 hover:from-cyan-400/22 active:scale-[0.97] sm:min-h-[112px] sm:rounded-2xl sm:px-4 sm:py-4"
                      >
                        <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-200/65 to-transparent opacity-80" />
                        <p className="text-sm font-extrabold tracking-normal text-white sm:text-base sm:tracking-wider">{exam.name}</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-cyan-200 sm:mt-1 sm:text-xs">{exam.tag}</p>
                        <span className="mt-1.5 inline-block text-[10px] font-bold text-emerald-300 transition-transform duration-200 group-hover:translate-x-0.5 sm:mt-2 sm:text-[11px]">
                          {sessionReady && displayName ? "শুরু করুন →" : "ফ্রি ট্রাই →"}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <TestimonialsMarquee />

          <section className="mt-8 border-t border-cyan-200/15 pt-8 sm:mt-14 sm:pt-12">
            <div className="mx-auto w-full max-w-4xl">
              <div className="text-center">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-cyan-200 sm:text-xs">FAQ</p>
                <h2 className="mt-1 text-xl font-extrabold text-white sm:text-3xl">সাধারণ জিজ্ঞাসা</h2>
              </div>
              <Script id="homepage-faq-schema" type="application/ld+json" strategy="afterInteractive">
                {JSON.stringify(faqStructuredData)}
              </Script>
              <div className="mt-5 space-y-3 sm:mt-6 sm:space-y-3.5">
                {displayFaqItems.map((item, index) => {
                  const isOpen = openFaqIndex === index;
                  const faqVideoId = extractYouTubeVideoId(item.video_url);
                  const isAppFaq = isAppInstallFaq(item);

                  return (
                    <article
                      key={item.id ?? `${item.question}-${index}`}
                      className="rounded-xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/14 via-[#0d192a]/94 to-[#070b14]/98 text-white shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl transition-colors duration-300 hover:border-cyan-200/70 sm:rounded-2xl"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex((prev) => (prev === index ? null : index))}
                        aria-expanded={isOpen}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left sm:gap-4 sm:px-6 sm:py-4"
                      >
                        <span className="flex flex-wrap items-center gap-2 text-sm font-bold leading-snug text-white sm:text-base sm:leading-relaxed">
                          <span>{item.question}</span>
                          {isAppFaq ? (
                            <span className="inline-flex items-center rounded-full border border-emerald-300/45 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200 sm:px-2.5 sm:text-[11px]">
                              📲 ডাউনলোড
                            </span>
                          ) : null}
                          {faqVideoId ? (
                            <span className="inline-flex items-center rounded-full border border-amber-300/45 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 sm:px-2.5 sm:text-[11px]">
                              ▶ ভিডিও
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={`shrink-0 text-xl font-extrabold leading-none text-cyan-300 transition-transform duration-300 sm:text-2xl ${
                            isOpen ? "rotate-45" : "rotate-0"
                          }`}
                        >
                          +
                        </span>
                      </button>

                      <div
                        className={`grid transition-all duration-300 ease-in-out ${
                          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="border-t border-cyan-200/20 px-4 pb-4 pt-3 sm:px-6 sm:pb-5 sm:pt-4">
                            <p className="whitespace-pre-line text-[13.5px] font-medium leading-6 text-slate-100 sm:text-[15px] sm:leading-7">
                              {item.answer}
                            </p>
                            {isAppFaq ? (
                              <div className="mt-4 rounded-2xl border border-cyan-300/30 bg-slate-950/60 p-3.5 sm:p-4">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleFaqInstallApp()}
                                    disabled={faqInstalling}
                                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-2.5 text-xs font-extrabold text-[#0f0f1a] shadow-md shadow-cyan-500/20 transition hover:brightness-110 active:scale-95 disabled:opacity-60 sm:w-auto sm:text-sm"
                                  >
                                    <span>📲</span>
                                    <span>
                                      {faqInstalling
                                        ? "ইনস্টল হচ্ছে..."
                                        : faqInstallStatus === "installed"
                                          ? "✓ অ্যাপ ইনস্টল করা আছে"
                                          : "এখনই অ্যাপ ডাউনলোড করুন"}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFaqInstallStatus((prev) =>
                                        prev === "android-guide" ? "idle" : "android-guide"
                                      )
                                    }
                                    className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-center text-xs font-bold transition sm:flex-none ${
                                      faqInstallStatus === "android-guide"
                                        ? "border-emerald-300/60 bg-emerald-400/20 text-emerald-100"
                                        : "border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/12"
                                    }`}
                                  >
                                    🤖 Android (Chrome)
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFaqInstallStatus((prev) =>
                                        prev === "ios-guide" ? "idle" : "ios-guide"
                                      )
                                    }
                                    className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-center text-xs font-bold transition sm:flex-none ${
                                      faqInstallStatus === "ios-guide"
                                        ? "border-cyan-300/60 bg-cyan-400/20 text-cyan-100"
                                        : "border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/12"
                                    }`}
                                  >
                                    🍎 iPhone (iOS)
                                  </button>
                                </div>

                                {faqInstallStatus === "android-guide" ? (
                                  <div className="mt-3 rounded-xl border border-emerald-300/30 bg-emerald-400/10 p-3 text-xs font-semibold leading-5 text-emerald-50 sm:text-sm">
                                    <p className="font-extrabold text-emerald-200">
                                      Android (Chrome)-এ Add to Home Screen:
                                    </p>
                                    <p className="mt-1">
                                      ১. উপরের ডান কোনায় <strong>⋮ (Menu)</strong> আইকনে ট্যাপ করুন
                                    </p>
                                    <p>
                                      ২. <strong>&ldquo;Install app&rdquo;</strong> অথবা{" "}
                                      <strong>&ldquo;Add to Home screen&rdquo;</strong> সিলেক্ট করে{" "}
                                      <strong>Install</strong> দিন।
                                    </p>
                                  </div>
                                ) : null}

                                {faqInstallStatus === "ios-guide" ? (
                                  <div className="mt-3 rounded-xl border border-cyan-300/30 bg-cyan-400/10 p-3 text-xs font-semibold leading-5 text-cyan-50 sm:text-sm">
                                    <p className="font-extrabold text-cyan-200">
                                      iPhone / iPad (Safari)-এ Add to Home Screen:
                                    </p>
                                    <p className="mt-1">
                                      ১. Safari ব্রাউজারের নিচে <strong>Share (⬆️)</strong> আইকনে ট্যাপ করুন
                                    </p>
                                    <p>
                                      ২. নিচে স্ক্রল করে <strong>&ldquo;Add to Home Screen&rdquo;</strong> সিলেক্ট করে{" "}
                                      <strong>Add</strong> দিন।
                                    </p>
                                  </div>
                                ) : null}
                              </div>
                            ) : null}
                            {isOpen && faqVideoId ? (
                              <div className="mt-3.5 max-w-2xl sm:mt-4">
                                <LandingVideo
                                  videoId={faqVideoId}
                                  title={item.video_title || "ভিডিও গাইড দেখুন"}
                                  compact
                                />
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>

          <footer className="mt-14 border-t border-white/10 pt-8 text-center text-sm text-slate-300/90 sm:mt-16 sm:pt-10">
            <p className="text-sm font-semibold leading-normal text-cyan-100/90 sm:text-base">
              কাস্টমার সাপোর্টের জন্য
            </p>

            <div className="mx-auto mt-4 flex max-w-md flex-wrap items-center justify-center gap-3 sm:gap-4">
              {[
                { name: "Facebook", src: "/logos/social/facebook.svg", href: "https://www.facebook.com/share/17SRhrV411/" },
                { name: "Instagram", src: "/logos/social/instagram.svg", href: "https://www.instagram.com/vocabspeakapp?igsh=ZnJidG5pem04eG9t" },
                { name: "WhatsApp", src: "/logos/social/whatsapp.svg", href: "https://wa.me/message/GEWPOC6N6XFQC1" },
                { name: "YouTube", src: "/logos/social/youtube.svg", href: "https://www.youtube.com/@VocabSpeak" },
              ].map((item) => (
                item.href ? (
                  <a
                    key={item.name}
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center transition hover:scale-105"
                  >
                    <img
                      src={item.src}
                      alt={`${item.name} icon`}
                      className="h-10 w-10 object-contain sm:h-11 sm:w-11 md:h-12 md:w-12"
                    />
                  </a>
                ) : (
                  <div key={item.name} className="flex items-center justify-center">
                    <img
                      src={item.src}
                      alt={`${item.name} icon`}
                      className="h-10 w-10 object-contain sm:h-11 sm:w-11 md:h-12 md:w-12"
                    />
                  </div>
                )
              ))}
            </div>

            {/* Legal & Trust Footer Links */}
            <nav
              aria-label="Legal and company links"
              className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-white/10 pt-5 text-xs font-bold text-slate-200 sm:text-sm"
            >
              <Link href="/about" className="transition hover:text-cyan-200">
                আমাদের সম্পর্কে
              </Link>
              <Link href="/terms" className="transition hover:text-cyan-200">
                শর্তাবলী
              </Link>
              <Link href="/refund" className="transition hover:text-cyan-200">
                অর্থ ফেরত নীতি
              </Link>
              <Link href="/privacy" className="transition hover:text-cyan-200">
                প্রাইভেসি পলিসি
              </Link>
            </nav>

            <p className="mt-4 font-semibold text-slate-100">
              Vocab Speak <span className="ml-1.5 rounded-full border border-cyan-300/35 bg-cyan-400/15 px-2 py-0.5 text-[11px] font-bold text-cyan-200">Version 4.5</span>
            </p>
            <p className="mt-1">© 2026 Vocab Speak. All rights reserved.</p>

            <div className="mx-auto mt-4 max-w-xl rounded-3xl border border-cyan-300/25 bg-gradient-to-b from-cyan-400/12 via-[#0d192a]/92 to-[#070b14]/98 px-4 py-4 shadow-xl shadow-black/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:px-6 sm:py-5">
              <div className="flex flex-col items-center gap-2 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-cyan-100/90 sm:text-xs">
                  Verified payment via
                </p>
                <img src="/icons/premium/medal-front-color.svg" alt="Verified" className="h-7 w-7" />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4">
                <div className="flex min-h-16 items-center justify-center rounded-2xl bg-white px-3 py-2 shadow-md shadow-black/10 sm:min-h-20 sm:px-4 sm:py-3">
                  <img
                    src="/logos/payments/bkash-logo.png"
                    alt="bKash logo"
                    className="h-7 w-auto max-w-full object-contain sm:h-8"
                  />
                </div>

                <div className="flex min-h-16 items-center justify-center rounded-2xl bg-white px-3 py-2 shadow-md shadow-black/10 sm:min-h-20 sm:px-4 sm:py-3">
                  <img
                    src="/logos/payments/nagad-logo.png"
                    alt="Nagad logo"
                    className="h-7 w-auto max-w-full object-contain sm:h-8"
                  />
                </div>
              </div>
            </div>
          </footer>
        </section>
      </main>

      <InstallAppBanner placement="landing" />
    </div>
  );
}
