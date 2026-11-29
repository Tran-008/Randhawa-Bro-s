import { sql, verifyPassword, signToken, audit, send, fail } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  try {
    const { loginId = "", password = "" } = req.body || {};
    const id = String(loginId).trim().toLowerCase();

    // Super admin: credentials come only from Vercel environment variables.
    if (id === "superadmin") {
      if (!verifyPassword(password, process.env.SUPER_ADMIN_PASSWORD_HASH || "")) {
        return send(res, 401, { error: "Incorrect login ID or password." });
      }
      const token = signToken({ sub: "superadmin", role: "superadmin" });
      return send(res, 200, { token, role: "superadmin" });
    }

    const db = sql();
    const rows = await db`select u.id, u.company_id, u.login_id, u.name, u.hash, u.must_change, c.name as company_name
      from users u join companies c on c.id = u.company_id where u.login_id = ${id} limit 1`;
    const user = rows[0];
    if (!user || !verifyPassword(password, user.hash)) {
      return send(res, 401, { error: "Incorrect login ID or password." });
    }
    await audit(db, user.login_id, user.company_id, "login");
    const token = signToken({ sub: user.id, role: "owner", company: user.company_id });
    return send(res, 200, { token, role: "owner", mustChange: user.must_change, companyName: user.company_name, name: user.name });
  } catch (err) {
    fail(res, err);
  }
}
