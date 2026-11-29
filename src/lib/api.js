// Client for the server API. The session token lives in this browser only; the server verifies it on every call.
const TOKEN_KEY = "rbim.session";

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
};
export const setToken = (t) => {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ }
};

async function call(path, { method = "GET", body, query } = {}) {
  const qs = query ? `?${new URLSearchParams(query)}` : "";
  let res;
  try {
    res = await fetch(`/api/${path}${qs}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Check your internet connection.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) setToken("");
    throw new Error(json.error || `Request failed (${res.status}).`);
  }
  return json;
}

export const login = (loginId, password) => call("login", { method: "POST", body: { loginId, password } });
export const changePassword = (newPassword) => call("change-password", { method: "POST", body: { newPassword } });
export const getCompany = () => call("company");
export const saveCompany = (data) => call("company", { method: "PUT", body: { data } });

export const adminListCompanies = () => call("admin/companies");
export const adminCreateCompany = (payload) => call("admin/companies", { method: "POST", body: payload });
export const adminResetPassword = (companyId) => call("admin/reset-password", { method: "POST", body: { companyId } });
export const adminCompany = (id) => call("admin/company", { query: { id } });
export const adminAudit = () => call("admin/audit");
