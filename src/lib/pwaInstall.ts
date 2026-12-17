export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let initialized = false;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function isStandaloneApp(): boolean {
  if (typeof window === "undefined") return false;
  if (installed) return true;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    nav.standalone === true
  );
}

export function isIOSDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
}

export function initPwaInstallListener(): void {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  if (isStandaloneApp()) {
    installed = true;
    return;
  }

  window.addEventListener("beforeinstallprompt", (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    notify();
  });
}

export function subscribePwaInstall(listener: Listener): () => void {
  initPwaInstallListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

export function canShowInstallOption(): boolean {
  if (typeof window === "undefined") return false;
  if (isStandaloneApp()) return false;
  return Boolean(deferredPrompt) || isIOSDevice();
}

export async function triggerNativeInstall(): Promise<"accepted" | "dismissed" | "ios" | "unavailable"> {
  if (isStandaloneApp()) return "accepted";
  if (deferredPrompt) {
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        deferredPrompt = null;
        installed = true;
        notify();
        return "accepted";
      }
      return "dismissed";
    } catch {
      return "unavailable";
    }
  }
  if (isIOSDevice()) return "ios";
  return "unavailable";
}

export function markJustSignedUp(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem("vocabspeak_just_signed_up", "1");
  } catch {
    // ignore
  }
}

export function consumeJustSignedUp(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const val = window.sessionStorage.getItem("vocabspeak_just_signed_up");
    if (val === "1") {
      window.sessionStorage.removeItem("vocabspeak_just_signed_up");
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}
