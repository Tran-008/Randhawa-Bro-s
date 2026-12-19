import { requireOwner, db, send, fail } from "./_lib/auth.js";

const MAX_BYTES = 4 * 1024 * 1024;

// GET: the owner's company, its approval status, and its data (only once approved).
// PUT: save the company's data (approved companies only).
export default async function handler(req, res) {
  try {
    const { user, profile } = await requireOwner(req);
    const { data: company, error } = await db().from("companies").select("id, name, status, data").eq("id", profile.company_id).maybeSingle();
    if (error || !company) throw Object.assign(new Error("Company not found."), { status: 404 });

    if (req.method === "GET") {
      const approved = company.status === "approved";
      return send(res, 200, {
        status: company.status,
        name: company.name,
        mustChange: profile.must_change,
        data: approved ? company.data : null,
      });
    }
    if (req.method === "PUT") {
      if (company.status !== "approved") throw Object.assign(new Error("This company is not approved."), { status: 403 });
      const { data } = req.body || {};
      if (!data || typeof data !== "object" || !data.company) throw Object.assign(new Error("Invalid company data."), { status: 400 });
      if (JSON.stringify(data).length > MAX_BYTES) throw Object.assign(new Error("Company data is too large to save."), { status: 413 });
      const { error: upErr } = await db().from("companies").update({
        name: data.company.name || company.name,
        data,
        invoice_count: Array.isArray(data.invoices) ? data.invoices.length : 0,
      }).eq("id", company.id);
      if (upErr) throw upErr;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: "Method not allowed" });
  } catch (err) {
    fail(res, err);
  }
}
