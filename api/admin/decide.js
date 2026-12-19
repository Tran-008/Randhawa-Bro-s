import { requireAdmin, db, audit, send, fail } from "../_lib/auth.js";

const DECISIONS = ["approved", "rejected", "suspended"];

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  try {
    const admin = await requireAdmin(req);
    const { companyId, decision } = req.body || {};
    if (!DECISIONS.includes(decision)) throw Object.assign(new Error("Invalid decision."), { status: 400 });
    const { data, error } = await db().from("companies").update({ status: decision }).eq("id", companyId).select("name").maybeSingle();
    if (error) throw error;
    if (!data) throw Object.assign(new Error("Company not found."), { status: 404 });
    await audit(admin.email, companyId, `company ${decision}`, data.name);
    return send(res, 200, { ok: true });
  } catch (err) {
    fail(res, err);
  }
}
