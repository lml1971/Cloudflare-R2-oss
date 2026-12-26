import { get_account, hasAccess } from "@/utils/auth";
import { notFound, parseBucketPath } from "@/utils/bucket";

const TOKEN_HEADER = "X-Raw-Token";

function readList(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function matchesPrefix(prefix: string, path: string) {
  if (prefix === "*") return true;
  if (path === prefix) return true;
  return path.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`);
}

/** 路径是否落在 RAW_PROTECTED 的管辖范围内；配置为空时全部视为公开 */
function isProtectedPath(env, path: string) {
  return readList(env["RAW_PROTECTED"]).some((prefix) =>
    matchesPrefix(prefix, path)
  );
}

function ipToNumber(ip: string) {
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

function matchesIp(rule: string, ip: string) {
  if (rule === ip) return true;

  const [network, bitsText] = rule.split("/");
  if (!bitsText) return false;

  const bits = Number(bitsText);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;

  const networkValue = ipToNumber(network);
  const ipValue = ipToNumber(ip);
  if (networkValue === null || ipValue === null) return false;

  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (networkValue & mask) === (ipValue & mask);
}

function matchesUserAgent(rules: string[], userAgent: string) {
  const ua = userAgent.toLowerCase();
  return rules.some((rule) => ua.includes(rule.toLowerCase()));
}

function matchesReferer(rules: string[], referer: string) {
  if (!referer) return false;

  let hostname = "";
  try {
    hostname = new URL(referer).hostname.toLowerCase();
  } catch {
    return false;
  }

  return rules.some((rule) => {
    const normalized = rule.toLowerCase();
    if (/^https?:\/\//.test(normalized)) {
      return referer.toLowerCase().startsWith(normalized);
    }
    return hostname === normalized || hostname.endsWith(`.${normalized}`);
  });
}

/**
 * 链接保持不变的前提下按请求特征选择性放行，仅对 RAW_PROTECTED 中的路径生效：
 * 1. X-Raw-Token 请求头与 RAW_TOKEN 一致；
 * 2. 来源 IP 命中 RAW_ALLOW_IPS（支持单个 IP 或 CIDR）；
 * 3. User-Agent 包含 RAW_ALLOW_UA 中任一关键字；
 * 4. Referer 主机命中 RAW_ALLOW_REFERER 中任一条目；
 * 5. 已登录且账号对该路径有权限（网页端）。
 * 未配置 RAW_PROTECTED 时保持原有的公开读取行为。
 */
async function isAllowed(context, path: string) {
  const env = context.env;
  const request = context.request;

  if (!isProtectedPath(env, path)) return true;

  const expectedToken = env["RAW_TOKEN"];
  if (typeof expectedToken === "string" && expectedToken) {
    if (request.headers.get(TOKEN_HEADER) === expectedToken) return true;
  }

  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (
    ip &&
    readList(env["RAW_ALLOW_IPS"]).some((rule) => matchesIp(rule, ip))
  ) {
    return true;
  }

  if (
    matchesUserAgent(
      readList(env["RAW_ALLOW_UA"]),
      request.headers.get("User-Agent") || ""
    )
  ) {
    return true;
  }

  if (
    matchesReferer(
      readList(env["RAW_ALLOW_REFERER"]),
      request.headers.get("Referer") || ""
    )
  ) {
    return true;
  }

  const account = await get_account(context);
  return account !== null && hasAccess(account.permissions, path);
}

function accessDenied() {
  return new Response("没有访问权限", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="FlareDrive", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

const MEDIA_CONTENT_TYPES: Record<string, string> = {
  aac: "audio/aac",
  avi: "video/x-msvideo",
  flac: "audio/flac",
  m4a: "audio/mp4",
  m4v: "video/mp4",
  mkv: "video/x-matroska",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  mpeg: "video/mpeg",
  mpg: "video/mpeg",
  oga: "audio/ogg",
  ogg: "audio/ogg",
  ogv: "video/ogg",
  opus: "audio/ogg",
  wav: "audio/wav",
  webm: "video/webm",
};

function parseRange(value: string | null) {
  if (!value) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return undefined;

  if (!match[1]) {
    const suffix = Number(match[2]);
    return Number.isSafeInteger(suffix) && suffix > 0
      ? { suffix }
      : undefined;
  }

  const offset = Number(match[1]);
  if (!Number.isSafeInteger(offset)) return undefined;
  if (!match[2]) return { offset };

  const end = Number(match[2]);
  if (!Number.isSafeInteger(end) || end < offset) return undefined;
  return { offset, length: end - offset + 1 };
}

async function serveFile(context) {
  const [bucket, path] = parseBucketPath(context);
  if (!bucket) return notFound();

  const isThumbnail = path.startsWith("_$flaredrive$/thumbnails/");
  if (path.startsWith("_$flaredrive$/") && !isThumbnail) return notFound();

  if (!(await isAllowed(context, path))) return accessDenied();

  const range = context.request.headers.has("If-Range")
    ? undefined
    : parseRange(context.request.headers.get("Range"));
  let object;
  try {
    object = await bucket.get(path, {
      range,
      onlyIf: context.request.headers,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.endsWith("(10039)") ||
        /requested range is not satisfiable/i.test(error.message))
    ) {
      const head = await bucket.head(path);
      if (!head) return notFound();
      return new Response(
        context.request.method === "HEAD" ? null : "Range Not Satisfiable",
        {
          status: 416,
          headers: {
            "Accept-Ranges": "bytes",
            "Content-Range": `bytes */${head.size}`,
          },
        }
      );
    }
    throw error;
  }
  if (!object) return notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  headers.set("Accept-Ranges", "bytes");

  const extension = /\.([^.\/]+)$/.exec(path)?.[1].toLowerCase() || "";
  const mediaContentType = MEDIA_CONTENT_TYPES[extension];
  if (mediaContentType) {
    headers.set("Content-Type", mediaContentType);
    headers.set("Content-Disposition", "inline");
  }

  if (path.startsWith("_$flaredrive$/thumbnails/")) {
    headers.set("Cache-Control", "max-age=31536000");
  }

  if (isProtectedPath(context.env, path)) {
    headers.set("Cache-Control", "private, no-store");
  }

  if (!("body" in object)) {
    return new Response(null, { status: 304, headers });
  }

  let status = 200;
  let contentLength = object.size;
  const objectRange = object.range;
  if (range && objectRange) {
    const length =
      typeof objectRange.length === "number"
        ? objectRange.length
        : Math.min(objectRange.suffix, object.size);
    const offset =
      typeof objectRange.offset === "number"
        ? objectRange.offset
        : object.size - length;

    if (
      Number.isSafeInteger(offset) &&
      Number.isSafeInteger(length) &&
      length > 0
    ) {
      status = 206;
      contentLength = length;
      headers.set(
        "Content-Range",
        `bytes ${offset}-${offset + length - 1}/${object.size}`
      );
    }
  }
  headers.set("Content-Length", contentLength.toString());

  if (context.request.method === "HEAD") {
    await object.body.cancel();
    return new Response(null, { status, headers });
  }

  return new Response(object.body, { status, headers });
}

export async function onRequestGet(context) {
  return serveFile(context);
}

export async function onRequestHead(context) {
  return serveFile(context);
}
