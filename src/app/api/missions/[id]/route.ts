import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";

const MISSION_ID_RE = /^mission-(\d{1,2})$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const match = id?.trim().match(MISSION_ID_RE);
    if (!match) {
      return NextResponse.json({ error: "Invalid mission id" }, { status: 400 });
    }

    const num = Number(match[1]);
    if (!Number.isInteger(num) || num < 1 || num > 20) {
      return NextResponse.json({ error: "Mission out of range" }, { status: 404 });
    }

    const padded = String(num).padStart(2, "0");
    const filePath = path.join(process.cwd(), "src", "data", "missions", `mission_${padded}.json`);

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: "Mission data not found" }, { status: 404 });
    }

    const raw = fs.readFileSync(filePath, "utf8");
    const data = JSON.parse(raw);

    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
      },
    });
  } catch (error) {
    console.error("Mission API error:", error);
    return NextResponse.json({ error: "Failed to load mission" }, { status: 500 });
  }
}
