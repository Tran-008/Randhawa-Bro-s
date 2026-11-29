import { sql, requireAuth, audit, send, fail } from "../_lib/auth.js";

// Read-only view of one company's data for the super admin.
export default async function handler(req, res) {
  try {
    const auth = requireAuth(req, "superadmin");
    const companyId = String(req.query.id || "");
    const db = sql();
    const rows = await db`select name, data from companies where id = ${companyId} limit 1`;
    if (!rows[0]) throw Object.assign(new Error("Company not found."), { status: 404 });
    await audit(db, auth.sub, companyId, "viewed company data");
    return send(res, 200, { name: rows[0].name, data: rows[0].data });
  } catch (err) {
    fail(res, err);
  }
}
