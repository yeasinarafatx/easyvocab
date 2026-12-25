import { NextResponse } from "next/server";
import { normalizeBdMobile } from "@/lib/mfsSmsParser";
import { createSupabaseAdminClient, createSupabaseTokenClient } from "@/lib/supabaseServer";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const userClient = createSupabaseTokenClient(token);
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ ok: false, error: "Invalid session" }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();

    // Check if user is already premium
    const { data: profile } = await admin
      .from("profiles")
      .select("is_premium")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.is_premium) {
      return NextResponse.json({ ok: true, status: "approved", alreadyPremium: true });
    }

    // Fetch user's latest pending payment request
    const { data: pendingReq } = await admin
      .from("payment_requests")
      .select("id, user_id, method, sender_mobile, trx_id, amount, status")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!pendingReq) {
      return NextResponse.json({ ok: true, status: "none" });
    }

    if (pendingReq.status === "approved") {
      return NextResponse.json({ ok: true, status: "approved" });
    }

    if (pendingReq.status === "rejected") {
      return NextResponse.json({ ok: true, status: "rejected" });
    }

    // Try matching against stored authentic incoming_mfs_sms
    const normalizedTrx = String(pendingReq.trx_id || "").trim().toUpperCase();
    const { data: smsRow } = await admin
      .from("incoming_mfs_sms")
      .select("id, provider, sender_mobile, trx_id, amount, matched_request_id")
      .eq("provider", pendingReq.method)
      .ilike("trx_id", normalizedTrx)
      .is("matched_request_id", null)
      .maybeSingle();

    if (!smsRow) {
      return NextResponse.json({ ok: true, status: "pending", reason: "waiting_for_sms" });
    }

    const reqMobile = normalizeBdMobile(pendingReq.sender_mobile || "");
    const smsMobile = normalizeBdMobile(smsRow.sender_mobile || "");
    const mobileMatches =
      reqMobile === smsMobile ||
      (reqMobile.length >= 4 && smsMobile.endsWith(reqMobile.slice(-4)));

    if (!mobileMatches) {
      return NextResponse.json({
        ok: true,
        status: "pending",
        reason: "mobile_mismatch",
      });
    }

    if (Number(smsRow.amount) < Number(pendingReq.amount)) {
      return NextResponse.json({
        ok: true,
        status: "pending",
        reason: "amount_insufficient",
      });
    }

    const { data: approved, error: rpcError } = await admin.rpc("auto_approve_payment_request", {
      p_request_id: pendingReq.id,
      p_sms_id: smsRow.id,
    });

    if (rpcError || approved !== true) {
      return NextResponse.json({
        ok: true,
        status: "pending",
        reason: rpcError?.message || "match_not_applied",
      });
    }

    return NextResponse.json({
      ok: true,
      status: "approved",
      autoVerified: true,
      requestId: pendingReq.id,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Verify error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
