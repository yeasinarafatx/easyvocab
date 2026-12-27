import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import {
  BD_EXAM_PACK_CATALOG,
  parseBdExamPackId,
  type BdExamModule,
  type BdExamPackData,
} from "@/lib/bdExamVocab";

const moduleCache = new Map<BdExamModule, BdExamPackData[]>();

function loadModulePacks(mod: BdExamModule): BdExamPackData[] {
  const cached = moduleCache.get(mod);
  if (cached) return cached;

  const filePath = path.join(process.cwd(), "src", "data", "bd-exam-vocab", `${mod}.json`);
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as BdExamPackData[];
  moduleCache.set(mod, parsed);
  return parsed;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ packId: string }> }
) {
  const { packId } = await context.params;
  const parsed = parseBdExamPackId(packId);
  if (!parsed) {
    return NextResponse.json({ error: "Invalid pack ID" }, { status: 400 });
  }

  const allPacks = loadModulePacks(parsed.module);
  const found = allPacks.find((p) => p.packNumber === parsed.packNumber);
  if (!found) {
    return NextResponse.json({ error: "Pack not found" }, { status: 404 });
  }

  const meta = BD_EXAM_PACK_CATALOG[parsed.module][parsed.packNumber - 1];
  const payload: BdExamPackData = {
    module: parsed.module,
    packNumber: parsed.packNumber,
    title: meta?.title ?? found.title,
    banglaSubtitle: meta?.banglaSubtitle ?? found.banglaSubtitle,
    words: found.words,
  };

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
