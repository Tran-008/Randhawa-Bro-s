// Calls the server API with the signed-in user's Supabase session token. The server checks it on every call.
import { supabase } from "./supa.js";

async function call(path, { method = "GET", body, query } = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token || "";
  const qs = query ? `?${new URLSearchParams(query)}` : "";
  let res;
  try {
    res = await fetch(`/api/${path}${qs}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Check your internet connection.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || `Request failed (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return json;
}

export const getCompany = () => call("company");
export const saveCompany = (data) => call("company", { method: "PUT", body: { data } });
export const createCompany = (payload) => call("company-create", { method: "POST", body: payload });
export const clearMustChange = () => call("company-password", { method: "POST" });

export const adminCompanies = () => call("admin/companies");
export const adminDecide = (companyId, decision) => call("admin/decide", { method: "POST", body: { companyId, decision } });
export const adminCompany = (id) => call("admin/company", { query: { id } });
export const adminResetPassword = (companyId) => call("admin/reset-password", { method: "POST", body: { companyId } });
export const adminAudit = () => call("admin/audit");
