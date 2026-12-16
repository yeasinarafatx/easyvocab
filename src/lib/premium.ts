import { supabase } from "@/lib/supabase";

export type PremiumSnapshot = {
  hasSession: boolean;
  userId: string | null;
  isPremium: boolean;
};

const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes
const SESSION_STORAGE_KEY = "vocabspeak_premium_snapshot_v1";

let memorySnapshot: { data: PremiumSnapshot; expiresAt: number } | null = null;
let inFlightPromise: Promise<PremiumSnapshot> | null = null;
let authListenerBound = false;

function bindAuthInvalidation() {
  if (authListenerBound || typeof window === "undefined") return;
  authListenerBound = true;
  supabase.auth.onAuthStateChange(() => {
    clearPremiumSnapshotCache();
  });
}

export function clearPremiumSnapshotCache() {
  memorySnapshot = null;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}

function readStoredSnapshot(): PremiumSnapshot | null {
  if (memorySnapshot && memorySnapshot.expiresAt > Date.now()) {
    return memorySnapshot.data;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: PremiumSnapshot; expiresAt: number };
    if (parsed && parsed.expiresAt > Date.now() && parsed.data) {
      memorySnapshot = parsed;
      return parsed.data;
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function writeStoredSnapshot(data: PremiumSnapshot) {
  const entry = { data, expiresAt: Date.now() + CACHE_TTL_MS };
  memorySnapshot = entry;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(entry));
    } catch {
      // ignore quota errors
    }
  }
}

export function getCachedPremiumSnapshotSync(): PremiumSnapshot | null {
  return readStoredSnapshot();
}

export async function fetchPremiumSnapshot(options?: { forceRefresh?: boolean }): Promise<PremiumSnapshot> {
  bindAuthInvalidation();

  if (!options?.forceRefresh) {
    const cached = readStoredSnapshot();
    if (cached) {
      return cached;
    }
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;

      if (!user) {
        const guestSnapshot: PremiumSnapshot = {
          hasSession: false,
          userId: null,
          isPremium: false,
        };
        writeStoredSnapshot(guestSnapshot);
        return guestSnapshot;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_premium")
        .eq("id", user.id)
        .maybeSingle();

      const snapshot: PremiumSnapshot = {
        hasSession: true,
        userId: user.id,
        isPremium: Boolean(profile?.is_premium),
      };
      writeStoredSnapshot(snapshot);
      return snapshot;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

export function requiresPremium(levelNumber: number, isDemoLevel: boolean): boolean {
  if (isDemoLevel) return false;
  return levelNumber > 1;
}
