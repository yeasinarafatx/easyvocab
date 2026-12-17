// Lightweight, zero-lag Preloaded Audio Pool for crisp studio UI sound effects.
// Uses real preloaded <audio> elements (no cloneNode lag on click) so sounds play
// reliably and instantaneously on iOS Safari, Android Chrome, and Desktop browsers.
//
// Sound mapping (/public/sounds):
//   - "flip"    → /sounds/swipe.mp3        (real paper card flip)
//   - "next"    → /sounds/next.m4a         (crisp short forward tap)
//   - "prev"    → /sounds/prev.m4a         (soft reverse toggle tap)
//   - "correct" → /sounds/correct-soft.m4a (smooth modern pop for typing/practice)
//   - "swipe"   → /sounds/next.m4a         (smooth forward transition)
//   - "winner"  → /sounds/winner.mp3       (level completed celebration)

export type SoundName = "correct" | "swipe" | "flip" | "next" | "prev" | "winner";

const SOUND_CONFIG: Record<SoundName, { src: string; volume: number }> = {
  flip: { src: "/sounds/swipe.mp3", volume: 0.65 },
  next: { src: "/sounds/next.m4a", volume: 0.78 },
  prev: { src: "/sounds/prev.m4a", volume: 0.75 },
  correct: { src: "/sounds/correct-soft.m4a", volume: 0.78 },
  swipe: { src: "/sounds/next.m4a", volume: 0.75 },
  winner: { src: "/sounds/winner.mp3", volume: 0.65 },
};

const MUTE_KEY = "sfx_muted";
const POOL_SIZE = 3;

const pools: Partial<Record<SoundName, HTMLAudioElement[]>> = {};
const cursors: Partial<Record<SoundName, number>> = {};

function isMuted(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

function getPool(name: SoundName): HTMLAudioElement[] | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  let pool = pools[name];
  if (!pool) {
    const cfg = SOUND_CONFIG[name];
    pool = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      try {
        const el = new Audio(cfg.src);
        el.preload = "auto";
        el.volume = cfg.volume;
        pool.push(el);
      } catch {
        // ignore audio init error
      }
    }
    pools[name] = pool;
    cursors[name] = 0;
  }
  return pool;
}

/**
 * Play a crisp, low-latency studio UI sound effect from a preloaded pool.
 */
export function playSound(name: SoundName): void {
  if (isMuted()) return;
  const pool = getPool(name);
  if (!pool || pool.length === 0) return;

  const idx = cursors[name] ?? 0;
  cursors[name] = (idx + 1) % pool.length;
  const el = pool[idx];

  try {
    el.pause();
    el.currentTime = 0;
    const maybePromise = el.play();
    if (maybePromise && typeof maybePromise.catch === "function") {
      maybePromise.catch(() => {
        /* ignore autoplay/policy errors */
      });
    }
  } catch {
    /* ignore */
  }
}

/** Preload all UI sound pools so the very first tap has zero latency. */
export function preloadSounds(): void {
  (Object.keys(SOUND_CONFIG) as SoundName[]).forEach((name) => {
    const pool = getPool(name);
    pool?.forEach((el) => {
      try {
        el.load();
      } catch {
        /* ignore */
      }
    });
  });
}

/** Optional mute controls (default: unmuted). */
export function setSfxMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "true" : "false");
  } catch {
    /* ignore */
  }
}
