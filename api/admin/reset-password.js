import { requireAdmin, db, tempPassword, audit, send, fail } from "../_lib/auth.js";

// Sets a temporary password for the company's owner. The owner must change it on next sign-in.
export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  try {
    const admin = await requireAdmin(req);
    const { companyId } = req.body || {};
    const { data: profile } = await db().from("profiles").select("id").eq("company_id", companyId).limit(1).maybeSingle();
    if (!profile) throw Object.assign(new Error("No owner account for this company."), { status: 404 });
    const password = tempPassword();
    const { error } = await db().auth.admin.updateUserById(profile.id, { password });
    if (error) throw error;
    await db().from("profiles").update({ must_change: true }).eq("id", profile.id);
    await audit(admin.email, companyId, "password reset");
    return send(res, 200, { temporaryPassword: password });
  } catch (err) {
    fail(res, err);
  }
}
