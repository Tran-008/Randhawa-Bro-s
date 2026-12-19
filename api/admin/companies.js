import { requireAdmin, db, send, fail } from "../_lib/auth.js";

export default async function handler(req, res) {
  try {
    await requireAdmin(req);
    const { data, error } = await db().from("companies")
      .select("id, name, status, owner_email, invoice_count, created_at").order("created_at", { ascending: false });
    if (error) throw error;
    return send(res, 200, { companies: data });
  } catch (err) {
    fail(res, err);
  }
}
