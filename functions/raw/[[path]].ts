import { notFound, parseBucketPath } from "@/utils/bucket";
import { recordAccess } from "@/utils/raw-ip-access";
import { isRawIpBlocked, normalizeIp } from "@/utils/raw-ip-blacklist";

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
  if (await isRawIpBlocked(context)) {
    return new Response("Forbidden", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const [bucket, path] = parseBucketPath(context);
  if (!bucket) return notFound();

  const isThumbnail = path.startsWith("_$flaredrive$/thumbnails/");
  if (path.startsWith("_$flaredrive$/") && !isThumbnail) return notFound();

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

  if (!path.startsWith("_$flaredrive$/")) {
    const clientIp = normalizeIp(
      context.request.headers.get("CF-Connecting-IP")
    );
    if (clientIp && typeof context.waitUntil === "function") {
      context.waitUntil(recordAccess(context, clientIp, path));
    }
  }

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
