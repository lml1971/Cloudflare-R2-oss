import { get_admin_auth_status, unauthorized } from "@/utils/auth";
import { readAccessRecords } from "@/utils/raw-ip-access";

function json(data: unknown) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function onRequestGet(context: any) {
  if (!(await get_admin_auth_status(context))) return unauthorized();

  const records = await readAccessRecords(context);
  return json({
    records: records.map((record) => ({
      ip: record.ip,
      path: record.path,
      lastSeen: record.lastSeen,
      count: record.count,
      country: record.country,
      region: record.region,
      city: record.city,
    })),
  });
}
