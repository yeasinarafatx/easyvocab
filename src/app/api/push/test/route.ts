import { NextResponse } from "next/server";
import {
  extractBearerToken,
  getDhakaDateKey,
  getServerDbClient,
  isWebPushConfigured,
  sendPushToSubscriptions,
  verifyAuthenticatedUser,
  type PushSubscriptionRow,
} from "@/lib/webPushServer";

export async function POST(request: Request) {
  try {
    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { ok: false, error: "সার্ভারে VAPID কী সেট করা হয়নি।" },
        { status: 503 }
      );
    }

    const user = await verifyAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const db = getServerDbClient(extractBearerToken(request));
    const { data: subs, error } = await db
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth, device_label, is_active")
      .eq("user_id", user.id)
      .eq("is_active", true);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const activeSubs = (subs ?? []) as PushSubscriptionRow[];
    if (activeSubs.length === 0) {
      return NextResponse.json(
        { ok: false, error: "এই অ্যাকাউন্টে কোনো অ্যাক্টিভ নোটিফিকেশন ডিভাইস নেই।" },
        { status: 400 }
      );
    }

    const title = "🔔 Vocab Speak রিমাইন্ডার চালু হয়েছে!";
    const body = "দারুণ! এখন থেকে প্রতিদিন সময়মতো স্ট্রিক ও রিভিশন রিমাইন্ডার পাবেন।";
    const result = await sendPushToSubscriptions(db, activeSubs, {
      title,
      body,
      url: "/dashboard",
      tag: `vocabspeak-test-${Date.now()}`,
    });

    try {
      await db.from("push_notification_logs").insert({
        user_id: user.id,
        kind: "test",
        audience: "single",
        title,
        body,
        url: "/dashboard",
        sent_date: getDhakaDateKey(),
        delivered_count: result.delivered,
        failed_count: result.failed,
        created_by: user.id,
      });
    } catch {
      // Log insert is optional when running without service-role key
    }

    return NextResponse.json({
      ok: result.delivered > 0,
      delivered: result.delivered,
      failed: result.failed,
      error: result.delivered === 0 ? "ডিভাইসে নোটিফিকেশন পৌঁছায়নি — আবার Allow করে চেষ্টা করুন।" : undefined,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Test push failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
