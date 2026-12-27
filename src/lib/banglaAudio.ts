let activeAudio: HTMLAudioElement | null = null;

// Bounded in-memory blob URL cache so tapping "বাংলা" plays with 0ms delay
// even on slow mobile networks, without leaking memory on older phones.
const MAX_CACHED_AUDIO = 60;
const audioBlobUrlCache = new Map<string, string>();
const inFlightPreloads = new Set<string>();
const missingAudioUrls = new Set<string>();

function buildAudioUrl(stage: string, file: string, index: number): string {
  return `/api/audio/bn?stage=${encodeURIComponent(stage)}&file=${encodeURIComponent(file)}&index=${index}`;
}

function buildTextTtsUrl(text: string): string {
  return `/api/audio/bn-tts?text=${encodeURIComponent(text.trim())}`;
}

function storeCachedUrl(key: string, objectUrl: string) {
  if (audioBlobUrlCache.size >= MAX_CACHED_AUDIO) {
    const oldestKey = audioBlobUrlCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = audioBlobUrlCache.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      audioBlobUrlCache.delete(oldestKey);
    }
  }
  audioBlobUrlCache.set(key, objectUrl);
}

/**
 * Silently preloads upcoming Bangla MP3 files into memory so tapping the
 * speaker button feels instantaneous (0ms). Safe to call freely.
 */
export function preloadBanglaAudio(stage: string, file: string, indices: number[]) {
  if (typeof window === "undefined") return;

  for (const index of indices) {
    if (index < 0) continue;
    const url = buildAudioUrl(stage, file, index);
    if (audioBlobUrlCache.has(url) || inFlightPreloads.has(url) || missingAudioUrls.has(url)) continue;

    inFlightPreloads.add(url);
    void fetch(url, { cache: "force-cache" })
      .then((res) => {
        if (res.status === 404) {
          missingAudioUrls.add(url);
          return null;
        }
        return res.ok ? res.blob() : null;
      })
      .then((blob) => {
        if (blob && blob.size > 200) {
          storeCachedUrl(url, URL.createObjectURL(blob));
        }
      })
      .catch(() => {
        // Silent — fallback handles offline playback
      })
      .finally(() => {
        inFlightPreloads.delete(url);
      });
  }
}

function speakBanglaSpeechSynthesis(text: string, onEnded?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnded?.();
    return;
  }
  const trimmed = text.trim();
  if (!trimmed) {
    onEnded?.();
    return;
  }

  const voices = window.speechSynthesis.getVoices();
  const bnVoice =
    voices.find((v) => v.lang.toLowerCase() === "bn-bd") ||
    voices.find((v) => v.lang.toLowerCase().startsWith("bn"));
  // Never fall back to an English OS voice for Bangla text (it reads "?" as "question mark")
  if (!bnVoice) {
    onEnded?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = "bn-BD";
  utterance.rate = 0.92;
  utterance.voice = bnVoice;
  if (onEnded) {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onEnded();
    };
    utterance.onend = finish;
    utterance.onerror = finish;
  }
  window.speechSynthesis.speak(utterance);
}

function playAudioUrl(src: string, onFail: () => void, playbackRate = 1, onEnded?: () => void) {
  try {
    stopBanglaAudio();
    const audio = new Audio(src);
    audio.preload = "auto";
    activeAudio = audio;

    const applyRate = () => {
      try {
        audio.playbackRate = playbackRate;
        const audioWithPitch = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        audioWithPitch.preservesPitch = true;
        audioWithPitch.webkitPreservesPitch = true;
      } catch {
        // ignore unsupported playbackRate
      }
    };

    let failed = false;
    const handleFailure = () => {
      if (failed) return;
      failed = true;
      if (activeAudio === audio) {
        activeAudio = null;
      }
      onFail();
    };

    audio.onloadedmetadata = applyRate;
    audio.onended = () => {
      if (activeAudio === audio) {
        activeAudio = null;
      }
      onEnded?.();
    };
    audio.onerror = handleFailure;
    applyRate();

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(handleFailure);
    }
  } catch {
    onFail();
  }
}

/**
 * Preloads dynamic Bangla TTS MP3 blobs into memory so English -> Bangla
 * handoff has 0ms network delay.
 */
export function preloadBanglaTexts(texts: string[]) {
  if (typeof window === "undefined") return;

  for (const raw of texts) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const ttsUrl = buildTextTtsUrl(trimmed);
    if (audioBlobUrlCache.has(ttsUrl) || inFlightPreloads.has(ttsUrl)) continue;

    inFlightPreloads.add(ttsUrl);
    void fetch(ttsUrl, { cache: "force-cache" })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob && blob.size > 200) {
          storeCachedUrl(ttsUrl, URL.createObjectURL(blob));
        }
      })
      .catch(() => {})
      .finally(() => {
        inFlightPreloads.delete(ttsUrl);
      });
  }
}

export function playBanglaText(text: string, playbackRate = 1.24, onEnded?: () => void) {
  if (typeof window === "undefined") return;
  const trimmed = text.trim();
  if (!trimmed) {
    onEnded?.();
    return;
  }

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  const ttsUrl = buildTextTtsUrl(trimmed);
  const cached = audioBlobUrlCache.get(ttsUrl);
  if (cached) {
    playAudioUrl(cached, () => speakBanglaSpeechSynthesis(trimmed, onEnded), playbackRate, onEnded);
    return;
  }

  playAudioUrl(
    ttsUrl,
    () => {
      speakBanglaSpeechSynthesis(trimmed, onEnded);
    },
    playbackRate,
    onEnded
  );

  // Warm cache in background so replay is instant
  if (!inFlightPreloads.has(ttsUrl)) {
    inFlightPreloads.add(ttsUrl);
    void fetch(ttsUrl, { cache: "force-cache" })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob && blob.size > 200) {
          storeCachedUrl(ttsUrl, URL.createObjectURL(blob));
        }
      })
      .catch(() => {})
      .finally(() => {
        inFlightPreloads.delete(ttsUrl);
      });
  }
}

export function stopBanglaAudio() {
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio.currentTime = 0;
  }
}

export function playBanglaMeaning(params: {
  stage: string;
  file: string;
  index: number;
  text: string;
  rate?: number;
  onEnded?: () => void;
}) {
  if (typeof window === "undefined") return;

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  const trimmed = params.text.trim();
  if (!trimmed) {
    params.onEnded?.();
    return;
  }

  const fallbackRate = params.rate ? Math.min(1.5, Math.max(0.75, params.rate * 1.18)) : 1.28;

  // Dynamic Bangla text with no R2 slot uses live Bangla MP3 TTS endpoint directly
  if (params.index < 0) {
    playBanglaText(trimmed, params.rate ? fallbackRate : 1.32, params.onEnded);
    return;
  }

  const url = buildAudioUrl(params.stage, params.file, params.index);
  const cachedR2 = audioBlobUrlCache.get(url);

  // For missions: if R2 MP3 isn't preloaded yet, play live Bangla MP3 synchronously inside user click gesture
  // so Safari/Chrome never loses gesture activation on a 404 fallback!
  if (missingAudioUrls.has(url) || (params.stage === "missions" && !cachedR2)) {
    playBanglaText(trimmed, fallbackRate, params.onEnded);
    return;
  }

  const playbackSrc = cachedR2 ?? url;
  const r2Rate =
    params.rate ??
    (params.stage === "missions"
      ? 1.12
      : params.stage.startsWith("ielts")
        ? 1
        : params.stage === "patterns"
          ? 1.06
          : 1);

  playAudioUrl(
    playbackSrc,
    () => {
      missingAudioUrls.add(url);
      playBanglaText(trimmed, fallbackRate, params.onEnded);
    },
    r2Rate,
    params.onEnded
  );
}
