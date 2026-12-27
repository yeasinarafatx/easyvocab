import { supabase } from "@/lib/supabase";

export interface LevelProgressRow {
  user_id?: string;
  level_id: string;
  completed: boolean;
  speak_completed: boolean;
  last_studied_at: string | null;
}

const VALID_LEVEL_ID =
  /^(beginner|intermediate|advanced|exam|spoken|patterns|mission|ieltsvocab_reading|ieltsvocab_writing|ieltsvocab_listening|ieltsvocab_speaking|bdexam_synonyms|bdexam_oneword|bdexam_prepositions|bdexam_idioms)-\d{1,2}$/;

function isSyncableLevelId(levelId: string): boolean {
  return VALID_LEVEL_ID.test(levelId);
}

function readLocalProgressMap(): Map<string, LevelProgressRow> {
  const map = new Map<string, LevelProgressRow>();
  if (typeof window === "undefined") return map;

  const ensure = (levelId: string) => {
    let row = map.get(levelId);
    if (!row) {
      row = {
        level_id: levelId,
        completed: false,
        speak_completed: false,
        last_studied_at: null,
      };
      map.set(levelId, row);
    }
    return row;
  };

  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key) continue;

    if (key.startsWith("completed_")) {
      const levelId = key.slice("completed_".length);
      if (isSyncableLevelId(levelId) && window.localStorage.getItem(key) === "true") {
        ensure(levelId).completed = true;
      }
    } else if (key.startsWith("speak_completed_")) {
      const levelId = key.slice("speak_completed_".length);
      if (isSyncableLevelId(levelId) && window.localStorage.getItem(key) === "true") {
        ensure(levelId).speak_completed = true;
      }
    } else if (key.startsWith("study_timestamp_")) {
      const levelId = key.slice("study_timestamp_".length);
      const raw = window.localStorage.getItem(key);
      const ms = raw ? Number(raw) : NaN;
      if (isSyncableLevelId(levelId) && Number.isFinite(ms) && ms > 0) {
        ensure(levelId).last_studied_at = new Date(ms).toISOString();
      }
    }
  }

  return map;
}

function writeRowToLocalStorage(row: LevelProgressRow) {
  if (typeof window === "undefined" || !isSyncableLevelId(row.level_id)) return;

  if (row.completed) {
    window.localStorage.setItem(`completed_${row.level_id}`, "true");
  }
  if (row.speak_completed) {
    window.localStorage.setItem(`speak_completed_${row.level_id}`, "true");
  }
  if (row.last_studied_at) {
    const cloudMs = Date.parse(row.last_studied_at);
    const localMs = Number(window.localStorage.getItem(`study_timestamp_${row.level_id}`) || "0");
    if (Number.isFinite(cloudMs) && cloudMs > localMs) {
      window.localStorage.setItem(`study_timestamp_${row.level_id}`, String(cloudMs));
    }
  }
}

let inFlightSync: Promise<boolean> | null = null;

/**
 * Two-way merges localStorage progress with Supabase `user_level_progress`.
 * - Cloud completed levels are restored into localStorage (new device / cleared cache).
 * - Local completed levels not yet in cloud are uploaded (existing users upgrading).
 * - Safe no-op for guests or if offline.
 * Returns true if any localStorage entry was updated from cloud.
 */
export async function syncProgressWithCloud(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (inFlightSync) return inFlightSync;

  inFlightSync = (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user?.id) {
        return false;
      }

      const userId = session.user.id;
      const { data: cloudRows, error } = await supabase
        .from("user_level_progress")
        .select("level_id, completed, speak_completed, last_studied_at")
        .eq("user_id", userId);

      if (error) {
        // Table might not be created yet or network hiccup — fall back silently to localStorage.
        console.warn("Progress sync fetch skipped:", error.message);
        return false;
      }

      const cloudMap = new Map<string, LevelProgressRow>();
      for (const row of (cloudRows ?? []) as LevelProgressRow[]) {
        if (isSyncableLevelId(row.level_id)) {
          cloudMap.set(row.level_id, row);
        }
      }

      const localMap = readLocalProgressMap();
      let updatedLocal = false;

      // 1) Restore cloud -> local
      for (const [levelId, cloud] of cloudMap.entries()) {
        const local = localMap.get(levelId);
        const cloudMs = cloud.last_studied_at ? Date.parse(cloud.last_studied_at) : 0;
        const localMs = local?.last_studied_at ? Date.parse(local.last_studied_at) : 0;

        if (
          (cloud.completed && !local?.completed) ||
          (cloud.speak_completed && !local?.speak_completed) ||
          (Number.isFinite(cloudMs) && cloudMs > (Number.isFinite(localMs) ? localMs : 0))
        ) {
          writeRowToLocalStorage(cloud);
          updatedLocal = true;
        }
      }

      // 2) Upload any local progress missing or newer in cloud
      const toUpsert: LevelProgressRow[] = [];
      for (const [levelId, local] of localMap.entries()) {
        const cloud = cloudMap.get(levelId);
        const localMs = local.last_studied_at ? Date.parse(local.last_studied_at) : 0;
        const cloudMs = cloud?.last_studied_at ? Date.parse(cloud.last_studied_at) : 0;

        const mergedCompleted = Boolean(local.completed || cloud?.completed);
        const mergedSpeakCompleted = Boolean(local.speak_completed || cloud?.speak_completed);
        const mergedMs = Math.max(
          Number.isFinite(localMs) ? localMs : 0,
          Number.isFinite(cloudMs) ? cloudMs : 0
        );
        const mergedStudiedAt = mergedMs > 0 ? new Date(mergedMs).toISOString() : null;

        const needsUpload =
          !cloud ||
          mergedCompleted !== Boolean(cloud.completed) ||
          mergedSpeakCompleted !== Boolean(cloud.speak_completed) ||
          (mergedMs > (Number.isFinite(cloudMs) ? cloudMs : 0) && mergedStudiedAt !== null);

        if (needsUpload && (mergedCompleted || mergedSpeakCompleted || mergedStudiedAt)) {
          toUpsert.push({
            user_id: userId,
            level_id: levelId,
            completed: mergedCompleted,
            speak_completed: mergedSpeakCompleted,
            last_studied_at: mergedStudiedAt,
          });
        }
      }

      if (toUpsert.length > 0) {
        const { error: upsertError } = await supabase
          .from("user_level_progress")
          .upsert(toUpsert, { onConflict: "user_id,level_id" });

        if (upsertError) {
          console.warn("Progress sync upload skipped:", upsertError.message);
        }
      }

      return updatedLocal;
    } catch (err) {
      console.warn("Progress sync error:", err);
      return false;
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}

/**
 * Saves progress for a single level to localStorage immediately,
 * and syncs to Supabase in the background if the user is signed in.
 */
export async function saveLevelProgress(
  levelId: string,
  patch: {
    completed?: boolean;
    speakCompleted?: boolean;
    studiedAtMs?: number;
  }
): Promise<void> {
  if (typeof window === "undefined" || !isSyncableLevelId(levelId)) return;

  if (patch.completed === true) {
    window.localStorage.setItem(`completed_${levelId}`, "true");
  }
  if (patch.speakCompleted === true) {
    window.localStorage.setItem(`speak_completed_${levelId}`, "true");
  }
  if (typeof patch.studiedAtMs === "number" && Number.isFinite(patch.studiedAtMs)) {
    window.localStorage.setItem(`study_timestamp_${levelId}`, String(patch.studiedAtMs));
  }

  // Build merged local snapshot so we never overwrite a true flag with false.
  const completed =
    window.localStorage.getItem(`completed_${levelId}`) === "true" || patch.completed === true;
  const speakCompleted =
    window.localStorage.getItem(`speak_completed_${levelId}`) === "true" ||
    patch.speakCompleted === true;
  const storedTs = Number(window.localStorage.getItem(`study_timestamp_${levelId}`) || "0");
  const lastStudiedAt =
    Number.isFinite(storedTs) && storedTs > 0
      ? new Date(storedTs).toISOString()
      : new Date().toISOString();

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user?.id) return;

    const { error } = await supabase.from("user_level_progress").upsert(
      {
        user_id: session.user.id,
        level_id: levelId,
        completed,
        speak_completed: speakCompleted,
        last_studied_at: lastStudiedAt,
      },
      { onConflict: "user_id,level_id" }
    );

    if (error) {
      console.warn("Save level progress skipped:", error.message);
    }
  } catch (err) {
    console.warn("Save level progress error:", err);
  }
}
