import { requireOwner, db, audit, send, fail } from "./_lib/auth.js";

// Called after an owner has set a new password, to clear the "must change password" flag.
export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  try {
    const { user, profile } = await requireOwner(req);
    await db().from("profiles").update({ must_change: false }).eq("id", profile.id);
    await audit(user.email, profile.company_id, "password changed");
    return send(res, 200, { ok: true });
  } catch (err) {
    fail(res, err);
  }
}
