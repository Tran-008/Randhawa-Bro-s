import React, { useState, useEffect, useCallback } from "react";
import { ShieldCheck, Building2, Receipt, History, KeyRound, LogOut, Plus, Eye, Copy } from "lucide-react";
import { login, setToken, getToken, adminListCompanies, adminCreateCompany, adminResetPassword, adminCompany, adminAudit } from "../lib/api.js";
import { PRESETS, PRESET_ORDER } from "../lib/inventory.jsx";
import { INDIAN_STATES, stateName } from "../lib/gst.js";

const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-200";
const BTN = "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40";
const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

function Login({ onDone }) {
  const [id, setId] = useState("superadmin");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const res = await login(id.trim(), pw);
      if (res.role !== "superadmin") throw new Error("This login is not an administrator account.");
      setToken(res.token);
      onDone();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3"><ShieldCheck className="text-indigo-600" /><h1 className="text-lg font-bold">Super admin</h1></div>
        <div className="space-y-4">
          <input className={INPUT} value={id} onChange={(e) => setId(e.target.value)} placeholder="Login ID" />
          <input className={INPUT} type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password"
            onKeyDown={(e) => e.key === "Enter" && submit()} />
          {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
          <button className={`${BTN} w-full`} onClick={submit} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </div>
      </div>
    </div>
  );
}

function CredentialsBox({ creds, onClose }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
      <p className="font-semibold text-amber-900">Hand these to the owner now. The password is shown only once.</p>
      <div className="mt-3 grid gap-2 font-mono text-sm">
        <div>Login ID: <b>{creds.loginId}</b></div>
        <div>Temporary password: <b>{creds.temporaryPassword}</b></div>
      </div>
      <p className="mt-2 text-xs text-amber-800">The owner must change this password on first sign-in.</p>
      <div className="mt-3 flex gap-2">
        <button className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-semibold" onClick={() => navigator.clipboard?.writeText(`Login ID: ${creds.loginId}\nTemporary password: ${creds.temporaryPassword}`)}><Copy size={12} className="mr-1 inline" />Copy</button>
        <button className="rounded-lg px-3 py-1.5 text-xs font-semibold text-amber-900" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

function Companies({ onView }) {
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState("");
  const [creating, setCreating] = useState(false);
  const [creds, setCreds] = useState(null);
  const [resetResult, setResetResult] = useState(null);
  const [form, setForm] = useState({ companyName: "", ownerName: "", ownerLoginId: "", businessId: "kirana", state: "", gstin: "", address: "" });
  const reload = useCallback(() => adminListCompanies().then((r) => setRows(r.companies)).catch((e) => setErr(e.message)), []);
  useEffect(() => { reload(); }, [reload]);

  const create = async () => {
    setErr("");
    try {
      const res = await adminCreateCompany(form);
      setCreds(res); setCreating(false);
      setForm({ companyName: "", ownerName: "", ownerLoginId: "", businessId: "kirana", state: "", gstin: "", address: "" });
      reload();
    } catch (e) { setErr(e.message); }
  };
  const reset = async (companyId) => {
    if (!window.confirm("Reset this owner's password? They will be asked to set a new one on next sign-in.")) return;
    try { setResetResult(await adminResetPassword(companyId)); } catch (e) { setErr(e.message); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Companies ({rows.length})</h2>
        <button className={BTN} onClick={() => { setCreating(!creating); setCreds(null); }}><Plus size={16} />New company</button>
      </div>
      {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      {creds && <CredentialsBox creds={creds} onClose={() => setCreds(null)} />}
      {resetResult && (
        <CredentialsBox creds={resetResult} onClose={() => setResetResult(null)} />
      )}
      {creating && (
        <div className="grid gap-3 rounded-xl bg-white p-5 shadow-sm sm:grid-cols-2">
          <input className={INPUT} placeholder="Company name *" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
          <input className={INPUT} placeholder="Owner's name" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
          <input className={INPUT} placeholder="Owner login ID *" value={form.ownerLoginId} onChange={(e) => setForm({ ...form, ownerLoginId: e.target.value })} />
          <select className={INPUT} value={form.businessId} onChange={(e) => setForm({ ...form, businessId: e.target.value })}>
            {PRESET_ORDER.map((id) => <option key={id} value={id}>{PRESETS[id].label}</option>)}
          </select>
          <select className={INPUT} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}>
            <option value="">State *</option>
            {INDIAN_STATES.map(([code, n]) => <option key={code} value={code}>{n}</option>)}
          </select>
          <input className={INPUT} placeholder="GSTIN (optional)" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
          <input className={`${INPUT} sm:col-span-2`} placeholder="Address (printed on invoices)" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <div className="sm:col-span-2"><button className={BTN} onClick={create}>Create company and generate login</button></div>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Company</th><th className="px-4 py-3">Owner login</th><th className="px-4 py-3">Invoices</th><th className="px-4 py-3">Created</th><th className="px-4 py-3 text-right">Actions</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3 font-mono text-xs">{r.owner_login || "—"}</td>
                <td className="px-4 py-3">{r.invoice_count}</td>
                <td className="px-4 py-3 text-slate-500">{when(r.created_at)}</td>
                <td className="px-4 py-3 text-right">
                  <button className="mr-2 inline-flex items-center gap-1 text-indigo-600 hover:underline" onClick={() => onView(r)}><Eye size={14} />Invoices</button>
                  <button className="inline-flex items-center gap-1 text-rose-600 hover:underline" onClick={() => reset(r.id)}><KeyRound size={14} />Reset password</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400">No companies yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompanyInvoices({ company, onBack }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    adminCompany(company.id).then((r) => setData(r.data)).catch((e) => setErr(e.message));
  }, [company.id]);
  return (
    <div className="space-y-4">
      <button className="text-sm text-indigo-600 hover:underline" onClick={onBack}>← All companies</button>
      <h2 className="text-lg font-bold">{company.name} · invoices</h2>
      {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      {!data && !err && <p className="text-sm text-slate-500">Loading…</p>}
      {data && (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Tax type</th><th className="px-4 py-3 text-right">Total</th></tr>
            </thead>
            <tbody>
              {(data.invoices || []).map((i) => (
                <tr key={i.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-mono">{i.number}</td>
                  <td className="px-4 py-3">{i.date}</td>
                  <td className="px-4 py-3">{i.customer?.name || "Walk-in"}{i.customer?.state ? ` · ${stateName(i.customer.state)}` : ""}</td>
                  <td className="px-4 py-3">{i.registered ? i.tax?.taxType : "Bill of supply"}</td>
                  <td className="px-4 py-3 text-right">{money(i.total)}</td>
                </tr>
              ))}
              {(data.invoices || []).length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400">No invoices yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Audit() {
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState("");
  useEffect(() => { adminAudit().then((r) => setRows(r.entries)).catch((e) => setErr(e.message)); }, []);
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Audit log</h2>
      {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Who</th><th className="px-4 py-3">Company</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Detail</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="px-4 py-2 text-slate-500">{when(r.at)}</td>
                <td className="px-4 py-2 font-mono text-xs">{r.actor}</td>
                <td className="px-4 py-2">{r.company_name || "—"}</td>
                <td className="px-4 py-2">{r.action}</td>
                <td className="px-4 py-2 text-slate-500">{r.detail}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400">No activity yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Admin() {
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [tab, setTab] = useState("companies");
  const [viewing, setViewing] = useState(null);
  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  const tabs = [
    { key: "companies", label: "Companies", icon: Building2 },
    { key: "audit", label: "Audit log", icon: History },
  ];
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
        <div className="flex items-center gap-3"><ShieldCheck size={20} /><span className="font-semibold">Super admin · Randhawa Bro's</span></div>
        <button className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white" onClick={() => { setToken(""); setAuthed(false); }}><LogOut size={16} />Sign out</button>
      </header>
      <nav className="flex gap-1 border-b border-slate-200 bg-white px-6">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.key} onClick={() => { setTab(t.key); setViewing(null); }}
              className={`flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium ${tab === t.key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500"}`}>
              <Icon size={16} />{t.label}
            </button>
          );
        })}
      </nav>
      <main className="mx-auto max-w-6xl p-6">
        {tab === "companies" && !viewing && <Companies onView={setViewing} />}
        {tab === "companies" && viewing && <CompanyInvoices company={viewing} onBack={() => setViewing(null)} />}
        {tab === "audit" && <Audit />}
      </main>
    </div>
  );
}
