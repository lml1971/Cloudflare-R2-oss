import { get_auth_status, unauthorized } from "@/utils/auth";

export async function onRequest(context) {
  if (!(await get_auth_status(context))) return unauthorized();

  return new Response("access", {
    status: 200,
  });
}