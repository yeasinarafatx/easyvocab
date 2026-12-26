import { NextResponse } from "next/server";
import { getR2AudioObject } from "@/lib/r2";

const TEST_RE = /^test_\d{2}$/;
const PART_RE = /^[1-4]$/;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const test = searchParams.get("test")?.trim() ?? "";
    const part = searchParams.get("part")?.trim() ?? "";

    if (!TEST_RE.test(test) || !PART_RE.test(part)) {
      return NextResponse.json({ error: "Invalid IELTS audio parameters" }, { status: 400 });
    }

    const objectKey = `audio/ielts/${test}/part_${part}.mp3`;
    const result = await getR2AudioObject(objectKey);
    if (!result.Body) {
      return NextResponse.json({ error: "Audio not found" }, { status: 404 });
    }

    const bytes = await result.Body.transformToByteArray();
    const totalLength = bytes.byteLength;
    const rangeHeader = request.headers.get("range");

    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), totalLength - 1) : totalLength - 1;
        if (start >= 0 && start <= end && end < totalLength) {
          const chunk = bytes.subarray(start, end + 1);
          return new NextResponse(Buffer.from(chunk), {
            status: 206,
            headers: {
              "Content-Type": "audio/mpeg",
              "Content-Length": String(chunk.byteLength),
              "Content-Range": `bytes ${start}-${end}/${totalLength}`,
              "Accept-Ranges": "bytes",
              "Cache-Control": "public, max-age=31536000, immutable",
            },
          });
        }
      }
    }

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(totalLength),
        "Accept-Ranges": "bytes",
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

    console.error("IELTS audio fetch error:", error);
    return NextResponse.json({ error: "Failed to load audio" }, { status: 500 });
  }
}
