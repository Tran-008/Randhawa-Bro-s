import { requireAdmin, db, send, fail } from "../_lib/auth.js";

export default async function handler(req, res) {
  try {
    await requireAdmin(req);
    const { data, error } = await db().from("audit_log").select("id, at, actor, company_id, action, detail")
      .order("at", { ascending: false }).limit(300);
    if (error) throw error;
    const ids = [...new Set(data.map((r) => r.company_id).filter(Boolean))];
    const { data: names } = ids.length ? await db().from("companies").select("id, name").in("id", ids) : { data: [] };
    const byId = Object.fromEntries((names || []).map((n) => [n.id, n.name]));
    return send(res, 200, { entries: data.map((r) => ({ ...r, company_name: byId[r.company_id] || "" })) });
  } catch (err) {
    fail(res, err);
  }
}
