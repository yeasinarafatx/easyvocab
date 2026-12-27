import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import {
  getIeltsVocabPackMeta,
  parseIeltsVocabPackId,
  type IeltsVocabModule,
  type IeltsVocabPackData,
} from "@/lib/ieltsVocab";

const ieltsModuleCache = new Map<IeltsVocabModule, IeltsVocabPackData[]>();

export async function GET(
  _request: Request,
  context: { params: Promise<{ packId: string }> }
) {
  try {
    const { packId } = await context.params;
    const parsed = parseIeltsVocabPackId(packId);
    if (!parsed) {
      return NextResponse.json({ error: "Invalid IELTS vocab pack ID" }, { status: 400 });
    }

    let allPacks = ieltsModuleCache.get(parsed.module);
    if (!allPacks) {
      const filePath = path.join(
        process.cwd(),
        "src",
        "data",
        "ielts-vocab",
        `${parsed.module}.json`
      );
      const raw = await fs.readFile(filePath, "utf8");
      allPacks = JSON.parse(raw) as IeltsVocabPackData[];
      ieltsModuleCache.set(parsed.module, allPacks);
    }

    const found = allPacks.find((p) => p.packNumber === parsed.packNumber);

    if (!found) {
      return NextResponse.json({ error: "Pack not found" }, { status: 404 });
    }

    const meta = getIeltsVocabPackMeta(parsed.module, parsed.packNumber);
    const payload: IeltsVocabPackData = {
      ...found,
      packId: `${parsed.module}-${parsed.packNumber}`,
      module: parsed.module,
      title: found.title || meta?.title || `Pack ${parsed.packNumber}`,
      banglaSubtitle: found.banglaSubtitle || meta?.banglaSubtitle || "",
    };

    return NextResponse.json(payload, {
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
      return NextResponse.json({ error: "Module data not ready yet" }, { status: 404 });
    }
    console.error("IELTS vocab pack load error:", err);
    return NextResponse.json({ error: "Failed to load IELTS vocab pack" }, { status: 500 });
  }
}
