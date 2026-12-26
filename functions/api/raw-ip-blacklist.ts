import { get_admin_auth_status, unauthorized } from "@/utils/auth";
import {
  normalizeIp,
  readRawIpBlacklist,
  writeRawIpBlacklist,
} from "@/utils/raw-ip-blacklist";

function badRequest(message: string) {
  return new Response(message, { status: 400 });
}

function json(data: unknown) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function onRequestGet(context: any) {
  if (!(await get_admin_auth_status(context))) return unauthorized();

  const ips = await readRawIpBlacklist(context);
  return json({ ips });
}

export async function onRequestPost(context: any) {
  if (!(await get_admin_auth_status(context))) return unauthorized();

  let body;
  try {
    body = await context.request.json();
  } catch {
    return badRequest("请求内容格式错误");
  }
  if (!body || typeof body !== "object") return badRequest("请求内容格式错误");

  const ip = normalizeIp(body.ip);
  if (!ip) return badRequest("请输入有效的 IPv4 或 IPv6 地址");

  const ips = await readRawIpBlacklist(context);
  if (!ips.includes(ip)) {
    ips.push(ip);
    ips.sort();
    await writeRawIpBlacklist(context, ips);
  }

  return json({ ip, ips });
}

export async function onRequestDelete(context: any) {
  if (!(await get_admin_auth_status(context))) return unauthorized();

  const url = new URL(context.request.url);
  const ip = normalizeIp(url.searchParams.get("ip"));
  if (!ip) return badRequest("请输入有效的 IPv4 或 IPv6 地址");

  const ips = await readRawIpBlacklist(context);
  const remaining = ips.filter((item) => item !== ip);
  if (remaining.length !== ips.length) {
    await writeRawIpBlacklist(context, remaining);
  }

  return json({ ok: true, ips: remaining });
}
