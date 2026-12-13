const IPV4_RE = /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/;

function parseIpv4(value) {
  if (!IPV4_RE.test(value)) return null;
  const parts = value.split(".").map(Number);
  if (parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  let number = 0n;
  for (const part of parts) number = (number << 8n) | BigInt(part);
  return { family: 4, bits: 32, value: number };
}

export function parseKuroIpAddress(input) {
  if (typeof input !== "string") return null;
  const value = input.trim().toLowerCase();
  if (!value || value.length > 64 || value.includes("%") || value.includes("[") || value.includes("]")) return null;

  if (!value.includes(":")) return parseIpv4(value);

  let normalized = value;
  if (normalized.includes(".")) {
    const lastColon = normalized.lastIndexOf(":");
    if (lastColon < 0) return null;
    const ipv4 = parseIpv4(normalized.slice(lastColon + 1));
    if (!ipv4) return null;
    const high = Number((ipv4.value >> 16n) & 0xffffn).toString(16);
    const low = Number(ipv4.value & 0xffffn).toString(16);
    normalized = normalized.slice(0, lastColon + 1) + high + ":" + low;
  }

  if ((normalized.match(/::/g) || []).length > 1) return null;
  const hasCompression = normalized.includes("::");
  let groups;
  if (hasCompression) {
    const [leftText, rightText] = normalized.split("::");
    const left = leftText ? leftText.split(":") : [];
    const right = rightText ? rightText.split(":") : [];
    if (left.some(group => !/^[0-9a-f]{1,4}$/.test(group)) ||
        right.some(group => !/^[0-9a-f]{1,4}$/.test(group))) return null;
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...Array(missing).fill("0"), ...right];
  } else {
    groups = normalized.split(":");
    if (groups.length !== 8 || groups.some(group => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  }

  let number = 0n;
  for (const group of groups) number = (number << 16n) | BigInt(parseInt(group, 16));
  return { family: 6, bits: 128, value: number };
}

export function parseKuroIpNetwork(input) {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw || raw.length > 80 || (raw.match(/\//g) || []).length > 1) return null;
  const slash = raw.indexOf("/");
  const addressText = slash < 0 ? raw : raw.slice(0, slash);
  const address = parseKuroIpAddress(addressText);
  if (!address) return null;
  const prefixText = slash < 0 ? String(address.bits) : raw.slice(slash + 1);
  if (!/^(?:0|[1-9]\d{0,2})$/.test(prefixText)) return null;
  const prefix = Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > address.bits) return null;
  const shift = BigInt(address.bits - prefix);
  const networkValue = shift === 0n ? address.value : (address.value >> shift) << shift;
  // Match PostgreSQL's CIDR semantics: host bits must not be set in a network.
  if (networkValue !== address.value) return null;
  return { family: address.family, bits: address.bits, prefix, value: networkValue };
}

export function isKuroIpInNetwork(ip, network) {
  const address = parseKuroIpAddress(ip);
  const parsedNetwork = typeof network === "string" ? parseKuroIpNetwork(network) : network;
  if (!address || !parsedNetwork || address.family !== parsedNetwork.family) return false;
  const shift = BigInt(address.bits - parsedNetwork.prefix);
  const masked = shift === 0n ? address.value : (address.value >> shift) << shift;
  return masked === parsedNetwork.value;
}

export function findKuroIpBan(ip, bans, now = Date.now()) {
  if (!Array.isArray(bans)) return null;
  const matches = [];
  for (const ban of bans) {
    if (!ban || !["all", "write"].includes(ban.scope) || ban.revoked_at) continue;
    const starts = Date.parse(String(ban.starts_at || ""));
    if (!Number.isFinite(starts) || starts > now) continue;
    if (ban.expires_at) {
      const expires = Date.parse(String(ban.expires_at));
      if (!Number.isFinite(expires) || expires <= now) continue;
    }
    const network = parseKuroIpNetwork(ban.network);
    if (!network || !isKuroIpInNetwork(ip, network)) continue;
    matches.push({ ban, prefix: network.prefix });
  }
  matches.sort((a, b) =>
    (a.ban.scope === "all" ? 0 : 1) - (b.ban.scope === "all" ? 0 : 1) ||
    b.prefix - a.prefix ||
    String(b.ban.created_at || "").localeCompare(String(a.ban.created_at || ""))
  );
  return matches[0]?.ban || null;
}
