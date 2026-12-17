// Zero-latency (<2ms) Web Audio API micro-UI sound effects.
// No MP3 decode delay, no network lag, works cleanly on iOS Safari, Android Chrome & Desktop.
//
// Sound palette:
//   - "flip"    → Flashcard reveal/flip (soft matte card flick)
//   - "next"    → Flashcard Next / forward step (crisp upward marimba tap)
//   - "prev"    → Flashcard Previous / backward step (gentle downward tap)
//   - "correct" → Typing/practice correct answer (warm 2-note soft chime — no harsh "tong")
//   - "swipe"   → Smooth forward transition (alias of "next")
//   - "winner"  → Level completed (uplifting 4-note soft arpeggio)

export type SoundName = "correct" | "swipe" | "flip" | "next" | "prev" | "winner";

const MUTE_KEY = "sfx_muted";

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function isMuted(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }

  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.06);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  noiseBuffer = buffer;
  return buffer;
}

function playTone(
  ctx: AudioContext,
  opts: {
    type?: OscillatorType;
    startFreq: number;
    endFreq?: number;
    delay?: number;
    duration: number;
    peakGain: number;
  }
): void {
  const now = ctx.currentTime + (opts.delay ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(opts.startFreq, now);
  if (opts.endFreq && opts.endFreq !== opts.startFreq) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, now + opts.duration);
  }

  // Silky click-free envelope
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(opts.peakGain, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + opts.duration + 0.01);
}

function playCardFlip(ctx: AudioContext): void {
  // Subtle airy paper flick + soft woody tap
  const now = ctx.currentTime;
  try {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1600, now);
    filter.Q.setValueAtTime(1.2, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.05);
  } catch {
    // ignore noise fallback
  }

  playTone(ctx, {
    type: "sine",
    startFreq: 290,
    endFreq: 460,
    duration: 0.055,
    peakGain: 0.11,
  });
}

function playNextStep(ctx: AudioContext): void {
  // Crisp, light forward marimba tap (D5 -> G5)
  playTone(ctx, {
    type: "sine",
    startFreq: 587.33,
    endFreq: 783.99,
    duration: 0.075,
    peakGain: 0.13,
  });
  playTone(ctx, {
    type: "triangle",
    startFreq: 1174.66,
    duration: 0.045,
    peakGain: 0.03,
  });
}

function playPrevStep(ctx: AudioContext): void {
  // Soft, calm backward step (C5 -> G4)
  playTone(ctx, {
    type: "sine",
    startFreq: 523.25,
    endFreq: 392.0,
    duration: 0.07,
    peakGain: 0.11,
  });
}

function playCorrectChime(ctx: AudioContext): void {
  // Pleasant, soft Duolingo-inspired 2-note chime (C5 -> E5), warm & non-jarring
  playTone(ctx, {
    type: "sine",
    startFreq: 523.25,
    duration: 0.11,
    peakGain: 0.13,
  });
  playTone(ctx, {
    type: "triangle",
    startFreq: 523.25,
    duration: 0.09,
    peakGain: 0.035,
  });
  playTone(ctx, {
    type: "sine",
    startFreq: 659.25,
    delay: 0.055,
    duration: 0.16,
    peakGain: 0.14,
  });
  playTone(ctx, {
    type: "triangle",
    startFreq: 659.25,
    delay: 0.055,
    duration: 0.13,
    peakGain: 0.035,
  });
}

function playWinnerFanfare(ctx: AudioContext): void {
  // Uplifting 4-note soft arpeggio (C5 -> E5 -> G5 -> C6)
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(ctx, {
      type: "sine",
      startFreq: freq,
      delay: idx * 0.075,
      duration: idx === notes.length - 1 ? 0.34 : 0.14,
      peakGain: idx === notes.length - 1 ? 0.15 : 0.12,
    });
  });
}

/**
 * Play a zero-latency tactile UI sound effect. Safe to call from any event handler.
 */
export function playSound(name: SoundName): void {
  if (isMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    switch (name) {
      case "flip":
        playCardFlip(ctx);
        break;
      case "next":
      case "swipe":
        playNextStep(ctx);
        break;
      case "prev":
        playPrevStep(ctx);
        break;
      case "correct":
        playCorrectChime(ctx);
        break;
      case "winner":
        playWinnerFanfare(ctx);
        break;
    }
  } catch {
    // Best-effort UI audio — never throw
  }
}

/** Warm up AudioContext cleanly on first user interaction. */
export function preloadSounds(): void {
  getContext();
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
