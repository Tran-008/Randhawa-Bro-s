import React, { useState, useEffect, useCallback } from "react";
import { ShieldCheck, Building2, History, LogOut, Eye, KeyRound, CheckCircle2, XCircle, Copy, ArrowLeft } from "lucide-react";
import { supabase } from "../lib/supa.js";
import { adminCompanies, adminDecide, adminCompany, adminResetPassword, adminAudit } from "../lib/api.js";
import { stateName } from "../lib/gst.js";

const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-200";
const BTN = "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40";
const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
const STATUS = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-rose-100 text-rose-800",
  suspended: "bg-slate-200 text-slate-700",
};

function Login({ onDone }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    if (error) { setErr(error.message); setBusy(false); return; }
    try {
      await adminCompanies();
      onDone();
    } catch (e) {
      await supabase.auth.signOut();
      setErr(e.status === 403 ? "This account is not an administrator." : `Server error: ${e.message}`);
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3"><ShieldCheck className="text-indigo-600" /><h1 className="text-lg font-bold">Super admin</h1></div>
        <div className="space-y-4">
          <input className={INPUT} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin email" />
          <input className={INPUT} type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password"
            onKeyDown={(e) => e.key === "Enter" && submit()} />
          {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
          <button className={`${BTN} w-full`} onClick={submit} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </div>
      </div>
    </div>
  );
}

function Companies({ onOpen, filter }) {
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const reload = useCallback(() => adminCompanies().then((r) => setRows(r.companies)).catch((e) => setErr(e.message)), []);
  useEffect(() => { reload(); }, [reload]);

  const decide = async (c, decision) => {
    if (decision !== "approved" && !window.confirm(`${decision === "rejected" ? "Reject" : "Suspend"} ${c.name}?`)) return;
    setBusy(c.id);
    try { await adminDecide(c.id, decision); await reload(); } catch (e) { setErr(e.message); }
    setBusy("");
  };

  const shown = rows.filter((r) => (filter === "pending" ? r.status === "pending" : true));
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">{filter === "pending" ? `Waiting for approval (${shown.length})` : `All companies (${rows.length})`}</h2>
      {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Company</th><th className="px-4 py-3">Owner email</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Invoices</th><th className="px-4 py-3">Requested</th><th className="px-4 py-3 text-right">Actions</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3 text-xs">{r.owner_email}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[r.status]}`}>{r.status}</span></td>
                <td className="px-4 py-3">{r.invoice_count}</td>
                <td className="px-4 py-3 text-slate-500">{when(r.created_at)}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {r.status === "pending" && (
                    <>
                      <button disabled={busy === r.id} className="mr-3 inline-flex items-center gap-1 text-emerald-700 hover:underline" onClick={() => decide(r, "approved")}><CheckCircle2 size={14} />Approve</button>
                      <button disabled={busy === r.id} className="mr-3 inline-flex items-center gap-1 text-rose-700 hover:underline" onClick={() => decide(r, "rejected")}><XCircle size={14} />Reject</button>
                    </>
                  )}
                  {r.status === "approved" && (
                    <button disabled={busy === r.id} className="mr-3 text-slate-600 hover:underline" onClick={() => decide(r, "suspended")}>Suspend</button>
                  )}
                  {(r.status === "suspended" || r.status === "rejected") && (
                    <button disabled={busy === r.id} className="mr-3 text-emerald-700 hover:underline" onClick={() => decide(r, "approved")}>Re-approve</button>
                  )}
                  <button className="mr-3 inline-flex items-center gap-1 text-indigo-600 hover:underline" onClick={() => onOpen(r)}><Eye size={14} />View</button>
                </td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">Nothing here.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompanyDetail({ row, onBack }) {
  const [full, setFull] = useState(null);
  const [tab, setTab] = useState("invoices");
  const [err, setErr] = useState("");
  const [temp, setTemp] = useState("");
  useEffect(() => { adminCompany(row.id).then(setFull).catch((e) => setErr(e.message)); }, [row.id]);
  const d = full?.data || {};
  const tabs = [
    { k: "invoices", l: `Invoices (${(d.invoices || []).length})` },
    { k: "stock", l: `Stock (${(d.items || []).length})` },
    { k: "recipes", l: `Recipes (${(d.recipes || []).length})` },
  ];
  const reset = async () => {
    if (!window.confirm("Set a temporary password for this owner? They must change it on next sign-in.")) return;
    try { setTemp((await adminResetPassword(row.id)).temporaryPassword); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="space-y-4">
      <button className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline" onClick={onBack}><ArrowLeft size={14} />All companies</button>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">{row.name}</h2>
          <p className="text-sm text-slate-500">{row.owner_email} · {full ? stateName(d.company?.state) : ""} {full?.data?.company?.gstin ? `· GSTIN ${full.data.company.gstin}` : ""}</p>
        </div>
        <button className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50" onClick={reset}><KeyRound size={14} />Reset owner password</button>
      </div>
      {temp && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          Temporary password: <b className="font-mono">{temp}</b> <span className="text-amber-800">(shown once; the owner must change it)</span>
          <button className="ml-3 inline-flex items-center gap-1 text-xs font-semibold" onClick={() => navigator.clipboard?.writeText(temp)}><Copy size={12} />Copy</button>
        </div>
      )}
      {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      {!full && !err && <p className="text-sm text-slate-500">Loading…</p>}
      {full && (
        <>
          <div className="flex gap-1 border-b border-slate-200">
            {tabs.map((t) => (
              <button key={t.k} onClick={() => setTab(t.k)} className={`border-b-2 px-3 py-2 text-sm font-medium ${tab === t.k ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500"}`}>{t.l}</button>
            ))}
          </div>
          {tab === "invoices" && (
            <Table head={["Invoice", "Date", "Customer", "Tax", "Total"]}
              rows={(d.invoices || []).map((i) => [i.number, i.date, `${i.customer?.name || "Walk-in"}${i.customer?.phone ? ` · ${i.customer.phone}` : ""}`, i.registered ? i.tax?.taxType : "Bill of supply", money(i.total)])} />
          )}
          {tab === "stock" && (
            <Table head={["Item", "SKU", "Category", "Stock", "Price", "GST"]}
              rows={(d.items || []).map((i) => [i.name, i.sku, i.category, `${i.stock} ${i.unit}`, money(i.price), `${i.gstRate ?? 18}%`])} />
          )}
          {tab === "recipes" && (
            <Table head={["Dish", "Price", "Ingredients"]}
              rows={(d.recipes || []).map((r) => [r.name, money(r.price), (r.ingredients || []).length])} />
          )}
        </>
      )}
    </div>
  );
}

function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
          <tr>{head.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-slate-100">{r.map((c, j) => <td key={j} className="px-4 py-2">{c}</td>)}</tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={head.length} className="px-4 py-10 text-center text-slate-400">Nothing yet.</td></tr>}
        </tbody>
      </table>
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
      <Table head={["When", "Who", "Company", "Action", "Detail"]}
        rows={rows.map((r) => [when(r.at), r.actor, r.company_name || "—", r.action, r.detail])} />
    </div>
  );
}

export default function Admin() {
  const [authed, setAuthed] = useState(null);
  const [tab, setTab] = useState("pending");
  const [viewing, setViewing] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return setAuthed(false);
      try { await adminCompanies(); setAuthed(true); } catch { setAuthed(false); }
    });
  }, []);

  if (authed === null) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading…</div>;
  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  const tabs = [
    { key: "pending", label: "Approvals", icon: CheckCircle2 },
    { key: "companies", label: "Companies", icon: Building2 },
    { key: "audit", label: "Audit log", icon: History },
  ];
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
        <div className="flex items-center gap-3"><ShieldCheck size={20} /><span className="font-semibold">Super admin · Randhawa Bro's</span></div>
        <button className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white" onClick={async () => { await supabase.auth.signOut(); setAuthed(false); }}><LogOut size={16} />Sign out</button>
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
        {(tab === "pending" || tab === "companies") && !viewing && <Companies filter={tab} onOpen={setViewing} />}
        {(tab === "pending" || tab === "companies") && viewing && <CompanyDetail row={viewing} onBack={() => setViewing(null)} />}
        {tab === "audit" && <Audit />}
      </main>
    </div>
  );
}
