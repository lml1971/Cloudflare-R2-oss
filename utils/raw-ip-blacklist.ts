import { resolveBucket } from "@/utils/bucket";

export const RAW_IP_BLACKLIST_KEY = "_$flaredrive$/raw-ip-blacklist.json";

export function normalizeIp(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const ip = value.trim();
  if (!ip || ip.length > 100 || /\s/.test(ip)) return null;

  const ipv4Parts = ip.split(".");
  if (
    ipv4Parts.length === 4 &&
    ipv4Parts.every((part) => /^\d{1,3}$/.test(part))
  ) {
    const numbers = ipv4Parts.map(Number);
    return numbers.every((part) => part <= 255)
      ? numbers.join(".")
      : null;
  }

  if (!ip.includes(":") || !/^[0-9a-fA-F:.]+$/.test(ip)) return null;

  try {
    const hostname = new URL(`http://[${ip}]/`).hostname;
    const normalized =
      hostname.startsWith("[") && hostname.endsWith("]")
        ? hostname.slice(1, -1)
        : hostname;
    return normalized.includes(":") ? normalized : null;
  } catch {
    return null;
  }
}

export async function readRawIpBlacklist(context: any): Promise<string[]> {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) return [];

  const object = await bucket.get(RAW_IP_BLACKLIST_KEY);
  if (!object) return [];

  try {
    const data = await object.json();
    if (!data || typeof data !== "object" || !Array.isArray(data.ips)) return [];

    const ips = (data.ips as unknown[])
      .map(normalizeIp)
      .filter((ip): ip is string => ip !== null);
    return [...new Set(ips)];
  } catch {
    return [];
  }
}

export async function writeRawIpBlacklist(context: any, ips: string[]) {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) throw new Error("未绑定存储桶");

  await bucket.put(RAW_IP_BLACKLIST_KEY, JSON.stringify({ ips }), {
    httpMetadata: { contentType: "application/json" },
  });
}

export async function isRawIpBlocked(context: any) {
  const requestIp = normalizeIp(
    context.request.headers.get("CF-Connecting-IP")
  );
  if (!requestIp) return false;

  const blacklist = await readRawIpBlacklist(context);
  return blacklist.includes(requestIp);
}
