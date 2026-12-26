#!/usr/bin/env node
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

const execFileAsync = promisify(execFile);

// Load .env.local automatically
try {
  const envRaw = await fs.readFile(path.join(process.cwd(), ".env.local"), "utf8");
  for (const line of envRaw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
} catch {
  // ignore
}

const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucket = process.env.R2_BUCKET_NAME;

if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
  console.error("Missing R2 env vars in .env.local");
  process.exit(1);
}

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId, secretAccessKey },
});

const VOICE_MAP = {
  "gb-female": "en-GB-SoniaNeural",
  "gb-male": "en-GB-RyanNeural",
  "au-female": "en-AU-NatashaNeural",
  "au-male": "en-AU-WilliamNeural",
  "us-female": "en-US-JennyNeural",
  "us-male": "en-US-GuyNeural",
};

const targetTest = process.argv[2] || ""; // optional e.g. "test_01"
const forceOverwrite = process.argv.includes("--force");

const dataRoot = path.join(process.cwd(), "src", "data", "ielts-mock");
const tmpDir = "/tmp/vocabspeak-ielts-audio";
await fs.mkdir(tmpDir, { recursive: true });

async function existsInR2(key) {
  if (forceOverwrite) return false;
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function synthesizeSegment(voiceKey, text, outPath) {
  const voice = VOICE_MAP[voiceKey] || "en-GB-SoniaNeural";
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await execFileAsync(
        "python3",
        [
          "-m",
          "edge_tts",
          "--voice",
          voice,
          "--rate=-3%",
          "--text",
          text,
          "--write-media",
          outPath,
        ],
        { timeout: 60000 }
      );
      return await fs.readFile(outPath);
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 1200 * attempt));
    }
  }
  throw lastErr;
}

const entries = await fs.readdir(dataRoot);
const testDirs = entries
  .filter((name) => /^test_\d{2}$/.test(name))
  .filter((name) => (!targetTest || targetTest.startsWith("--") ? true : name === targetTest))
  .sort();

const tasks = [];
for (const testDir of testDirs) {
  const listeningPath = path.join(dataRoot, testDir, "listening.json");
  let parsed;
  try {
    parsed = JSON.parse(await fs.readFile(listeningPath, "utf8"));
  } catch {
    continue;
  }
  for (const partObj of parsed.parts || []) {
    tasks.push({ testDir, partObj, key: `audio/ielts/${testDir}/part_${partObj.part}.mp3` });
  }
}

let uploaded = 0;
let skipped = 0;
let failed = 0;
let nextIndex = 0;
const CONCURRENCY = 4;

async function worker() {
  while (nextIndex < tasks.length) {
    const idx = nextIndex++;
    const { testDir, partObj, key } = tasks[idx];
    if (await existsInR2(key)) {
      skipped += 1;
      continue;
    }

    try {
      const buffers = [];
      const lines = partObj.transcript || [];
      for (let i = 0; i < lines.length; i += 1) {
        const turn = lines[i];
        const segPath = path.join(tmpDir, `${testDir}_p${partObj.part}_t${i}.mp3`);
        const buf = await synthesizeSegment(turn.voice, turn.text, segPath);
        buffers.push(buf);
      }

      const combined = Buffer.concat(buffers);
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: combined,
          ContentType: "audio/mpeg",
          CacheControl: "public, max-age=31536000, immutable",
        })
      );
      uploaded += 1;
      console.log(`[${uploaded + skipped + failed}/${tasks.length}] UPLOADED ${key} (${Math.round(combined.byteLength / 1024)} KB)`);
    } catch (err) {
      failed += 1;
      console.error(`FAILED ${key}:`, err instanceof Error ? err.message : err);
    }
  }
}

console.log(`Processing ${tasks.length} IELTS Listening audio parts (concurrency=${CONCURRENCY})...`);
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
console.log(`Done! uploaded=${uploaded}, skipped=${skipped}, failed=${failed}`);
if (failed > 0) process.exit(1);
