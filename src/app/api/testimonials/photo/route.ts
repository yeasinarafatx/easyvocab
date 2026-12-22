import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { getR2TestimonialPhoto, putR2TestimonialPhoto } from "@/lib/r2";
import { createSupabaseTokenClient } from "@/lib/supabaseServer";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key")?.trim() ?? "";
  if (!key || !/^testimonials\/[a-zA-Z0-9._-]+\.(webp|png|jpg|jpeg)$/.test(key)) {
    return NextResponse.json({ error: "Invalid photo key" }, { status: 400 });
  }

  try {
    const obj = await getR2TestimonialPhoto(key);
    const bytes = await obj.Body?.transformToByteArray();
    if (!bytes) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }

    const contentType =
      obj.ContentType ||
      (key.endsWith(".png")
        ? "image/png"
        : key.endsWith(".jpg") || key.endsWith(".jpeg")
          ? "image/jpeg"
          : "image/webp");

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createSupabaseTokenClient(token);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [{ data: adminRow }, { data: profileRow }] = await Promise.all([
      supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle(),
      supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    ]);

    if (!adminRow?.user_id && !profileRow?.is_admin) {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Photo file is required" }, { status: 400 });
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Image must be under 5MB" }, { status: 400 });
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());
    const optimized = await sharp(inputBuffer)
      .rotate()
      .resize(256, 256, { fit: "cover", position: "centre" })
      .webp({ quality: 84 })
      .toBuffer();

    const photoKey = `testimonials/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.webp`;
    await putR2TestimonialPhoto(photoKey, optimized, "image/webp");

    return NextResponse.json({
      photo_key: photoKey,
      photo_url: `/api/testimonials/photo?key=${encodeURIComponent(photoKey)}`,
    });
  } catch (err) {
    console.error("Testimonial photo upload error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
