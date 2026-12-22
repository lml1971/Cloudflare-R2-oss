import { resolveBucket } from "@/utils/bucket";
import {
  OFFICE_CONTENT_TYPES,
  getExtension,
  verifyJwt,
} from "@/utils/onlyoffice";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

/** OnlyOffice 在文档就绪保存或强制保存时回调这里，把新文件写回 R2 */
export async function onRequestPost(context) {
  const secret = context.env["ONLYOFFICE_JWT_SECRET"];
  if (typeof secret !== "string" || !secret) return json({ error: 1 }, 500);

  const token = new URL(context.request.url).searchParams.get("token");
  const claims = token ? await verifyJwt(token, secret) : null;
  if (!claims || typeof claims.path !== "string" || !claims.path) {
    return json({ error: 1 }, 403);
  }
  if (claims.path.startsWith("_$flaredrive$/")) return json({ error: 1 }, 403);
  if (typeof claims.exp === "number" && claims.exp * 1000 < Date.now()) {
    return json({ error: 1 }, 403);
  }

  let body: any;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: 1 }, 400);
  }

  // 启用 JWT 时，实际内容在 OnlyOffice 签名的 payload 里
  const headerToken = (context.request.headers.get("Authorization") || "").replace(
    /^Bearer\s+/i,
    ""
  );
  const documentToken =
    typeof body?.token === "string" && body.token ? body.token : headerToken;
  if (documentToken) {
    const payload = await verifyJwt(documentToken, secret);
    if (!payload) return json({ error: 1 }, 403);
    body = payload;
  }

  const status = Number(body?.status);
  if (status === 2 || status === 6) {
    const source = typeof body.url === "string" ? body.url : "";
    if (!source) return json({ error: 1 }, 400);

    const bucket = resolveBucket(context.env, context.request);
    if (!bucket) return json({ error: 1 }, 500);

    const path = claims.path;
    const existing = await bucket.head(path);
    const contentType =
      existing?.httpMetadata?.contentType ||
      OFFICE_CONTENT_TYPES[getExtension(path)];

    try {
      const response = await fetch(source);
      if (!response.ok) return json({ error: 1 }, 502);
      await bucket.put(path, response.body, {
        httpMetadata: contentType ? { contentType } : undefined,
        customMetadata: existing?.customMetadata || {},
      });
    } catch (error) {
      console.error("保存 OnlyOffice 文档失败", error);
      return json({ error: 1 }, 500);
    }
  }

  return json({ error: 0 });
}
