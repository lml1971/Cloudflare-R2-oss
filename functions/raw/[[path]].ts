import { notFound, parseBucketPath } from "@/utils/bucket";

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

async function serveFile(context) {
  const [bucket, path] = parseBucketPath(context);
  if (!bucket) return notFound();

  const rangeHeaders = context.request.headers.has("If-Range")
    ? undefined
    : context.request.headers;
  let object;
  try {
    object = await bucket.get(path, {
      range: rangeHeaders,
      onlyIf: context.request.headers,
    });
  } catch (error) {
    if (error instanceof Error && error.message.endsWith("(10039)")) {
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

  const contentType = headers.get("Content-Type")?.split(";", 1)[0].trim();
  if (!contentType || contentType === "application/octet-stream") {
    const extension = /\.([^.\/]+)$/.exec(path)?.[1].toLowerCase() || "";
    const mediaContentType = MEDIA_CONTENT_TYPES[extension];
    if (mediaContentType) headers.set("Content-Type", mediaContentType);
  }

  if (path.startsWith("_$flaredrive$/thumbnails/")) {
    headers.set("Cache-Control", "max-age=31536000");
  }

  if (!("body" in object)) {
    return new Response(null, { status: 304, headers });
  }

  let status = 200;
  let contentLength = object.size;
  const range = object.range;
  if (
    range &&
    typeof range.offset === "number" &&
    typeof range.length === "number" &&
    range.length > 0 &&
    range.length < object.size
  ) {
    status = 206;
    contentLength = range.length;
    headers.set(
      "Content-Range",
      `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`
    );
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
