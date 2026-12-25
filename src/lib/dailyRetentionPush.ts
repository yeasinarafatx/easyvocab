import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getDhakaDateKey,
  getRelativeDhakaDateKey,
  sendPushToSubscriptions,
  type PushSubscriptionRow,
} from "@/lib/webPushServer";

export type AutoReminderKind =
  | "streak_rescue"
  | "mistake_review"
  | "comeback"
  | "daily_nudge";

export type DailyRetentionRunSummary = {
  dryRun: boolean;
  dateDhaka: string;
  subscribedUsers: number;
  skippedStudiedToday: number;
  skippedAlreadyNotified: number;
  eligibleUsers: number;
  deliveredDevices: number;
  failedDevices: number;
  deactivatedDevices: number;
  breakdown: Record<AutoReminderKind, number>;
};

function computeEndingYesterdayStreak(dateSet: Set<string>, yesterdayKey: string): number {
  if (!dateSet.has(yesterdayKey)) return 0;
  let streak = 0;
  for (let offset = -1; offset >= -60; offset -= 1) {
    const key = getRelativeDhakaDateKey(offset);
    if (dateSet.has(key)) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

function getFirstName(rawName: string | null | undefined): string {
  const cleaned = (rawName || "").trim();
  if (!cleaned) return "বন্ধু";
  const first = cleaned.split(/\s+/)[0] || "";
  if (first.length < 2 || first.includes("@")) return "বন্ধু";
  return first.slice(0, 20);
}

export async function runDailyRetentionReminders(
  admin: SupabaseClient,
  options?: { dryRun?: boolean; actorUserId?: string | null }
): Promise<DailyRetentionRunSummary> {
  const dryRun = Boolean(options?.dryRun);
  const todayDhaka = getDhakaDateKey();
  const yesterdayDhaka = getRelativeDhakaDateKey(-1);
  const threeDaysAgoDhaka = getRelativeDhakaDateKey(-3);
  const fourteenDaysAgoDhaka = getRelativeDhakaDateKey(-14);

  const summary: DailyRetentionRunSummary = {
    dryRun,
    dateDhaka: todayDhaka,
    subscribedUsers: 0,
    skippedStudiedToday: 0,
    skippedAlreadyNotified: 0,
    eligibleUsers: 0,
    deliveredDevices: 0,
    failedDevices: 0,
    deactivatedDevices: 0,
    breakdown: {
      streak_rescue: 0,
      mistake_review: 0,
      comeback: 0,
      daily_nudge: 0,
    },
  };

  // 1. Fetch all active push subscriptions
  const { data: subsData, error: subsError } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth, device_label, is_active")
    .eq("is_active", true);

  if (subsError) {
    throw new Error(`Failed to load push subscriptions: ${subsError.message}`);
  }

  const allSubs = (subsData ?? []) as PushSubscriptionRow[];
  const subsByUser = new Map<string, PushSubscriptionRow[]>();
  for (const sub of allSubs) {
    const existing = subsByUser.get(sub.user_id) ?? [];
    existing.push(sub);
    subsByUser.set(sub.user_id, existing);
  }

  const userIds = Array.from(subsByUser.keys());
  summary.subscribedUsers = userIds.length;
  if (userIds.length === 0) {
    return summary;
  }

  // 2. Load context for subscribed users in parallel
  const [alreadySentRes, activityRes, weakRes, progressRes, profilesRes] = await Promise.all([
    admin
      .from("push_notification_logs")
      .select("user_id")
      .eq("sent_date", todayDhaka)
      .in("kind", ["streak_rescue", "mistake_review", "comeback", "daily_nudge"])
      .in("user_id", userIds),
    admin
      .from("user_daily_activity")
      .select("user_id, activity_date")
      .in("user_id", userIds)
      .gte("activity_date", fourteenDaysAgoDhaka),
    admin
      .from("user_weak_words")
      .select("user_id")
      .in("user_id", userIds)
      .eq("mastered", false),
    admin
      .from("user_level_progress")
      .select("user_id, level_id, completed, last_studied_at")
      .in("user_id", userIds),
    admin
      .from("profiles")
      .select("id, full_name")
      .in("id", userIds),
  ]);

  const alreadyNotifiedSet = new Set<string>(
    ((alreadySentRes.data ?? []) as Array<{ user_id: string | null }>)
      .map((r) => r.user_id)
      .filter((id): id is string => Boolean(id))
  );

  const activityDatesByUser = new Map<string, Set<string>>();
  for (const row of (activityRes.data ?? []) as Array<{ user_id: string; activity_date: string }>) {
    const set = activityDatesByUser.get(row.user_id) ?? new Set<string>();
    set.add(row.activity_date);
    activityDatesByUser.set(row.user_id, set);
  }

  const weakCountByUser = new Map<string, number>();
  for (const row of (weakRes.data ?? []) as Array<{ user_id: string }>) {
    weakCountByUser.set(row.user_id, (weakCountByUser.get(row.user_id) ?? 0) + 1);
  }

  const wordsLearnedByUser = new Map<string, number>();
  const latestStudiedDateByUser = new Map<string, string>();
  for (const row of (progressRes.data ?? []) as Array<{
    user_id: string;
    level_id: string;
    completed: boolean;
    last_studied_at: string | null;
  }>) {
    if (row.completed && !row.level_id.startsWith("demo-")) {
      wordsLearnedByUser.set(row.user_id, (wordsLearnedByUser.get(row.user_id) ?? 0) + 20);
    }
    if (row.last_studied_at) {
      const studiedKey = getDhakaDateKey(new Date(row.last_studied_at));
      const prev = latestStudiedDateByUser.get(row.user_id);
      if (!prev || studiedKey > prev) {
        latestStudiedDateByUser.set(row.user_id, studiedKey);
      }
    }
  }

  const nameByUser = new Map<string, string>();
  for (const row of (profilesRes.data ?? []) as Array<{ id: string; full_name: string | null }>) {
    nameByUser.set(row.id, getFirstName(row.full_name));
  }

  // 3. Decide smart Duolingo-style message per user
  const logRowsToInsert: Array<{
    user_id: string;
    kind: AutoReminderKind;
    audience: string;
    title: string;
    body: string;
    url: string;
    sent_date: string;
    delivered_count: number;
    failed_count: number;
    created_by: string | null;
  }> = [];

  for (const userId of userIds) {
    if (alreadyNotifiedSet.has(userId)) {
      summary.skippedAlreadyNotified += 1;
      continue;
    }

    const dates = activityDatesByUser.get(userId) ?? new Set<string>();
    const latestStudiedDate = latestStudiedDateByUser.get(userId) ?? null;

    if (dates.has(todayDhaka) || latestStudiedDate === todayDhaka) {
      summary.skippedStudiedToday += 1;
      continue;
    }

    summary.eligibleUsers += 1;

    const firstName = nameByUser.get(userId) || "বন্ধু";
    const streak = computeEndingYesterdayStreak(dates, yesterdayDhaka);
    const weakCount = weakCountByUser.get(userId) ?? 0;
    const wordsLearned = wordsLearnedByUser.get(userId) ?? 0;

    let kind: AutoReminderKind = "daily_nudge";
    let title = "✨ আজকের ইংরেজি প্র্যাকটিস করেছেন?";
    let body = `${firstName}, মাত্র ৫ মিনিট দিন — প্রতিদিন একটু করেই ২০০০+ শব্দ আয়ত্তে আসবে!`;
    let url = "/dashboard";

    if (streak >= 1) {
      kind = "streak_rescue";
      title = `🔥 আপনার ${streak} দিনের স্ট্রিক ভেঙে যাবে!`;
      body = `${firstName}, মাত্র ৩ মিনিটে ১টি লেভেল প্র্যাকটিস করে আজকের স্ট্রিক বাঁচিয়ে নিন।`;
      url = "/dashboard";
    } else if (weakCount >= 3) {
      kind = "mistake_review";
      title = `🎯 ${weakCount}টি কঠিন শব্দ রিভিশনের অপেক্ষায়!`;
      body = `${firstName}, ভুলে যাওয়ার আগেই কঠিন শব্দগুলো ২ মিনিটে ঝালাই করে নিন।`;
      url = "/review";
    } else if (wordsLearned > 0 && (!latestStudiedDate || latestStudiedDate <= threeDaysAgoDhaka)) {
      kind = "comeback";
      title = `👋 ${firstName}, Vocab Speak-এ ফিরে আসুন!`;
      body = `আপনি ইতোমধ্যে ${wordsLearned}টি শব্দ শিখেছেন — আজকে আরও ২০টি যোগ করবেন না?`;
      url = "/dashboard";
    }

    summary.breakdown[kind] += 1;

    if (!dryRun) {
      const userSubs = subsByUser.get(userId) ?? [];
      const res = await sendPushToSubscriptions(admin, userSubs, {
        title,
        body,
        url,
        tag: `vocabspeak-${kind}-${todayDhaka}`,
      });

      summary.deliveredDevices += res.delivered;
      summary.failedDevices += res.failed;
      summary.deactivatedDevices += res.deactivated;

      logRowsToInsert.push({
        user_id: userId,
        kind,
        audience: "single",
        title,
        body,
        url,
        sent_date: todayDhaka,
        delivered_count: res.delivered,
        failed_count: res.failed,
        created_by: options?.actorUserId ?? null,
      });
    }
  }

  if (!dryRun && logRowsToInsert.length > 0) {
    await admin.from("push_notification_logs").insert(logRowsToInsert);
  }

  return summary;
}
