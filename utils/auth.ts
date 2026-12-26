import { readUsers, verifyPassword } from "@/utils/users";

function getPath(context) {
  const pathSegments = (context.params.path || []) as string[];
  return decodeURIComponent(pathSegments.join("/"));
}

function getCredentials(context): { username: string; password: string } | null {
  const authorization = context.request.headers.get("Authorization");
  if (!authorization) return null;

  const [scheme, credentials] = authorization.split(/\s+/, 2);
  if (scheme.toLowerCase() !== "basic" || !credentials) return null;

  let account: string;
  try {
    account = atob(credentials);
  } catch {
    return null;
  }

  const separator = account.indexOf(":");
  if (separator === -1) return { username: account, password: "" };
  return {
    username: account.slice(0, separator),
    password: account.slice(separator + 1),
  };
}

export function hasAccess(permissions: string, path: string) {
  return permissions
    .split(",")
    .some(
      (prefix) => prefix === "*" || (prefix !== "" && path.startsWith(prefix))
    );
}

/** 账号信息：优先使用账号库中的账号，其次回退到环境变量中配置的 账号:密码 */
export async function get_account(context) {
  const credentials = getCredentials(context);
  if (!credentials) return null;

  const users = await readUsers(context);
  const record = users[credentials.username];
  if (record) {
    if (!(await verifyPassword(credentials.password, record))) return null;
    return {
      username: credentials.username,
      permissions: record.permissions || "",
      source: "store" as const,
    };
  }

  const permissions = context.env[`${credentials.username}:${credentials.password}`];
  if (typeof permissions !== "string" || !permissions) return null;

  return {
    username: credentials.username,
    permissions,
    source: "env" as const,
  };
}

export async function get_auth_status(context) {
  const path = getPath(context);
  const account = await get_account(context);

  if (
    path.startsWith("_$flaredrive$/thumbnails/") &&
    (context.env["GUEST"] || account)
  ) {
    return true;
  }

  if (context.env["GUEST"] && hasAccess(context.env["GUEST"], path)) {
    return true;
  }

  return account !== null && hasAccess(account.permissions, path);
}

export async function get_read_auth_status(context) {
  return (await get_account(context)) !== null;
}

export async function get_admin_auth_status(context) {
  const account = await get_account(context);
  return account !== null && hasAccess(account.permissions, "");
}

export function unauthorized() {
  return new Response("没有操作权限", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="FlareDrive", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

/** 未登录时不弹出浏览器登录框，供前端静默探测登录状态使用 */
export function unauthorizedSilent() {
  return new Response("未登录", {
    status: 401,
    headers: { "Cache-Control": "no-store" },
  });
}
