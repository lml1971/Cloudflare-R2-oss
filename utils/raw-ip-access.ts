import { resolveBucket } from "@/utils/bucket";
import { normalizeIp } from "@/utils/raw-ip-blacklist";

export const RAW_IP_ACCESS_KEY = "_$flaredrive$/raw-ip-access.json";

const MAX_RECORDS = 500;
const THROTTLE_MS = 60 * 1000;

export interface AccessRecord {
  ip: string;
  path: string;
  lastSeen: number;
  count: number;
}

function parseRecords(data: unknown): AccessRecord[] {
  if (!data || typeof data !== "object") return [];
  const list = (data as { records?: unknown }).records;
  if (!Array.isArray(list)) return [];

  const records: AccessRecord[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const ip = normalizeIp(record.ip);
    if (!ip) continue;

    records.push({
      ip,
      path: typeof record.path === "string" ? record.path : "",
      lastSeen:
        typeof record.lastSeen === "number" ? record.lastSeen : 0,
      count: typeof record.count === "number" ? record.count : 1,
    });
  }
  return records;
}

export async function readAccessRecords(context: any): Promise<AccessRecord[]> {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) return [];

  const object = await bucket.get(RAW_IP_ACCESS_KEY);
  if (!object) return [];

  try {
    return parseRecords(await object.json());
  } catch {
    return [];
  }
}

/** 记录一次直链访问，由调用方通过 waitUntil 异步执行，不阻塞文件返回 */
export async function recordAccess(context: any, ip: string, path: string) {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) return;

  const now = Date.now();
  const records = await readAccessRecords(context);

  const existing = records.find(
    (record) => record.ip === ip && record.path === path
  );

  if (existing) {
    // 同一 IP 短时间内重复访问不重复落盘，避免频繁写入
    if (now - existing.lastSeen < THROTTLE_MS) return;
    existing.lastSeen = now;
    existing.count += 1;
  } else {
    records.push({ ip, path, lastSeen: now, count: 1 });
  }

  records.sort((a, b) => b.lastSeen - a.lastSeen);

  await bucket.put(
    RAW_IP_ACCESS_KEY,
    JSON.stringify({ records: records.slice(0, MAX_RECORDS) }),
    { httpMetadata: { contentType: "application/json" } }
  );
}
