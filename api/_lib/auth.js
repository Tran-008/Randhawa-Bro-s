import { createClient } from "@supabase/supabase-js";

// Server-side Supabase client using the service role key. It bypasses row security, so it is only used here.
let service = null;
export const db = () => {
  if (!service) {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in Vercel.");
    if (key.startsWith("sb_publishable_") || key === process.env.VITE_SUPABASE_ANON_KEY) {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY contains a public key. Set the server secret in Vercel and redeploy.");
    }
    service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return service;
};

const httpError = (status, message) => Object.assign(new Error(message), { status });

function bearer(req) {
  const h = req.headers.authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

// Confirms the caller is signed in to Supabase Auth and returns their user record.
export async function currentUser(req) {
  const token = bearer(req);
  if (!token) throw httpError(401, "Please sign in.");
  const { data, error } = await db().auth.getUser(token);
  if (error || !data?.user) throw httpError(401, "Your session has expired. Please sign in again.");
  return data.user;
}

// Owners: a signed-in user linked to a company through the profiles table.
export async function requireOwner(req) {
  const user = await currentUser(req);
  const { data: profile, error } = await db().from("profiles").select("id, company_id, must_change").eq("id", user.id).maybeSingle();
  if (error) throw httpError(500, `Profile lookup failed: ${error.message}`);
  if (!profile) throw httpError(403, "No company is linked to this account.");
  return { user, profile };
}

// Super admin: a signed-in user listed in the admins table. Owners never appear there.
export async function requireAdmin(req) {
  const user = await currentUser(req);
  const { data, error } = await db().from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error) throw httpError(500, `Admin check failed: ${error.message}`);
  if (!data) throw httpError(403, `Not an administrator. Checked user ${user.id}; no matching row in admins.`);
  return user;
}

export function tempPassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => alphabet[b % alphabet.length]).join("");
}

export async function audit(actor, companyId, action, detail = "") {
  await db().from("audit_log").insert({ actor, company_id: companyId, action, detail });
}

export const send = (res, status, body) => res.status(status).setHeader("Content-Type", "application/json").send(JSON.stringify(body));
export const fail = (res, err) => send(res, err.status || 500, { error: err.message || "Something went wrong." });
