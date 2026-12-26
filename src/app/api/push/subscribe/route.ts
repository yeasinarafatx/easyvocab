import { NextResponse } from "next/server";
import {
  extractBearerToken,
  getServerDbClient,
  isWebPushConfigured,
  verifyAuthenticatedUser,
} from "@/lib/webPushServer";

export async function GET(request: Request) {
  try {
    const user = await verifyAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const db = getServerDbClient(extractBearerToken(request));
    const { count, error } = await db
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("is_active", true);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      activeCount: count ?? 0,
      configured: isWebPushConfigured(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to inspect subscription";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await verifyAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
      deviceLabel?: string;
    };

    const endpoint = (body.endpoint || "").trim();
    const p256dh = (body.keys?.p256dh || "").trim();
    const auth = (body.keys?.auth || "").trim();
    const deviceLabel = (body.deviceLabel || "Web").trim().slice(0, 80);

    if (!endpoint || !endpoint.startsWith("https://") || !p256dh || !auth) {
      return NextResponse.json(
        { ok: false, error: "Invalid push subscription payload" },
        { status: 400 }
      );
    }

    const db = getServerDbClient(extractBearerToken(request));
    const { error } = await db.from("push_subscriptions").upsert(
      {
        user_id: user.id,
        endpoint,
        p256dh,
        auth,
        device_label: deviceLabel,
        is_active: true,
        last_error: null,
      },
      { onConflict: "endpoint" }
    );

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save subscription";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await verifyAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { endpoint?: string };
    const endpoint = (body.endpoint || "").trim();

    const db = getServerDbClient(extractBearerToken(request));
    let query = db
      .from("push_subscriptions")
      .update({ is_active: false })
      .eq("user_id", user.id);

    if (endpoint) {
      query = query.eq("endpoint", endpoint);
    }

    const { error } = await query;
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to disable subscription";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
