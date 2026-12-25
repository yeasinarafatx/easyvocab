import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabaseServer";

function getGatewaySecret(): string {
  return (process.env.SMS_GATEWAY_SECRET || process.env.PAYMENT_GATEWAY_SECRET || "").trim();
}

function isAuthorizedGatewayRequest(request: Request): boolean {
  const expected = getGatewaySecret();
  if (!expected) return false;
  const provided =
    request.headers.get("x-gateway-secret")?.trim() ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    "";
  return provided.length > 0 && provided === expected;
}

export async function POST(request: Request) {
  try {
    if (!isAuthorizedGatewayRequest(request)) {
      return NextResponse.json({ ok: false, error: "Unauthorized gateway secret" }, { status: 401 });
    }

    const body = (await request.json()) as {
      userId?: string;
      isPremium?: boolean;
    };

    const userId = (body.userId || "").trim();
    if (!userId || typeof body.isPremium !== "boolean") {
      return NextResponse.json({ ok: false, error: "Invalid payload" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { error: upsertError } = await admin.from("profiles").upsert(
      {
        id: userId,
        is_premium: body.isPremium,
        premium_unlocked_at: body.isPremium ? new Date().toISOString() : null,
        premium_expires_at: null,
      },
      { onConflict: "id" }
    );

    if (upsertError) {
      return NextResponse.json({ ok: false, error: upsertError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, userId, isPremium: body.isPremium });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Access toggle failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
