import { get_account, unauthorized, unauthorizedSilent } from "@/utils/auth";
import {
  deleteRawAccess,
  matchesRawPath,
  normalizeRawPath,
  readRawAccess,
  writeRawAccess,
} from "@/utils/rawAccess";

function json(data: unknown) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function badRequest(message: string, status = 400) {
  return new Response(message, { status });
}

function isAdmin(permissions: string) {
  return permissions.split(",").includes("*");
}

export async function onRequestGet(context) {
  const account = await get_account(context);
  if (!account) return unauthorizedSilent();

  const config = await readRawAccess(context);
  return json({
    enabled: config !== null,
    paths: config ? config.paths : [],
    admin: isAdmin(account.permissions),
  });
}

export async function onRequestPost(context) {
  const account = await get_account(context);
  if (!account || !isAdmin(account.permissions)) return unauthorized();

  let body;
  try {
    body = await context.request.json();
  } catch {
    return badRequest("请求内容格式错误");
  }
  if (!body || typeof body !== "object") return badRequest("请求内容格式错误");

  const path = normalizeRawPath(body.path);
  if (!path) return badRequest("缺少路径");
  if (path.startsWith("_$flaredrive$/")) return badRequest("内部路径不可放行");

  const config = await readRawAccess(context);
  const paths = new Set(config ? config.paths : []);

  if (body.allow !== false) {
    paths.add(path);
  } else {
    paths.delete(path);
    paths.delete(`${path.replace(/\/+$/, "")}/`);

    const covered = [...paths].find((entry) => matchesRawPath(path, entry));
    if (covered)
      return badRequest(
        `该路径已被上级目录放行（${covered}），请先取消该目录的放行`,
        409
      );
  }

  const next = { paths: [...paths] };
  await writeRawAccess(context, next);
  return json({ enabled: true, paths: next.paths });
}

export async function onRequestDelete(context) {
  const account = await get_account(context);
  if (!account || !isAdmin(account.permissions)) return unauthorized();

  await deleteRawAccess(context);
  return json({ enabled: false, paths: [] });
}
