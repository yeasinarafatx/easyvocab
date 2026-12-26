import { sendNotification, setVapidDetails } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient, createSupabaseTokenClient } from "@/lib/supabaseServer";

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_label: string | null;
  is_active: boolean;
};

export type PushMessagePayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
};

let vapidInitialized = false;

export function getVapidConfig() {
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (process.env.VAPID_SUBJECT || "mailto:hello@vocabspeak.me").trim();
  return { publicKey, privateKey, subject };
}

export function isWebPushConfigured(): boolean {
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
}

function ensureVapidConfigured() {
  if (vapidInitialized) return;
  const { publicKey, privateKey, subject } = getVapidConfig();
  if (!publicKey || !privateKey) {
    throw new Error("Web Push VAPID keys are not configured on the server.");
  }
  setVapidDetails(subject, publicKey, privateKey);
  vapidInitialized = true;
}

export function getDhakaDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getRelativeDhakaDateKey(daysOffset: number): string {
  const d = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  return getDhakaDateKey(d);
}

export function getServerDbClient(userToken?: string): SupabaseClient {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return createSupabaseAdminClient();
  }
  if (userToken) {
    return createSupabaseTokenClient(userToken);
  }
  return createSupabaseAdminClient();
}

export function extractBearerToken(request: Request): string {
  const authHeader = request.headers.get("authorization") || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
}

export async function verifyAuthenticatedUser(request: Request) {
  const token = extractBearerToken(request);
  if (!token) return null;

  const userClient = createSupabaseTokenClient(token);
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();

  if (error || !user) return null;
  return user;
}

export async function verifyAdminFromRequest(request: Request) {
  const token = extractBearerToken(request);
  const user = await verifyAuthenticatedUser(request);
  if (!user) return null;

  const admin = getServerDbClient(token);
  const { data: adminRow } = await admin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRow?.user_id) return null;
  return { user, admin };
}

export async function sendPushToSubscriptions(
  admin: SupabaseClient,
  subscriptions: PushSubscriptionRow[],
  payload: PushMessagePayload
): Promise<{ delivered: number; failed: number; deactivated: number }> {
  if (subscriptions.length === 0) {
    return { delivered: 0, failed: 0, deactivated: 0 };
  }

  ensureVapidConfigured();

  const serialized = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/dashboard",
    tag: payload.tag || "vocabspeak-reminder",
    icon: payload.icon || "/app-icons/icon-192x192.png",
    badge: payload.badge || "/favicon/favicon-96x96.png",
  });

  let delivered = 0;
  let failed = 0;
  const expiredIds: string[] = [];

  const CHUNK_SIZE = 25;
  for (let i = 0; i < subscriptions.length; i += CHUNK_SIZE) {
    const chunk = subscriptions.slice(i, i + CHUNK_SIZE);
    const results = await Promise.allSettled(
      chunk.map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            serialized,
            { TTL: 60 * 60 * 12 }
          );
          return { ok: true as const, id: sub.id };
        } catch (err: unknown) {
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          const message = err instanceof Error ? err.message : "Push send error";
          return { ok: false as const, id: sub.id, statusCode, message };
        }
      })
    );

    for (const res of results) {
      if (res.status === "fulfilled" && res.value.ok) {
        delivered += 1;
      } else {
        failed += 1;
        if (
          res.status === "fulfilled" &&
          (res.value.statusCode === 404 || res.value.statusCode === 410)
        ) {
          expiredIds.push(res.value.id);
        }
      }
    }
  }

  if (expiredIds.length > 0) {
    await admin
      .from("push_subscriptions")
      .update({
        is_active: false,
        last_error: "Subscription expired (404/410)",
      })
      .in("id", expiredIds);
  }

  return { delivered, failed, deactivated: expiredIds.length };
}
