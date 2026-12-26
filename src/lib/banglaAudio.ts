let activeAudio: HTMLAudioElement | null = null;

// Bounded in-memory blob URL cache so tapping "বাংলা" plays with 0ms delay
// even on slow mobile networks, without leaking memory on older phones.
const MAX_CACHED_AUDIO = 60;
const audioBlobUrlCache = new Map<string, string>();
const inFlightPreloads = new Set<string>();

function buildAudioUrl(stage: string, file: string, index: number): string {
  return `/api/audio/bn?stage=${encodeURIComponent(stage)}&file=${encodeURIComponent(file)}&index=${index}`;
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
  if (typeof window === "undefined" || stage === "patterns") return;

  for (const index of indices) {
    if (index < 0) continue;
    const url = buildAudioUrl(stage, file, index);
    if (audioBlobUrlCache.has(url) || inFlightPreloads.has(url)) continue;

    inFlightPreloads.add(url);
    void fetch(url, { cache: "force-cache" })
      .then((res) => (res.ok ? res.blob() : null))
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

function speakBanglaFallback(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const trimmed = text.trim();
  if (!trimmed) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = "bn-BD";
  utterance.rate = 0.92;

  const voices = window.speechSynthesis.getVoices();
  const bnVoice =
    voices.find((v) => v.lang.toLowerCase() === "bn-bd") ||
    voices.find((v) => v.lang.toLowerCase().startsWith("bn"));
  if (bnVoice) {
    utterance.voice = bnVoice;
  }

  window.speechSynthesis.speak(utterance);
}

export function stopBanglaAudio() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
  }
}

export function playBanglaMeaning(params: {
  stage: string;
  file: string;
  index: number;
  text: string;
}) {
  if (typeof window === "undefined") return;

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  if (params.stage === "patterns") {
    speakBanglaFallback(params.text);
    return;
  }

  const url = buildAudioUrl(params.stage, params.file, params.index);
  const playbackSrc = audioBlobUrlCache.get(url) ?? url;

  try {
    if (!activeAudio) {
      activeAudio = new Audio();
      activeAudio.preload = "auto";
    } else {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    }

    let fellBack = false;
    const handleFailure = () => {
      if (fellBack) return;
      fellBack = true;
      speakBanglaFallback(params.text);
    };

    activeAudio.onerror = handleFailure;
    activeAudio.src = playbackSrc;
    const playPromise = activeAudio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(handleFailure);
    }
  } catch {
    speakBanglaFallback(params.text);
  }
}
