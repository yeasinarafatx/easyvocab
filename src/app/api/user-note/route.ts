import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseTokenClient } from "@/lib/supabaseServer";

const SETTINGS_KEY = "personal_user_notes_v1";

type PersonalUserNoteRecord = {
  email: string;
  title: string;
  message: string;
  bannerText: string;
  updatedAt: string;
};

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return NextResponse.json({ ok: true, note: null });
    }

    const userClient = createSupabaseTokenClient(token);
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user?.email) {
      return NextResponse.json({ ok: true, note: null });
    }

    const emailKey = user.email.trim().toLowerCase();
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("site_settings")
      .select("value")
      .eq("key", SETTINGS_KEY)
      .maybeSingle();

    const raw = data?.value;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const map = raw as Record<string, PersonalUserNoteRecord>;
      const match = map[emailKey] ?? null;
      return NextResponse.json({ ok: true, note: match });
    }

    return NextResponse.json({ ok: true, note: null });
  } catch {
    return NextResponse.json({ ok: true, note: null });
  }
}
