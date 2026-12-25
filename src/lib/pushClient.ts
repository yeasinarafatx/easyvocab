"use client";

import { supabase } from "@/lib/supabase";

export type PushEnvironment = {
  supported: boolean;
  vapidConfigured: boolean;
  isIos: boolean;
  isStandalone: boolean;
  permission: NotificationPermission | "unsupported";
};

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function detectPushEnvironment(): PushEnvironment {
  if (typeof window === "undefined") {
    return {
      supported: false,
      vapidConfigured: false,
      isIos: false,
      isStandalone: false,
      permission: "unsupported",
    };
  }

  const ua = window.navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

  const hasApis =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  const vapidPublicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();

  return {
    supported: hasApis,
    vapidConfigured: Boolean(vapidPublicKey),
    isIos,
    isStandalone,
    permission: "Notification" in window ? Notification.permission : "unsupported",
  };
}

export function detectDeviceLabel(): string {
  if (typeof window === "undefined") return "Web";
  const ua = window.navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

  if (isIos) return isStandalone ? "iPhone PWA" : "iPhone Safari";
  if (isAndroid) return isStandalone ? "Android App (PWA)" : "Android Chrome";
  if (/Edg/i.test(ua)) return "Desktop Edge";
  if (/Firefox/i.test(ua)) return "Desktop Firefox";
  if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) return "Desktop Safari";
  return "Desktop Chrome";
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    if (!reg || !reg.pushManager) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function enableWebPushNotifications(): Promise<{
  ok: boolean;
  reason?: string;
}> {
  const env = detectPushEnvironment();
  if (!env.supported) {
    return {
      ok: false,
      reason: env.isIos && !env.isStandalone
        ? "iPhone-এ রিমাইন্ডার পেতে আগে Safari থেকে 'Add to Home Screen' করে অ্যাপটি ওপেন করুন।"
        : "এই ব্রাউজারটি পুশ নোটিফিকেশন সাপোর্ট করে না।",
    };
  }

  const vapidPublicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
  if (!vapidPublicKey) {
    return { ok: false, reason: "সার্ভারে নোটিফিকেশন কী কনফিগার করা হয়নি।" };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    return { ok: false, reason: "আগে লগইন করুন।" };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      reason:
        permission === "denied"
          ? "ব্রাউজারে নোটিফিকেশন ব্লক করা আছে। ব্রাউজার সেটিংস থেকে Allow করে দিন।"
          : "নোটিফিকেশন অনুমতি দেওয়া হয়নি।",
    };
  }

  let reg = await navigator.serviceWorker.getRegistration("/sw.js");
  if (!reg) {
    reg = await navigator.serviceWorker.register("/sw.js");
  }
  await navigator.serviceWorker.ready;

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const json = subscription.toJSON();
  const endpoint = json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;

  if (!endpoint || !p256dh || !auth) {
    return { ok: false, reason: "ডিভাইস সাবস্ক্রিপশন তথ্য পাওয়া যায়নি।" };
  }

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      endpoint,
      keys: { p256dh, auth },
      deviceLabel: detectDeviceLabel(),
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !payload.ok) {
    return { ok: false, reason: payload.error || "সার্ভারে সেভ করা যায়নি।" };
  }

  return { ok: true };
}

export async function disableWebPushNotifications(): Promise<{
  ok: boolean;
  reason?: string;
}> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;

  const sub = await getCurrentPushSubscription();
  const endpoint = sub?.endpoint;

  if (sub) {
    try {
      await sub.unsubscribe();
    } catch {
      // Ignore browser unsubscribe errors and still mark inactive on server.
    }
  }

  if (token && endpoint) {
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
  }

  return { ok: true };
}

export async function sendSelfTestPush(): Promise<{
  ok: boolean;
  message: string;
}> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    return { ok: false, message: "আগে লগইন করুন।" };
  }

  const res = await fetch("/api/push/test", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    delivered?: number;
    error?: string;
  };

  if (!res.ok || !payload.ok) {
    return {
      ok: false,
      message: payload.error || "টেস্ট নোটিফিকেশন পাঠানো যায়নি।",
    };
  }

  return {
    ok: true,
    message: `✅ টেস্ট নোটিফিকেশন পাঠানো হয়েছে (${payload.delivered ?? 1}টি ডিভাইস)!`,
  };
}
