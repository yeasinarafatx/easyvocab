import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseTokenClient } from "@/lib/supabaseServer";

function hasServiceRoleKey() {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL);
}

async function verifyAdminCaller(request: Request) {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const userClient = createSupabaseTokenClient(token);
  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser();

  if (userError || !user) return null;

  const db = hasServiceRoleKey() ? createSupabaseAdminClient() : userClient;
  const { data: adminRow } = await db
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRow?.user_id) return null;
  return { user, db, hasAdminClient: hasServiceRoleKey() };
}

export async function GET(request: Request) {
  try {
    const verified = await verifyAdminCaller(request);
    if (!verified) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const { db, hasAdminClient } = verified;

    const [profilesRes, paymentsRes] = await Promise.all([
      db
        .from("profiles")
        .select("id, full_name, is_premium, premium_unlocked_at"),
      db
        .from("payment_requests")
        .select("user_id, sender_mobile, status, created_at")
        .order("created_at", { ascending: false })
        .limit(2000),
    ]);

    const profileMap = new Map<
      string,
      { full_name: string | null; is_premium: boolean; premium_unlocked_at: string | null }
    >();
    for (const p of (profilesRes.data ?? []) as Array<{
      id: string;
      full_name: string | null;
      is_premium: boolean;
      premium_unlocked_at: string | null;
    }>) {
      profileMap.set(p.id, p);
    }

    const mobileMap = new Map<string, string>();
    for (const pr of (paymentsRes.data ?? []) as Array<{
      user_id: string;
      sender_mobile: string;
    }>) {
      if (pr.user_id && pr.sender_mobile && !mobileMap.has(pr.user_id)) {
        mobileMap.set(pr.user_id, pr.sender_mobile);
      }
    }

    let list: Array<{
      id: string;
      name: string;
      email: string;
      mobile: string;
      isPremium: boolean;
      premiumUnlockedAt: string | null;
      createdAt: string;
    }> = [];

    if (hasAdminClient) {
      const usersRes = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (usersRes.error) {
        return NextResponse.json({ ok: false, error: usersRes.error.message }, { status: 500 });
      }
      list = (usersRes.data?.users ?? []).map((u) => {
        const prof = profileMap.get(u.id);
        const metaName =
          (typeof u.user_metadata?.full_name === "string" && u.user_metadata.full_name.trim()) ||
          (typeof u.user_metadata?.name === "string" && u.user_metadata.name.trim()) ||
          "";
        const displayName =
          prof?.full_name?.trim() || metaName || u.email?.split("@")[0] || "Learner";

        return {
          id: u.id,
          name: displayName,
          email: u.email ?? "",
          mobile: mobileMap.get(u.id) || u.phone || "",
          isPremium: Boolean(prof?.is_premium),
          premiumUnlockedAt: prof?.premium_unlocked_at ?? null,
          createdAt: u.created_at,
        };
      });
    } else {
      list = Array.from(profileMap.entries()).map(([id, prof]) => ({
        id,
        name: prof.full_name?.trim() || (id === verified.user.id ? verified.user.email?.split("@")[0] || "Admin" : "Learner"),
        email: id === verified.user.id ? verified.user.email ?? "" : "",
        mobile: mobileMap.get(id) || "",
        isPremium: Boolean(prof.is_premium),
        premiumUnlockedAt: prof.premium_unlocked_at ?? null,
        createdAt: prof.premium_unlocked_at ?? "",
      }));
    }

    // Sort: Premium first, then newest joined
    list.sort((a, b) => {
      if (a.isPremium !== b.isPremium) return a.isPremium ? -1 : 1;
      return Date.parse(b.createdAt || "0") - Date.parse(a.createdAt || "0");
    });

    return NextResponse.json({
      ok: true,
      users: list,
      localFallback: !hasAdminClient,
      adminEmail: verified.user.email ?? "",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load users";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const verified = await verifyAdminCaller(request);
    if (!verified) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const { user: actor, db } = verified;
    const body = (await request.json()) as {
      userId?: string;
      isPremium?: boolean;
      reason?: string;
    };

    const targetUserId = (body.userId || "").trim();
    if (!targetUserId || typeof body.isPremium !== "boolean") {
      return NextResponse.json({ ok: false, error: "Invalid payload" }, { status: 400 });
    }

    const { error: upsertError } = await db.from("profiles").upsert(
      {
        id: targetUserId,
        is_premium: body.isPremium,
        premium_unlocked_at: body.isPremium ? new Date().toISOString() : null,
        premium_expires_at: null,
      },
      { onConflict: "id" }
    );

    if (upsertError) {
      return NextResponse.json({ ok: false, error: upsertError.message }, { status: 500 });
    }

    // Record admin audit log (non-blocking if table schema varies)
    await db.from("admin_actions").insert({
      actor_user_id: actor.id,
      action: body.isPremium ? "grant_premium_access" : "revoke_premium_access",
      target_table: "profiles",
      target_id: targetUserId,
      details: {
        is_premium: body.isPremium,
        reason: body.reason?.trim() || null,
      },
    });

    return NextResponse.json({
      ok: true,
      userId: targetUserId,
      isPremium: body.isPremium,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update access";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
