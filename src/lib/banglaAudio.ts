let activeAudio: HTMLAudioElement | null = null;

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

  const url = `/api/audio/bn?stage=${encodeURIComponent(params.stage)}&file=${encodeURIComponent(params.file)}&index=${params.index}`;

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
    activeAudio.src = url;
    const playPromise = activeAudio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(handleFailure);
    }
  } catch {
    speakBanglaFallback(params.text);
  }
}
