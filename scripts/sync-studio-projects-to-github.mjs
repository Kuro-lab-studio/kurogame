import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const ACCOUNT_ID = String(process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
const API_TOKEN = String(process.env.CLOUDFLARE_API_TOKEN || "").trim();
// Read only from the destination KURO Game account after the Studio re-key migration.
const GAME_CODE_DATABASE_ID = "acf08218-823a-45b4-a973-afc1445f861d";
const OUTPUT_ROOT = path.join("game-source", "studio-projects");
const API_BASE = "https://api.cloudflare.com/client/v4";
const MAX_PROJECTS = 5000;
const MAX_ENCRYPTED_BYTES = 5_000_000;

if (!ACCOUNT_ID || !API_TOKEN) {
  throw new Error("Cloudflare API credentials are required for the Studio project backup.");
}

async function queryD1(sql, params = []) {
  const response = await fetch(
    API_BASE + "/accounts/" + encodeURIComponent(ACCOUNT_ID) +
      "/d1/database/" + GAME_CODE_DATABASE_ID + "/query",
    {
      method: "POST",
      headers: {
        authorization: "Bearer " + API_TOKEN,
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": "kuro-studio-project-sync"
      },
      body: JSON.stringify({ sql, params }),
      signal: AbortSignal.timeout(30_000)
    }
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const detail = Array.isArray(payload?.errors)
      ? payload.errors.map(error => error.message).join("; ")
      : "invalid Cloudflare D1 response";
    throw new Error("Cloudflare D1 query failed (HTTP " + response.status + "): " + detail);
  }
  const result = Array.isArray(payload.result) ? payload.result[0] : null;
  if (!result?.success || !Array.isArray(result.results)) {
    throw new Error("Cloudflare D1 returned an invalid query result.");
  }
  return result.results;
}

function safeProjectId(value) {
  const id = String(value || "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(id)) {
    throw new Error("Studio project catalog contains an invalid project ID.");
  }
  return id;
}

function ownerDirectory(ownerId) {
  if (!/^[0-9a-f-]{36}$/i.test(String(ownerId || ""))) {
    throw new Error("Studio project catalog contains an invalid owner ID.");
  }
  return createHash("sha256").update(String(ownerId), "utf8").digest("hex").slice(0, 32);
}

function validateEncryptedPayload(value, projectId) {
  if (typeof value !== "string" || Buffer.byteLength(value, "utf8") > MAX_ENCRYPTED_BYTES) {
    throw new Error("Studio project " + projectId + " has an invalid or oversized encrypted payload.");
  }
  let record;
  try { record = JSON.parse(value); } catch (_) {
    throw new Error("Studio project " + projectId + " has malformed encrypted JSON.");
  }
  if (record?.schemaVersion !== 1 || record?.algorithm !== "AES-GCM" ||
      typeof record.iv !== "string" || typeof record.ciphertext !== "string") {
    throw new Error("Studio project " + projectId + " does not have a supported encrypted payload.");
  }
  return value.endsWith("\n") ? value : value + "\n";
}

const [countRows, rows] = await Promise.all([
  queryD1("SELECT COUNT(*) AS total FROM game_studio_projects WHERE deleted_at IS NULL"),
  queryD1(
    "SELECT id,owner_id,encrypted_payload FROM game_studio_projects " +
    "WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT " + MAX_PROJECTS
  )
]);
const total = Number(countRows[0]?.total || 0);
if (!Number.isSafeInteger(total) || total < 0 || total > MAX_PROJECTS || rows.length !== total) {
  throw new Error("Studio project catalog is incomplete or exceeds the safe sync limit; refusing to prune GitHub backups.");
}

const activeFiles = new Set();
for (const row of rows) {
  const projectId = safeProjectId(row.id);
  const ownerDir = ownerDirectory(row.owner_id);
  const encrypted = validateEncryptedPayload(row.encrypted_payload, projectId);
  const directory = path.join(OUTPUT_ROOT, ownerDir);
  const outputFile = path.join(directory, projectId + ".json");
  await mkdir(directory, { recursive: true });

  let current = null;
  try { current = await readFile(outputFile, "utf8"); } catch (_) {}
  if (current !== encrypted) await writeFile(outputFile, encrypted, "utf8");
  activeFiles.add(path.posix.join(ownerDir, projectId + ".json"));
}

await mkdir(OUTPUT_ROOT, { recursive: true });
let removed = 0;
const ownerDirectories = await readdir(OUTPUT_ROOT, { withFileTypes: true });
for (const entry of ownerDirectories) {
  if (!entry.isDirectory() || !/^[0-9a-f]{32}$/.test(entry.name)) continue;
  const directory = path.join(OUTPUT_ROOT, entry.name);
  const files = await readdir(directory, { withFileTypes: true });
  for (const file of files) {
    if (!file.isFile() || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}\.json$/.test(file.name)) continue;
    const relative = path.posix.join(entry.name, file.name);
    if (!activeFiles.has(relative)) {
      await rm(path.join(directory, file.name), { force: true });
      removed += 1;
    }
  }
  const remaining = await readdir(directory);
  if (!remaining.length) await rm(directory, { recursive: false, force: true });
}

// Keep this job independent of the public, plaintext published-game archive.
console.log("Encrypted KURO Game Studio project snapshots synchronized:", rows.length, "removed:", removed);
