import { NextResponse } from "next/server";
import { normalizeBdMobile, parseMfsReceivedSms, type MfsProvider } from "@/lib/mfsSmsParser";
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
      senderId?: string;
      rawMessage?: string;
      provider?: MfsProvider;
      senderMobile?: string;
      trxId?: string;
      amount?: number;
      deviceId?: string;
      deviceName?: string;
      appVersion?: string;
      batteryLevel?: number;
      isTest?: boolean;
    };

    const admin = createSupabaseAdminClient();
    const deviceId = (body.deviceId || "primary-android").trim().slice(0, 80);
    const deviceName = (body.deviceName || "Android Phone").trim().slice(0, 80);

    // Record device heartbeat even if SMS ends up ignored
    await admin.from("gateway_devices").upsert(
      {
        device_id: deviceId,
        device_name: deviceName,
        app_version: body.appVersion?.trim() || "1.0.0",
        battery_level: typeof body.batteryLevel === "number" ? body.batteryLevel : null,
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "device_id" }
    );

    const isTest = Boolean(body.isTest);
    const senderId = (body.senderId || "").trim();
    const rawMessage = (body.rawMessage || "").trim();

    let parsed = rawMessage ? parseMfsReceivedSms(senderId, rawMessage, isTest) : null;

    // Fallback to structured fields only in explicit test mode if rawMessage wasn't supplied
    if (!parsed && isTest && body.provider && body.senderMobile && body.trxId && body.amount) {
      parsed = {
        provider: body.provider,
        senderMobile: normalizeBdMobile(body.senderMobile),
        trxId: body.trxId.trim().toUpperCase(),
        amount: Number(body.amount),
      };
    }

    if (!parsed) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "Not an authentic incoming bKash/Nagad payment SMS",
      });
    }

    // Store SMS (idempotent on trx_id)
    const { data: smsRow, error: upsertError } = await admin
      .from("incoming_mfs_sms")
      .upsert(
        {
          provider: parsed.provider,
          sender_id: senderId || parsed.provider.toUpperCase(),
          sender_mobile: parsed.senderMobile,
          trx_id: parsed.trxId,
          amount: parsed.amount,
          raw_message: rawMessage || `[TEST] ${parsed.provider} Tk ${parsed.amount} from ${parsed.senderMobile} TrxID ${parsed.trxId}`,
          device_name: deviceName,
          is_test: isTest,
        },
        { onConflict: "trx_id" }
      )
      .select("id, matched_request_id")
      .single();

    if (upsertError || !smsRow) {
      return NextResponse.json(
        { ok: false, error: upsertError?.message || "Failed to store SMS" },
        { status: 500 }
      );
    }

    // Already matched earlier
    if (smsRow.matched_request_id) {
      return NextResponse.json({
        ok: true,
        status: "already_matched",
        trxId: parsed.trxId,
        matchedRequestId: smsRow.matched_request_id,
      });
    }

    // Case 2: Check if a pending payment_request already exists for this TrxID + provider
    const { data: pendingReq } = await admin
      .from("payment_requests")
      .select("id, method, sender_mobile, trx_id, amount, status")
      .eq("status", "pending")
      .ilike("trx_id", parsed.trxId)
      .eq("method", parsed.provider)
      .maybeSingle();

    let autoApproved = false;
    let matchedRequestId: number | null = null;

    if (pendingReq) {
      const reqMobile = normalizeBdMobile(pendingReq.sender_mobile || "");
      const mobileMatches =
        reqMobile === parsed.senderMobile ||
        (reqMobile.length >= 4 && parsed.senderMobile.endsWith(reqMobile.slice(-4)));
      const amountEnough = Number(parsed.amount) >= Number(pendingReq.amount);

      if (mobileMatches && amountEnough) {
        const { data: approved, error: rpcError } = await admin.rpc("auto_approve_payment_request", {
          p_request_id: pendingReq.id,
          p_sms_id: smsRow.id,
        });
        if (!rpcError && approved === true) {
          autoApproved = true;
          matchedRequestId = pendingReq.id;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      status: autoApproved ? "auto_approved" : "stored_waiting",
      provider: parsed.provider,
      senderMobile: parsed.senderMobile,
      trxId: parsed.trxId,
      amount: parsed.amount,
      matchedRequestId,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gateway webhook error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
