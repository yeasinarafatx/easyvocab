import { NextResponse } from "next/server";
import { getR2AudioObject } from "@/lib/r2";

const STAGE_RE = /^[a-z]+$/;
const FILE_RE = /^level_\d{2}$/;
const INDEX_RE = /^\d{1,3}$/;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const stage = searchParams.get("stage")?.trim() ?? "";
    const file = searchParams.get("file")?.trim() ?? "";
    const rawIndex = searchParams.get("index")?.trim() ?? "";

    if (!STAGE_RE.test(stage) || !FILE_RE.test(file) || !INDEX_RE.test(rawIndex)) {
      return NextResponse.json({ error: "Invalid audio parameters" }, { status: 400 });
    }

    const paddedIndex = rawIndex.padStart(2, "0");
    const objectKey = `audio/en/${stage}/${file}/${paddedIndex}.mp3`;

    const result = await getR2AudioObject(objectKey);
    if (!result.Body) {
      return NextResponse.json({ error: "Audio not found" }, { status: 404 });
    }

    const bytes = await result.Body.transformToByteArray();

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error: unknown) {
    const errName = error instanceof Error ? error.name : "";
    const statusCode =
      typeof error === "object" && error !== null && "$metadata" in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
        : undefined;

    if (errName === "NoSuchKey" || statusCode === 404) {
      return NextResponse.json({ error: "Audio not found" }, { status: 404 });
    }

    console.error("English audio fetch error:", error);
    return NextResponse.json({ error: "Failed to load audio" }, { status: 500 });
  }
}
