function getPath(context) {
  const pathSegments = (context.params.path || []) as string[];
  return decodeURIComponent(pathSegments.join("/"));
}

function getPermissions(context): string | null {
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

  const permissions = context.env[account];
  return typeof permissions === "string" && permissions ? permissions : null;
}

function hasAccess(permissions: string, path: string) {
  return permissions
    .split(",")
    .some(
      (prefix) => prefix === "*" || (prefix !== "" && path.startsWith(prefix))
    );
}

export function get_auth_status(context) {
  const path = getPath(context);
  const permissions = getPermissions(context);

  if (
    path.startsWith("_$flaredrive$/thumbnails/") &&
    (context.env["GUEST"] || permissions)
  ) {
    return true;
  }

  if (
    context.env["GUEST"] &&
    hasAccess(context.env["GUEST"], path)
  ) {
    return true;
  }

  return permissions !== null && hasAccess(permissions, path);
}

export function get_read_auth_status(context) {
  return getPermissions(context) !== null;
}

export function get_admin_auth_status(context) {
  const permissions = getPermissions(context);
  return permissions !== null && hasAccess(permissions, "");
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
