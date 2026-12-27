import { supabase } from "@/lib/supabase";

export type WeakWordMode = "typing" | "speak" | "flashcard";
export type WeakWordCategory = "all" | "ielts" | "bdexam" | "spoken" | "core";

export function getWeakWordCategory(stage: string): Exclude<WeakWordCategory, "all"> {
  const s = (stage || "").toLowerCase();
  if (s.startsWith("ielts")) return "ielts";
  if (s.startsWith("bd")) return "bdexam";
  if (s === "spoken" || s === "patterns" || s === "mission" || s === "missions") return "spoken";
  return "core";
}

export function getWeakWordCategoryLabel(cat: WeakWordCategory): string {
  switch (cat) {
    case "ielts":
      return "IELTS";
    case "bdexam":
      return "Admission & Job";
    case "spoken":
      return "Spoken English";
    case "core":
      return "Core Vocab";
    default:
      return "সব ভুল";
  }
}

export interface WeakWordItem {
  word_key: string;
  word: string;
  bangla: string;
  phonetic?: string;
  pos?: string;
  example?: string;
  synonyms?: string[];
  antonyms?: string[];
  stage: string;
  file: string;
  word_index: number;
  mistake_count: number;
  mastered: boolean;
  last_missed_at: string;
  source_mode?: WeakWordMode;
}

export function resolveWeakWordMode(item?: WeakWordItem | null): WeakWordMode {
  if (!item) return "typing";
  if (item.source_mode === "typing" || item.source_mode === "speak" || item.source_mode === "flashcard") {
    return item.source_mode;
  }
  if (item.stage === "spoken") return "speak";
  return "typing";
}

const STORAGE_KEY = "vocabspeak_weak_words_v1";

function readMap(): Record<string, WeakWordItem> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, WeakWordItem>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, WeakWordItem>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function buildWeakWordKey(stage: string, file: string, wordIndex: number): string {
  return `${stage}/${file}/${String(wordIndex).padStart(2, "0")}`;
}

/**
 * Returns active (unmastered) weak words sorted by highest mistake_count first.
 */
export function getActiveWeakWordsSync(): WeakWordItem[] {
  const map = readMap();
  return Object.values(map)
    .filter((item) => !item.mastered && Boolean(item.word?.trim()))
    .sort((a, b) => {
      if (b.mistake_count !== a.mistake_count) return b.mistake_count - a.mistake_count;
      return Date.parse(b.last_missed_at || "0") - Date.parse(a.last_missed_at || "0");
    });
}

export function recordWeakWord(input: {
  stage: string;
  file: string;
  wordIndex: number;
  word: string;
  bangla: string;
  phonetic?: string;
  pos?: string;
  example?: string;
  synonyms?: string[];
  antonyms?: string[];
  sourceMode?: WeakWordMode;
}) {
  if (typeof window === "undefined" || input.stage === "demo") return;

  const wordKey = buildWeakWordKey(input.stage, input.file, input.wordIndex);
  const map = readMap();
  const existing = map[wordKey];
  const nowIso = new Date().toISOString();
  const resolvedMode: WeakWordMode =
    input.sourceMode ??
    existing?.source_mode ??
    (input.stage === "spoken" ? "speak" : "typing");

  const next: WeakWordItem = {
    word_key: wordKey,
    word: input.word,
    bangla: input.bangla,
    phonetic: input.phonetic ?? existing?.phonetic ?? "",
    pos: input.pos ?? existing?.pos ?? "",
    example: input.example ?? existing?.example ?? "",
    synonyms: input.synonyms ?? existing?.synonyms ?? [],
    antonyms: input.antonyms ?? existing?.antonyms ?? [],
    stage: input.stage,
    file: input.file,
    word_index: input.wordIndex,
    mistake_count: (existing?.mistake_count ?? 0) + 1,
    mastered: false,
    last_missed_at: nowIso,
    source_mode: resolvedMode,
  };

  map[wordKey] = next;
  writeMap(map);

  void (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) return;

      await supabase.from("user_weak_words").upsert(
        {
          user_id: session.user.id,
          word_key: next.word_key,
          word: next.word,
          bangla: next.bangla,
          phonetic: next.phonetic || null,
          pos: next.pos || null,
          example: next.example || null,
          synonyms: next.synonyms ?? [],
          antonyms: next.antonyms ?? [],
          stage: next.stage,
          file: next.file,
          word_index: next.word_index,
          mistake_count: next.mistake_count,
          mastered: false,
          last_missed_at: next.last_missed_at,
        },
        { onConflict: "user_id,word_key" }
      );
    } catch {
      // Fall back silently to localStorage if offline or table not created yet
    }
  })();
}

export function markWeakWordMastered(wordKey: string) {
  if (typeof window === "undefined") return;
  const map = readMap();
  if (map[wordKey]) {
    map[wordKey] = { ...map[wordKey], mastered: true };
    writeMap(map);
  }

  void (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) return;

      await supabase
        .from("user_weak_words")
        .update({ mastered: true })
        .eq("user_id", session.user.id)
        .eq("word_key", wordKey);
    } catch {
      // silent
    }
  })();
}

let inFlightWeakSync: Promise<boolean> | null = null;

export async function syncWeakWordsWithCloud(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (inFlightWeakSync) return inFlightWeakSync;

  inFlightWeakSync = (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) return false;

      const userId = session.user.id;
      const { data, error } = await supabase
        .from("user_weak_words")
        .select(
          "word_key, word, bangla, phonetic, pos, example, synonyms, antonyms, stage, file, word_index, mistake_count, mastered, last_missed_at"
        )
        .eq("user_id", userId);

      if (error) return false;

      const localMap = readMap();
      const cloudMap = new Map<string, WeakWordItem>();
      let changedLocal = false;

      for (const row of (data ?? []) as WeakWordItem[]) {
        cloudMap.set(row.word_key, row);
        const local = localMap[row.word_key];
        if (!local) {
          localMap[row.word_key] = row;
          changedLocal = true;
        } else {
          const cloudMs = Date.parse(row.last_missed_at || "0");
          const localMs = Date.parse(local.last_missed_at || "0");
          if (cloudMs > localMs || row.mistake_count > local.mistake_count) {
            localMap[row.word_key] = {
              ...local,
              ...row,
              mistake_count: Math.max(local.mistake_count, row.mistake_count),
            };
            changedLocal = true;
          }
        }
      }

      if (changedLocal) {
        writeMap(localMap);
      }

      // Upload local items missing from cloud
      const toUpsert = Object.values(localMap)
        .filter((item) => !cloudMap.has(item.word_key))
        .map((item) => ({
          user_id: userId,
          word_key: item.word_key,
          word: item.word,
          bangla: item.bangla,
          phonetic: item.phonetic || null,
          pos: item.pos || null,
          example: item.example || null,
          synonyms: item.synonyms ?? [],
          antonyms: item.antonyms ?? [],
          stage: item.stage,
          file: item.file,
          word_index: item.word_index,
          mistake_count: item.mistake_count,
          mastered: item.mastered,
          last_missed_at: item.last_missed_at,
        }));

      if (toUpsert.length > 0) {
        await supabase
          .from("user_weak_words")
          .upsert(toUpsert, { onConflict: "user_id,word_key" });
      }

      return changedLocal;
    } catch {
      return false;
    } finally {
      inFlightWeakSync = null;
    }
  })();

  return inFlightWeakSync;
}
