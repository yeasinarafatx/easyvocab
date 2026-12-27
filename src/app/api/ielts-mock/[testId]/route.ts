import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getIeltsMockMetaBySlug } from "@/lib/ieltsMock";

const mockDataCache = new Map<string, unknown>();

export async function GET(
  request: Request,
  context: { params: Promise<{ testId: string }> }
) {
  try {
    const { testId } = await context.params;
    const meta = getIeltsMockMetaBySlug(testId);
    if (!meta) {
      return NextResponse.json({ error: "Mock test not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const mod = searchParams.get("module") === "listening" ? "listening" : "reading";
    const cacheKey = `${meta.fileKey}:${mod}`;

    let data = mockDataCache.get(cacheKey);
    if (!data) {
      const filePath = path.join(
        process.cwd(),
        "src",
        "data",
        "ielts-mock",
        meta.fileKey,
        `${mod}.json`
      );
      const raw = await fs.readFile(filePath, "utf8");
      data = JSON.parse(raw);
      mockDataCache.set(cacheKey, data);
    }

    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    });
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? (err as { code?: string }).code
        : undefined;
    if (code === "ENOENT") {
      return NextResponse.json({ error: "Mock test content coming soon" }, { status: 404 });
    }
    console.error("IELTS mock load error:", err);
    return NextResponse.json({ error: "Failed to load mock test" }, { status: 500 });
  }
}
