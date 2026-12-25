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

export async function GET(request: Request) {
  try {
    if (!isAuthorizedGatewayRequest(request)) {
      return NextResponse.json({ ok: false, error: "Unauthorized gateway secret" }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      recentSmsRes,
      approvedSalesRes,
      pendingCountRes,
      rejectedCountRes,
      referralCreatorsRes,
      referralSalesRes,
      profilesRes,
      authUsersRes,
    ] = await Promise.all([
      admin
        .from("incoming_mfs_sms")
        .select("id, provider, sender_mobile, trx_id, amount, matched_request_id, is_test, received_at")
        .order("received_at", { ascending: false })
        .limit(25),
      admin
        .from("payment_requests")
        .select("id, user_id, method, amount, sender_mobile, trx_id, referral_code, reviewed_at, created_at")
        .eq("status", "approved")
        .order("reviewed_at", { ascending: false })
        .limit(2000),
      admin
        .from("payment_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      admin
        .from("payment_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "rejected"),
      admin
        .from("referral_creators")
        .select("id, creator_name, phone_number, total_sales_count, total_sales_amount, total_commission_amount")
        .order("total_commission_amount", { ascending: false }),
      admin
        .from("referral_sales")
        .select("id, creator_id, payment_amount, commission_amount, status, paid_at, created_at")
        .order("created_at", { ascending: false })
        .limit(2000),
      admin
        .from("profiles")
        .select("id, full_name, is_premium, premium_unlocked_at"),
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    const approvedRows = (approvedSalesRes.data ?? []) as Array<{
      id: number;
      user_id: string;
      method: string;
      amount: number;
      sender_mobile: string;
      trx_id: string;
      referral_code: string | null;
      reviewed_at: string | null;
      created_at: string;
    }>;

    let totalRevenue = 0;
    let todayRevenue = 0;
    let todayApprovedCount = 0;
    let monthRevenue = 0;
    let monthSalesCount = 0;
    let bkashRevenue = 0;
    let bkashCount = 0;
    let nagadRevenue = 0;
    let nagadCount = 0;

    const todayMs = todayStart.getTime();
    const monthMs = monthStart.getTime();
    const mobileByUserId = new Map<string, string>();

    for (const row of approvedRows) {
      const amt = Number(row.amount || 0);
      totalRevenue += amt;

      if (row.user_id && row.sender_mobile && !mobileByUserId.has(row.user_id)) {
        mobileByUserId.set(row.user_id, row.sender_mobile);
      }

      if (row.method === "bkash") {
        bkashRevenue += amt;
        bkashCount++;
      } else if (row.method === "nagad") {
        nagadRevenue += amt;
        nagadCount++;
      }

      const ts = Date.parse(row.reviewed_at || row.created_at || "");
      if (Number.isFinite(ts)) {
        if (ts >= todayMs) {
          todayRevenue += amt;
          todayApprovedCount++;
        }
        if (ts >= monthMs) {
          monthRevenue += amt;
          monthSalesCount++;
        }
      }
    }

    const referralSales = (referralSalesRes.data ?? []) as Array<{
      id: number;
      creator_id: string;
      payment_amount: number;
      commission_amount: number;
      status: string;
      paid_at: string | null;
      created_at: string;
    }>;

    let paidReferralCommission = 0;
    let unpaidReferralCommission = 0;
    const creatorPayoutMap = new Map<string, { paid: number; unpaid: number; salesCount: number }>();

    for (const sale of referralSales) {
      const comm = Number(sale.commission_amount || 0);
      const entry = creatorPayoutMap.get(sale.creator_id) ?? { paid: 0, unpaid: 0, salesCount: 0 };
      entry.salesCount += 1;
      if (sale.status === "paid") {
        paidReferralCommission += comm;
        entry.paid += comm;
      } else {
        unpaidReferralCommission += comm;
        entry.unpaid += comm;
      }
      creatorPayoutMap.set(sale.creator_id, entry);
    }

    const totalReferralCommission = paidReferralCommission + unpaidReferralCommission;
    const netRevenue = Math.max(0, totalRevenue - totalReferralCommission);

    const creatorsList = (
      (referralCreatorsRes.data ?? []) as Array<{
        id: string;
        creator_name: string;
        phone_number: string;
        total_sales_count: number;
        total_sales_amount: number;
        total_commission_amount: number;
      }>
    ).map((c) => {
      const agg = creatorPayoutMap.get(c.id) ?? { paid: 0, unpaid: 0, salesCount: c.total_sales_count || 0 };
      return {
        id: c.id,
        name: c.creator_name,
        phone: c.phone_number,
        salesCount: agg.salesCount,
        paid: Math.round(agg.paid),
        unpaid: Math.round(agg.unpaid),
        totalCommission: Math.round(agg.paid + agg.unpaid),
      };
    });

    const profileMap = new Map<string, { full_name: string | null; is_premium: boolean }>();
    let premiumUsersCount = 0;
    for (const p of (profilesRes.data ?? []) as Array<{
      id: string;
      full_name: string | null;
      is_premium: boolean;
    }>) {
      profileMap.set(p.id, p);
      if (p.is_premium) premiumUsersCount++;
    }

    const usersList = (authUsersRes.data?.users ?? []).map((u) => {
      const prof = profileMap.get(u.id);
      const metaName =
        (typeof u.user_metadata?.full_name === "string" && u.user_metadata.full_name.trim()) ||
        (typeof u.user_metadata?.name === "string" && u.user_metadata.name.trim()) ||
        "";
      return {
        id: u.id,
        name: prof?.full_name?.trim() || metaName || u.email?.split("@")[0] || "Learner",
        email: u.email ?? "",
        mobile: mobileByUserId.get(u.id) || u.phone || "",
        isPremium: Boolean(prof?.is_premium),
        createdAt: u.created_at,
      };
    });

    usersList.sort((a, b) => {
      if (a.isPremium !== b.isPremium) return a.isPremium ? -1 : 1;
      return Date.parse(b.createdAt || "0") - Date.parse(a.createdAt || "0");
    });

    return NextResponse.json({
      ok: true,
      serverTime: now.toISOString(),
      stats: {
        todayApprovedCount,
        todayRevenue: Math.round(todayRevenue),
        monthSalesCount,
        monthRevenue: Math.round(monthRevenue),
        totalSalesCount: approvedRows.length,
        totalRevenue: Math.round(totalRevenue),
        netRevenue: Math.round(netRevenue),
        pendingRequestsCount: pendingCountRes.count ?? 0,
        rejectedRequestsCount: rejectedCountRes.count ?? 0,
        totalUsersCount: usersList.length,
        premiumUsersCount,
        bkashCount,
        bkashRevenue: Math.round(bkashRevenue),
        nagadCount,
        nagadRevenue: Math.round(nagadRevenue),
        totalReferralCommission: Math.round(totalReferralCommission),
        paidReferralCommission: Math.round(paidReferralCommission),
        unpaidReferralCommission: Math.round(unpaidReferralCommission),
      },
      creators: creatorsList,
      users: usersList.slice(0, 250),
      recentSales: approvedRows.slice(0, 20),
      recentSms: recentSmsRes.data ?? [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Status error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
