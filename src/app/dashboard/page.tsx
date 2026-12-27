"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AvatarOnboardingModal from "@/components/AvatarOnboardingModal";
import InstallAppBanner from "@/components/InstallAppBanner";
import PremiumUpgradeModal from "@/components/PremiumUpgradeModal";
import PushNotificationPrompt from "@/components/PushNotificationPrompt";
import StreakModal from "@/components/StreakModal";
import { isStandaloneApp } from "@/lib/pwaInstall";
import {
  extractProfilePrefsFromUser,
  getAvatarById,
  type UserProfilePrefs,
} from "@/lib/avatarProfile";
import { getLocalStreakSync, getStudyDaysSync, syncStreakFromCloud } from "@/lib/activityTracker";
import { fetchPremiumSnapshot } from "@/lib/premium";
import { syncProgressWithCloud } from "@/lib/progressSync";
import { getSavedWordsCountSync, syncSavedWordsWithCloud } from "@/lib/savedWords";
import { getActiveWeakWordsSync, syncWeakWordsWithCloud } from "@/lib/weakWords";
import { supabase } from "@/lib/supabase";
import { trackMetaEvent } from "@/lib/metaPixel";

type StageName = "Beginner" | "Intermediate" | "Advanced" | "Exam" | "Spoken";

type StageConfig = {
  name: StageName;
  totalWords: number;
  totalLevels: number;
  unlockThreshold: number;
  dependsOn: StageName | null;
};

type PremiumState = "loading" | "free" | "premium";
type PaymentState = "pending" | "approved" | "rejected" | null;

const stages: StageConfig[] = [
  { name: "Beginner", totalWords: 200, totalLevels: 10, unlockThreshold: 0, dependsOn: null },
  { name: "Intermediate", totalWords: 300, totalLevels: 15, unlockThreshold: 5, dependsOn: "Beginner" },
  { name: "Advanced", totalWords: 300, totalLevels: 15, unlockThreshold: 0, dependsOn: "Intermediate" },
  { name: "Exam", totalWords: 600, totalLevels: 30, unlockThreshold: 0, dependsOn: null },
  { name: "Spoken", totalWords: 400, totalLevels: 40, unlockThreshold: 0, dependsOn: null },
];

const ZERO_TO_SPOKEN_TOTAL_PACKS = 20;
const REAL_LIFE_MISSIONS_TOTAL = 20;

type DashboardCache = {
  userName: string;
  premiumState: PremiumState;
  latestPaymentState: PaymentState;
  latestPaymentNote: string | null;
  isAdmin: boolean;
};

let cachedDashboard: DashboardCache | null = null;

export default function DashboardPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(() => Boolean(cachedDashboard));
  const [userName, setUserName] = useState(() => cachedDashboard?.userName ?? "");
  const [userId, setUserId] = useState("");
  const [profilePrefs, setProfilePrefs] = useState<UserProfilePrefs>({
    avatarId: "boy-1",
    learningGoal: "IELTS",
    onboardingDone: true,
  });
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [premiumState, setPremiumState] = useState<PremiumState>(() => cachedDashboard?.premiumState ?? "loading");
  const [latestPaymentState, setLatestPaymentState] = useState<PaymentState>(() => cachedDashboard?.latestPaymentState ?? null);
  const [latestPaymentNote, setLatestPaymentNote] = useState<string | null>(() => cachedDashboard?.latestPaymentNote ?? null);
  const [isAdmin, setIsAdmin] = useState(() => cachedDashboard?.isAdmin ?? false);
  const [lastStudiedTime, setLastStudiedTime] = useState<string | null>(null);
  const [weakWordsCount, setWeakWordsCount] = useState<number>(() => getActiveWeakWordsSync().length);
  const [savedWordsCount, setSavedWordsCount] = useState<number>(() => getSavedWordsCountSync());
  const [dailyStreak, setDailyStreak] = useState<number>(() => getLocalStreakSync());
  const [studyDays, setStudyDays] = useState<string[]>(() => getStudyDaysSync());
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [installBannerOpen, setInstallBannerOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  const refreshStatus = async (userId: string) => {
    try {
      // Add timeout to prevent hanging requests
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Query timeout")), 10000)
      );

      const queryPromise = Promise.all([
        supabase
          .from("profiles")
          .select("is_premium")
          .eq("id", userId)
          .maybeSingle(),
        supabase
          .from("payment_requests")
          .select("status, review_note")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("admin_users")
          .select("user_id")
          .eq("user_id", userId)
          .maybeSingle(),
      ]);

      const [{ data: profile, error: profileError }, { data: latestPayment, error: paymentError }, { data: adminRow, error: adminError }] = await Promise.race([
        queryPromise,
        timeoutPromise,
      ]) as any;

      // Handle errors gracefully
      const nextPremium: PremiumState = profileError ? "free" : profile?.is_premium ? "premium" : "free";
      const nextPaymentState: PaymentState = paymentError ? null : (latestPayment?.status as PaymentState) ?? null;
      const nextPaymentNote: string | null = paymentError ? null : latestPayment?.review_note ?? null;
      const nextIsAdmin = adminError ? false : Boolean(adminRow?.user_id);

      if (profileError) console.error("Profile error:", profileError);
      if (paymentError) console.error("Payment error:", paymentError);
      if (adminError) console.error("Admin error:", adminError);

      setPremiumState(nextPremium);
      setLatestPaymentState(nextPaymentState);
      setLatestPaymentNote(nextPaymentNote);
      setIsAdmin(nextIsAdmin);

      cachedDashboard = {
        userName: cachedDashboard?.userName ?? "",
        premiumState: nextPremium,
        latestPaymentState: nextPaymentState,
        latestPaymentNote: nextPaymentNote,
        isAdmin: nextIsAdmin,
      };
    } catch (error) {
      console.error("Error refreshing status:", error);
      // Keep existing state on error
    }
  };

  useEffect(() => {
    let mounted = true;

    const verifySession = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      if (!data.session) {
        cachedDashboard = null;
        setAuthChecked(false);
        router.replace("/login?redirect=%2Fdashboard");
        return;
      }

      const profileName =
        (data.session.user.user_metadata?.full_name as string | undefined)?.trim() ||
        (data.session.user.user_metadata?.name as string | undefined)?.trim() ||
        data.session.user.email?.split("@")[0] ||
        "User";

      setUserName(profileName);
      if (cachedDashboard) {
        cachedDashboard.userName = profileName;
      } else {
        cachedDashboard = {
          userName: profileName,
          premiumState: "loading",
          latestPaymentState: null,
          latestPaymentNote: null,
          isAdmin: false,
        };
      }

      if (!mounted) return;

      const nextUserId = data.session.user.id;
      setUserId(nextUserId);
      const prefs = extractProfilePrefsFromUser(data.session.user);
      setProfilePrefs(prefs);
      if (!prefs.onboardingDone) {
        setOnboardingOpen(true);
      }

      await refreshStatus(nextUserId);
      setAuthChecked(true);
    };

    verifySession();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        cachedDashboard = null;
        router.replace("/");
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (!authChecked) return;
    if (premiumState !== "free" || latestPaymentState === "pending" || onboardingOpen) {
      setUpgradeModalOpen(false);
      return;
    }

    const storageKey = "vocabspeak_upgrade_popup_seen_v1";
    const alreadySeen =
      typeof window !== "undefined" && window.sessionStorage.getItem(storageKey) === "1";

    if (alreadySeen) return;

    const timer = window.setTimeout(() => {
      setUpgradeModalOpen(true);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [authChecked, premiumState, latestPaymentState, onboardingOpen]);

  useEffect(() => {
    if (!authChecked) return;

    const timer = window.setInterval(async () => {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user?.id;
      if (!userId) return;
      await refreshStatus(userId);
    }, 30000); // Increased from 15000 to 30000 to reduce server load on free tier

    return () => window.clearInterval(timer);
  }, [authChecked]);

  useEffect(() => {
    if (!authChecked || typeof window === "undefined") return;
    let active = true;

    const refreshFromLocal = () => {
      // Calculate Last Studied Time
      let latestTimestamp = 0;
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key?.startsWith("study_timestamp_")) {
          const ts = parseInt(window.localStorage.getItem(key) || "0", 10);
          if (ts > latestTimestamp) latestTimestamp = ts;
        }
      }

      if (latestTimestamp > 0) {
        const lastDate = new Date(latestTimestamp);
        const now = new Date();
        const diffMs = now.getTime() - lastDate.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        let timeStr = "";
        if (diffMins < 1) timeStr = "Just now";
        else if (diffMins < 60) timeStr = `${diffMins}m ago`;
        else if (diffHours < 24) timeStr = `${diffHours}h ago`;
        else if (diffDays === 1) timeStr = "Yesterday";
        else if (diffDays < 7) timeStr = `${diffDays}d ago`;
        else timeStr = lastDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });

        setLastStudiedTime(timeStr);
      }

      const counts: Record<StageName, number> = { Beginner: 0, Intermediate: 0, Advanced: 0, Exam: 0, Spoken: 0 };
      let patternsDone = 0;
      stages.forEach((stage) => {
        if (stage.name === "Spoken") {
          for (let i = 1; i <= REAL_LIFE_MISSIONS_TOTAL; i++) {
            const mId = `mission-${i}`;
            if (window.localStorage.getItem(`completed_${mId}`) === "true") {
              counts.Spoken++;
            }
          }
          return;
        }
        for (let i = 1; i <= stage.totalLevels; i++) {
          const levelId = `${stage.name.toLowerCase()}-${i}`;
          if (
            window.localStorage.getItem(`completed_${levelId}`) === "true" ||
            window.localStorage.getItem(`speak_completed_${levelId}`) === "true"
          ) {
            counts[stage.name]++;
          }
        }
      });
      for (let i = 1; i <= ZERO_TO_SPOKEN_TOTAL_PACKS; i++) {
        const pId = `patterns-${i}`;
        if (
          window.localStorage.getItem(`completed_${pId}`) === "true" ||
          window.localStorage.getItem(`speak_completed_${pId}`) === "true"
        ) {
          patternsDone++;
        }
      }
      setCompletedCount(counts);
      setPatternsCompletedCount(patternsDone);
    };

    refreshFromLocal();
    setWeakWordsCount(getActiveWeakWordsSync().length);
    setSavedWordsCount(getSavedWordsCountSync());
    void syncProgressWithCloud().then((updated) => {
      if (active && updated) {
        refreshFromLocal();
      }
    });
    void syncWeakWordsWithCloud().then((updated) => {
      if (active && updated) {
        setWeakWordsCount(getActiveWeakWordsSync().length);
      }
    });
    void syncSavedWordsWithCloud().then((updated) => {
      if (active && updated) {
        setSavedWordsCount(getSavedWordsCountSync());
      }
    });
    void syncStreakFromCloud().then((streak) => {
      if (active) {
        setDailyStreak(streak);
        setStudyDays(getStudyDaysSync());
      }
    });

    // Silently prefetch key routes & warm premium snapshot so every click feels instant
    void fetchPremiumSnapshot();
    const routesToPrefetch = [
      "/stage/beginner",
      "/stage/intermediate",
      "/stage/advanced",
      "/stage/exam",
      "/stage/spoken",
      "/core",
      "/badges",
      "/resources/free",
      "/resources/paid",
      "/review",
      "/saved",
    ];
    for (const route of routesToPrefetch) {
      router.prefetch(route);
    }

    return () => {
      active = false;
    };
  }, [authChecked]);

  const handleLogout = async () => {
    const confirmed = window.confirm("আপনি কি লগআউট করতে চান?");
    if (!confirmed) return;

    await supabase.auth.signOut();
    router.replace("/");
  };

  const [completedCount, setCompletedCount] = useState<Record<StageName, number>>(() => {
    if (typeof window === "undefined") {
      return { Beginner: 0, Intermediate: 0, Advanced: 0, Exam: 0, Spoken: 0 };
    }

    const counts: Record<StageName, number> = { Beginner: 0, Intermediate: 0, Advanced: 0, Exam: 0, Spoken: 0 };
    stages.forEach((stage) => {
      if (stage.name === "Spoken") {
        for (let i = 1; i <= REAL_LIFE_MISSIONS_TOTAL; i++) {
          if (window.localStorage.getItem(`completed_mission-${i}`) === "true") {
            counts.Spoken++;
          }
        }
        return;
      }
      for (let i = 1; i <= stage.totalLevels; i++) {
        const levelId = `${stage.name.toLowerCase()}-${i}`;
        if (
          window.localStorage.getItem(`completed_${levelId}`) === "true" ||
          window.localStorage.getItem(`speak_completed_${levelId}`) === "true"
        ) {
          counts[stage.name]++;
        }
      }
    });
    return counts;
  });

  const [patternsCompletedCount, setPatternsCompletedCount] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    let done = 0;
    for (let i = 1; i <= ZERO_TO_SPOKEN_TOTAL_PACKS; i++) {
      const pId = `patterns-${i}`;
      if (
        window.localStorage.getItem(`completed_${pId}`) === "true" ||
        window.localStorage.getItem(`speak_completed_${pId}`) === "true"
      ) {
        done++;
      }
    }
    return done;
  });

  const stageStatus = useMemo(() => {
    return stages.map((stage) => {
      let isLocked = false;

      if (stage.name === "Advanced") {
        isLocked = typeof window !== "undefined" && window.localStorage.getItem("completed_intermediate-8") !== "true";
      } else if (stage.dependsOn) {
        const dependency = stages.find((s) => s.name === stage.dependsOn);
        if (dependency) {
          isLocked = completedCount[stage.dependsOn] < stage.unlockThreshold;
        }
      }

      const progressPercent =
        stage.name === "Spoken"
          ? ((completedCount.Spoken * 10 + patternsCompletedCount * 10) / stage.totalWords) * 100
          : (completedCount[stage.name] / stage.totalLevels) * 100;

      const stageDoneCount =
        stage.name === "Spoken" ? completedCount.Spoken + patternsCompletedCount : completedCount[stage.name];

      return { ...stage, isLocked, progressPercent, completedCount: stageDoneCount };
    });
  }, [completedCount, patternsCompletedCount]);

  const totalWordsLearned = useMemo(() => {
    return (
      completedCount.Beginner * 20 +
      completedCount.Intermediate * 20 +
      completedCount.Advanced * 20 +
      completedCount.Exam * 20 +
      completedCount.Spoken * 10 +
      patternsCompletedCount * 10
    );
  }, [completedCount, patternsCompletedCount]);

  const totalWordsTarget = useMemo(() => {
    return stages.reduce((sum, stage) => sum + stage.totalWords, 0);
  }, []);

  const unlockedBadgeCount = useMemo(() => {
    if (totalWordsTarget <= 0) return 0;
    return Math.min(10, Math.floor((totalWordsLearned / totalWordsTarget) * 10));
  }, [totalWordsLearned, totalWordsTarget]);

  const nextBadgeWordsNeeded = useMemo(() => {
    if (unlockedBadgeCount >= 10) return 0;
    const nextThreshold = Math.ceil(((unlockedBadgeCount + 1) / 10) * totalWordsTarget);
    return Math.max(0, nextThreshold - totalWordsLearned);
  }, [unlockedBadgeCount, totalWordsLearned, totalWordsTarget]);

  const stageLookup = useMemo(() => {
    const lookup = {} as Record<StageName, (typeof stageStatus)[number]>;
    stageStatus.forEach((stage) => {
      lookup[stage.name] = stage;
    });
    return lookup;
  }, [stageStatus]);

  const coreCompletedLevels =
    completedCount.Beginner + completedCount.Intermediate + completedCount.Advanced;
  const coreTotalLevels = 10 + 15 + 15;
  const coreProgressPercent = (coreCompletedLevels / coreTotalLevels) * 100;

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-100">
        <p className="text-sm">Session যাচাই হচ্ছে...</p>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-7xl px-2.5 py-4 sm:px-6 sm:py-10 lg:px-10">
        <section className="relative min-w-0 rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/80 via-slate-900/70 to-[#122531]/70 p-3 shadow-2xl shadow-black/35 backdrop-blur-xl sm:rounded-3xl sm:p-8 lg:p-10">
          <header className="relative min-w-0 border-b border-white/10 pb-5 sm:pb-6">
            {/* Symmetrical Top Utility Bar: aligns Streak, Tier & Menu cleanly across mobile & desktop */}
            <div className="mb-3.5 flex min-w-0 items-center justify-between gap-2 sm:mb-4">
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src="/logos/vocabspeak-mark.png"
                  alt="Vocab Speak"
                  className="h-6 w-auto shrink-0 object-contain sm:h-7"
                />
                <span className="hidden truncate text-xs font-extrabold uppercase tracking-[0.18em] text-cyan-200/80 sm:inline">
                  Dashboard
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {premiumState !== "loading" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setStudyDays(getStudyDaysSync());
                        setStreakModalOpen(true);
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-amber-300/45 bg-amber-400/15 px-2.5 text-[11px] font-bold text-amber-200 shadow-sm transition hover:bg-amber-400/25 cursor-pointer touch-feedback sm:h-10 sm:px-3 sm:text-xs"
                      title="মাসিক স্ট্রিক ক্যালেন্ডার দেখুন"
                    >
                      <span>🔥 {dailyStreak} দিন</span>
                      <span className="hidden sm:inline">স্ট্রিক</span>
                      <span className="text-[10px] opacity-75">▾</span>
                    </button>
                    <div
                      className="inline-flex h-9 items-center rounded-xl border px-2.5 text-[11px] font-bold sm:h-10 sm:px-3 sm:text-xs"
                      style={{
                        borderColor: premiumState === "premium" ? "rgb(16 185 129 / 0.45)" : "rgb(217 119 6 / 0.45)",
                        backgroundColor: premiumState === "premium" ? "rgb(16 185 129 / 0.15)" : "rgb(217 119 6 / 0.15)",
                        color: premiumState === "premium" ? "rgb(167 243 208)" : "rgb(254 215 170)",
                      }}
                    >
                      <span className="inline-flex items-center gap-1">
                        <img src="/icons/premium/medal-front-color.svg" alt="Premium" className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        {premiumState === "premium" ? "Premium" : "Free"}
                      </span>
                    </div>
                  </>
                ) : null}

                {/* Hamburger Menu in normal flex flow — NEVER overlaps name on any screen */}
                <div className="relative z-30">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-label="Menu"
                    aria-expanded={menuOpen}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-cyan-300/35 bg-slate-900/80 text-cyan-100 shadow-md shadow-black/30 transition hover:border-cyan-200/60 hover:bg-cyan-400/15 active:scale-95 sm:h-10 sm:w-10"
                  >
                {menuOpen ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} className="h-5 w-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} className="h-5 w-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                  </svg>
                )}
              </button>

              {menuOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
                    onClick={() => setMenuOpen(false)}
                  />
                  <nav
                    aria-label="Dashboard menu"
                    className="absolute right-0 top-12 z-50 w-64 origin-top-right rounded-2xl border border-cyan-300/30 bg-gradient-to-br from-[#0f172a]/98 via-[#142234]/98 to-[#0e262c]/98 p-2.5 shadow-2xl shadow-black/60 backdrop-blur-xl sm:top-13"
                  >
                    <div className="space-y-1">
                      <Link
                        href="/profile"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold text-cyan-100 transition hover:bg-white/10"
                      >
                        <span>👤</span>
                        <span>My Profile &amp; Analytics</span>
                      </Link>
                      <Link
                        href="/saved"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-bold text-amber-200 transition hover:bg-amber-400/15"
                      >
                        <span className="flex items-center gap-2.5">
                          <span>★</span>
                          <span>পছন্দের শব্দ</span>
                        </span>
                        <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[11px] font-extrabold text-amber-200">
                          {savedWordsCount}
                        </span>
                      </Link>
                      <Link
                        href="/"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-white/10"
                      >
                        <span>🏠</span>
                        <span>Product Page</span>
                      </Link>
                      {premiumState !== "premium" ? (
                        <Link
                          href="/payment"
                          onClick={() => {
                            setMenuOpen(false);
                            trackMetaEvent("Lead", { content_name: "Dashboard Payment CTA" });
                          }}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-cyan-100 transition hover:bg-white/10"
                        >
                          <span>💳</span>
                          <span>Upgrade to Premium</span>
                        </Link>
                      ) : null}
                      {!isStandaloneApp() ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setInstallBannerOpen(true);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-emerald-200 transition hover:bg-emerald-400/15"
                        >
                          <span>📲</span>
                          <span>অ্যাপ ইনস্টল করুন</span>
                        </button>
                      ) : null}
                    </div>

                    {isAdmin ? (
                      <>
                        <div className="my-2 border-t border-white/10" />
                        <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
                          Admin Panel
                        </p>
                        <div className="space-y-1">
                          <Link
                            href="/admin/reviews"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-400/15"
                          >
                            <span>🧾</span>
                            <span>Admin Review</span>
                          </Link>
                          <Link
                            href="/admin/users"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-rose-100 transition hover:bg-rose-400/15"
                          >
                            <span>👥</span>
                            <span>Users &amp; Access</span>
                          </Link>
                          <Link
                            href="/admin/referrals"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-400/15"
                          >
                            <span>🤝</span>
                            <span>Referral Monitor</span>
                          </Link>
                          <Link
                            href="/admin/landing"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-400/15"
                          >
                            <span>🎨</span>
                            <span>Landing CMS</span>
                          </Link>
                          <Link
                            href="/admin/resources"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-violet-100 transition hover:bg-violet-400/15"
                          >
                            <span>📂</span>
                            <span>Resources</span>
                          </Link>
                          <Link
                            href="/admin/notifications"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-400/15"
                          >
                            <span>🔔</span>
                            <span>Push Notifications</span>
                          </Link>
                          <Link
                            href="/admin/analytics"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-400/15"
                          >
                            <span>📊</span>
                            <span>Analytics</span>
                          </Link>
                        </div>
                      </>
                    ) : null}

                    <div className="my-2 border-t border-white/10" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        void handleLogout();
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-rose-200 transition hover:bg-rose-500/20"
                    >
                      <span>🚪</span>
                      <span>Logout</span>
                    </button>
                  </nav>
                </>
              ) : null}
                </div>
              </div>
            </div>

            {/* Symmetrical 2-Column Bento Header: Top & Bottom edges aligned flush on Desktop */}
            <div className="grid min-w-0 gap-4 lg:grid-cols-[1.06fr_0.94fr] lg:items-stretch lg:gap-5">
              <div className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-cyan-300/22 bg-gradient-to-br from-cyan-400/[0.08] via-slate-900/75 to-emerald-400/[0.06] p-3.5 shadow-lg shadow-black/25 sm:p-5">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-3.5 sm:gap-5">
                    <Link
                      href="/profile"
                      className="group relative shrink-0"
                      title="My Profile & Analytics"
                    >
                      <div className="h-14 w-14 overflow-hidden rounded-full border-2 border-cyan-300/80 bg-slate-900 shadow-[0_0_24px_rgba(34,211,238,0.35)] transition group-hover:scale-105 sm:h-20 sm:w-20 lg:h-[88px] lg:w-[88px]">
                        <img
                          src={getAvatarById(profilePrefs.avatarId).src}
                          alt={userName || "Profile"}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </Link>

                    <div className="min-w-0 flex-1">
                      <h1 className="mt-0 truncate text-lg font-extrabold leading-tight sm:text-3xl">
                        <span className="mt-0 block truncate text-emerald-300">{userName}</span>
                      </h1>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:mt-2">
                        <span className="inline-flex items-center rounded-full border border-emerald-300/40 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100 sm:text-xs">
                          🎯 {profilePrefs.learningGoal}
                        </span>
                        <span className="rounded-full border border-white/20 bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-semibold text-slate-100 sm:text-xs">
                          {premiumState === "loading" ? "Checking..." : premiumState === "premium" ? "Premium" : "Free"}
                        </span>
                        {isAdmin ? (
                          <span className="rounded-full border border-amber-300/45 bg-amber-300/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100 sm:text-xs">
                            Admin
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Symmetrical 2-Card Bento Row matching the right-side stats cards */}
                <div className="grid min-w-0 grid-cols-2 gap-2 border-t border-white/10 pt-3.5 sm:gap-3">
                  <Link
                    href="/profile"
                    className="group flex min-w-0 flex-col justify-between rounded-xl border border-cyan-300/30 bg-slate-950/45 p-2.5 transition hover:border-cyan-200/60 hover:bg-cyan-400/10 sm:p-3.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[10px] font-bold text-cyan-200 sm:text-xs">My Profile</span>
                      <span className="shrink-0 text-xs font-extrabold text-cyan-300 transition-transform group-hover:translate-x-0.5">→</span>
                    </div>
                    <p className="mt-1 truncate text-xs font-extrabold text-white sm:mt-1.5 sm:text-base">
                      অ্যানালিটিক্স দেখুন
                    </p>
                    <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-300 sm:text-[11px]">
                      হিস্ট্রি ও শেয়ার কার্ড
                    </p>
                  </Link>

                  <Link
                    href="/profile"
                    className="group flex min-w-0 flex-col justify-between rounded-xl border border-emerald-300/28 bg-slate-950/45 p-2.5 transition hover:border-emerald-200/55 hover:bg-emerald-400/10 sm:p-3.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[10px] font-bold text-emerald-200 sm:text-xs">মোট প্রগ্রেস</span>
                      <span className="shrink-0 text-[11px] font-extrabold text-emerald-300 sm:text-xs">
                        {Math.round((totalWordsLearned / totalWordsTarget) * 100)}%
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-extrabold text-white sm:mt-1.5 sm:text-base">
                      {totalWordsLearned} / {totalWordsTarget} শব্দ
                    </p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10 sm:mt-2">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-400 transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.round((totalWordsLearned / totalWordsTarget) * 100))}%` }}
                      />
                    </div>
                  </Link>
                </div>
              </div>

              <div className="flex min-w-0 flex-col justify-between gap-3.5">
                <div className="relative flex flex-1 flex-col justify-center overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-cyan-300/10 via-white/5 to-emerald-300/10 p-3 shadow-lg shadow-black/20 sm:p-4">
                  <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-cyan-300/20 blur-2xl" />
                  <div className="absolute -bottom-8 -left-8 h-20 w-20 rounded-full bg-emerald-300/20 blur-2xl" />

                  <div className="relative grid min-w-0 grid-cols-3 gap-2 text-center text-[10px] leading-tight sm:gap-3.5 sm:text-xs">
                    <div className="flex min-w-0 flex-col items-center justify-center rounded-xl border border-cyan-200/20 bg-gradient-to-br from-cyan-300/12 to-slate-900/65 px-2 py-2.5 shadow-lg shadow-black/20 sm:px-3 sm:py-3.5">
                      <img src="/icons/premium/star-front-premium.svg" alt="Words learned" className="h-5 w-5 sm:h-6 sm:w-6" />
                      <p className="mt-1.5 truncate text-slate-100">Words</p>
                      <p className="mt-1 text-base font-extrabold text-emerald-200 sm:text-xl">{totalWordsLearned}</p>
                    </div>
                    <div className="flex min-w-0 flex-col items-center justify-center rounded-xl border border-emerald-200/20 bg-gradient-to-br from-emerald-300/10 to-slate-900/65 px-2 py-2.5 shadow-lg shadow-black/20 sm:px-3 sm:py-3.5">
                      <img src="/icons/premium/clock-front-premium.svg" alt="Last studied" className="h-5 w-5 sm:h-6 sm:w-6" />
                      <p className="mt-1.5 truncate text-slate-100">Last Studied</p>
                      <p className="mt-1 truncate text-xs font-extrabold text-violet-100 sm:text-lg">{lastStudiedTime ?? "Never"}</p>
                    </div>
                    <Link href="/badges" className="flex min-w-0 flex-col items-center justify-center rounded-xl border border-cyan-200/20 bg-gradient-to-br from-cyan-300/12 to-slate-900/65 px-2 py-2.5 shadow-lg shadow-black/20 transition hover:border-cyan-100 hover:from-cyan-300/20 sm:px-3 sm:py-3.5">
                      <img src="/icons/premium/trophy-front-premium.svg" alt="Badges" className="h-5 w-5 sm:h-6 sm:w-6" />
                      <p className="mt-1.5 truncate text-slate-100">Badges</p>
                      <p className="mt-1 text-base font-extrabold text-amber-100 sm:text-xl">{unlockedBadgeCount}/10</p>
                      <p className="mt-0.5 truncate text-[9px] text-slate-300 sm:text-[10px]">{nextBadgeWordsNeeded > 0 ? `${nextBadgeWordsNeeded} left` : "All unlocked"}</p>
                    </Link>
                  </div>
                </div>
                {premiumState === "free" && latestPaymentState !== "pending" ? (
                  <div className="rounded-xl border border-amber-300/40 bg-gradient-to-r from-amber-400/14 via-cyan-400/12 to-emerald-400/12 px-4 py-3 text-center shadow-md shadow-black/20">
                    <p className="text-xs font-bold text-amber-100">
                      ⚡ সব ১০০+ লেভেল ও ২০০০+ শব্দ — পেমেন্টেই ইনস্ট্যান্ট আনলক
                    </p>
                    <Link
                      href="/payment"
                      onClick={() => trackMetaEvent("Lead", { content_name: "Dashboard Go To Payment" })}
                      className="mt-2 inline-flex rounded-lg bg-gradient-to-r from-amber-300 to-emerald-300 px-4 py-1.5 text-xs font-extrabold text-[#0f0f1a] transition hover:brightness-105"
                    >
                      প্রিমিয়াম আনলক করুন →
                    </Link>
                  </div>
                ) : null}
                {premiumState !== "premium" && latestPaymentState === "pending" && (
                  <div className="rounded-xl border border-amber-300/45 bg-amber-300/15 px-4 py-3 text-center text-xs text-amber-200">
                    <p className="font-semibold">⏳ Payment Processing</p>
                    {latestPaymentNote && <p className="mt-1 text-[11px]">{latestPaymentNote}</p>}
                  </div>
                )}
                {premiumState !== "premium" && latestPaymentState === "rejected" && (
                  <div className="rounded-xl border border-rose-300/45 bg-rose-300/15 px-4 py-3 text-center text-xs text-rose-200">
                    <p className="font-semibold">❌ Payment Rejected</p>
                    {latestPaymentNote && <p className="mt-1 text-[11px]">{latestPaymentNote}</p>}
                  </div>
                )}
              </div>
            </div>
          </header>

          <PushNotificationPrompt variant="banner" />

          <div className={`mt-5 grid min-w-0 gap-3 ${weakWordsCount > 0 ? "lg:grid-cols-2" : "grid-cols-1"}`}>
            {weakWordsCount > 0 ? (
              <Link
                href="/review"
                className="flex min-w-0 flex-col gap-3 rounded-2xl border border-rose-300/35 bg-gradient-to-r from-rose-500/14 via-amber-400/10 to-slate-900/80 p-3.5 shadow-lg shadow-black/20 transition hover:border-rose-200/60 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                    Smart Mistake Review
                  </p>
                  <p className="mt-0.5 text-base font-extrabold text-white">
                    🎯 {weakWordsCount}টি কঠিন শব্দ রিভিশনের অপেক্ষায়
                  </p>
                  <p className="mt-0.5 text-xs text-slate-300">
                    ভুল হওয়া শব্দগুলো আগে ক্লিয়ার করুন।
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-4 py-2 text-xs font-extrabold text-[#0f0f1a]">
                  প্র্যাকটিস করুন →
                </span>
              </Link>
            ) : null}

            <Link
              href="/saved"
              className="flex min-w-0 flex-col gap-3 rounded-2xl border border-amber-300/35 bg-gradient-to-r from-amber-400/14 via-cyan-400/8 to-slate-900/80 p-3.5 shadow-lg shadow-black/20 transition hover:border-amber-200/65 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Saved Words • ফেভারিট লিস্ট
                </p>
                <p className="mt-0.5 text-base font-extrabold text-white">
                  ★ পছন্দের শব্দ{" "}
                  <span className="ml-1 inline-flex rounded-full border border-amber-300/45 bg-amber-400/20 px-2 py-0.5 text-xs font-extrabold text-amber-200 align-middle">
                    {savedWordsCount}টি
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-slate-300">
                  {savedWordsCount > 0
                    ? "সেভ করা শব্দের উচ্চারণ, Synonym ও Antonym এক ক্লিকে দেখুন।"
                    : "যেকোনো লেভেলে ☆ সেভ ট্যাপ করে পছন্দের শব্দের লিস্ট বানান।"}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-amber-400/20 px-4 py-2 text-xs font-extrabold text-amber-100 transition hover:bg-amber-400/30">
                লিস্ট দেখুন →
              </span>
            </Link>
          </div>

          <div className="mt-5 grid min-w-0 grid-cols-1 gap-3.5 sm:mt-6 sm:gap-4 lg:grid-cols-3">
            {/* 1. Basic Spoken English */}
            <Link
              href="/stage/spoken"
              className="group flex min-w-0 flex-col justify-between rounded-2xl border border-emerald-300/35 bg-gradient-to-br from-emerald-300/16 via-[#214044]/90 to-[#1f3837]/95 p-5 shadow-xl shadow-black/20 transition hover:border-emerald-200 hover:from-emerald-300/24 hover:to-[#214245] sm:p-6"
            >
              <div>
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-emerald-300/40 bg-[#10262A] shadow-lg shadow-emerald-950/50 transition-transform duration-300 group-hover:scale-105 sm:h-16 sm:w-16">
                    <img
                      src="/icons/tracks/spoken-track.jpg?v=2"
                      alt="Basic Spoken English"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <span className="shrink-0 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
                    01 · Spoken
                  </span>
                </div>

                <h2 className="break-words text-xl font-extrabold text-emerald-100 sm:text-2xl">
                  Basic Spoken English
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
                  ২০টি প্যাটার্ন প্যাক ও ২০টি রিয়েল-লাইফ মিশন
                </p>
              </div>

              <div className="mt-5">
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-100">
                    <p>Progress</p>
                    <p>{Math.round(stageLookup.Spoken?.progressPercent ?? 0)}%</p>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-200/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-cyan-300 transition-all"
                      style={{ width: `${stageLookup.Spoken?.progressPercent ?? 0}%` }}
                    />
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-emerald-300/45 bg-emerald-300/15 px-4 py-2.5 text-center text-sm font-semibold text-emerald-100 transition group-hover:bg-emerald-300/25">
                  শুরু করুন
                </div>
              </div>
            </Link>

            {/* 2. IELTS • ADMISSION • SAT */}
            <Link
              href="/core"
              className="group flex min-w-0 flex-col justify-between rounded-2xl border border-cyan-200/35 bg-gradient-to-br from-cyan-300/18 via-[#2a3546]/90 to-[#1f2a38]/95 p-5 shadow-xl shadow-black/20 transition hover:border-cyan-100 hover:from-cyan-300/24 hover:to-[#24354a] sm:p-6"
            >
              <div>
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-cyan-300/40 bg-[#132232] shadow-lg shadow-cyan-950/50 transition-transform duration-300 group-hover:scale-105 sm:h-16 sm:w-16">
                    <img
                      src="/icons/tracks/academic-track.jpg"
                      alt="IELTS Admission SAT"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <span className="shrink-0 rounded-full border border-cyan-300/35 bg-cyan-400/15 px-2.5 py-1 text-[11px] font-bold text-cyan-100">
                    02 · Academic
                  </span>
                </div>

                <h2 className="break-words text-xl font-extrabold text-white sm:text-2xl">
                  IELTS • ADMISSION • SAT
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
                  Beginner, Intermediate, Advanced • 800 words
                </p>
              </div>

              <div className="mt-5">
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-100">
                    <p>Progress</p>
                    <p>{Math.round(coreProgressPercent)}%</p>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-200/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all"
                      style={{ width: `${coreProgressPercent}%` }}
                    />
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-white/25 bg-white/15 px-4 py-2.5 text-center text-sm font-semibold text-cyan-100 transition group-hover:bg-white/22">
                  শুরু করুন
                </div>
              </div>
            </Link>

            {/* 3. JOB • ADMISSION • GRE */}
            <Link
              href="/stage/exam"
              className="group flex min-w-0 flex-col justify-between rounded-2xl border border-amber-300/35 bg-gradient-to-br from-amber-300/18 via-[#3d382c]/90 to-[#252a2d]/95 p-5 shadow-xl shadow-black/20 transition hover:border-amber-200 hover:from-amber-300/24 hover:to-[#2a3236] sm:p-6"
            >
              <div>
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-amber-300/40 bg-[#262119] shadow-lg shadow-amber-950/50 transition-transform duration-300 group-hover:scale-105 sm:h-16 sm:w-16">
                    <img
                      src="/icons/tracks/career-track.jpg?v=2"
                      alt="Job Admission GRE"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <span className="shrink-0 rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                    03 · Career
                  </span>
                </div>

                <h2 className="break-words text-xl font-extrabold text-amber-200 sm:text-2xl">
                  JOB • ADMISSION • GRE
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
                  BCS, Job &amp; competitive exam track • 600 words
                </p>
              </div>

              <div className="mt-5">
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-100">
                    <p>Progress</p>
                    <p>{Math.round(stageLookup.Exam?.progressPercent ?? 0)}%</p>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-200/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-all"
                      style={{ width: `${stageLookup.Exam?.progressPercent ?? 0}%` }}
                    />
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-amber-300/45 bg-amber-300/15 px-4 py-2.5 text-center text-sm font-semibold text-amber-100 transition group-hover:bg-amber-300/25">
                  শুরু করুন
                </div>
              </div>
            </Link>
          </div>

          {/* Dedicated IELTS Hub (IELTS 1000 Band 8.0 Vocab + 30 Computer-Delivered Mock Tests) */}
          <div className="mt-4 rounded-2xl border border-cyan-300/35 bg-gradient-to-r from-cyan-400/14 via-slate-900/90 to-emerald-400/14 p-4 shadow-xl shadow-black/25 sm:mt-5 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-300/45 bg-emerald-400/20 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-200">
                DEDICATED IELTS ZONE
              </span>
              <span className="text-[11px] font-bold text-cyan-200">
                Reading · Listening · Writing · Speaking
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-extrabold text-white sm:text-xl">
              🎓 Complete IELTS Preparation Hub
            </h2>
            <p className="mt-0.5 text-xs font-medium text-slate-300 sm:text-sm">
              ১,০০০ ভেরিফায়েড Band 8.0 ভোকাবুলারি + ৩০টি আসল Computer-Delivered IELTS Mock Test।
            </p>

            <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Link
                href="/ielts-vocab"
                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-4 py-3 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-400/25 sm:text-sm"
              >
                <span>🎯 IELTS 1000 Band 8.0 Vocab</span>
                <span>→</span>
              </Link>
              <Link
                href="/ielts-mock"
                className="flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-3 text-xs font-extrabold text-[#0f0f1a] shadow-md transition hover:brightness-110 sm:text-sm"
              >
                <span>💻 30 IELTS Mock Tests (CDI)</span>
                <span>→</span>
              </Link>
            </div>
          </div>

          <div className="mt-8 border-t border-white/10 pt-8">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-100">📚 Resources</h3>
              <div className="flex items-center gap-3">
                <a
                  href="https://www.facebook.com/share/17SRhrV411/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Share on Facebook"
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-slate-100 hover:bg-white/10 transition"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                    <path d="M22 12C22 6.477 17.523 2 12 2S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.877v-6.99H7.898v-2.887h2.54V9.797c0-2.507 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.242 0-1.63.771-1.63 1.562v1.875h2.773l-.443 2.887h-2.33V21.88C18.343 21.128 22 16.991 22 12z" fill="currentColor"/>
                  </svg>
                  <span>Share</span>
                </a>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Link
                href="/resources/free"
                className="rounded-2xl border border-cyan-300/35 bg-gradient-to-br from-cyan-300/18 via-[#2a3546]/90 to-[#1f2a38]/95 p-5 shadow-xl shadow-black/20 transition hover:border-cyan-100 hover:from-cyan-300/24 hover:to-[#24354a]"
              >
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/35 bg-cyan-300/12 shadow-lg shadow-cyan-300/10">
                  <img src="/icons/premium/fav-folder-front-premium.svg" alt="Free Resources" className="h-7 w-7" />
                </div>
                <h3 className="text-xl font-bold text-cyan-200">🎁 Free Resources</h3>
                <p className="mt-2 text-sm text-slate-300">বিনামূল্যে PDF এবং ebook সংগ্রহ</p>
                <div className="mt-4 rounded-lg border border-cyan-300/45 bg-cyan-300/15 px-4 py-2.5 text-center text-sm font-semibold text-cyan-100">
                  Download Now
                </div>
              </Link>

              <Link
                href={premiumState === "premium" ? "/resources/paid" : "/payment?redirect=%2Fresources%2Fpaid"}
                onClick={() => {
                  if (premiumState !== "premium") {
                    trackMetaEvent("Lead", { content_name: "Dashboard Paid Resources Redirect to Payment" });
                  }
                }}
                className="rounded-2xl border border-amber-300/35 bg-gradient-to-br from-amber-300/18 via-[#3d382c]/90 to-[#252a2d]/95 p-5 shadow-xl shadow-black/20 transition hover:border-amber-200 hover:from-amber-300/24 hover:to-[#2a3236]"
              >
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/12 shadow-lg shadow-amber-300/10">
                  <img src="/icons/premium/trophy-front-premium.svg" alt="Premium Resources" className="h-7 w-7" />
                </div>
                <h3 className="text-xl font-bold text-amber-200">Premium Resources</h3>
                <p className="mt-2 text-sm text-slate-300">প্রিমিয়াম সদস্যদের জন্য বিশেষ সামগ্রী</p>
                <div className="mt-4 rounded-lg border border-amber-300/45 bg-amber-300/15 px-4 py-2.5 text-center text-sm font-semibold text-amber-100">
                  {premiumState === "premium" ? "Access Now" : "Upgrade for Access"}
                </div>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <StreakModal
        open={streakModalOpen}
        onClose={() => setStreakModalOpen(false)}
        currentStreak={dailyStreak}
        studyDays={studyDays}
      />

      {userId ? (
        <AvatarOnboardingModal
          open={onboardingOpen}
          userId={userId}
          userName={userName}
          initialPrefs={profilePrefs}
          mode="onboarding"
          onSaved={(nextPrefs) => {
            setProfilePrefs(nextPrefs);
            setOnboardingOpen(false);
          }}
        />
      ) : null}
      <InstallAppBanner
        placement="dashboard"
        forceOpen={installBannerOpen}
        onForceClose={() => setInstallBannerOpen(false)}
      />

      <PremiumUpgradeModal
        open={upgradeModalOpen}
        onClose={() => {
          setUpgradeModalOpen(false);
          try {
            window.sessionStorage.setItem("vocabspeak_upgrade_popup_seen_v1", "1");
          } catch {
            // ignore
          }
        }}
      />
    </div>
  );
}
