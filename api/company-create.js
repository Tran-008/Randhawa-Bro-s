import { currentUser, db, audit, send, fail } from "./_lib/auth.js";

// An owner creates their own company. It starts as "pending" until a super admin approves it.
export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  try {
    const user = await currentUser(req);
    const { data: existing } = await db().from("profiles").select("id").eq("id", user.id).maybeSingle();
    if (existing) throw Object.assign(new Error("This account already has a company."), { status: 409 });

    const { companyName, businessId = "kirana", state = "", gstin = "", address = "", custom = null } = req.body || {};
    if (!companyName || !state) throw Object.assign(new Error("Company name and state are required."), { status: 400 });

    const company = { name: String(companyName).trim(), gstin, state, address, businessId, ...(custom ? { custom } : {}) };
    const data = { company, items: [], recipes: [], invoices: [], extraCats: [] };
    const { data: row, error } = await db().from("companies").insert({
      name: company.name, business_id: businessId, status: "pending", owner_email: user.email, invoice_count: 0, data,
    }).select("id").single();
    if (error) throw error;

    const { error: pErr } = await db().from("profiles").insert({ id: user.id, company_id: row.id, name: user.user_metadata?.name || "", must_change: false });
    if (pErr) {
      await db().from("companies").delete().eq("id", row.id);
      throw pErr;
    }
    await audit(user.email, row.id, "company requested", company.name);
    return send(res, 201, { status: "pending" });
  } catch (err) {
    fail(res, err);
  }
}
