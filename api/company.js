import { sql, requireAuth, send, fail } from "./_lib/auth.js";

const MAX_BYTES = 4 * 1024 * 1024;

export default async function handler(req, res) {
  try {
    const auth = requireAuth(req, "owner");
    const db = sql();
    if (req.method === "GET") {
      const rows = await db`select name, data from companies where id = ${auth.company} limit 1`;
      if (!rows[0]) throw Object.assign(new Error("Company not found."), { status: 404 });
      return send(res, 200, { name: rows[0].name, data: rows[0].data });
    }
    if (req.method === "PUT") {
      const { data } = req.body || {};
      if (!data || typeof data !== "object" || !data.company) throw Object.assign(new Error("Invalid company data."), { status: 400 });
      const text = JSON.stringify(data);
      if (text.length > MAX_BYTES) throw Object.assign(new Error("Company data is too large to save."), { status: 413 });
      await db`update companies set data = ${text}::jsonb, name = ${data.company.name || ""} where id = ${auth.company}`;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: "Method not allowed" });
  } catch (err) {
    fail(res, err);
  }
}
