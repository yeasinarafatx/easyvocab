import { stopBanglaAudio } from "@/lib/banglaAudio";

let activeEnglishAudio: HTMLAudioElement | null = null;

const MAX_CACHED_AUDIO = 60;
const audioBlobUrlCache = new Map<string, string>();
const inFlightPreloads = new Set<string>();

function buildAudioUrl(stage: string, file: string, index: number): string {
  return `/api/audio/en?stage=${encodeURIComponent(stage)}&file=${encodeURIComponent(file)}&index=${index}`;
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

export function preloadEnglishAudio(stage: string, file: string, indices: number[]) {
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

function speakEnglishFallback(text: string, rate = 0.92, voiceURI?: string | null) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const trimmed = text.trim();
  if (!trimmed) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = "en-US";
  utterance.rate = rate;

  const voices = window.speechSynthesis.getVoices();
  const matched =
    (voiceURI ? voices.find((v) => v.voiceURI === voiceURI) : null) ||
    voices.find((v) => v.lang === "en-US") ||
    null;
  if (matched) utterance.voice = matched;

  window.speechSynthesis.speak(utterance);
}

export function stopEnglishAudio() {
  if (activeEnglishAudio) {
    activeEnglishAudio.pause();
    activeEnglishAudio.currentTime = 0;
  }
}

export function playEnglishWord(params: {
  stage: string;
  file: string;
  index: number;
  text: string;
  rate?: number;
  voiceURI?: string | null;
}) {
  if (typeof window === "undefined") return;

  stopBanglaAudio();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  if (params.stage === "patterns") {
    speakEnglishFallback(params.text, params.rate ?? 0.92, params.voiceURI);
    return;
  }

  const url = buildAudioUrl(params.stage, params.file, params.index);
  const playbackSrc = audioBlobUrlCache.get(url) ?? url;

  try {
    if (!activeEnglishAudio) {
      activeEnglishAudio = new Audio();
      activeEnglishAudio.preload = "auto";
    } else {
      activeEnglishAudio.pause();
      activeEnglishAudio.currentTime = 0;
    }

    let fellBack = false;
    const handleFailure = () => {
      if (fellBack) return;
      fellBack = true;
      speakEnglishFallback(params.text, params.rate ?? 0.92, params.voiceURI);
    };

    activeEnglishAudio.onerror = handleFailure;
    activeEnglishAudio.playbackRate = params.rate ? Math.min(1.5, Math.max(0.6, params.rate)) : 1;
    activeEnglishAudio.src = playbackSrc;
    const playPromise = activeEnglishAudio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(handleFailure);
    }
  } catch {
    speakEnglishFallback(params.text, params.rate ?? 0.92, params.voiceURI);
  }
}
