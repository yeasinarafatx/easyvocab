import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient, createSupabaseTokenClient } from "@/lib/supabaseServer";

const SETTINGS_KEY = "personal_user_notes_v1";

function getDbClient(token: string): SupabaseClient {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return createSupabaseAdminClient();
  }
  return createSupabaseTokenClient(token);
}

export type PersonalUserNoteRecord = {
  email: string;
  title: string;
  message: string;
  bannerText: string;
  bannerVisible: boolean;
  popupEnabled: boolean;
  popupMode: "once" | "every_visit";
  updatedAt: string;
};

type NotesMap = Record<string, PersonalUserNoteRecord>;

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

  const admin = getDbClient(token);
  const { data: adminRow } = await admin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRow?.user_id) return null;
  return { user, admin };
}

async function readNotesMap(admin: SupabaseClient): Promise<NotesMap> {
  const { data } = await admin
    .from("site_settings")
    .select("value")
    .eq("key", SETTINGS_KEY)
    .maybeSingle();

  const raw = data?.value;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as NotesMap;
  }
  return {};
}

export async function GET(request: Request) {
  try {
    const verified = await verifyAdminCaller(request);
    if (!verified) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const map = await readNotesMap(verified.admin);
    const notes = Object.values(map).sort((a, b) => Date.parse(b.updatedAt || "0") - Date.parse(a.updatedAt || "0"));
    return NextResponse.json({ ok: true, notes });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load notes" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const verified = await verifyAdminCaller(request);
    if (!verified) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json()) as {
      email?: string;
      title?: string;
      message?: string;
      bannerText?: string;
      bannerVisible?: boolean;
      popupEnabled?: boolean;
      popupMode?: "once" | "every_visit";
    };

    const email = (body.email || "").trim().toLowerCase();
    const message = (body.message || "").trim();
    const title = (body.title || "তোমার জন্য একটি স্পেশাল নোট 💛").trim();
    const bannerText = (body.bannerText || message).trim();
    const bannerVisible = typeof body.bannerVisible === "boolean" ? body.bannerVisible : true;
    const popupEnabled = typeof body.popupEnabled === "boolean" ? body.popupEnabled : true;
    const popupMode: "once" | "every_visit" = body.popupMode === "once" ? "once" : "every_visit";

    if (!email || !email.includes("@")) {
      return NextResponse.json({ ok: false, error: "সঠিক ইমেইল অ্যাড্রেস দিন।" }, { status: 400 });
    }
    if (!message && !bannerText) {
      return NextResponse.json({ ok: false, error: "মেসেজ বা ড্যাশবোর্ড নোট লিখুন।" }, { status: 400 });
    }

    const map = await readNotesMap(verified.admin);
    const record: PersonalUserNoteRecord = {
      email,
      title,
      message: message || bannerText,
      bannerText,
      bannerVisible,
      popupEnabled,
      popupMode,
      updatedAt: new Date().toISOString(),
    };
    map[email] = record;

    const { error: upsertError } = await verified.admin
      .from("site_settings")
      .upsert({ key: SETTINGS_KEY, value: map }, { onConflict: "key" });

    if (upsertError) {
      return NextResponse.json({ ok: false, error: upsertError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, note: record });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to save note" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const verified = await verifyAdminCaller(request);
    if (!verified) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const email = (searchParams.get("email") || "").trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ ok: false, error: "Missing email" }, { status: 400 });
    }

    const map = await readNotesMap(verified.admin);
    delete map[email];

    const { error: upsertError } = await verified.admin
      .from("site_settings")
      .upsert({ key: SETTINGS_KEY, value: map }, { onConflict: "key" });

    if (upsertError) {
      return NextResponse.json({ ok: false, error: upsertError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, deletedEmail: email });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to delete note" },
      { status: 500 }
    );
  }
}
