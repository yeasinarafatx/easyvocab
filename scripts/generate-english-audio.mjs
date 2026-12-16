import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

const execFileAsync = promisify(execFile);

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(path.join(process.cwd(), ".env.local"));

const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucketName = process.env.R2_BUCKET_NAME;

if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
  console.error("Missing R2 environment variables in .env.local");
  process.exit(1);
}

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId, secretAccessKey },
  forcePathStyle: true,
});

const args = process.argv.slice(2);
const levelsArgIndex = args.indexOf("--levels");
const force = args.includes("--force");
const allMode = args.includes("--all");
const concurrency = 6;

function discoverLevels() {
  if (levelsArgIndex !== -1 && args[levelsArgIndex + 1]) {
    return args[levelsArgIndex + 1].split(",").map((s) => s.trim()).filter(Boolean);
  }
  if (!allMode) {
    console.error("Usage: node scripts/generate-english-audio.mjs --levels beginner/level_01  OR  --all");
    process.exit(1);
  }
  const dataDir = path.join(process.cwd(), "src", "data");
  const list = [];
  for (const stage of fs.readdirSync(dataDir)) {
    const stageDir = path.join(dataDir, stage);
    if (!fs.statSync(stageDir).isDirectory()) continue;
    for (const file of fs.readdirSync(stageDir).sort()) {
      if (file.endsWith(".json")) {
        list.push(`${stage}/${file.replace(/\.json$/, "")}`);
      }
    }
  }
  return list;
}

async function existsInR2(key) {
  if (force) return false;
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function generateAndUpload(task) {
  const { key, text, voice, tmpFile } = task;
  if (await existsInR2(key)) {
    return "skipped";
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await execFileAsync("python3", [
        "-m",
        "edge_tts",
        "--voice",
        voice,
        "--text",
        text,
        "--write-media",
        tmpFile,
      ]);
      const body = fs.readFileSync(tmpFile);
      if (body.length < 200) {
        throw new Error(`Audio too small (${body.length} bytes)`);
      }
      await s3.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: key,
          Body: body,
          ContentType: "audio/mpeg",
          CacheControl: "public, max-age=31536000, immutable",
        })
      );
      try {
        fs.unlinkSync(tmpFile);
      } catch {}
      return "uploaded";
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  throw lastErr;
}

async function main() {
  const levels = discoverLevels();
  const tmpDir = "/tmp/vocabspeak-en-gen";
  fs.mkdirSync(tmpDir, { recursive: true });

  const tasks = [];
  for (const levelSpec of levels) {
    const [stage, file] = levelSpec.split("/");
    const jsonPath = path.join(process.cwd(), "src", "data", stage, `${file}.json`);
    if (!fs.existsSync(jsonPath)) {
      console.warn("Missing:", jsonPath);
      continue;
    }
    const levelNum = Number(file.replace("level_", "")) || 1;
    // Odd levels: American Male (Andrew), Even levels: American Female (Aria)
    const voice = levelNum % 2 === 1 ? "en-US-AndrewNeural" : "en-US-AriaNeural";
    const words = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    words.forEach((item, idx) => {
      const text = (item.word || "").trim();
      if (!text) return;
      const padded = String(idx).padStart(2, "0");
      tasks.push({
        key: `audio/en/${stage}/${file}/${padded}.mp3`,
        text,
        voice,
        tmpFile: path.join(tmpDir, `${stage}_${file}_${padded}.mp3`),
      });
    });
  }

  console.log(`Levels: ${levels.length}, Total English items: ${tasks.length}`);
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < tasks.length) {
      const myIdx = cursor++;
      const task = tasks[myIdx];
      try {
        const res = await generateAndUpload(task);
        if (res === "uploaded") uploaded++;
        else skipped++;
      } catch (err) {
        failed++;
        console.error(`Failed ${task.key}:`, err.message);
      }
      const done = uploaded + skipped + failed;
      if (done % 20 === 0 || done === tasks.length) {
        console.log(`Progress: ${done}/${tasks.length} (uploaded=${uploaded}, skipped=${skipped}, failed=${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {}
  console.log(`Done! uploaded=${uploaded}, skipped=${skipped}, failed=${failed}`);
  if (failed > 0) process.exit(1);
}

main();
