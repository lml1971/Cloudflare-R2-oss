import { get_account, hasAccess, unauthorized } from "@/utils/auth";
import { notFound, parseBucketPath } from "@/utils/bucket";
import {
  OFFICE_DOCUMENT_TYPES,
  createDocumentKey,
  encodePath,
  getExtension,
  signJwt,
} from "@/utils/onlyoffice";

const CALLBACK_TTL = 24 * 60 * 60;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export async function onRequestGet(context) {
  const [bucket, path] = parseBucketPath(context);
  if (!bucket || !path || path.startsWith("_$flaredrive$/")) return notFound();

  const extension = getExtension(path);
  const documentType = OFFICE_DOCUMENT_TYPES[extension];
  if (!documentType) return json({ error: "该文件类型不支持在线编辑" }, 400);

  const account = await get_account(context);
  const guest = context.env["GUEST"];
  const canWrite = Boolean(
    (account && hasAccess(account.permissions, path)) ||
      (typeof guest === "string" && guest && hasAccess(guest, path))
  );
  if (!account && !canWrite) return unauthorized();

  const baseUrl = (context.env["ONLYOFFICE_URL"] || "")
    .trim()
    .replace(/\/+$/, "");
  const secret = context.env["ONLYOFFICE_JWT_SECRET"];
  if (!baseUrl || typeof secret !== "string" || !secret) {
    return json(
      {
        error:
          "服务器未配置 ONLYOFFICE_URL 或 ONLYOFFICE_JWT_SECRET，无法启用在线编辑",
      },
      500
    );
  }

  const head = await bucket.head(path);
  if (!head) return notFound();

  const origin = new URL(context.request.url).origin;
  const etag = head.httpEtag;
  const fileName = path.split("/").pop() || path;
  const documentKey = await createDocumentKey(path, etag);

  const config: any = {
    document: {
      fileType: extension,
      key: documentKey,
      title: fileName,
      url: `${origin}/raw/${encodePath(path)}?v=${encodeURIComponent(etag)}`,
      permissions: { edit: canWrite, download: true, print: true },
    },
    documentType,
    editorConfig: {
      lang: "zh-CN",
      mode: canWrite ? "edit" : "view",
      user: {
        id: account?.username || "guest",
        name: account?.username || "访客",
      },
      customization: {
        autosave: canWrite,
        forcesave: canWrite,
        compactHeader: false,
        hideRightMenu: false,
        uiTheme: "theme-light",
      },
    },
    type: "desktop",
    width: "100%",
    height: "100%",
  };

  if (canWrite) {
    const callbackToken = await signJwt(
      { path, exp: Math.floor(Date.now() / 1000) + CALLBACK_TTL },
      secret
    );
    config.editorConfig.callbackUrl = `${origin}/api/onlyoffice/callback?token=${encodeURIComponent(
      callbackToken
    )}`;
  }

  const token = await signJwt(config, secret);

  return json({
    apiUrl: `${baseUrl}/web-apps/apps/api/documents/api.js`,
    fileName,
    editable: canWrite,
    config: { ...config, token },
  });
}
