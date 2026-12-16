import { supabase } from "@/lib/supabase";

export type TrackedModule = "learn" | "flashcard" | "speak" | "review" | "resources";

const STUDY_DAYS_KEY = "vocabspeak_study_days_v1";
const lastSentByModule = new Map<TrackedModule, number>();
const THROTTLE_MS = 60 * 1000; // at most 1 RPC per module per minute per tab

function toLocalDateStr(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function readStudyDays(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STUDY_DAYS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeStudyDays(days: string[]) {
  if (typeof window === "undefined") return;
  try {
    // Keep last 120 unique sorted days
    const unique = Array.from(new Set(days)).sort().slice(-120);
    window.localStorage.setItem(STUDY_DAYS_KEY, JSON.stringify(unique));
  } catch {
    // ignore
  }
}

/**
 * Computes current consecutive-day streak ending today or yesterday.
 */
export function computeStreakFromDates(dates: string[]): number {
  if (dates.length === 0) return 0;
  const set = new Set(dates);
  const cursor = new Date();

  // If user hasn't studied today yet, start checking from yesterday so streak stays alive
  if (!set.has(toLocalDateStr(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!set.has(toLocalDateStr(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (set.has(toLocalDateStr(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getLocalStreakSync(): number {
  return computeStreakFromDates(readStudyDays());
}

export function getStudyDaysSync(): string[] {
  return readStudyDays();
}

export function computeBestStreak(dates: string[]): number {
  if (dates.length === 0) return 0;
  const sorted = Array.from(new Set(dates)).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(`${sorted[i - 1]}T00:00:00`);
    const curr = new Date(`${sorted[i]}T00:00:00`);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      current += 1;
      if (current > best) best = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return best;
}

/**
 * Records module activity locally (for instant streak) and sends a throttled
 * lightweight RPC to Supabase for admin retention & module usage analytics.
 */
export function trackModuleActivity(trackedModule: TrackedModule) {
  if (typeof window === "undefined") return;

  const today = toLocalDateStr();
  const days = readStudyDays();
  if (!days.includes(today)) {
    writeStudyDays([...days, today]);
  }

  const now = Date.now();
  const last = lastSentByModule.get(trackedModule) ?? 0;
  if (now - last < THROTTLE_MS) return;
  lastSentByModule.set(trackedModule, now);

  void (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) return;

      await supabase.rpc("log_user_activity", { p_module: trackedModule });
    } catch {
      // silent fallback if offline or SQL not applied yet
    }
  })();
}

let inFlightStreakSync: Promise<number> | null = null;

export async function syncStreakFromCloud(): Promise<number> {
  if (typeof window === "undefined") return 0;
  if (inFlightStreakSync) return inFlightStreakSync;

  inFlightStreakSync = (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) return getLocalStreakSync();

      const { data, error } = await supabase
        .from("user_daily_activity")
        .select("activity_date")
        .eq("user_id", session.user.id)
        .order("activity_date", { ascending: false })
        .limit(365);

      if (error || !data) return getLocalStreakSync();

      const cloudDates = data
        .map((r) => (r as { activity_date?: string }).activity_date)
        .filter((d): d is string => Boolean(d));
      const merged = Array.from(new Set([...readStudyDays(), ...cloudDates]));
      writeStudyDays(merged);
      return computeStreakFromDates(merged);
    } catch {
      return getLocalStreakSync();
    } finally {
      inFlightStreakSync = null;
    }
  })();

  return inFlightStreakSync;
}
