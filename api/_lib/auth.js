import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";

export const sql = () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set in Vercel environment variables.");
  return neon(process.env.DATABASE_URL);
};

// Password hashes are stored as "salt:hash" using scrypt. Plain passwords are never stored.
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, "hex");
  return expected.length === candidate.length && crypto.timingSafeEqual(expected, candidate);
}

// Session tokens: base64url(payload).HMAC-SHA256 signature, valid for 12 hours.
const secret = () => {
  if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET is not set in Vercel environment variables.");
  return process.env.AUTH_SECRET;
};
const b64 = (s) => Buffer.from(s).toString("base64url");

export function signToken(payload) {
  const body = b64(JSON.stringify({ ...payload, exp: Date.now() + 12 * 60 * 60 * 1000 }));
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readToken(token) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (!payload.exp || payload.exp < Date.now()) return null;
  return payload;
}

export function requireAuth(req, role) {
  const header = req.headers.authorization || "";
  const payload = readToken(header.startsWith("Bearer ") ? header.slice(7) : "");
  if (!payload) {
    const err = new Error("Please sign in again.");
    err.status = 401;
    throw err;
  }
  if (role && payload.role !== role) {
    const err = new Error("Not allowed.");
    err.status = 403;
    throw err;
  }
  return payload;
}

// Temporary passwords avoid look-alike characters so they can be read out or typed.
export function tempPassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(12);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function audit(db, actor, companyId, action, detail = "") {
  await db`insert into audit_log (actor, company_id, action, detail) values (${actor}, ${companyId}, ${action}, ${detail})`;
}

export function send(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json").send(JSON.stringify(body));
}

export function fail(res, err) {
  send(res, err.status || 500, { error: err.message || "Something went wrong." });
}
