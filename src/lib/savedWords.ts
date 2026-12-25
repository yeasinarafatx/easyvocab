import { supabase } from "@/lib/supabase";

export interface SavedWordItem {
  word_key: string;
  word: string;
  bangla: string;
  phonetic?: string;
  pos?: string;
  example?: string;
  example_bn?: string;
  synonyms?: string[];
  antonyms?: string[];
  stage: string;
  file: string;
  word_index: number;
  saved_at: string;
}

export interface SaveWordInput {
  stage: string;
  file: string;
  wordIndex: number;
  word: string;
  bangla: string;
  phonetic?: string;
  pos?: string;
  example?: string;
  example_bn?: string;
  synonyms?: string[];
  antonyms?: string[];
}

const STORAGE_KEY = "vocabspeak_saved_words_v1";
const SAVED_WORDS_EVENT = "vocabspeak:saved-words-changed";

function notifyListeners() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SAVED_WORDS_EVENT));
}

export function subscribeSavedWords(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(SAVED_WORDS_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(SAVED_WORDS_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

function readMap(): Record<string, SavedWordItem> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SavedWordItem>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, SavedWordItem>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
  notifyListeners();
}

export function buildSavedWordKey(stage: string, file: string, wordIndex: number): string {
  return `${stage}/${file}/${String(wordIndex).padStart(2, "0")}`;
}

export function getSavedWordsSync(): SavedWordItem[] {
  const map = readMap();
  return Object.values(map)
    .filter((item) => item && item.word && item.bangla)
    .sort((a, b) => Date.parse(b.saved_at || "0") - Date.parse(a.saved_at || "0"));
}

export function getSavedWordsCountSync(): number {
  return getSavedWordsSync().length;
}

export function isWordSavedSync(stage: string, file: string, wordIndex: number): boolean {
  const key = buildSavedWordKey(stage, file, wordIndex);
  const map = readMap();
  return Boolean(map[key]);
}

export function saveWord(input: SaveWordInput): SavedWordItem | null {
  if (typeof window === "undefined" || input.stage === "demo") return null;

  const wordKey = buildSavedWordKey(input.stage, input.file, input.wordIndex);
  const map = readMap();
  const nowIso = new Date().toISOString();

  const item: SavedWordItem = {
    word_key: wordKey,
    word: input.word,
    bangla: input.bangla,
    phonetic: input.phonetic ?? "",
    pos: input.pos ?? "",
    example: input.example ?? "",
    example_bn: input.example_bn ?? "",
    synonyms: input.synonyms ?? [],
    antonyms: input.antonyms ?? [],
    stage: input.stage,
    file: input.file,
    word_index: input.wordIndex,
    saved_at: nowIso,
  };

  map[wordKey] = item;
  writeMap(map);

  void (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) return;

      await supabase.from("user_saved_words").upsert(
        {
          user_id: session.user.id,
          word_key: item.word_key,
          word: item.word,
          bangla: item.bangla,
          phonetic: item.phonetic || null,
          pos: item.pos || null,
          example: item.example || null,
          example_bn: item.example_bn || null,
          synonyms: item.synonyms ?? [],
          antonyms: item.antonyms ?? [],
          stage: item.stage,
          file: item.file,
          word_index: item.word_index,
          saved_at: item.saved_at,
        },
        { onConflict: "user_id,word_key" }
      );
    } catch {
      // Silently fall back to localStorage if offline or table not created yet
    }
  })();

  return item;
}

export function removeSavedWord(wordKey: string) {
  if (typeof window === "undefined") return;
  const map = readMap();
  if (map[wordKey]) {
    delete map[wordKey];
    writeMap(map);
  }

  void (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) return;

      await supabase
        .from("user_saved_words")
        .delete()
        .eq("user_id", session.user.id)
        .eq("word_key", wordKey);
    } catch {
      // silent
    }
  })();
}

/**
 * Toggles saved state for a word. Returns true if now saved, false if removed.
 */
export function toggleSavedWord(input: SaveWordInput): boolean {
  if (typeof window === "undefined" || input.stage === "demo") return false;
  const wordKey = buildSavedWordKey(input.stage, input.file, input.wordIndex);
  const map = readMap();
  if (map[wordKey]) {
    removeSavedWord(wordKey);
    return false;
  }
  saveWord(input);
  return true;
}

let inFlightSavedSync: Promise<boolean> | null = null;

export async function syncSavedWordsWithCloud(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (inFlightSavedSync) return inFlightSavedSync;

  inFlightSavedSync = (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) return false;

      const userId = session.user.id;
      const { data, error } = await supabase
        .from("user_saved_words")
        .select(
          "word_key, word, bangla, phonetic, pos, example, example_bn, synonyms, antonyms, stage, file, word_index, saved_at"
        )
        .eq("user_id", userId);

      if (error) return false;

      const localMap = readMap();
      const cloudMap = new Map<string, SavedWordItem>();
      let changedLocal = false;

      for (const row of (data ?? []) as SavedWordItem[]) {
        cloudMap.set(row.word_key, row);
        const local = localMap[row.word_key];
        if (!local) {
          localMap[row.word_key] = row;
          changedLocal = true;
        } else {
          const cloudMs = Date.parse(row.saved_at || "0");
          const localMs = Date.parse(local.saved_at || "0");
          if (cloudMs > localMs) {
            localMap[row.word_key] = { ...local, ...row };
            changedLocal = true;
          }
        }
      }

      if (changedLocal) {
        writeMap(localMap);
      }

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
          example_bn: item.example_bn || null,
          synonyms: item.synonyms ?? [],
          antonyms: item.antonyms ?? [],
          stage: item.stage,
          file: item.file,
          word_index: item.word_index,
          saved_at: item.saved_at,
        }));

      if (toUpsert.length > 0) {
        await supabase
          .from("user_saved_words")
          .upsert(toUpsert, { onConflict: "user_id,word_key" });
      }

      return changedLocal;
    } catch {
      return false;
    } finally {
      inFlightSavedSync = null;
    }
  })();

  return inFlightSavedSync;
}
