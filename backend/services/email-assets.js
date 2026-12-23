const PRIVATE_HOSTS = new Set(["localhost", "localhost.localdomain"]);

function isPublicHttps(url) {
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (PRIVATE_HOSTS.has(host) || host.endsWith(".localhost") || host.endsWith(".local")) return false;
  if (host === "::" || host === "::1" || (host.includes(":") && (host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:") || host.startsWith("::ffff:")))) return false;
  const octets = host.split(".").map(Number);
  if (octets.length === 4 && octets.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19))) return false;
  }
  return true;
}

/**
 * Resolve a product photo to a Gmail-safe absolute HTTPS URL. Email clients
 * cannot reach local/private assets, so fail closed and omit the <img> tag.
 */
export function publicEmailImage(image, apiBase) {
  if (!image || !apiBase) return "";
  try {
    const base = new URL(String(apiBase).trim());
    if (!isPublicHttps(base)) return "";
    const raw = String(image).trim();
    if (!raw || /^(?:data|cid|blob):/i.test(raw)) return "";
    const url = /^https?:\/\//i.test(raw)
      ? new URL(raw)
      : new URL(raw.startsWith("/") ? raw : "/" + raw.replace(/^\.\/+/, ""), base.origin);
    return isPublicHttps(url) ? url.href : "";
  } catch {
    return "";
  }
}
