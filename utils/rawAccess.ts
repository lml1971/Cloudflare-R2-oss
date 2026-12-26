import { resolveBucket } from "@/utils/bucket";

/** 直链放行名单存放在内部目录，/raw 不会对外提供该路径 */
export const RAW_ACCESS_KEY = "_$flaredrive$/raw-access.json";

export interface RawAccessConfig {
  paths: string[];
}

export async function readRawAccess(context): Promise<RawAccessConfig | null> {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) return null;

  let object;
  try {
    object = await bucket.get(RAW_ACCESS_KEY);
  } catch {
    // 读取失败时按“已启用且无放行”处理，避免意外公开
    return { paths: [] };
  }
  if (!object) return null;

  try {
    const data = await object.json();
    return {
      paths: Array.isArray(data?.paths)
        ? data.paths.filter((item) => typeof item === "string" && item)
        : [],
    };
  } catch {
    return { paths: [] };
  }
}

export async function writeRawAccess(context, config: RawAccessConfig) {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) throw new Error("未绑定存储桶");

  await bucket.put(RAW_ACCESS_KEY, JSON.stringify(config), {
    httpMetadata: { contentType: "application/json" },
  });
}

export async function deleteRawAccess(context) {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) throw new Error("未绑定存储桶");

  await bucket.delete(RAW_ACCESS_KEY);
}

export function normalizeRawPath(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/^\/+/, "");
}

/** 条目以 / 结尾表示整个目录，否则按完整文件路径匹配 */
export function matchesRawPath(path: string, entry: string) {
  if (entry === "*") return true;
  if (path === entry) return true;
  return entry.endsWith("/") && path.startsWith(entry);
}
