import { sql, requireAuth, hashPassword, audit, send, fail } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  try {
    const auth = requireAuth(req, "owner");
    const { newPassword = "" } = req.body || {};
    if (String(newPassword).length < 8) throw Object.assign(new Error("Password must be at least 8 characters."), { status: 400 });
    const db = sql();
    const rows = await db`update users set hash = ${hashPassword(newPassword)}, must_change = false where id = ${auth.sub} returning login_id, company_id`;
    if (!rows[0]) throw Object.assign(new Error("Account not found."), { status: 404 });
    await audit(db, rows[0].login_id, rows[0].company_id, "password changed");
    return send(res, 200, { ok: true });
  } catch (err) {
    fail(res, err);
  }
}
