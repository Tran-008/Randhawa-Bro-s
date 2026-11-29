import { sql, requireAuth, hashPassword, tempPassword, audit, send, fail } from "../_lib/auth.js";

// GET: list companies with invoice counts. POST: create a company and its owner login.
export default async function handler(req, res) {
  try {
    const auth = requireAuth(req, "superadmin");
    const db = sql();
    if (req.method === "GET") {
      const rows = await db`select c.id, c.name, c.created_at,
          coalesce(jsonb_array_length(c.data->'invoices'), 0) as invoice_count,
          (select u.login_id from users u where u.company_id = c.id order by u.created_at limit 1) as owner_login,
          (select u.id from users u where u.company_id = c.id order by u.created_at limit 1) as owner_id
        from companies c order by c.created_at desc`;
      return send(res, 200, { companies: rows });
    }
    if (req.method === "POST") {
      const { companyName, ownerName, ownerLoginId, businessId = "kirana", state = "", gstin = "", address = "", custom = null } = req.body || {};
      if (!companyName || !ownerLoginId) throw Object.assign(new Error("Company name and owner login ID are required."), { status: 400 });
      const loginId = String(ownerLoginId).trim().toLowerCase();
      if (loginId === "superadmin") throw Object.assign(new Error("That login ID is reserved."), { status: 400 });
      const exists = await db`select 1 from users where login_id = ${loginId}`;
      if (exists.length) throw Object.assign(new Error("That login ID is already in use."), { status: 409 });

      const companyId = crypto.randomUUID();
      const data = {
        company: { name: companyName.trim(), gstin, state, address, businessId, ...(custom ? { custom } : {}) },
        items: [], recipes: [], invoices: [], extraCats: [],
      };
      const password = tempPassword();
      await db`insert into companies (id, name, business_id, data) values (${companyId}, ${companyName.trim()}, ${businessId}, ${JSON.stringify(data)}::jsonb)`;
      await db`insert into users (id, company_id, login_id, name, role, hash, must_change)
        values (${crypto.randomUUID()}, ${companyId}, ${loginId}, ${ownerName || ""}, 'owner', ${hashPassword(password)}, true)`;
      await audit(db, auth.sub, companyId, "company created", companyName.trim());
      return send(res, 201, { companyId, loginId, temporaryPassword: password });
    }
    return send(res, 405, { error: "Method not allowed" });
  } catch (err) {
    fail(res, err);
  }
}
