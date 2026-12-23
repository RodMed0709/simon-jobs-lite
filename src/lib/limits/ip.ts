import { isIP } from "node:net";

/**
 * Amplify Gen 3 serves the app through its own CloudFront distribution, which overwrites
 * CloudFront-Viewer-Address ("ip:port") on every request. X-Forwarded-For, X-Real-IP and
 * Forwarded keep whatever the client sent, so they are never read here.
 */
export const VIEWER_ADDRESS_HEADER = "cloudfront-viewer-address";

export function parseViewerAddress(value: string | null): string | null {
  const match = /^(?:\[([^\]]+)\]|([^\s,[\]]+)):(\d{1,5})$/.exec(value ?? "");
  if (!match || Number(match[3]) > 65535) return null;
  const ip = match[1] ?? match[2];
  return isIP(ip) ? ip : null;
}

/** The /48 around an IPv6 address: someone with many /64 prefixes shares this one. Null for IPv4. */
export function ipNetwork(ip: string): string | null {
  const bucket = ipBucket(ip);
  return bucket.endsWith("/64") ? `${bucket.split(":").slice(0, 3).join(":")}::/48` : null;
}

/** One person usually holds a whole IPv6 /64, so IPv6 addresses are grouped by that prefix. */
export function ipBucket(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];

  const [head, tail] = ip.toLowerCase().split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  // A dotted IPv4 ending takes the place of two groups.
  const width = left.length + right.length + (ip.includes(".") ? 1 : 0);
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - width)).fill("0"), ...right];
  return groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":") + "::/64";
}
