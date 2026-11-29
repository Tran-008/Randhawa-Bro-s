import { sql, requireAuth, hashPassword, tempPassword, audit, send, fail } from "../_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  try {
    const auth = requireAuth(req, "superadmin");
    const { companyId } = req.body || {};
    const db = sql();
    const password = tempPassword();
    const rows = await db`update users set hash = ${hashPassword(password)}, must_change = true
      where company_id = ${companyId} and role = 'owner' returning login_id`;
    if (!rows[0]) throw Object.assign(new Error("No owner account for this company."), { status: 404 });
    await audit(db, auth.sub, companyId, "password reset", rows[0].login_id);
    return send(res, 200, { loginId: rows[0].login_id, temporaryPassword: password });
  } catch (err) {
    fail(res, err);
  }
}
