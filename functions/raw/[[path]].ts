import { get_account, hasAccess } from "@/utils/auth";
import { notFound, parseBucketPath } from "@/utils/bucket";
import { matchesRawPath, readRawAccess } from "@/utils/rawAccess";

const ACCOUNT_CACHE_TTL = 60000;
const accountCache = new Map<
  string,
  { account: { username: string; permissions: string }; expires: number }
>();

/** 账号校验包含 PBKDF2，预览文件时会被连续调用，这里按凭据做短时缓存 */
async function getCachedAccount(context) {
  const authorization = context.request.headers.get("Authorization");
  if (!authorization) return null;

  const now = Date.now();
  const cached = accountCache.get(authorization);
  if (cached && cached.expires > now) return cached.account;

  const account = await get_account(context);
  if (account) {
    accountCache.set(authorization, {
      account,
      expires: now + ACCOUNT_CACHE_TTL,
    });
  }
  return account;
}

/**
 * 返回取值含义：
 * public  —— 匿名可读（未启用放行名单，或路径已在名单中）
 * account —— 需登录且账号对该路径有权限
 * denied  —— 拒绝
 */
async function resolveAccess(context, path: string, isThumbnail: boolean) {
  if (isThumbnail) return "public";

  const config = await readRawAccess(context);
  if (!config) return "public";
  if (config.paths.some((entry) => matchesRawPath(path, entry)))
    return "public";

  const account = await getCachedAccount(context);
  if (account && hasAccess(account.permissions, path)) return "account";
  return "denied";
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

  const access = await resolveAccess(context, path, isThumbnail);
  if (access === "denied") return accessDenied();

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

  if (access === "account") {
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
