import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type AvatarGender = "boy" | "girl";

export type AvatarOption = {
  id: string;
  gender: AvatarGender;
  src: string;
  label: string;
};

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: "boy-1", gender: "boy", src: "/avatars/boy-1.webp", label: "হুডি" },
  { id: "boy-2", gender: "boy", src: "/avatars/boy-2.webp", label: "চশমা" },
  { id: "boy-3", gender: "boy", src: "/avatars/boy-3.webp", label: "হেডফোন" },
  { id: "boy-4", gender: "boy", src: "/avatars/boy-4.webp", label: "ব্লেজার" },
  { id: "boy-5", gender: "boy", src: "/avatars/boy-5.webp", label: "ক্যাপ" },
  { id: "boy-6", gender: "boy", src: "/avatars/boy-6.webp", label: "স্কলার" },
  { id: "girl-1", gender: "girl", src: "/avatars/girl-1.webp", label: "টিল হিজাব" },
  { id: "girl-2", gender: "girl", src: "/avatars/girl-2.webp", label: "চশমা" },
  { id: "girl-3", gender: "girl", src: "/avatars/girl-3.webp", label: "ল্যাভেন্ডার" },
  { id: "girl-4", gender: "girl", src: "/avatars/girl-4.webp", label: "হেডফোন" },
  { id: "girl-5", gender: "girl", src: "/avatars/girl-5.webp", label: "ব্লেজার" },
  { id: "girl-6", gender: "girl", src: "/avatars/girl-6.webp", label: "এমেরাল্ড" },
];

export const LEARNING_GOALS = [
  { id: "IELTS", label: "IELTS", emoji: "🎯" },
  { id: "BCS", label: "BCS", emoji: "🏛️" },
  { id: "Admission", label: "Admission", emoji: "🎓" },
  { id: "Spoken English", label: "Spoken", emoji: "🗣️" },
  { id: "GRE · SAT", label: "GRE · SAT", emoji: "📘" },
  { id: "Bank Job", label: "Bank Job", emoji: "🏦" },
] as const;

export type LearningGoalId = (typeof LEARNING_GOALS)[number]["id"];

export type UserProfilePrefs = {
  avatarId: string;
  learningGoal: LearningGoalId;
  onboardingDone: boolean;
};

const STORAGE_KEY_PREFIX = "vocabspeak_profile_prefs_v1_";
const CUSTOM_AVATAR_KEY_PREFIX = "vocabspeak_custom_avatar_v1_";
const DEFAULT_PREFS: UserProfilePrefs = {
  avatarId: "boy-1",
  learningGoal: "IELTS",
  onboardingDone: false,
};

export function getAvatarById(avatarId?: string | null): AvatarOption {
  return AVATAR_OPTIONS.find((item) => item.id === avatarId) ?? AVATAR_OPTIONS[0];
}

export function getCustomAvatarDataUrl(userId?: string | null): string | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${CUSTOM_AVATAR_KEY_PREFIX}${userId}`);
    return raw && raw.startsWith("data:image/") ? raw : null;
  } catch {
    return null;
  }
}

export function saveCustomAvatarDataUrl(userId: string, dataUrl: string): boolean {
  if (typeof window === "undefined" || !userId) return false;
  try {
    window.localStorage.setItem(`${CUSTOM_AVATAR_KEY_PREFIX}${userId}`, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export function clearCustomAvatarDataUrl(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(`${CUSTOM_AVATAR_KEY_PREFIX}${userId}`);
  } catch {
    // ignore
  }
}

export function resolveUserAvatarSrc(userId?: string | null, avatarId?: string | null): string {
  const custom = getCustomAvatarDataUrl(userId);
  if (custom) return custom;
  return getAvatarById(avatarId).src;
}

export function getCachedProfilePrefsSync(userId?: string | null): UserProfilePrefs | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfilePrefs>;
    return {
      avatarId: typeof parsed.avatarId === "string" ? parsed.avatarId : DEFAULT_PREFS.avatarId,
      learningGoal:
        typeof parsed.learningGoal === "string" &&
        LEARNING_GOALS.some((g) => g.id === parsed.learningGoal)
          ? (parsed.learningGoal as LearningGoalId)
          : DEFAULT_PREFS.learningGoal,
      onboardingDone: Boolean(parsed.onboardingDone),
    };
  } catch {
    return null;
  }
}

export function cacheProfilePrefs(userId: string, prefs: UserProfilePrefs): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(prefs));
  } catch {
    // ignore storage quota issues
  }
}

export function extractProfilePrefsFromUser(user: User | null | undefined): UserProfilePrefs {
  if (!user) return DEFAULT_PREFS;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const cached = getCachedProfilePrefsSync(user.id);

  const metaAvatar = typeof meta.avatar_id === "string" ? meta.avatar_id : null;
  const metaGoal = typeof meta.learning_goal === "string" ? meta.learning_goal : null;
  const metaDone = typeof meta.onboarding_done === "boolean" ? meta.onboarding_done : null;

  const avatarId =
    metaAvatar && AVATAR_OPTIONS.some((a) => a.id === metaAvatar)
      ? metaAvatar
      : cached?.avatarId ?? DEFAULT_PREFS.avatarId;

  const learningGoal: LearningGoalId =
    metaGoal && LEARNING_GOALS.some((g) => g.id === metaGoal)
      ? (metaGoal as LearningGoalId)
      : cached?.learningGoal ?? DEFAULT_PREFS.learningGoal;

  const onboardingDone = Boolean(metaDone ?? cached?.onboardingDone ?? false);

  const resolved: UserProfilePrefs = { avatarId, learningGoal, onboardingDone };
  cacheProfilePrefs(user.id, resolved);
  return resolved;
}

export async function saveProfilePrefs(
  userId: string,
  prefs: UserProfilePrefs
): Promise<{ ok: boolean; error?: string }> {
  cacheProfilePrefs(userId, prefs);

  try {
    const { error } = await supabase.auth.updateUser({
      data: {
        avatar_id: prefs.avatarId,
        learning_goal: prefs.learningGoal,
        onboarding_done: prefs.onboardingDone,
      },
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not save profile",
    };
  }
}
