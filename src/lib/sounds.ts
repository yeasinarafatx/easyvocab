// Lightweight, zero-lag Preloaded Audio Pool using original GitHub sounds + crisp Next/Previous.
//   - "correct" → /sounds/correct.mp3  (original Typing correct answer sound)
//   - "winner"  → /sounds/winner.mp3   (original level complete celebration)
//   - "flip"    → /sounds/swipe.mp3    (original paper card flip)
//   - "swipe"   → /sounds/swipe.mp3    (original swipe / speak transition)
//   - "next"    → /sounds/next.m4a     (crisp short forward tap — no harsh "ting")
//   - "prev"    → /sounds/prev.m4a     (soft backward tap — distinct from Flip & Next)

export type SoundName = "correct" | "swipe" | "flip" | "next" | "prev" | "winner";

const SOUND_CONFIG: Record<SoundName, { src: string; volume: number }> = {
  correct: { src: "/sounds/correct.mp3", volume: 0.6 },
  swipe: { src: "/sounds/swipe.mp3", volume: 0.6 },
  flip: { src: "/sounds/swipe.mp3", volume: 0.62 },
  next: { src: "/sounds/next.m4a", volume: 0.78 },
  prev: { src: "/sounds/prev.m4a", volume: 0.75 },
  winner: { src: "/sounds/winner.mp3", volume: 0.62 },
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
        // ignore
      }
    }
    pools[name] = pool;
    cursors[name] = 0;
  }
  return pool;
}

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
        /* ignore */
      });
    }
  } catch {
    /* ignore */
  }
}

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

export function setSfxMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "true" : "false");
  } catch {
    /* ignore */
  }
}
