// Authenticated one-time import of re-encrypted KURO Studio projects from KURO Lab.
const MAX_ROWS = 500;
const MAX_BODY_BYTES = 10 * 1024 * 1024;

function encodeBase64(value) {
  const bytes = new Uint8Array(value);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

async function resolveProjectKey(env) {
  const configured = env?.KURO_STUDIO_PROJECT_KEY;
  if (!configured) throw new Error("KuroGame Studio project key is unavailable.");
  if (typeof configured !== "string") return configured;
  const binary = atob(configured);
  const raw = Uint8Array.from(binary, ch => ch.charCodeAt(0));
  if (raw.byteLength !== 32) throw new Error("KuroGame Studio project key must be a 256-bit raw key.");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encryptProjectBackup(value, key) {
  if (!key) throw new Error("KuroGame Studio project key is unavailable.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return JSON.stringify({
    schemaVersion: 1,
    algorithm: "AES-GCM",
    iv: encodeBase64(iv),
    ciphertext: encodeBase64(ciphertext)
  });
}

async function decryptProjectBackup(value, key) {
  const record = JSON.parse(String(value || ""));
  const binary = atob(String(record.iv || ""));
  const iv = Uint8Array.from(binary, ch => ch.charCodeAt(0));
  const cipherBinary = atob(String(record.ciphertext || ""));
  const ciphertext = Uint8Array.from(cipherBinary, ch => ch.charCodeAt(0));
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(plaintext));
}

export async function handleKuroStudioProjectRekeyImport(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const authorization = String(request.headers.get("Authorization") || "");
  const suppliedToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  let authorized = false;
  const expectedToken = String(env?.KURO_STUDIO_MIGRATION_TOKEN || "");
  if (expectedToken) {
    authorized = suppliedToken === expectedToken;
  } else {
    const expectedHash = String(env?.KURO_STUDIO_MIGRATION_TOKEN_SHA256 || "").toLowerCase();
    if (/^[a-f0-9]{64}$/.test(expectedHash) && suppliedToken) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(suppliedToken));
      const actualHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      let difference = actualHash.length ^ expectedHash.length;
      for (let index = 0; index < 64; index++) {
        difference |= actualHash.charCodeAt(index) ^ expectedHash.charCodeAt(index);
      }
      authorized = difference === 0;
    }
  }
  if (!authorized) return json({ ok: false, error: "unauthorized" }, 401);
  const database = env?.KURO_GAME_CODE_DB;
  if (!database || !env?.KURO_STUDIO_PROJECT_KEY) return json({ ok: false, error: "studio_database_or_key_unavailable" }, 503);
  const key = await resolveProjectKey(env);

  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    return json({ ok: false, error: "payload_too_large" }, 413);
  }
  let body;
  try { body = JSON.parse(raw); } catch (_) { return json({ ok: false, error: "invalid_json" }, 400); }
  const rows = body?.rows;
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) {
    return json({ ok: false, error: "invalid_rows" }, 400);
  }

  const statements = [];
  for (const row of rows) {
    const id = String(row?.id || "");
    const ownerId = String(row?.ownerId || "");
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(id) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId) ||
        !row?.project || row.project.id !== id) {
      return json({ ok: false, error: "invalid_project_metadata" }, 400);
    }

    const encryptedPayload = await encryptProjectBackup({
      schemaVersion: 1,
      ownerId,
      project: row.project
    }, key);
    // Verify the newly encrypted payload before it is written.
    const roundTrip = await decryptProjectBackup(encryptedPayload, key);
    if (roundTrip?.schemaVersion !== 1 || roundTrip.ownerId !== ownerId || roundTrip.project?.id !== id) {
      return json({ ok: false, error: "project_encryption_verification_failed" }, 500);
    }

    statements.push(database.prepare(
      "INSERT INTO game_studio_projects " +
      "(id,owner_id,name,project_type,encrypted_payload,created_at,updated_at,deleted_at) " +
      "VALUES (?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(owner_id,id) DO UPDATE SET " +
      "name=excluded.name,project_type=excluded.project_type,encrypted_payload=excluded.encrypted_payload," +
      "created_at=excluded.created_at,updated_at=excluded.updated_at,deleted_at=excluded.deleted_at"
    ).bind(
      id,
      ownerId,
      String(row.name || "無題のプロジェクト").slice(0, 100),
      String(row.projectType || "blank").slice(0, 40),
      encryptedPayload,
      String(row.createdAt || new Date().toISOString()),
      String(row.updatedAt || new Date().toISOString()),
      row.deletedAt == null ? null : String(row.deletedAt)
    ));
  }

  if (statements.length) await database.batch(statements);
  const count = await database.prepare(
    "SELECT COUNT(*) AS total FROM game_studio_projects"
  ).first();
  if (Number(count?.total) < rows.length) {
    return json({ ok: false, error: "post_import_count_mismatch" }, 500);
  }
  return json({ ok: true, imported: rows.length });
}
