import { requireAdmin, db, audit, send, fail } from "../_lib/auth.js";

// Full read-only view of one company: invoices, stock, recipes, owner details.
export default async function handler(req, res) {
  try {
    const admin = await requireAdmin(req);
    const id = String(req.query.id || "");
    const { data, error } = await db().from("companies").select("id, name, status, owner_email, data").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!data) throw Object.assign(new Error("Company not found."), { status: 404 });
    await audit(admin.email, id, "viewed company data");
    return send(res, 200, data);
  } catch (err) {
    fail(res, err);
  }
}
