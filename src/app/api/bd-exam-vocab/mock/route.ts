import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import type { BdExamModule, BdExamPackData, BdExamWord } from "@/lib/bdExamVocab";

export interface BdMockQuestion {
  id: string;
  module: BdExamModule;
  word: string;
  bangla: string;
  examTags: string[];
  question: string;
  options: string[];
  answer: string;
  example: string;
  exampleBn: string;
  primaryNote: string;
}

const MODULES: BdExamModule[] = ["synonyms", "oneword", "prepositions", "idioms"];
const poolCache = new Map<BdExamModule, BdExamWord[]>();

function loadModulePool(mod: BdExamModule): BdExamWord[] {
  const cached = poolCache.get(mod);
  if (cached) return cached;

  const filePath = path.join(process.cwd(), "src", "data", "bd-exam-vocab", `${mod}.json`);
  if (!fs.existsSync(filePath)) return [];
  const packs = JSON.parse(fs.readFileSync(filePath, "utf8")) as BdExamPackData[];
  const words = packs.flatMap((p) => p.words || []);
  poolCache.set(mod, words);
  return words;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawCount = Number(searchParams.get("count") ?? "50");
  const count = rawCount === 25 || rawCount === 50 || rawCount === 100 ? rawCount : 50;

  const basePerMod = Math.floor(count / MODULES.length);
  let remainder = count - basePerMod * MODULES.length;

  const selected: BdMockQuestion[] = [];

  for (const mod of MODULES) {
    const take = basePerMod + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;

    const pool = shuffle(loadModulePool(mod)).slice(0, take);
    for (const w of pool) {
      selected.push({
        id: w.id,
        module: mod,
        word: w.word,
        bangla: w.bangla,
        examTags: w.examTags,
        question: w.mcqQuestion,
        options: shuffle([w.mcqAnswer, ...w.mcqDistractors]),
        answer: w.mcqAnswer,
        example: w.example,
        exampleBn: w.exampleBn,
        primaryNote: w.primaryNote,
      });
    }
  }

  return NextResponse.json(
    {
      count: selected.length,
      generatedAt: Date.now(),
      questions: shuffle(selected),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
