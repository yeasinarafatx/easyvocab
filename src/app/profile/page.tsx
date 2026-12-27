"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import AvatarOnboardingModal from "@/components/AvatarOnboardingModal";
import ProfileShareModal from "@/components/ProfileShareModal";
import PersonalNoteBannerAndModal from "@/components/PersonalNoteBannerAndModal";
import PushNotificationPrompt from "@/components/PushNotificationPrompt";
import {
  extractProfilePrefsFromUser,
  getAvatarById,
  resolveUserAvatarSrc,
  type UserProfilePrefs,
} from "@/lib/avatarProfile";
import { getLocalStreakSync, getStudyDaysSync, syncStreakFromCloud } from "@/lib/activityTracker";
import { formatBand } from "@/lib/ieltsMock";
import {
  getLocalIeltsAttemptsSync,
  syncIeltsAttemptsWithCloud,
  type IeltsMockAttempt,
} from "@/lib/ieltsMockProgress";
import { fetchPremiumSnapshot } from "@/lib/premium";
import { syncProgressWithCloud } from "@/lib/progressSync";
import { supabase } from "@/lib/supabase";
import { getActiveWeakWordsSync, syncWeakWordsWithCloud } from "@/lib/weakWords";

type StageKey = "patterns" | "mission" | "beginner" | "intermediate" | "advanced" | "exam";

type StageMeta = {
  key: StageKey;
  title: string;
  subtitle: string;
  totalLevels: number;
  wordsPerLevel: number;
  href: string;
  accent: string;
  barClass: string;
};

const STAGES: StageMeta[] = [
  {
    key: "patterns",
    title: "Zero to Spoken",
    subtitle: "২০টি মূল স্পোকেন প্যাটার্ন",
    totalLevels: 20,
    wordsPerLevel: 10,
    href: "/stage/spoken",
    accent: "text-emerald-200",
    barClass: "from-emerald-400 to-cyan-400",
  },
  {
    key: "mission",
    title: "Real-Life Missions",
    subtitle: "২০টি বাস্তব রোলপ্লে মিশন",
    totalLevels: 20,
    wordsPerLevel: 10,
    href: "/stage/spoken",
    accent: "text-teal-200",
    barClass: "from-teal-400 to-emerald-400",
  },
  {
    key: "beginner",
    title: "Beginner",
    subtitle: "দৈনন্দিন মৌলিক শব্দ",
    totalLevels: 10,
    wordsPerLevel: 20,
    href: "/stage/beginner",
    accent: "text-cyan-200",
    barClass: "from-cyan-400 to-emerald-400",
  },
  {
    key: "intermediate",
    title: "Intermediate",
    subtitle: "একাডেমিক ও ব্যবহারিক শব্দ",
    totalLevels: 15,
    wordsPerLevel: 20,
    href: "/stage/intermediate",
    accent: "text-sky-200",
    barClass: "from-sky-400 to-cyan-400",
  },
  {
    key: "advanced",
    title: "Advanced",
    subtitle: "উচ্চতর ভোকাবুলারি",
    totalLevels: 15,
    wordsPerLevel: 20,
    href: "/stage/advanced",
    accent: "text-indigo-200",
    barClass: "from-indigo-400 to-cyan-400",
  },
  {
    key: "exam",
    title: "Job · BCS · GRE",
    subtitle: "প্রতিযোগিতামূলক পরীক্ষার শব্দ",
    totalLevels: 30,
    wordsPerLevel: 20,
    href: "/stage/exam",
    accent: "text-amber-200",
    barClass: "from-amber-400 to-orange-400",
  },
];

type RecentHistoryItem = {
  levelId: string;
  stage: string;
  levelNumber: string;
  timestamp: number;
};

function formatRelativeBn(ts: number): string {
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "এইমাত্র";
  if (mins < 60) return `${mins} মিনিট আগে`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ঘণ্টা আগে`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "গতকাল";
  if (days < 7) return `${days} দিন আগে`;
  return new Date(ts).toLocaleDateString("bn-BD", { day: "numeric", month: "short" });
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "••••••••";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}••••@${domain}`;
}

function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function ProfilePage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [userId, setUserId] = useState("");
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [isPremium, setIsPremium] = useState(false);
  const [prefs, setPrefs] = useState<UserProfilePrefs>({
    avatarId: "boy-1",
    learningGoal: "IELTS",
    onboardingDone: true,
  });
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false);
  const [avatarTick, setAvatarTick] = useState(0);
  const [showEmail, setShowEmail] = useState(false);

  const [completedByStage, setCompletedByStage] = useState<Record<StageKey, number>>({
    patterns: 0,
    mission: 0,
    beginner: 0,
    intermediate: 0,
    advanced: 0,
    exam: 0,
  });
  const [speakCompletedLevels, setSpeakCompletedLevels] = useState(0);
  const [extraPacksDone, setExtraPacksDone] = useState(0);
  const [activeWeakCount, setActiveWeakCount] = useState(() => getActiveWeakWordsSync().length);
  const [masteredWeakCount, setMasteredWeakCount] = useState(0);
  const [streak, setStreak] = useState(() => getLocalStreakSync());
  const [studyDays, setStudyDays] = useState<string[]>(() => getStudyDaysSync());
  const [recentHistory, setRecentHistory] = useState<RecentHistoryItem[]>([]);
  const [ieltsAttempts, setIeltsAttempts] = useState<IeltsMockAttempt[]>(() =>
    getLocalIeltsAttemptsSync()
  );

  const readLocalProgress = () => {
    if (typeof window === "undefined") return;

    const counts: Record<StageKey, number> = {
      patterns: 0,
      mission: 0,
      beginner: 0,
      intermediate: 0,
      advanced: 0,
      exam: 0,
    };
    let speakCount = 0;

    STAGES.forEach((stage) => {
      for (let i = 1; i <= stage.totalLevels; i++) {
        const lid = `${stage.key}-${i}`;
        const isDone =
          window.localStorage.getItem(`completed_${lid}`) === "true" ||
          window.localStorage.getItem(`speak_completed_${lid}`) === "true";
        if (isDone) {
          counts[stage.key]++;
        }
        if (window.localStorage.getItem(`speak_completed_${lid}`) === "true") {
          speakCount++;
        }
      }
    });

    const history: RecentHistoryItem[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key?.startsWith("study_timestamp_")) continue;
      const levelId = key.replace("study_timestamp_", "");
      const ts = parseInt(window.localStorage.getItem(key) || "0", 10);
      if (!ts || !levelId.includes("-")) continue;
      const [stage, num] = levelId.split("-");
      if (!stage || !num || stage === "demo") continue;
      history.push({ levelId, stage, levelNumber: num, timestamp: ts });
    }
    history.sort((a, b) => b.timestamp - a.timestamp);

    let mastered = 0;
    try {
      const rawWeak = window.localStorage.getItem("vocabspeak_weak_words_v1");
      if (rawWeak) {
        const parsed = JSON.parse(rawWeak) as Record<string, { mastered?: boolean }>;
        mastered = Object.values(parsed).filter((w) => w?.mastered).length;
      }
    } catch {
      // ignore parse errors
    }

    let extraDone = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith("completed_ieltsvocab_") || k.startsWith("completed_bdexam_")) &&
        window.localStorage.getItem(k) === "true"
      ) {
        extraDone++;
      }
    }

    setCompletedByStage(counts);
    setSpeakCompletedLevels(speakCount);
    setExtraPacksDone(extraDone);
    setRecentHistory(history.slice(0, 6));
    setActiveWeakCount(getActiveWeakWordsSync().length);
    setMasteredWeakCount(mastered);
  };

  useEffect(() => {
    let active = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (!data.session) {
        router.replace("/login?redirect=%2Fprofile");
        return;
      }

      const user = data.session.user;
      setUserId(user.id);
      setUserEmail(user.email ?? "");
      setUserName(
        (user.user_metadata?.full_name as string | undefined)?.trim() ||
          (user.user_metadata?.name as string | undefined)?.trim() ||
          user.email?.split("@")[0] ||
          "Learner"
      );
      setPrefs(extractProfilePrefsFromUser(user));
      readLocalProgress();
      setAuthChecked(true);

      void fetchPremiumSnapshot().then((snap) => {
        if (active) setIsPremium(snap.isPremium);
      });
      void syncProgressWithCloud().then((updated) => {
        if (active && updated) readLocalProgress();
      });
      void syncWeakWordsWithCloud().then(() => {
        if (active) readLocalProgress();
      });
      void syncStreakFromCloud().then((syncedStreak) => {
        if (active) {
          setStreak(syncedStreak);
          setStudyDays(getStudyDaysSync());
        }
      });
      void syncIeltsAttemptsWithCloud().then((merged) => {
        if (active) setIeltsAttempts(merged);
      });
    };

    void init();
    return () => {
      active = false;
    };
  }, [router]);

  const totalLevels = STAGES.reduce((sum, s) => sum + s.totalLevels, 0);
  const totalWordsTarget = STAGES.reduce((sum, s) => sum + s.totalLevels * s.wordsPerLevel, 0);

  const completedLevels = useMemo(
    () => STAGES.reduce((sum, s) => sum + completedByStage[s.key], 0) + extraPacksDone,
    [completedByStage, extraPacksDone]
  );

  const learnedWords = useMemo(
    () =>
      STAGES.reduce((sum, s) => sum + completedByStage[s.key] * s.wordsPerLevel, 0) +
      extraPacksDone * 10,
    [completedByStage, extraPacksDone]
  );
  const nextMilestoneTarget = useMemo(() => {
    const tiers = [50, 100, 250, 500, 750, 1000, 1500, 2000, 3000, 4000];
    return tiers.find((t) => learnedWords < t) ?? tiers[tiers.length - 1];
  }, [learnedWords]);
  const milestoneRemaining = Math.max(0, nextMilestoneTarget - learnedWords);
  const overallPercent = Math.min(100, Math.round((learnedWords / nextMilestoneTarget) * 100));

  const improvementPercent = useMemo(() => {
    const totalWeakTracked = activeWeakCount + masteredWeakCount;
    if (totalWeakTracked > 0) {
      const weakRecovery = (masteredWeakCount / totalWeakTracked) * 100;
      const speakBonus =
        completedLevels > 0 ? Math.min(100, (speakCompletedLevels / completedLevels) * 100) : 0;
      return Math.round(weakRecovery * 0.65 + speakBonus * 0.35);
    }
    if (completedLevels > 0) {
      const speakRatio = Math.min(100, Math.round((speakCompletedLevels / completedLevels) * 100));
      return Math.max(overallPercent, Math.round((overallPercent + speakRatio) / 2));
    }
    return 0;
  }, [activeWeakCount, masteredWeakCount, completedLevels, speakCompletedLevels, overallPercent]);

  const last14Days = useMemo(() => {
    const set = new Set(studyDays);
    const today = new Date();
    const list: Array<{ key: string; dayNum: number; studied: boolean; isToday: boolean }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = getLocalDateKey(d);
      list.push({
        key,
        dayNum: d.getDate(),
        studied: set.has(key),
        isToday: i === 0,
      });
    }
    return list;
  }, [studyDays]);

  const activeAvatar = getAvatarById(prefs.avatarId);
  const activeAvatarSrc = useMemo(
    () => {
      void avatarTick;
      return resolveUserAvatarSrc(userId, prefs.avatarId);
    },
    [userId, prefs.avatarId, avatarTick]
  );
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (overallPercent / 100) * ringCircumference;

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-100">
        <p className="text-sm font-semibold text-slate-300">প্রোফাইল লোড হচ্ছে...</p>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-5xl px-3 py-5 sm:px-6 sm:py-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200/25 bg-white/[0.06] px-3.5 py-2 text-xs font-bold text-cyan-100 transition hover:bg-white/[0.12] sm:text-sm"
          >
            ← Dashboard
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-3.5 py-2 text-xs font-extrabold text-[#0f0f1a] shadow-md shadow-cyan-500/20 transition hover:brightness-110 sm:text-sm"
            >
              📤 প্রগ্রেস শেয়ার
            </button>
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-300/35 bg-cyan-400/12 px-3 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/20 sm:text-sm"
            >
              ✏️ অ্যাভাটার
            </button>
          </div>
        </div>

        {/* Profile Hero Card: Avatar + Identity + Overall Circular Progress */}
        <section className="rounded-3xl border border-cyan-300/25 bg-gradient-to-br from-slate-900/90 via-[#152233]/92 to-[#102930]/88 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-7">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                className="group relative shrink-0 cursor-pointer"
                title="অ্যাভাটার পরিবর্তন করুন"
              >
                <div className="h-20 w-20 overflow-hidden rounded-full border-2 border-cyan-300/75 bg-slate-900 shadow-[0_0_24px_rgba(34,211,238,0.32)] transition group-hover:scale-105 sm:h-24 sm:w-24">
                  <img
                    src={activeAvatarSrc}
                    alt={userName}
                    className="h-full w-full object-cover"
                  />
                </div>
                <span className="absolute -bottom-1 right-0 rounded-full border border-slate-900 bg-cyan-300 px-2 py-0.5 text-[10px] font-extrabold text-[#0f0f1a]">
                  বদলান
                </span>
              </button>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <h1 className="truncate text-2xl font-extrabold text-white sm:text-3xl">
                    {userName}
                  </h1>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                      isPremium
                        ? "border border-amber-300/50 bg-amber-400/20 text-amber-200"
                        : "border border-cyan-300/35 bg-cyan-400/12 text-cyan-100"
                    }`}
                  >
                    {isPremium ? "👑 Premium" : "Free Plan"}
                  </span>
                </div>

                {userEmail ? (
                  <div className="mt-1 flex items-center justify-center gap-1.5 sm:justify-start">
                    <p className="truncate text-xs font-semibold text-slate-300 sm:text-sm">
                      {showEmail ? userEmail : maskEmail(userEmail)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowEmail((prev) => !prev)}
                      aria-label={showEmail ? "ইমেইল লুকান" : "ইমেইল দেখান"}
                      title={showEmail ? "ইমেইল লুকান" : "ইমেইল দেখান"}
                      className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-white/[0.06] text-slate-200 transition hover:border-cyan-300/45 hover:bg-white/15"
                    >
                      {showEmail ? (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-3.5 w-3.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-3.5 w-3.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                        </svg>
                      )}
                    </button>
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-emerald-400/12 px-3 py-1 text-xs font-bold text-emerald-100">
                    🎯 টার্গেট: {prefs.learningGoal}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/12 px-3 py-1 text-xs font-bold text-amber-200">
                    🔥 {streak} দিন স্ট্রিক
                  </span>
                </div>

                <PersonalNoteBannerAndModal showPopup={false} className="mt-2.5 max-w-md" />
              </div>
            </div>

            {/* Circular Milestone Mastery Ring (Clickable -> Opens Milestone Roadmap) */}
            <button
              type="button"
              onClick={() => setMilestoneModalOpen(true)}
              className="flex cursor-pointer items-center gap-3 rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/16 via-[#0d192a]/94 to-[#070b14]/98 px-4 py-3 text-left shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:border-cyan-200/75"
            >
              <div className="relative flex h-20 w-20 items-center justify-center">
                <svg className="h-20 w-20 -rotate-90" viewBox="0 0 90 90">
                  <circle
                    cx="45"
                    cy="45"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(148,163,184,0.2)"
                    strokeWidth="7"
                  />
                  <circle
                    cx="45"
                    cy="45"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#profileMasteryGrad)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                  <defs>
                    <linearGradient id="profileMasteryGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#67e8f9" />
                      <stop offset="100%" stopColor="#34d399" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="absolute text-base font-extrabold text-white">
                  {overallPercent}%
                </span>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                  পরবর্তী মাইলস্টোন ▾
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-white">
                  {learnedWords} / {nextMilestoneTarget} শব্দ
                </p>
                <p className="text-[11px] font-semibold text-emerald-300">
                  {milestoneRemaining > 0 ? `আর ${milestoneRemaining} শব্দ বাকি` : "সব মাইলস্টোন সম্পন্ন"}
                </p>
              </div>
            </button>
          </div>

          {/* 4 Core Analytics Cards (Top-Lit Obsidian Glass) */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <div className="rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-cyan-400/18 to-[#070b14]/96 p-3.5 shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:p-4">
              <p className="text-[11px] font-bold text-cyan-200 sm:text-xs">শেখা হয়েছে</p>
              <p className="mt-1 text-2xl font-black text-cyan-100 sm:text-3xl">{learnedWords}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
                {completedLevels}টি প্যাক/লেভেল সম্পন্ন
              </p>
            </div>

            <button
              type="button"
              onClick={() => setMilestoneModalOpen(true)}
              className="cursor-pointer rounded-2xl border border-sky-300/35 bg-gradient-to-b from-sky-400/18 to-[#070b14]/96 p-3.5 text-left shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:border-sky-200/75 sm:p-4"
            >
              <p className="text-[11px] font-bold text-sky-200 sm:text-xs">পরবর্তী লক্ষ্য ▾</p>
              <p className="mt-1 text-2xl font-black text-white sm:text-3xl">{nextMilestoneTarget}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
                আর {milestoneRemaining} শব্দ বাকি
              </p>
            </button>

            <div className="rounded-2xl border border-emerald-300/35 bg-gradient-to-b from-emerald-400/18 to-[#070b14]/96 p-3.5 shadow-lg shadow-black/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:p-4">
              <p className="text-[11px] font-bold text-emerald-200 sm:text-xs">ইমপ্রুভমেন্ট</p>
              <p className="mt-1 text-2xl font-black text-emerald-300 sm:text-3xl">
                {improvementPercent}%
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
                রিভিশন ও স্পিকিং দক্ষতা
              </p>
            </div>

            <div className="rounded-2xl border border-amber-300/25 bg-amber-400/[0.08] p-3.5 sm:p-4">
              <p className="text-[11px] font-bold text-amber-200 sm:text-xs">এক্টিভ দিন</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-300 sm:text-3xl">
                {studyDays.length} দিন
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
                স্পিকিং পাস: {speakCompletedLevels} লেভেল
              </p>
            </div>
          </div>
        </section>

        {/* 14-Day Study Activity & Smart Weak Words Callout */}
        <section className="mt-5 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 shadow-xl backdrop-blur-xl sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-white sm:text-lg">
                  গত ১৪ দিনের স্টাডি অ্যাক্টিভিটি
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-slate-300">
                  প্রতিদিন অন্তত ১টি লেভেল প্র্যাকটিস করে স্ট্রিক ধরে রাখুন
                </p>
              </div>
              <span className="rounded-full border border-emerald-300/35 bg-emerald-400/15 px-2.5 py-1 text-xs font-extrabold text-emerald-200">
                🔥 {streak}d
              </span>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-2 sm:grid-cols-[repeat(14,minmax(0,1fr))]">
              {last14Days.map((d) => (
                <div
                  key={d.key}
                  title={d.key}
                  className={`flex h-10 flex-col items-center justify-center rounded-xl border text-xs font-extrabold transition ${
                    d.studied
                      ? "border-emerald-300/60 bg-gradient-to-br from-emerald-400/30 to-cyan-400/25 text-emerald-100 shadow-[0_0_12px_rgba(52,211,153,0.2)]"
                      : "border-white/10 bg-white/[0.03] text-slate-400"
                  } ${d.isToday ? "ring-2 ring-cyan-300/80" : ""}`}
                >
                  <span>{d.dayNum}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/85 to-[#152936]/90 p-4 shadow-xl backdrop-blur-xl sm:rounded-3xl sm:p-6">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-cyan-200">
                Smart Mistake Review
              </p>
              <h2 className="mt-1 text-base font-extrabold text-white sm:text-lg">
                {activeWeakCount > 0
                  ? `${activeWeakCount}টি শব্দে আরও প্র্যাকটিস দরকার`
                  : "দারুণ! কোনো দুর্বল শব্দ বাকি নেই ✅"}
              </h2>
              <p className="mt-1.5 text-xs font-semibold leading-5 text-slate-300 sm:text-sm">
                {activeWeakCount > 0
                  ? "বারবার ভুল হওয়া শব্দগুলো রিভিশন করলে আপনার ইমপ্রুভমেন্ট স্কোর দ্রুত বাড়বে।"
                  : `আপনি এখন পর্যন্ত ${masteredWeakCount}টি কঠিন শব্দ রিভিশন করে আয়ত্ত করেছেন।`}
              </p>
            </div>

            <Link
              href={activeWeakCount > 0 ? "/review" : "/dashboard"}
              className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-4 py-2.5 text-xs font-extrabold text-[#0f0f1a] transition hover:brightness-110 sm:text-sm"
            >
              {activeWeakCount > 0 ? "ভুল শব্দ রিভিশন করুন →" : "নতুন লেভেল শুরু করুন →"}
            </Link>
          </div>
        </section>

        <PushNotificationPrompt variant="settings" />

        {/* Module-by-Module Progress Breakdown */}
        <section className="mt-5 rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 shadow-xl backdrop-blur-xl sm:rounded-3xl sm:p-6">
          <h2 className="text-base font-extrabold text-white sm:text-lg">
            মডিউল-ভিত্তিক প্রগ্রেস
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {STAGES.map((stage) => {
              const done = completedByStage[stage.key];
              const pct = Math.round((done / stage.totalLevels) * 100);
              return (
                <Link
                  key={stage.key}
                  href={stage.href}
                  className="group rounded-2xl border border-white/12 bg-white/[0.04] p-4 transition hover:border-cyan-300/45 hover:bg-white/[0.07]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className={`text-sm font-extrabold ${stage.accent}`}>{stage.title}</p>
                      <p className="text-[11px] font-semibold text-slate-300">{stage.subtitle}</p>
                    </div>
                    <span className="text-sm font-extrabold text-white">{pct}%</span>
                  </div>

                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${stage.barClass} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-slate-300">
                    <span>
                      {done} / {stage.totalLevels} লেভেল ({done * stage.wordsPerLevel} শব্দ)
                    </span>
                    <span className="font-bold text-cyan-200 group-hover:translate-x-0.5 transition">
                      খুলুন →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* IELTS Mock Test Performance & History */}
        <section className="mt-5 rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 shadow-xl backdrop-blur-xl sm:rounded-3xl sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white sm:text-lg">
                🎓 IELTS Mock Test প্রগ্রেস
              </h2>
              <p className="text-xs font-semibold text-slate-300">
                Listening ও Reading মক টেস্টের ব্যান্ড স্কোর হিস্ট্রি
              </p>
            </div>
            <Link
              href="/ielts-mock"
              className="rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-3 py-1.5 text-xs font-extrabold text-cyan-100 hover:bg-cyan-400/25"
            >
              মক টেস্ট দিন →
            </Link>
          </div>

          {ieltsAttempts.length === 0 ? (
            <p className="mt-3 text-xs font-semibold text-slate-300 sm:text-sm">
              এখনও কোনো IELTS Mock Test দেওয়া হয়নি। Test 01 ফ্রি ডেমো দিয়ে আপনার Band Score যাচাই করুন!
            </p>
          ) : (
            <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
              {ieltsAttempts.slice(0, 6).map((a) => (
                <Link
                  key={a.id}
                  href={`/ielts-mock/${a.testSlug}/${a.module}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 transition hover:border-cyan-300/40 hover:bg-white/[0.08]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold capitalize text-white sm:text-sm">
                      {a.module === "listening" ? "🎧" : "📖"} {a.testSlug.replace("-", " ")} · {a.module}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-300">
                      সঠিক: {a.correctCount}/{a.totalQuestions}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-emerald-300/40 bg-emerald-400/15 px-2.5 py-1 text-xs font-black text-emerald-200">
                    Band {formatBand(a.bandScore)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent Learning History */}
        <section className="mt-5 rounded-2xl border border-cyan-200/20 bg-slate-900/75 p-4 shadow-xl backdrop-blur-xl sm:rounded-3xl sm:p-6">
          <h2 className="text-base font-extrabold text-white sm:text-lg">
            সাম্প্রতিক লার্নিং হিস্ট্রি
          </h2>
          {recentHistory.length === 0 ? (
            <p className="mt-3 text-sm font-semibold text-slate-300">
              এখনও কোনো লেভেল প্র্যাকটিস করা হয়নি। Dashboard থেকে প্রথম লেভেল শুরু করুন!
            </p>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {recentHistory.map((item) => (
                <Link
                  key={item.levelId}
                  href={
                    item.stage === "patterns"
                      ? `/play/${item.levelId}`
                      : item.stage === "mission"
                        ? `/mission/${item.levelId}`
                        : item.stage === "spoken"
                          ? `/speak/${item.levelId}`
                          : `/learn/${item.levelId}`
                  }
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 transition hover:border-cyan-300/40 hover:bg-white/[0.08]"
                >
                  <div>
                    <p className="text-sm font-extrabold capitalize text-white">
                      {item.stage === "patterns"
                        ? `Zero to Spoken — Pack ${item.levelNumber}`
                        : item.stage === "mission"
                          ? `Real-Life Mission — #${item.levelNumber}`
                          : `${item.stage} — Level ${item.levelNumber}`}
                    </p>
                    <p className="text-xs font-semibold text-slate-300">
                      {formatRelativeBn(item.timestamp)}
                    </p>
                  </div>
                  <span className="rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-2.5 py-1 text-xs font-bold text-cyan-100">
                    আবার প্র্যাকটিস →
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      <AvatarOnboardingModal
        open={editModalOpen}
        userId={userId}
        userName={userName}
        initialPrefs={prefs}
        mode="edit"
        onSaved={(nextPrefs) => {
          setPrefs(nextPrefs);
          setAvatarTick((t) => t + 1);
          setEditModalOpen(false);
        }}
        onClose={() => setEditModalOpen(false)}
      />

      {milestoneModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-sm sm:p-4"
          onClick={() => setMilestoneModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="মাইলস্টোন রোডম্যাপ"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-cyan-300/35 bg-gradient-to-b from-[#101c2e] via-[#0d1524] to-[#070b14] text-slate-100 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
              <h3 className="text-sm font-extrabold text-cyan-200 sm:text-base">
                আপনার মাইলস্টোন রোডম্যাপ
              </h3>
              <button
                type="button"
                onClick={() => setMilestoneModalOpen(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/10 text-xs font-bold hover:bg-white/20"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3.5 sm:p-4">
              {[50, 100, 250, 500, 750, 1000, 1500, 2000, 3000, 4000].map((tier, idx) => {
                const unlocked = learnedWords >= tier;
                const isNext = tier === nextMilestoneTarget && !unlocked;
                const pct = Math.min(100, Math.round((learnedWords / tier) * 100));
                return (
                  <div
                    key={tier}
                    className={`rounded-xl border p-2.5 ${
                      isNext
                        ? "border-cyan-300/60 bg-cyan-400/12"
                        : unlocked
                          ? "border-emerald-300/35 bg-emerald-400/10"
                          : "border-white/10 bg-white/[0.03] opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                      <span className={unlocked ? "text-emerald-200" : isNext ? "text-cyan-100" : "text-slate-300"}>
                        মাইলস্টোন {idx + 1} · {tier} শব্দ
                      </span>
                      <span className={unlocked ? "text-emerald-300" : isNext ? "text-cyan-200" : "text-slate-400"}>
                        {unlocked ? "সম্পন্ন ✓" : isNext ? `আর ${tier - learnedWords} বাকি` : `${pct}%`}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${unlocked ? "bg-emerald-400" : "bg-cyan-400"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex shrink-0 justify-end border-t border-white/10 bg-slate-950/50 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setMilestoneModalOpen(false)}
                className="cursor-pointer rounded-xl bg-cyan-400 px-4 py-1.5 text-xs font-black text-[#090d16]"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ProfileShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        userName={userName}
        avatarSrc={activeAvatarSrc}
        learningGoal={prefs.learningGoal}
        learnedWords={learnedWords}
        completedLevels={completedLevels}
        studyDaysCount={studyDays.length}
        streak={streak}
        improvementPercent={improvementPercent}
      />
    </div>
  );
}
