import { NextResponse } from "next/server";
import { runDailyRetentionReminders } from "@/lib/dailyRetentionPush";
import {
  getDhakaDateKey,
  isWebPushConfigured,
  sendPushToSubscriptions,
  verifyAdminFromRequest,
  type PushSubscriptionRow,
} from "@/lib/webPushServer";

export async function GET(request: Request) {
  try {
    const verified = await verifyAdminFromRequest(request);
    if (!verified) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const { admin } = verified;
    const todayDhaka = getDhakaDateKey();

    const [subsRes, logsRes, todayLogsRes] = await Promise.all([
      admin
        .from("push_subscriptions")
        .select("id, user_id, device_label, is_active")
        .eq("is_active", true),
      admin
        .from("push_notification_logs")
        .select("id, kind, audience, title, body, url, sent_date, delivered_count, failed_count, created_at")
        .order("created_at", { ascending: false })
        .limit(25),
      admin
        .from("push_notification_logs")
        .select("delivered_count")
        .eq("sent_date", todayDhaka),
    ]);

    const activeSubs = (subsRes.data ?? []) as Array<{
      id: string;
      user_id: string;
      device_label: string | null;
      is_active: boolean;
    }>;

    const uniqueUserIds = Array.from(new Set(activeSubs.map((s) => s.user_id)));

    let premiumUsers = 0;
    let freeUsers = 0;

    if (uniqueUserIds.length > 0) {
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, is_premium")
        .in("id", uniqueUserIds);

      const premiumSet = new Set(
        ((profiles ?? []) as Array<{ id: string; is_premium: boolean }>)
          .filter((p) => p.is_premium)
          .map((p) => p.id)
      );

      for (const uid of uniqueUserIds) {
        if (premiumSet.has(uid)) premiumUsers += 1;
        else freeUsers += 1;
      }
    }

    const sentToday = ((todayLogsRes.data ?? []) as Array<{ delivered_count: number }>).reduce(
      (sum, row) => sum + (row.delivered_count || 0),
      0
    );

    return NextResponse.json({
      ok: true,
      configured: isWebPushConfigured(),
      stats: {
        totalDevices: activeSubs.length,
        uniqueUsers: uniqueUserIds.length,
        freeUsers,
        premiumUsers,
        sentToday,
      },
      recentLogs: logsRes.data ?? [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load notification stats";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const verified = await verifyAdminFromRequest(request);
    if (!verified) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { ok: false, error: "সার্ভারে VAPID কী সেট করা হয়নি।" },
        { status: 503 }
      );
    }

    const { user: adminUser, admin } = verified;
    const body = (await request.json()) as {
      action?: "broadcast" | "run_daily_reminders";
      dryRun?: boolean;
      title?: string;
      message?: string;
      url?: string;
      audience?: "all" | "free" | "premium";
    };

    if (body.action === "run_daily_reminders") {
      const summary = await runDailyRetentionReminders(admin, {
        dryRun: Boolean(body.dryRun),
        actorUserId: adminUser.id,
      });
      return NextResponse.json({ ok: true, summary });
    }

    const title = (body.title || "").trim().slice(0, 120);
    const message = (body.message || "").trim().slice(0, 300);
    const rawUrl = (body.url || "/dashboard").trim();
    const safeUrl = rawUrl.startsWith("/") ? rawUrl : "/dashboard";
    const audience =
      body.audience === "free" || body.audience === "premium" ? body.audience : "all";

    if (!title || !message) {
      return NextResponse.json(
        { ok: false, error: "টাইটেল এবং মেসেজ দুটোই লিখুন।" },
        { status: 400 }
      );
    }

    const { data: subsData, error: subsError } = await admin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth, device_label, is_active")
      .eq("is_active", true);

    if (subsError) {
      return NextResponse.json({ ok: false, error: subsError.message }, { status: 500 });
    }

    let targetSubs = (subsData ?? []) as PushSubscriptionRow[];

    if (audience !== "all" && targetSubs.length > 0) {
      const userIds = Array.from(new Set(targetSubs.map((s) => s.user_id)));
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, is_premium")
        .in("id", userIds);

      const premiumSet = new Set(
        ((profiles ?? []) as Array<{ id: string; is_premium: boolean }>)
          .filter((p) => p.is_premium)
          .map((p) => p.id)
      );

      targetSubs = targetSubs.filter((s) =>
        audience === "premium" ? premiumSet.has(s.user_id) : !premiumSet.has(s.user_id)
      );
    }

    const targetedUsers = new Set(targetSubs.map((s) => s.user_id)).size;

    const result = await sendPushToSubscriptions(admin, targetSubs, {
      title,
      body: message,
      url: safeUrl,
      tag: `vocabspeak-broadcast-${Date.now()}`,
    });

    try {
      await admin.from("push_notification_logs").insert({
        user_id: null,
        kind: "broadcast",
        audience,
        title,
        body: message,
        url: safeUrl,
        sent_date: getDhakaDateKey(),
        delivered_count: result.delivered,
        failed_count: result.failed,
        created_by: adminUser.id,
      });
    } catch {
      // Log insert is optional when running without service-role key
    }

    return NextResponse.json({
      ok: true,
      audience,
      targetedUsers,
      targetedDevices: targetSubs.length,
      delivered: result.delivered,
      failed: result.failed,
      deactivated: result.deactivated,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Broadcast failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
