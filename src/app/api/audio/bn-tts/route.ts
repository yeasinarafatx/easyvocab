import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const raw = (searchParams.get("text") ?? "").trim();

    if (!raw || raw.length > 220) {
      return NextResponse.json({ error: "Invalid text" }, { status: 400 });
    }

    // Strip symbols that can make TTS say punctuation words while preserving natural Bangla
    const cleaned = raw.replace(/[•|]/g, " ").replace(/\s+/g, " ").trim();
    if (!cleaned) {
      return NextResponse.json({ error: "Empty text" }, { status: 400 });
    }

    const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=bn&q=${encodeURIComponent(cleaned)}`;
    const upstream = await fetch(ttsUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Referer: "https://translate.google.com/",
      },
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: "TTS unavailable" }, { status: 502 });
    }

    const arrayBuffer = await upstream.arrayBuffer();
    if (arrayBuffer.byteLength < 200) {
      return NextResponse.json({ error: "Empty audio" }, { status: 502 });
    }

    return new NextResponse(Buffer.from(arrayBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(arrayBuffer.byteLength),
        "Cache-Control": "public, max-age=604800, s-maxage=2592000",
      },
    });
  } catch (error) {
    console.error("Bangla dynamic TTS error:", error);
    return NextResponse.json({ error: "Failed to synthesize Bangla audio" }, { status: 500 });
  }
}
