import { sql, requireAuth, send, fail } from "../_lib/auth.js";

export default async function handler(req, res) {
  try {
    requireAuth(req, "superadmin");
    const rows = await sql()`select a.id, a.at, a.actor, a.action, a.detail, c.name as company_name
      from audit_log a left join companies c on c.id = a.company_id order by a.at desc limit 300`;
    return send(res, 200, { entries: rows });
  } catch (err) {
    fail(res, err);
  }
}
