import { resolveBucket } from "@/utils/bucket";

/** 直链 IP 黑名单存放在内部目录，/raw 不会对外提供该路径 */
export const IP_BLACKLIST_KEY = "_$flaredrive$/ip-blacklist.json";

export async function readIpBlacklist(context): Promise<string[]> {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) return [];

  let object;
  try {
    object = await bucket.get(IP_BLACKLIST_KEY);
  } catch {
    return [];
  }
  if (!object) return [];

  try {
    const data = await object.json();
    return Array.isArray(data?.ips)
      ? data.ips.filter((item) => typeof item === "string" && item)
      : [];
  } catch {
    return [];
  }
}

export async function writeIpBlacklist(context, ips: string[]) {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) throw new Error("未绑定存储桶");

  await bucket.put(IP_BLACKLIST_KEY, JSON.stringify({ ips }), {
    httpMetadata: { contentType: "application/json" },
  });
}

function ipv4ToNumber(ip: string) {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;

  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const byte = Number(part);
    if (byte > 255) return null;
    value = value * 256 + byte;
  }
  return value;
}

/** 支持单个 IP（IPv4 或 IPv6）和 IPv4 网段；无效输入返回空字符串 */
export function normalizeIpRule(value: unknown) {
  if (typeof value !== "string") return "";
  const rule = value.trim();
  if (!rule) return "";

  if (rule.includes("/")) {
    const [network, bitsText] = rule.split("/");
    if (!/^\d{1,2}$/.test(bitsText)) return "";
    const bits = Number(bitsText);
    if (bits > 32 || ipv4ToNumber(network) === null) return "";
    return `${network}/${bits}`;
  }

  if (ipv4ToNumber(rule) !== null) return rule;
  if (rule.includes(":") && /^[0-9a-fA-F:.]+$/.test(rule)) return rule.toLowerCase();
  return "";
}

export function matchesIp(rule: string, ip: string) {
  if (rule === ip) return true;

  const [network, bitsText] = rule.split("/");
  if (!bitsText) return rule === ip.toLowerCase();

  const networkValue = ipv4ToNumber(network);
  const ipValue = ipv4ToNumber(ip);
  if (networkValue === null || ipValue === null) return false;

  const bits = Number(bitsText);
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (networkValue & mask) === (ipValue & mask);
}
