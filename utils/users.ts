import { resolveBucket } from "@/utils/bucket";

export const USERS_KEY = "_$flaredrive$/users.json";

const ITERATIONS = 100000;

export interface UserRecord {
  salt: string;
  hash: string;
  permissions: string;
}

export type UserStore = Record<string, UserRecord>;

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function derive(password: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password) as unknown as ArrayBuffer,
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as unknown as ArrayBuffer,
      iterations: ITERATIONS,
      hash: "SHA-256",
    },
    key,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(
  password: string
): Promise<{ salt: string; hash: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt);
  return { salt: toBase64(salt), hash: toBase64(hash) };
}

export async function verifyPassword(password: string, record: UserRecord) {
  let expected: Uint8Array;
  try {
    expected = fromBase64(record.hash);
  } catch {
    return false;
  }

  const actual = await derive(password, fromBase64(record.salt));
  if (actual.length !== expected.length) return false;

  let difference = 0;
  for (let i = 0; i < actual.length; i++) difference |= actual[i] ^ expected[i];
  return difference === 0;
}

export async function readUsers(context): Promise<UserStore> {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) return {};

  const object = await bucket.get(USERS_KEY);
  if (!object) return {};

  try {
    const data = await object.json();
    return data && typeof data === "object" ? (data as UserStore) : {};
  } catch {
    return {};
  }
}

export async function writeUsers(context, users: UserStore) {
  const bucket = resolveBucket(context.env, context.request);
  if (!bucket) throw new Error("未绑定存储桶");

  await bucket.put(USERS_KEY, JSON.stringify(users), {
    httpMetadata: { contentType: "application/json" },
  });
}

export function normalizePermissions(value: unknown) {
  if (typeof value !== "string") return "";
  return value
    .split(",")
    .map((permission) => permission.trim())
    .filter(Boolean)
    .join(",");
}

export function isValidUsername(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 64 &&
    !/[:/\\\s]/.test(value)
  );
}
