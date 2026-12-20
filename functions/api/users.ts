import {
  get_account,
  get_admin_auth_status,
  unauthorized,
  unauthorizedSilent,
} from "@/utils/auth";
import {
  hashPassword,
  isValidUsername,
  normalizePermissions,
  readUsers,
  writeUsers,
} from "@/utils/users";

function badRequest(message: string) {
  return new Response(message, { status: 400 });
}

function json(data: unknown) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isAdmin(permissions: string) {
  return permissions.split(",").includes("*");
}

function isEnvAccount(context, username: string) {
  return Object.keys(context.env).some((key) => key.startsWith(`${username}:`));
}

export async function onRequestGet(context) {
  const account = await get_account(context);
  const url = new URL(context.request.url);
  const isMe = url.searchParams.has("me");

  if (!account) return isMe ? unauthorizedSilent() : unauthorized();

  if (isMe) {
    return json({
      username: account.username,
      permissions: account.permissions,
      admin: isAdmin(account.permissions),
      source: account.source,
    });
  }

  if (!isAdmin(account.permissions)) return unauthorized();

  const users = await readUsers(context);
  return json({
    users: Object.entries(users)
      .map(([username, record]) => ({
        username,
        permissions: record.permissions || "",
      }))
      .sort((a, b) => a.username.localeCompare(b.username)),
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

  const username =
    typeof body.username === "string" ? body.username.trim() : "";
  if (!isValidUsername(username))
    return badRequest("用户名不能为空，且不能包含空格、冒号或斜杠，最长 64 个字符");

  const originalUsername =
    typeof body.originalUsername === "string" && body.originalUsername.trim()
      ? body.originalUsername.trim()
      : "";
  const permissions = normalizePermissions(body.permissions);
  const password = typeof body.password === "string" ? body.password : "";

  const users = await readUsers(context);
  const existing = originalUsername ? users[originalUsername] : undefined;
  if (originalUsername && !existing) {
    if (isEnvAccount(context, originalUsername))
      return badRequest("环境变量中配置的账号不可修改，请在 Cloudflare Pages 设置中修改");
    return badRequest("账号不存在");
  }

  const isRenaming = originalUsername !== "" && originalUsername !== username;
  if (isRenaming && users[username]) return badRequest("用户名已存在");
  if (!originalUsername && users[username]) return badRequest("用户名已存在");

  if (!existing && !password) return badRequest("请输入密码");
  if (originalUsername === account.username && !isAdmin(permissions))
    return badRequest("不能取消自己的管理员权限");

  const credentials = password
    ? await hashPassword(password)
    : { salt: existing!.salt, hash: existing!.hash };

  if (isRenaming) delete users[originalUsername];

  users[username] = {
    salt: credentials.salt,
    hash: credentials.hash,
    permissions,
  };
  await writeUsers(context, users);

  return json({ username, permissions });
}

export async function onRequestDelete(context) {
  const account = await get_account(context);
  if (!account || !isAdmin(account.permissions)) return unauthorized();

  const url = new URL(context.request.url);
  const username = (url.searchParams.get("name") || "").trim();
  if (!username) return badRequest("缺少用户名");
  if (username === account.username)
    return badRequest("不能删除当前登录的账号");

  const users = await readUsers(context);
  if (!users[username]) return badRequest("账号不存在");

  delete users[username];
  await writeUsers(context, users);

  return json({ ok: true });
}
