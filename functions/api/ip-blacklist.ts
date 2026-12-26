import { get_account, unauthorized, unauthorizedSilent } from "@/utils/auth";
import {
  normalizeIpRule,
  readIpBlacklist,
  writeIpBlacklist,
} from "@/utils/ipBlacklist";

function json(data: unknown) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function badRequest(message: string) {
  return new Response(message, { status: 400 });
}

function isAdmin(permissions: string) {
  return permissions.split(",").includes("*");
}

function clientIp(context) {
  return context.request.headers.get("CF-Connecting-IP") || "";
}

export async function onRequestGet(context) {
  const account = await get_account(context);
  if (!account || !isAdmin(account.permissions)) return unauthorizedSilent();

  const ips = await readIpBlacklist(context);
  return json({ ips, ip: clientIp(context) });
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

  const rule = normalizeIpRule(body?.ip);
  if (!rule)
    return badRequest("请填写有效的 IP 或 IPv4 网段，例如 1.2.3.4 或 10.0.0.0/8");

  const ips = await readIpBlacklist(context);
  if (!ips.includes(rule)) ips.push(rule);
  await writeIpBlacklist(context, ips);

  return json({ ips, ip: clientIp(context) });
}

export async function onRequestDelete(context) {
  const account = await get_account(context);
  if (!account || !isAdmin(account.permissions)) return unauthorized();

  const rule = normalizeIpRule(
    new URL(context.request.url).searchParams.get("ip")
  );
  if (!rule) return badRequest("缺少 IP");

  const ips = (await readIpBlacklist(context)).filter((item) => item !== rule);
  await writeIpBlacklist(context, ips);

  return json({ ips, ip: clientIp(context) });
}
