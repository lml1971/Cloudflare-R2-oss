const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** OnlyOffice 支持的办公文件扩展名及其文档类型 */
export const OFFICE_DOCUMENT_TYPES: Record<string, string> = {
  doc: "word",
  docm: "word",
  docx: "word",
  dot: "word",
  dotx: "word",
  odt: "word",
  ott: "word",
  rtf: "word",
  txt: "word",
  csv: "cell",
  ods: "cell",
  ots: "cell",
  xls: "cell",
  xlsm: "cell",
  xlsx: "cell",
  xlt: "cell",
  xltx: "cell",
  odp: "slide",
  otp: "slide",
  pot: "slide",
  potx: "slide",
  ppt: "slide",
  pptm: "slide",
  pptx: "slide",
};

/** 保存回 R2 时使用的 Content-Type；已有对象会优先沿用原值 */
export const OFFICE_CONTENT_TYPES: Record<string, string> = {
  csv: "text/csv",
  doc: "application/msword",
  docm: "application/vnd.ms-word.document.macroEnabled.12",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  dot: "application/msword",
  dotx: "application/vnd.openxmlformats-officedocument.wordprocessingml.template",
  odp: "application/vnd.oasis.opendocument.presentation",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odt: "application/vnd.oasis.opendocument.text",
  otp: "application/vnd.oasis.opendocument.presentation-template",
  ott: "application/vnd.oasis.opendocument.text-template",
  ots: "application/vnd.oasis.opendocument.spreadsheet-template",
  pot: "application/vnd.ms-powerpoint",
  potx: "application/vnd.openxmlformats-officedocument.presentationml.template",
  ppt: "application/vnd.ms-powerpoint",
  pptm: "application/vnd.ms-powerpoint.presentation.macroEnabled.12",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  rtf: "application/rtf",
  txt: "text/plain; charset=utf-8",
  xls: "application/vnd.ms-excel",
  xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xlt: "application/vnd.ms-excel",
  xltx: "application/vnd.openxmlformats-officedocument.spreadsheetml.template",
};

export function getExtension(path: string) {
  return /\.([^.\/]+)$/.exec(path)?.[1].toLowerCase() || "";
}

/** 把对象 key 编码为可以安全放进 URL 路径的形式，保留目录分隔符 */
export function encodePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function base64UrlEncode(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlDecode(value: string) {
  const padded =
    value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function importHmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/** 生成 HS256 JWT，OnlyOffice 与保存回调都使用同一种令牌 */
export async function signJwt(payload: unknown, secret: string) {
  const header = base64UrlEncode(
    encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  );
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const data = `${header}.${body}`;
  const signature = await crypto.subtle.sign(
    "HMAC",
    await importHmacKey(secret),
    encoder.encode(data)
  );
  return `${data}.${base64UrlEncode(new Uint8Array(signature))}`;
}

/** 校验 HS256 JWT；签名不合法或格式错误时返回 null */
export async function verifyJwt(token: string, secret: string): Promise<any> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const data = `${parts[0]}.${parts[1]}`;
  let signature: Uint8Array;
  try {
    signature = base64UrlDecode(parts[2]);
  } catch {
    return null;
  }

  const valid = await crypto.subtle.verify(
    "HMAC",
    await importHmacKey(secret),
    signature,
    encoder.encode(data)
  );
  if (!valid) return null;

  try {
    return JSON.parse(decoder.decode(base64UrlDecode(parts[1])));
  } catch {
    return null;
  }
}

/** OnlyOffice 的文档 key 需要随文件内容变化，否则会命中旧缓存 */
export async function createDocumentKey(path: string, etag: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`${path}:${etag}`)
  );
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
