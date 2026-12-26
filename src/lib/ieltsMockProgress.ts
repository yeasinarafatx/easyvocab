import { supabase } from "@/lib/supabase";
import type { IeltsModule } from "@/lib/ieltsMock";

export type IeltsMockAttempt = {
  id: string;
  testSlug: string; // e.g. "test-1"
  module: IeltsModule; // "reading" | "listening"
  correctCount: number;
  totalQuestions: number;
  bandScore: number;
  partScores: number[];
  timeSpentSeconds: number;
  completedAt: string; // ISO timestamp
};

const STORAGE_KEY = "vocabspeak_ielts_mock_attempts_v1";

function safeReadLocalAttempts(): IeltsMockAttempt[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as IeltsMockAttempt[]) : [];
  } catch {
    return [];
  }
}

function safeWriteLocalAttempts(attempts: IeltsMockAttempt[]) {
  if (typeof window === "undefined") return;
  try {
    // Keep latest 100 attempts locally
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(attempts.slice(0, 100)));
  } catch {
    // ignore storage quota errors
  }
}

export function getLocalIeltsAttemptsSync(): IeltsMockAttempt[] {
  return safeReadLocalAttempts();
}

export function getBestBandForTest(
  attempts: IeltsMockAttempt[],
  testSlug: string,
  module: IeltsModule
): number | null {
  let best: number | null = null;
  for (const a of attempts) {
    if (a.testSlug === testSlug && a.module === module) {
      if (best === null || a.bandScore > best) {
        best = a.bandScore;
      }
    }
  }
  return best;
}

/**
 * Saves an IELTS Mock Test attempt immediately to localStorage AND syncs to Supabase
 * (`ielts_mock_attempts` table) when the user is signed in.
 * Silently degrades if the DB table hasn't been created yet — zero user-facing errors!
 */
export async function saveIeltsMockAttempt(
  attempt: Omit<IeltsMockAttempt, "id" | "completedAt">
): Promise<IeltsMockAttempt> {
  const record: IeltsMockAttempt = {
    ...attempt,
    id: `${attempt.testSlug}-${attempt.module}-${Date.now()}`,
    completedAt: new Date().toISOString(),
  };

  const existing = safeReadLocalAttempts();
  safeWriteLocalAttempts([record, ...existing]);

  // Cloud DB sync (ready for Supabase analytics table `ielts_mock_attempts`)
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (userId) {
      await supabase.from("ielts_mock_attempts").insert({
        user_id: userId,
        test_slug: record.testSlug,
        module: record.module,
        correct_count: record.correctCount,
        total_questions: record.totalQuestions,
        band_score: record.bandScore,
        part_scores: record.partScores,
        time_spent_seconds: record.timeSpentSeconds,
        completed_at: record.completedAt,
      });
    }
  } catch {
    // Table may not be migrated yet — local record is already safely saved
  }

  return record;
}

/**
 * Merges cloud `ielts_mock_attempts` into localStorage when available.
 */
export async function syncIeltsAttemptsWithCloud(): Promise<IeltsMockAttempt[]> {
  const local = safeReadLocalAttempts();
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) return local;

    const { data, error } = await supabase
      .from("ielts_mock_attempts")
      .select("id, test_slug, module, correct_count, total_questions, band_score, part_scores, time_spent_seconds, completed_at")
      .eq("user_id", userId)
      .order("completed_at", { ascending: false })
      .limit(50);

    if (error || !data) return local;

    const cloudAttempts: IeltsMockAttempt[] = data.map((row) => ({
      id: String(row.id),
      testSlug: String(row.test_slug),
      module: row.module === "listening" ? "listening" : "reading",
      correctCount: Number(row.correct_count) || 0,
      totalQuestions: Number(row.total_questions) || 40,
      bandScore: Number(row.band_score) || 0,
      partScores: Array.isArray(row.part_scores) ? (row.part_scores as number[]) : [],
      timeSpentSeconds: Number(row.time_spent_seconds) || 0,
      completedAt: String(row.completed_at),
    }));

    // Merge deduplicating by (testSlug + module + completedAt second)
    const seen = new Set<string>();
    const merged: IeltsMockAttempt[] = [];
    for (const item of [...cloudAttempts, ...local]) {
      const key = `${item.testSlug}|${item.module}|${item.completedAt.slice(0, 19)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    merged.sort((a, b) => (b.completedAt > a.completedAt ? 1 : -1));
    safeWriteLocalAttempts(merged);
    return merged;
  } catch {
    return local;
  }
}
