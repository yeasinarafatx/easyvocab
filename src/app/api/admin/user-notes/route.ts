import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient, createSupabaseTokenClient } from "@/lib/supabaseServer";

const SETTINGS_KEY = "personal_user_notes_v1";

export type PersonalUserNoteRecord = {
  email: string;
  // 1. Lifetime Permanent Text (independent of popup)
  bannerText: string;
  bannerVisible: boolean;
  // 2. Independent Popup (can send new different popups anytime!)
  popupId: string;
  title: string;
  message: string;
  popupEnabled: boolean;
  popupMode: "once" | "every_visit";
  updatedAt: string;
};

type NotesMap = Record<string, PersonalUserNoteRecord>;

function getDbClient(token: string): SupabaseClient {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return createSupabaseAdminClient();
  }
  return createSupabaseTokenClient(token);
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
    const notes = Object.values(map).sort(
      (a, b) => Date.parse(b.updatedAt || "0") - Date.parse(a.updatedAt || "0")
    );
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
      // Optional partial updates so Admin can save Permanent Text OR send a new Popup independently
      bannerText?: string;
      bannerVisible?: boolean;
      title?: string;
      message?: string;
      popupEnabled?: boolean;
      popupMode?: "once" | "every_visit";
      issueNewPopup?: boolean;
    };

    const email = (body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ ok: false, error: "সঠিক ইমেইল অ্যাড্রেস দিন।" }, { status: 400 });
    }

    const map = await readNotesMap(verified.admin);
    const existing = map[email];
    const now = new Date().toISOString();

    const nextBannerText =
      typeof body.bannerText === "string" ? body.bannerText.trim() : (existing?.bannerText ?? "");
    const nextBannerVisible =
      typeof body.bannerVisible === "boolean" ? body.bannerVisible : (existing?.bannerVisible ?? true);

    const nextTitle =
      typeof body.title === "string"
        ? body.title.trim() || "তোমার জন্য একটি স্পেশাল নোট 💛"
        : (existing?.title ?? "তোমার জন্য একটি স্পেশাল নোট 💛");
    const nextMessage =
      typeof body.message === "string" ? body.message.trim() : (existing?.message ?? "");
    const nextPopupEnabled =
      typeof body.popupEnabled === "boolean" ? body.popupEnabled : (existing?.popupEnabled ?? Boolean(nextMessage));
    const nextPopupMode: "once" | "every_visit" =
      body.popupMode === "every_visit"
        ? "every_visit"
        : body.popupMode === "once"
          ? "once"
          : (existing?.popupMode ?? "once");

    // Generate a fresh popupId whenever Admin sends a new/changed popup so the user sees it!
    const popupChanged =
      Boolean(body.issueNewPopup) ||
      (typeof body.message === "string" && body.message.trim() !== (existing?.message ?? "")) ||
      (typeof body.title === "string" && body.title.trim() !== (existing?.title ?? ""));

    const nextPopupId = popupChanged
      ? `pop_${Date.now()}`
      : (existing?.popupId || `pop_${Date.now()}`);

    if (!nextBannerText && !nextMessage) {
      return NextResponse.json(
        { ok: false, error: "অন্তত পার্মানেন্ট টেক্সট অথবা পপআপ মেসেজ দিন।" },
        { status: 400 }
      );
    }

    const record: PersonalUserNoteRecord = {
      email,
      bannerText: nextBannerText,
      bannerVisible: nextBannerVisible,
      popupId: nextPopupId,
      title: nextTitle,
      message: nextMessage,
      popupEnabled: nextPopupEnabled,
      popupMode: nextPopupMode,
      updatedAt: now,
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
