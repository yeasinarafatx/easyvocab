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

const force = process.argv.includes("--force");
const VOICE = "bn-BD-PradeepNeural"; // Crisp Bangladeshi Male Neural voice (pairs cleanly with Female English voice)
const RATE = "+12%";
const CONCURRENCY = 6;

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
  const { key, text, tmpFile } = task;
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
        VOICE,
        `--rate=${RATE}`,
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
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  throw lastErr;
}

async function main() {
  const patternsDir = path.join(process.cwd(), "src", "data", "patterns");
  const files = fs
    .readdirSync(patternsDir)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const tmpDir = "/tmp/vocabspeak-patterns-bn-male";
  fs.mkdirSync(tmpDir, { recursive: true });

  const tasks = [];
  for (const filename of files) {
    const file = filename.replace(/\.json$/, "");
    const items = JSON.parse(fs.readFileSync(path.join(patternsDir, filename), "utf8"));
    items.forEach((item, idx) => {
      // 1) Main pattern Bangla meaning (00..09)
      const mainBn = (item.bangla || "").trim();
      if (mainBn) {
        const padded = String(idx).padStart(2, "0");
        tasks.push({
          key: `audio/bn/patterns/${file}/${padded}.mp3`,
          text: mainBn,
          tmpFile: path.join(tmpDir, `${file}_${padded}.mp3`),
        });
      }

      // 2) Chat partner prompt Bangla (100..109)
      const promptBn = (item.qaPromptBn || item.bangla || "").trim();
      if (promptBn) {
        const slot = String(100 + idx);
        tasks.push({
          key: `audio/bn/patterns/${file}/${slot}.mp3`,
          text: promptBn,
          tmpFile: path.join(tmpDir, `${file}_${slot}.mp3`),
        });
      }

      // 3) Chat correct reply Bangla (200..209)
      const replyBn = (item.qaSampleRepliesBn?.[0] || item.bangla || "").trim();
      if (replyBn) {
        const slot = String(200 + idx);
        tasks.push({
          key: `audio/bn/patterns/${file}/${slot}.mp3`,
          text: replyBn,
          tmpFile: path.join(tmpDir, `${file}_${slot}.mp3`),
        });
      }
    });
  }

  console.log(`Generating & uploading ${tasks.length} studio Male Bangla clips (${VOICE}, rate ${RATE}) to R2...`);
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < tasks.length) {
      const task = tasks[cursor++];
      try {
        const res = await generateAndUpload(task);
        if (res === "uploaded") uploaded++;
        else skipped++;
      } catch (err) {
        failed++;
        console.error(`Failed ${task.key}:`, err.message);
      }
      const done = uploaded + skipped + failed;
      if (done % 30 === 0 || done === tasks.length) {
        console.log(`Progress: ${done}/${tasks.length} (uploaded=${uploaded}, skipped=${skipped}, failed=${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`Done! uploaded=${uploaded}, skipped=${skipped}, failed=${failed}`);
  if (failed > 0) process.exit(1);
}

main();
