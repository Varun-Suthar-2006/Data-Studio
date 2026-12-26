import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/* APP_SECRET from the environment, or a random one kept in the data folder */
export function loadSecret(dir) {
  if (process.env.APP_SECRET) return process.env.APP_SECRET;
  const file = join(dir, "secret.key");
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  return readFileSync(file, "utf8").trim();
}
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

export function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password, salt, 32).toString("hex")}`;
}
export function checkPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  return same(scryptSync(password, Buffer.from(salt, "hex"), 32), Buffer.from(hash, "hex"));
}
export function sign(secret, payload, hours = 12) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + hours * 3600000 })).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}
export function verify(secret, token) {
  const [body, mac] = String(token || "").split(".");
  if (!body || !mac) return null;
  if (!same(Buffer.from(mac), Buffer.from(createHmac("sha256", secret).update(body).digest("base64url")))) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url"));
  return payload.exp > Date.now() ? payload : null;
}
/* source settings hold database passwords, so they are encrypted on disk */
const key = (secret) => createHash("sha256").update(secret).digest();
export function encrypt(secret, value) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(secret), iv);
  const data = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}
export function decrypt(secret, text) {
  const b = Buffer.from(text, "base64");
  const d = createDecipheriv("aes-256-gcm", key(secret), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
}
