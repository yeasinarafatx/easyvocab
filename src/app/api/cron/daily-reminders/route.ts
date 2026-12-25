import { NextResponse } from "next/server";
import { runDailyRetentionReminders } from "@/lib/dailyRetentionPush";
import { createSupabaseAdminClient } from "@/lib/supabaseServer";
import { isWebPushConfigured } from "@/lib/webPushServer";

function isAuthorizedCron(request: Request): boolean {
  const expectedSecret = (
    process.env.PUSH_CRON_SECRET ||
    process.env.CRON_SECRET ||
    ""
  ).trim();
  if (!expectedSecret) return false;

  const authHeader = (request.headers.get("authorization") || "").trim();
  if (authHeader === `Bearer ${expectedSecret}`) return true;

  const url = new URL(request.url);
  const querySecret = (url.searchParams.get("secret") || "").trim();
  return querySecret === expectedSecret;
}

async function handleCron(request: Request) {
  try {
    if (!isAuthorizedCron(request)) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { ok: false, error: "VAPID keys not configured" },
        { status: 503 }
      );
    }

    const url = new URL(request.url);
    const dryRun = url.searchParams.get("dryRun") === "1";

    const admin = createSupabaseAdminClient();
    const summary = await runDailyRetentionReminders(admin, { dryRun });

    return NextResponse.json({ ok: true, summary });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Cron execution failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
