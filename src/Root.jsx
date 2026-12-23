import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Store, LayoutDashboard, ShoppingCart, Receipt, PackageSearch, PackagePlus, PlusCircle,
  Settings as SettingsIcon, LogOut, AlertTriangle, Clock, PackageX, Printer, X, Download, Briefcase, ShieldCheck, Sparkles,
} from "lucide-react";
import {
  PRESETS, PRESET_ORDER, ACCENT, HomePage, Toasts, useToasts, Card, Chip, EmptyState, Field, Notice, INPUT, btnPrimary,
  enterKey, getStatus, severity, warningText, money, formatStock, parseCommand, makeItem, uid, esc, stepFor, ISO_RE,
  SellPage, StockPage, UpdateStockPage, AddNewPage, InvoicesPage, StatusChips, metaValue,
} from "./lib/inventory.jsx";
import { computeTax, GST_RATES, INDIAN_STATES, stateName, isValidGSTIN, stateFromGSTIN } from "./lib/gst.js";
import { saveCompany, getCompany, createCompany, clearMustChange } from "./lib/api.js";
import { supabase } from "./lib/supa.js";
import { makeBackup, saveBackupToDisk, readBackupFile, uploadToDrive, whatsappLink } from "./lib/backup.js";

/* ───────────────────────── helpers ───────────────────────── */

const BRAND = "indigo";
const primaryBtn = btnPrimary(ACCENT[BRAND]);

function buildMeta(company, extraCats = []) {
  let base;
  if (company.businessId === "custom") {
    const c = company.custom;
    base = {
      id: "custom", label: c.label, short: c.label.length > 12 ? `${c.label.slice(0, 11)}…` : c.label,
      iconKey: "briefcase", kind: "stock", prefix: "CU", tagline: `${c.label} · custom business`,
      units: c.units, categories: c.categories, metaField: c.expiry ? "expiry" : "brand",
      metaLabel: c.expiry ? "Expiry" : "Brand", lowDefault: 5, voice: [],
    };
  } else {
    base = PRESETS[company.businessId] || PRESETS.kirana;
  }
  const extras = extraCats.filter((c) => !base.categories.includes(c));
  return { ...base, accent: BRAND, categories: [...base.categories, ...extras] };
}

// Prices are GST-inclusive. Unregistered businesses cannot charge GST, so rates become 0.
function taxLines(cart, items, recipes, registered) {
  return cart.map((l) => {
    const isDish = recipes.some((d) => d.id === l.id);
    const it = items.find((i) => i.id === l.id);
    const rate = !registered ? 0 : isDish ? 5 : it?.gstRate ?? 18;
    return { name: l.name, qty: l.qty, price: l.price, gstRate: rate, hsn: it?.hsn || "", unit: isDish ? "plate" : it?.unit || "" };
  });
}

const today = () => new Date().toDateString();

const fmt2 = (n) => Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const twoDigits = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ""));
const threeDigits = (n) => {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return (h ? `${ONES[h]} Hundred` : "") + (h && r ? " " : "") + (r ? twoDigits(r) : "");
};
function inWords(n) {
  if (n === 0) return "Zero";
  const parts = [];
  const cr = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1000); n %= 1000;
  if (cr) parts.push(`${twoDigits(cr)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (th) parts.push(`${twoDigits(th)} Thousand`);
  if (n) parts.push(threeDigits(n));
  return parts.join(" ");
}
function amountInWords(amt) {
  const rupees = Math.floor(amt);
  const paise = Math.round((amt - rupees) * 100);
  return `Rupees ${inWords(rupees)}${paise ? ` and ${twoDigits(paise)} Paise` : ""} Only`;
}

function printableInvoice(inv, paper = "a4") {
  const t = inv.tax;
  const c = inv.company;
  const cu = inv.customer;
  const thermal = paper === "thermal";
  const igst = t.taxType === "IGST";
  const addr = `${c.address ? `${esc(c.address)}<br>` : ""}${esc(stateName(c.state))}`;
  const placeOfSupply = `${esc(stateName(cu.state))} (${esc(cu.state)})`;

  if (thermal) {
    const taxBlock = inv.registered
      ? `<div class="row"><span>Taxable value</span><span>${fmt2(t.taxable)}</span></div>` +
        (igst ? `<div class="row"><span>IGST</span><span>${fmt2(t.igst)}</span></div>`
              : `<div class="row"><span>CGST</span><span>${fmt2(t.cgst)}</span></div><div class="row"><span>SGST</span><span>${fmt2(t.sgst)}</span></div>`)
      : "";
    const css = `@page { size: 80mm auto; margin: 3mm; }
body{font-family:'Courier New',monospace;color:#000;margin:0;width:72mm;font-size:11px}
h1{font-size:14px;margin:0;text-align:center} .c{text-align:center} .muted{font-size:10px;line-height:1.4}
.dash{border-top:1px dashed #000;margin:5px 0}
.row{display:flex;justify-content:space-between;gap:6px;padding:1px 0}
.item{padding:2px 0} .grand{font-weight:bold;font-size:13px} .foot{text-align:center;font-size:10px;margin-top:6px}`;
    const body = `<div class="c"><h1>${esc(c.name)}</h1><div class="muted">${c.gstin ? `GSTIN: ${esc(c.gstin)}<br>` : ""}${addr}</div><div class="muted">${inv.registered ? "Tax invoice" : "Bill of supply"}</div></div>
<div class="dash"></div>
<div class="muted">Invoice #${esc(inv.number)}<br>${esc(inv.date)}<br>Customer: ${esc(cu.name || "Walk-in")}${cu.gstin ? `<br>GSTIN: ${esc(cu.gstin)}` : ""}</div>
<div class="dash"></div>
${t.rows.map((r) => `<div class="item"><div class="row"><span>${r.qty} x ${esc(r.name)}</span><span>${fmt2(r.gross)}</span></div>${inv.registered ? `<div class="muted">Taxable ${fmt2(r.taxable)} · GST ${r.rate}%</div>` : ""}</div>`).join("")}
<div class="dash"></div>${taxBlock}
<div class="row grand"><span>TOTAL</span><span>${fmt2(inv.total)}</span></div>
<div class="dash"></div><div class="foot">Thank you! Visit again.</div>`;
    return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(inv.number)}</title><style>${css}</style></head><body>${body}</body></html>`;
  }

  // ---- A4 tax invoice: matches the approved sample layout (boxed, 7 columns) ----
  const rateKeys = [...new Set(t.rows.map((r) => r.rate))].sort((a, b) => a - b);
  const rateRows = rateKeys.map((rate) => {
    const rs = t.rows.filter((r) => r.rate === rate);
    const taxable = rs.reduce((s, r) => s + r.taxable, 0);
    const tax = rs.reduce((s, r) => s + r.tax, 0);
    const taxableR = rateKeys.length === 1 ? t.taxable : Math.round(taxable * 100) / 100;
    const taxR = rateKeys.length === 1 ? (igst ? t.igst : t.cgst + t.sgst) : Math.round(tax * 100) / 100;
    if (igst) return `<tr><td>${rate}%</td><td class="r">${fmt2(taxableR)}</td><td class="r">${fmt2(taxR)}</td><td class="r">${fmt2(taxR)}</td></tr>`;
    const cg = rateKeys.length === 1 ? t.cgst : Math.round((taxR / 2) * 100) / 100;
    const sg = Math.round((taxR - cg) * 100) / 100;
    return `<tr><td>${rate}%</td><td class="r">${fmt2(taxableR)}</td><td class="r">${fmt2(cg)}</td><td class="r">${fmt2(sg)}</td><td class="r">${fmt2(taxR)}</td></tr>`;
  }).join("");
  const rateHead = igst
    ? `<tr><th>Tax Rate</th><th>Taxable Amt.</th><th>IGST Amt.</th><th>Total Tax</th></tr>`
    : `<tr><th>Tax Rate</th><th>Taxable Amt.</th><th>CGST Amt.</th><th>SGST Amt.</th><th>Total Tax</th></tr>`;
  const taxSummary = inv.registered ? `<table class="rates">${rateHead}${rateRows}</table>` : "";
  const items = t.rows.map((r,i) => `<tr>
    <td class="r">${i+1}.</td><td>${esc(r.name)}</td><td>${esc(r.hsn || "")}</td>
    <td class="r">${Number(r.qty).toFixed(2)}</td><td>${esc(r.unit || "")}</td>
    <td class="r">${fmt2(r.qty ? r.taxable / r.qty : 0)}</td><td class="r">${fmt2(r.taxable)}</td>
  </tr>`).join("");
  const levy = (label, divisor) => `<div class="levy">Add &nbsp;: &nbsp;${label}<span>${rateKeys.length === 1 ? "@ &nbsp;&nbsp;&nbsp; " + (rateKeys[0]/divisor).toFixed(2) + " %" : ""}</span></div>`;
  const taxes = inv.registered ? `<div class="taxes">
    <div><br>${igst ? levy("IGST",1) : levy("CGST",2)+levy("SGST",2)}</div>
    <div class="r"><b>${fmt2(t.taxable)}</b><br>${igst ? fmt2(t.igst) : fmt2(t.cgst)+"<br>"+fmt2(t.sgst)}</div>
  </div>` : "";
  const party = (label, person) => `<div class="party"><b>${label} &nbsp;:</b>
    <div>${esc((person.name || "Walk-in customer").toUpperCase())}</div>
    <div>${esc((person.address || stateName(person.state) || "").toUpperCase())}</div>
    <div class="kv"><span>GSTIN / UIN</span><span>: &nbsp; ${esc(person.gstin || "")}</span></div></div>`;
  const stamp = new Date(inv.createdAt);
  const date = inv.createdAt && !Number.isNaN(stamp.getTime())
    ? stamp.toLocaleDateString("en-GB", {timeZone:"Asia/Kolkata"}).replaceAll("/", "-") : inv.date;
  const seller = esc(c.name.toUpperCase());
  const terms = (c.terms && c.terms.trim())
    ? c.terms.split("\n").map((s) => s.trim()).filter(Boolean)
    : [
        "Goods once sold will not be taken back or exchanged, except for manufacturing defects reported within 7 days.",
        "Payment is due on receipt. Delayed payments may attract interest at 18% p.a.",
        "Warranty, where applicable, is provided by the manufacturer and is subject to its terms.",
        `Subject to ${stateName(c.state) || "local"} jurisdiction only.`,
      ];

  const css = `@page{size:A4 portrait;margin:8.2mm 9mm}
*{box-sizing:border-box}
body{margin:0;color:black;font:11.4pt/1.09 "Arial Narrow","Liberation Sans Narrow",Arial,sans-serif;overflow-wrap:anywhere}
.sheet{border:.3mm solid;max-width:191.4mm;margin:auto}
header,.pair,.goods,.taxes,.bank,footer{border-bottom:.3mm solid}
header{min-height:27mm;text-align:center;padding:1.6mm 1.7mm 1mm}
.top{display:flex;justify-content:space-between}
.title{font:700 12pt/1.05 Tahoma,Arial,sans-serif}
h1{font:700 18pt/1.08 Tahoma,Arial,sans-serif;margin:0}
.pair,footer,.taxes,.total,.bank,.kv{display:grid}
.pair{grid-template-columns:49.6% 1fr}
.pair>div{padding:1.65mm 1.3mm;min-height:12mm}
.pair>div+div,footer>div+div,.taxes>.r,.total>b:last-child{border-left:.3mm solid}
.kv{grid-template-columns:30mm 1fr}
.pair .party{min-height:31.5mm;display:flex;flex-direction:column;padding-bottom:1mm}
.party .kv{margin-top:auto;padding-top:2mm}
table{border-collapse:collapse;font-size:10pt;line-height:1.15}
.goods{width:100%;table-layout:fixed;height:84mm}
th,td{text-align:left;vertical-align:top;padding:.5mm .8mm}
th+th,td+td{border-left:.3mm solid}
.r{text-align:right}
.goods th{height:11.6mm;padding-top:2mm;border-bottom:.3mm solid}
.goods tr{break-inside:avoid}
.goods tbody tr:first-child td{padding-top:2mm}
.goods tbody tr:not(:last-child){height:5mm}
.goods :is(th,td):last-child{padding-right:2mm}
.taxes,.total{grid-template-columns:83.5% 1fr;font-size:10pt;line-height:1.15}
.taxes>div{padding:1.5mm 2mm;min-height:15.3mm}
.levy{margin-left:53%;display:flex;justify-content:space-between;padding-right:4mm}
.total>b{padding:1.5mm 1mm}
.total>b:last-child{border-bottom:.3mm solid;padding-right:2mm}
.summary{padding:1.5mm 1.4mm}
.rates{width:auto;table-layout:auto}
.rates th,.rates td{padding:0 1.3mm;white-space:nowrap}
.rates tr>*:first-child{padding-left:0}
.rates th{border-bottom:.2mm solid}
.rates th+th,.rates td+td{border-left-width:.2mm}
.words{margin-top:3.5mm;font-weight:bold}
.bank{grid-template-columns:28mm 1fr;border-top:.3mm solid;min-height:11.6mm;padding:1.6mm 1.4mm;white-space:pre-line}
footer{grid-template-columns:44.8% 1fr;border-bottom:0;min-height:31mm}
.conditions{font-size:9.6pt;line-height:1.15;padding:1.4mm}
ol{margin:0;padding:0;list-style-position:inside}
.sign{display:flex;flex-direction:column;font-weight:bold}
.sign div:first-child{border-bottom:.3mm solid;font-size:9.6pt;min-height:11mm;padding:1.4mm .9mm}
.sign div+div{padding:2mm 3.6mm 1mm}
.sign div:last-child{margin-top:auto}
.end,footer,header,.pair,.bank{break-inside:avoid}
@media screen{body{padding:8.2mm 0}}`;
  const body = `<main class="sheet">
  <header>
    <div class="top"><b>${c.gstin ? "GSTIN : &nbsp;"+esc(c.gstin) : ""}</b><i>Original Copy</i></div>
    <div class="title">${inv.registered ? "TAX INVOICE" : "BILL OF SUPPLY"}</div>
    <h1>${seller}</h1>
    <div>${esc((c.address || stateName(c.state) || "").toUpperCase())}</div>
    ${c.phone ? "<div>Tel. : "+esc(c.phone)+"</div>" : ""}
  </header>
  <div class="pair">
    <div><div class="kv"><span>Invoice No.</span><span>: &nbsp; ${esc(inv.number)}</span></div>
    <div class="kv"><span>Dated</span><span>: &nbsp; ${esc(date)}</span></div></div>
    <div><div class="kv"><span>Place of Supply</span><span>: &nbsp; ${placeOfSupply}</span></div>
    <div class="kv"><span>Reverse Charge</span><span>: &nbsp; N</span></div></div>
  </div>
  <div class="pair">${party("Billed to",cu)}${party("Shipped to",inv.shippedTo || cu)}</div>
  <table class="goods">
    <colgroup>${[4.5,41,8,11.5,5,13.5,16.5].map(w => '<col style="width:'+w+'%">').join("")}</colgroup>
    <thead><tr><th>S.N.</th><th>Description of Goods</th><th>HSN/SAC<br>Code</th><th class="r">Qty.</th><th>Unit</th><th class="r">Price</th><th class="r">Amount(₹)</th></tr></thead>
    <tbody>${items}</tbody>
  </table>
  <div class="end">${taxes}
    <div class="total r"><b>Grand Total ₹</b><b>${fmt2(inv.total)}</b></div>
    <div class="summary">${taxSummary}<div class="words">${esc(amountInWords(inv.total))}</div></div>
    <div class="bank"><b>Bank Details &nbsp;:</b><div>${esc(c.bank || "-")}</div></div>
    <footer>
      <div class="conditions"><b><u>Terms &amp; Conditions</u></b><div>E.&amp; O.E.</div>
      <ol>${terms.map(x => "<li>"+esc(x)+"</li>").join("")}</ol></div>
      <div class="sign"><div>Receiver's Signature &nbsp; :</div><div class="r">for ${seller}</div><div class="r">Authorised Signatory</div></div>
    </footer>
  </div></main>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(inv.number)}</title><style>${css}</style></head><body>${body}</body></html>`;
}

function openInvoicePrint(inv, paper = "a4") {
  let w = null;
  try { w = window.open("", "_blank", paper === "thermal" ? "width=380,height=700" : "width=860,height=900"); } catch { w = null; }
  if (!w) return false;
  w.document.open(); w.document.write(printableInvoice(inv, paper)); w.document.close(); w.focus();
  setTimeout(() => { try { w.print(); } catch { /* closed */ } }, 400);
  return true;
}

function downloadInvoiceFile(inv, paper = "a4") {
  try {
    const url = URL.createObjectURL(new Blob([printableInvoice(inv, paper)], { type: "text/html" }));
    const a = document.createElement("a");
    a.href = url; a.download = `invoice-${inv.number}.html`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch { return false; }
}

/* ───────────────────────── landing + auth (Supabase) ───────────────────────── */

function Landing({ onAuth }) {
  return (
    <HomePage onLaunch={() => onAuth("signup")} onSignIn={() => onAuth("signin")} onOpenBusiness={() => onAuth("signup")} />
  );
}

// mode: "signin" | "signup" | "forgot"
function AuthScreen({ mode: start, onBack, onNotice }) {
  const [mode, setMode] = useState(start);
  const [f, setF] = useState({ name: "", email: "", password: "", accepted: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF((p) => ({ ...p, [k]: e.target.value })); setError(""); };

  const submit = async () => {
    const email = f.email.trim();
    if (!email.includes("@")) return setError("Enter a valid email address.");
    setBusy(true); setError("");
    try {
      if (mode === "forgot") {
        const { error: e } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (e) throw e;
        onNotice("If that email has an account, a reset link is on its way.");
        return;
      }
      if (!f.password) throw new Error("Enter your password.");
      if (mode === "signup") {
        if (!f.name.trim()) throw new Error("Enter your name.");
        if (f.password.length < 8) throw new Error("Password must be at least 8 characters.");
        if (!f.accepted) throw new Error("Please accept the terms to create your account.");
        const { data, error: e } = await supabase.auth.signUp({ email, password: f.password, options: { data: { name: f.name.trim(), terms_version: "v13", terms_accepted_at: new Date().toISOString() }, emailRedirectTo: window.location.origin } });
        if (e) throw e;
        if (!data.session) return onNotice(`We sent a confirmation link to ${email}. Open it, then sign in here.`);
        return; // session exists: Root takes over
      }
      const { error: e } = await supabase.auth.signInWithPassword({ email, password: f.password });
      if (e) throw e;
    } catch (e) {
      setError(friendly(e.message));
      setBusy(false);
    }
  };

  const title = mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset password" : "Sign in";
  const cta = busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Sign in";

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-emerald-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-lime-500/30" />
        <div className="relative flex items-center gap-3">
          <img width="40" height="40" src="/stockly.svg" alt="" />
          <span className="font-semibold">Stockly</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight">Stock, billing and GST, in one place.</h2>
          <p className="mt-4 text-emerald-100">Create your company, then wait for approval. Once approved, your stock, invoices and backups are ready to use.</p>
          <ul className="mt-8 space-y-3 text-sm text-emerald-50">
            <li className="flex gap-2"><ShieldCheck size={16} /> Your data is kept on secure servers</li>
            <li className="flex gap-2"><Receipt size={16} /> CGST+SGST or IGST invoices, chosen automatically</li>
            <li className="flex gap-2"><Sparkles size={16} /> Backups to USB and Google Drive</li>
          </ul>
        </div>
        <p className="relative text-xs text-emerald-200">Team Stockly</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <button onClick={onBack} className="mb-8 text-xs font-medium text-slate-500 hover:text-slate-900">← Back to home</button>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <div className="mt-8 space-y-4">
            {mode === "signup" && (
              <Field label="Your name">
                <input value={f.name} onChange={set("name")} autoComplete="name" className={INPUT} />
              </Field>
            )}
            <Field label="Email">
              <input type="email" value={f.email} onChange={set("email")} onKeyDown={enterKey(submit)} autoComplete="email" placeholder="you@example.com" className={INPUT} />
            </Field>
            {mode !== "forgot" && (
              <Field label={mode === "signup" ? "Password (at least 8 characters)" : "Password"}>
                <input type="password" value={f.password} onChange={set("password")} onKeyDown={enterKey(submit)}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"} className={INPUT} />
              </Field>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            {mode === "signup" && (
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" className="mt-1" checked={f.accepted}
                  onChange={(e) => { setF({ ...f, accepted: e.target.checked }); setError(""); }} />
                <span>I accept these terms. The platform operator can view my business records,
                  including invoices and customer names, phone numbers and addresses, for supervision
                  and support. I agree to inform customers and obtain consent where required under
                  the Digital Personal Data Protection Act, 2023.</span>
              </label>
            )}
            <button onClick={submit} disabled={busy} className={primaryBtn}>{cta}</button>
          </div>
          <div className="mt-6 space-y-2 text-sm">
            {mode === "signin" && <button onClick={() => setMode("forgot")} className="block text-emerald-600 hover:underline">Forgot password?</button>}
            {mode === "signin" && <button onClick={() => setMode("signup")} className="block text-slate-600 hover:underline">New here? Create an account</button>}
            {mode !== "signin" && <button onClick={() => setMode("signin")} className="block text-slate-600 hover:underline">Back to sign in</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function friendly(msg = "") {
  if (/invalid login/i.test(msg)) return "Email or password is incorrect.";
  if (/email not confirmed/i.test(msg)) return "Please confirm your email first. Check your inbox for the link.";
  if (/already registered|already been registered/i.test(msg)) return "An account with this email already exists. Sign in instead.";
  return msg;
}

function SimpleCard({ children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">{children}</div>
    </div>
  );
}

function PendingScreen({ name, status, onSignOut, onRefresh }) {
  if (status === "pending") {
    return (
      <SimpleCard>
        <Clock className="mx-auto text-amber-500" size={36} />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Waiting for approval</h1>
        <p className="mt-2 text-sm text-slate-600">Your company <b>{name}</b> has been sent for review. You will be able to open the workspace once it is approved.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button onClick={onRefresh} className={primaryBtn}>Check again</button>
          <button onClick={onSignOut} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Sign out</button>
        </div>
      </SimpleCard>
    );
  }
  const text = status === "rejected"
    ? "This company request was not approved. Please contact Stockly for help."
    : "This company's access is paused. Please contact Stockly for help.";
  return (
    <SimpleCard>
      <h1 className="text-xl font-bold text-slate-900">Access not available</h1>
      <p className="mt-2 text-sm text-slate-600">{text}</p>
      <button onClick={onSignOut} className="mt-6 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Sign out</button>
    </SimpleCard>
  );
}

function ChangePasswordScreen({ companyName, onDone, onLogout }) {
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (p1.length < 8) return setError("Password must be at least 8 characters.");
    if (p1 !== p2) return setError("The two passwords don't match.");
    setBusy(true); setError("");
    try {
      const { error: e } = await supabase.auth.updateUser({ password: p1 });
      if (e) throw e;
      await clearMustChange().catch(() => {});
      onDone();
    } catch (e) {
      setError(friendly(e.message));
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">{companyName}</p>
        <h1 className="mt-2 text-xl font-bold text-slate-900">Choose a new password</h1>
        <p className="mt-1 text-sm text-slate-500">Please set your own password before you continue.</p>
        <div className="mt-6 space-y-4">
          <Field label="New password (at least 8 characters)">
            <input type="password" value={p1} onChange={(e) => { setP1(e.target.value); setError(""); }} className={INPUT} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password">
            <input type="password" value={p2} onChange={(e) => { setP2(e.target.value); setError(""); }} onKeyDown={enterKey(submit)} className={INPUT} autoComplete="new-password" />
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <button onClick={submit} disabled={busy} className={primaryBtn}>{busy ? "Saving…" : "Save password and continue"}</button>
          <button onClick={onLogout} className="w-full text-xs text-slate-500 hover:text-slate-800">Sign out</button>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── company setup (one account = one company) ───────────────────────── */

function CompanyFields({ value, onChange, showBusiness }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Company name *">
          <input value={value.name} onChange={set("name")} placeholder="e.g. Sunrise Kirana Store" className={INPUT} />
        </Field>
      </div>
      <Field label="GSTIN (optional)">
        <input value={value.gstin} onChange={(e) => onChange({ ...value, gstin: e.target.value.toUpperCase().replace(/\s/g, "") })} placeholder="e.g. 07ABCDE1234F1Z5" maxLength={15} className={`${INPUT} font-mono uppercase`} />
      </Field>
      <Field label="State *">
        <select value={value.state} onChange={set("state")} className={INPUT}>
          <option value="">Select state</option>
          {INDIAN_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Address (printed on invoices)">
          <input value={value.address} onChange={set("address")} placeholder="Shop no., street, city, PIN" className={INPUT} />
        </Field>
      </div>
      {showBusiness && (
        <div className="sm:col-span-2">
          <Field label="Business type *">
            <select value={value.businessId} onChange={set("businessId")} className={INPUT}>
              {PRESET_ORDER.map((id) => <option key={id} value={id}>{PRESETS[id].label}</option>)}
              <option value="custom">Custom business (you define the categories)</option>
            </select>
          </Field>
        </div>
      )}
      {showBusiness && value.businessId === "custom" && (
        <>
          <Field label="Business name *">
            <input value={value.customLabel} onChange={set("customLabel")} placeholder="e.g. Sharma Plumbing" className={INPUT} />
          </Field>
          <Field label="Units (comma separated)">
            <input value={value.customUnits} onChange={set("customUnits")} className={INPUT} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Categories * (comma separated)">
              <input value={value.customCats} onChange={set("customCats")} placeholder="Pipes, Taps, Fittings, Tools" className={INPUT} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
            <input type="checkbox" checked={value.expiry} onChange={(e) => onChange({ ...value, expiry: e.target.checked })} className="h-4 w-4" />
            Items have expiry dates
          </label>
        </>
      )}
    </div>
  );
}

function validateCompany(v, { requireBusiness }) {
  if (!v.name.trim()) return "Enter the company name.";
  if (!v.state) return "Select the company's state.";
  if (v.gstin && !isValidGSTIN(v.gstin)) return "GSTIN must be 15 characters in the standard format.";
  if (v.gstin && stateFromGSTIN(v.gstin) !== v.state) return "The state in your GSTIN doesn't match the state you selected.";
  if (requireBusiness && v.businessId === "custom") {
    if (!v.customLabel.trim()) return "Enter your business name.";
    if (!v.customCats.split(",").some((s) => s.trim())) return "Add at least one category.";
  }
  return "";
}

function CompanySetup({ account, onSave, onSignOut }) {
  const [v, setV] = useState({
    name: "", gstin: "", state: "", address: "", businessId: "kirana",
    customLabel: "", customCats: "", customUnits: "pcs, box, kg, litre, set", expiry: false,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = () => {
    const err = validateCompany(v, { requireBusiness: true });
    if (err) return setError(err);
    const company = {
      name: v.name.trim(), gstin: v.gstin.trim(), state: v.state, address: v.address.trim(), businessId: v.businessId,
      ...(v.businessId === "custom" && {
        custom: {
          label: v.customLabel.trim(),
          categories: v.customCats.split(",").map((s) => s.trim()).filter(Boolean),
          units: v.customUnits.split(",").map((s) => s.trim()).filter(Boolean),
          expiry: v.expiry,
        },
      }),
    };
    setBusy(true); setError("");
    onSave(company).catch((e) => { setError(e.message); setBusy(false); });
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Step 2 of 2</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Set up your company</h1>
        <p className="mt-1 text-sm text-slate-600">Signed in as {account.name} ({account.email}). Each account is linked to one company. After you send it, it will be reviewed before you can start.</p>
        <Card className="mt-6">
          <div className="space-y-6">
            <CompanyFields value={v} onChange={(nv) => { setV(nv); setError(""); }} showBusiness />
            {error && <Notice tone="error">{error}</Notice>}
            <button onClick={submit} disabled={busy} className={primaryBtn}>{busy ? "Sending for approval…" : "Send company for approval"}</button>
            <button onClick={onSignOut} className="text-xs text-slate-500 hover:text-slate-800">Sign out</button>
            <p className="text-xs text-slate-500">Leave GSTIN empty if you are not GST-registered. Invoices will then be issued as a bill of supply, with no tax.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ───────────────────────── dashboard ───────────────────────── */

function Dashboard({ meta, company, items, invoices, onNav }) {
  const todays = invoices.filter((i) => new Date(i.createdAt).toDateString() === today());
  const salesToday = todays.reduce((s, i) => s + i.total, 0);
  const gstAll = invoices.reduce((s, i) => s + (i.tax?.totalTax || 0), 0);
  const attention = items.filter((i) => getStatus(i).problem).sort((a, b) => severity(b) - severity(a));

  const stats = [
    { label: "Items & services", value: items.length },
    { label: "Need attention", value: attention.length, tone: attention.length ? "text-amber-600" : "" },
    { label: "Sales today", value: money(salesToday) },
    { label: "GST collected", value: money(gstAll) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">{s.label}</p>
            <p className={`mt-2 text-2xl font-semibold ${s.tone || "text-slate-900"}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Needs attention" subtitle="Low stock, out of stock and expiring items" right={<button onClick={() => onNav("stock")} className="text-xs font-semibold text-indigo-600">View all</button>}>
          {attention.length === 0 ? (
            <EmptyState icon={PackageSearch} text="Everything is healthy." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {attention.slice(0, 6).map((i) => {
                const s = getStatus(i);
                return (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <AlertTriangle size={16} className={s.out || s.expired ? "text-rose-500" : "text-amber-500"} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{i.name}</p>
                        <p className="text-xs text-slate-500">{warningText(i)}</p>
                      </div>
                    </div>
                    <Chip tone={s.out || s.expired ? "rose" : "amber"}>{s.out ? "Out" : s.expired ? "Expired" : "Low"}</Chip>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card title="Quick actions">
            <div className="grid gap-2">
              <button onClick={() => onNav("sell")} className={primaryBtn}><ShoppingCart size={16} /> New sale</button>
              <button onClick={() => onNav("update")} className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><PackagePlus size={16} /> Update stock</button>
              <button onClick={() => onNav("add")} className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><PlusCircle size={16} /> Add new</button>
            </div>
          </Card>
          <Card title="Company" subtitle={meta.label}>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-slate-500">GST</dt><dd className="text-right font-medium">{company.gstin ? "Registered" : "Not registered"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-slate-500">State</dt><dd className="text-right font-medium">{stateName(company.state)}</dd></div>
              {company.gstin && <div className="flex justify-between gap-2"><dt className="text-slate-500">GSTIN</dt><dd className="font-mono text-xs">{company.gstin}</dd></div>}
            </dl>
          </Card>
        </div>

        <Card className="lg:col-span-3" title="Recent invoices" right={<button onClick={() => onNav("invoices")} className="text-xs font-semibold text-indigo-600">All invoices</button>}>
          <InvoicesPage meta={meta} list={invoices.slice(0, 5)} onOpen={() => onNav("invoices")} />
        </Card>
      </div>
    </div>
  );
}

/* ───────────────────────── checkout ───────────────────────── */

function CheckoutModal({ company, lines, onConfirm, onCancel }) {
  const registered = Boolean(company.gstin);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [placeState, setPlaceState] = useState(company.state);
  const [error, setError] = useState("");

  const onGstin = (raw) => {
    const g = raw.toUpperCase().replace(/\s/g, "");
    setGstin(g);
    if (isValidGSTIN(g)) setPlaceState(stateFromGSTIN(g));
  };

  const preview = computeTax(lines, registered ? company.state : null, placeState);
  const interstate = registered && placeState !== company.state;

  const confirm = () => {
    if (gstin && !isValidGSTIN(gstin)) return setError("Customer GSTIN is not valid. Leave it empty for a B2C sale.");
    onConfirm({ name: name.trim(), phone: phone.replace(/\D/g, ""), gstin, state: placeState });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50" />
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="border-b border-slate-100 px-6 py-4">
          <h3 className="font-semibold text-slate-900">Customer & tax</h3>
          <p className="text-xs text-slate-500">{registered ? "Tax is split automatically based on the place of supply." : "Your business isn't GST-registered, so this will be a bill of supply with no tax."}</p>
        </div>
        <div className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer name (optional)">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Walk-in customer" className={INPUT} />
            </Field>
            <Field label="Customer mobile (for WhatsApp)">
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" className={INPUT} />
            </Field>
            <Field label="Customer GSTIN (B2B, optional)">
              <input value={gstin} onChange={(e) => onGstin(e.target.value)} placeholder="15-character GSTIN" maxLength={15} className={`${INPUT} font-mono uppercase`} />
            </Field>
            {registered && (
              <div className="sm:col-span-2">
                <Field label="Place of supply (customer's state)">
                  <select value={placeState} onChange={(e) => setPlaceState(e.target.value)} className={INPUT}>
                    {INDIAN_STATES.map(([code, n]) => <option key={code} value={code}>{n}</option>)}
                  </select>
                </Field>
              </div>
            )}
          </div>

          {registered && (
            <div className="rounded-xl bg-slate-50 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700">Tax type</span>
                <Chip tone="sky">{preview.taxType}</Chip>
              </div>
              <div className="mt-3 space-y-1.5 text-slate-600">
                <div className="flex justify-between"><span>Taxable value</span><span>{money(preview.taxable)}</span></div>
                {interstate ? (
                  <div className="flex justify-between"><span>IGST</span><span>{money(preview.igst)}</span></div>
                ) : (
                  <>
                    <div className="flex justify-between"><span>CGST</span><span>{money(preview.cgst)}</span></div>
                    <div className="flex justify-between"><span>SGST</span><span>{money(preview.sgst)}</span></div>
                  </>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900"><span>Total</span><span>{money(preview.total)}</span></div>
              </div>
            </div>
          )}
          {!registered && (
            <div className="flex justify-between rounded-xl bg-slate-50 p-4 text-sm font-semibold text-slate-900"><span>Total</span><span>{money(preview.total)}</span></div>
          )}

          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex gap-2">
            <button onClick={onCancel} className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Back</button>
            <button onClick={confirm} className={`flex-1 ${primaryBtn}`}>Generate invoice</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function InvoiceModal({ invoice, onClose, onPrint, onDownload, onWhatsApp }) {
  if (!invoice) return null;
  const t = invoice.tax;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <p className="text-xs text-slate-500">{invoice.registered ? "Tax invoice" : "Bill of supply"}</p>
            <p className="font-semibold text-slate-900">#{invoice.number}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="space-y-4 p-6 text-sm">
          <div>
            <p className="font-semibold text-slate-900">{invoice.company.name}</p>
            <p className="text-xs text-slate-500">{invoice.company.gstin ? `GSTIN ${invoice.company.gstin}` : "Not GST registered"} · {stateName(invoice.company.state)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            {invoice.lines.map((l, i) => (
              <div key={i} className="flex justify-between gap-2 py-1 text-slate-700">
                <span className="truncate">{l.qty} × {l.name}</span>
                <span className="shrink-0">{money(l.qty * l.price)}</span>
              </div>
            ))}
            <div className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-slate-600">
              {invoice.registered && <div className="flex justify-between"><span>Taxable value</span><span>{money(t.taxable)}</span></div>}
              {invoice.registered && (t.taxType === "IGST"
                ? <div className="flex justify-between"><span>IGST</span><span>{money(t.igst)}</span></div>
                : <>
                    <div className="flex justify-between"><span>CGST</span><span>{money(t.cgst)}</span></div>
                    <div className="flex justify-between"><span>SGST</span><span>{money(t.sgst)}</span></div>
                  </>)}
              <div className="flex justify-between pt-1 text-base font-semibold text-slate-900"><span>Total</span><span>{money(invoice.total)}</span></div>
            </div>
          </div>
          <button onClick={() => onWhatsApp(invoice)} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Share on WhatsApp</button>
          <div className="flex gap-2">
            <button onClick={() => onPrint(invoice, "a4")} className={`flex flex-1 items-center justify-center gap-2 ${primaryBtn}`}><Printer size={16} /> Print A4</button>
            <button onClick={() => onPrint(invoice, "thermal")} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"><Printer size={16} /> 3-inch</button>
            <button onClick={() => onDownload(invoice)} title="Download as HTML" className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><Download size={16} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── settings ───────────────────────── */

function Settings({ account, company, data, meta, onSaveCompany, onLogout, onClear, onRestore }) {
  const [c, setC] = useState({ name: company.name, gstin: company.gstin || "", state: company.state || "", address: company.address || "", businessId: company.businessId, bank: company.bank || "", terms: company.terms || "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [clearText, setClearText] = useState("");
  const [backupMsg, setBackupMsg] = useState("");
  const [backupTone, setBackupTone] = useState("info");

  const doUsb = async () => {
    const { json, filename } = makeBackup(company.name, data);
    try {
      const r = await saveBackupToDisk(json, filename);
      if (r === "saved") { setBackupTone("success"); setBackupMsg("Backup saved to the location you chose."); }
      else if (r === "downloaded") { setBackupTone("info"); setBackupMsg("Backup downloaded. Copy the file to your USB drive."); }
    } catch (e) { setBackupTone("error"); setBackupMsg(e.message); }
  };
  const doDrive = async () => {
    const { json, filename } = makeBackup(company.name, data);
    try {
      setBackupTone("info"); setBackupMsg("Connecting to Google Drive…");
      await uploadToDrive(json, filename);
      setBackupTone("success"); setBackupMsg("Backup uploaded to your Google Drive.");
    } catch (e) { setBackupTone("error"); setBackupMsg(e.message); }
  };
  const doRestore = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const parsed = await readBackupFile(file);
      if (!window.confirm(`Restore the backup made on ${new Date(parsed.exportedAt).toLocaleString()}? This replaces the current data on this account.`)) return;
      onRestore(parsed.data);
      setBackupTone("success"); setBackupMsg("Backup restored.");
    } catch (err) { setBackupTone("error"); setBackupMsg(err.message); }
  };

  const save = () => {
    const err = validateCompany(c, { requireBusiness: false });
    if (err) return setError(err), setMsg("");
    onSaveCompany({ ...company, name: c.name.trim(), gstin: c.gstin.trim(), state: c.state, address: c.address.trim(), bank: c.bank.trim(), terms: c.terms.trim() });
    setError(""); setMsg("Company details saved.");
  };

  const section = "rounded-xl border border-slate-200 bg-white p-6 shadow-sm";

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section className={section}>
          <h2 className="font-semibold text-slate-900">Company details</h2>
          <p className="mb-5 text-xs text-slate-500">Printed on every invoice. Business type is locked to {meta.label}.</p>
          <CompanyFields value={{ ...c, customLabel: "", customCats: "", customUnits: "", expiry: false }} onChange={(nv) => { setC({ ...c, ...nv }); setError(""); setMsg(""); }} showBusiness={false} />
          <div className="mt-4 grid gap-4">
            <Field label="Bank details (printed on invoices, optional)">
              <input value={c.bank} onChange={(e) => setC({ ...c, bank: e.target.value })} placeholder="e.g. ICICI Bank, A/C 0000 1234, IFSC ICIC0000001" className={INPUT} />
            </Field>
            <Field label="Terms & conditions (one per line, optional)">
              <textarea rows={3} value={c.terms} onChange={(e) => setC({ ...c, terms: e.target.value })} placeholder="Goods once sold will not be taken back." className={INPUT} />
            </Field>
          </div>
          <div className="mt-5 space-y-3">
            {error && <Notice tone="error">{error}</Notice>}
            {msg && <Notice tone="success">{msg}</Notice>}
            <button onClick={save} className={primaryBtn}>Save company details</button>
          </div>
        </section>

        <section className={section}>
          <h2 className="font-semibold text-slate-900">Backup &amp; restore</h2>
          <p className="mb-4 text-xs text-slate-500">Keep a copy of all your data on a USB drive or in Google Drive.</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <button onClick={doUsb} className={primaryBtn}>Save to USB / folder</button>
            <button onClick={doDrive} className="rounded-xl border border-slate-200 py-2.5 text-center text-sm font-semibold text-slate-800 hover:bg-slate-50">Upload to Google Drive</button>
            <label className="cursor-pointer rounded-xl border border-slate-200 py-2.5 text-center text-sm font-semibold text-slate-800 hover:bg-slate-50">
              Restore from file
              <input type="file" accept=".json,application/json" className="hidden" onChange={doRestore} />
            </label>
          </div>
          {backupMsg && <div className="mt-3"><Notice tone={backupTone}>{backupMsg}</Notice></div>}
        </section>

        <section className={section}>
          <h2 className="font-semibold text-slate-900">Clear company data</h2>
          <p className="mb-4 text-xs text-slate-500">Removes all items, recipes and invoices. Your account and company details stay.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={clearText} onChange={(e) => setClearText(e.target.value)} placeholder='Type CLEAR to confirm' className={INPUT} />
            <button disabled={clearText !== "CLEAR"} onClick={() => { onClear(); setClearText(""); }} className="shrink-0 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-40">Clear data</button>
          </div>
        </section>


      </div>

      <div className="space-y-6">
        <section className={section}>
          <h2 className="font-semibold text-slate-900">Account</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div><dt className="text-xs text-slate-500">Name</dt><dd className="font-medium">{account.name}</dd></div>
            <div><dt className="text-xs text-slate-500">Email</dt><dd className="font-medium">{account.email}</dd></div>
            <div><dt className="text-xs text-slate-500">Company (locked to this account)</dt><dd className="font-medium">{company.name}</dd></div>
          </dl>
          <button onClick={onLogout} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><LogOut size={16} /> Log out</button>
        </section>
      </div>
    </div>
  );
}

/* ───────────────────────── workspace (signed-in shell) ───────────────────────── */

const GstReports = React.lazy(() => import("./GstReports.jsx"));
const NAV = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "sell", label: "Sell & Bill", icon: ShoppingCart },
  { key: "invoices", label: "Invoices", icon: Receipt },
  { key: "gst", label: "GST Reports", icon: Download },
  { key: "stock", label: "Check Stock", icon: PackageSearch },
  { key: "update", label: "Update Stock", icon: PackagePlus },
  { key: "add", label: "Add New", icon: PlusCircle },
  { key: "settings", label: "Settings", icon: SettingsIcon },
];

function Workspace({ account, initialData, onLogout }) {
  const [data, setData] = useState(initialData);
  const [saveState, setSaveState] = useState("saved");
  const [page, setPage] = useState("dashboard");
  const [cart, setCart] = useState([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [viewInvoice, setViewInvoice] = useState(null);
  const [waInvoice, setWaInvoice] = useState(null);
  const { toasts, toast, dismiss } = useToasts();

  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    if (!data) return;
    setSaveState("saving");
    const t = setTimeout(() => {
      saveCompany(data).then(() => setSaveState("saved")).catch(() => setSaveState("error"));
    }, 800);
    return () => clearTimeout(t);
  }, [data]);

  const company = data?.company;
  const meta = useMemo(() => (company ? buildMeta(company, data.extraCats || []) : null), [company, data]);

  if (!data) {
    return (
      <CompanySetup
        account={account}
        onSave={(c) => setData({ company: c, items: [], recipes: [], invoices: [], extraCats: [] })}
      />
    );
  }

  const items = data.items;
  const recipes = data.recipes;
  const invoices = data.invoices;
  const registered = Boolean(company.gstin);
  const isRest = meta.id === "restaurant";

  const setItems = (fn) => setData((d) => ({ ...d, items: fn(d.items) }));

  /* stock */
  const adjustStock = (id, delta) => {
    const it = items.find((i) => i.id === id);
    if (!it || it.kind === "service") return;
    const next = Math.max(0, it.stock + delta);
    setItems((list) => list.map((i) => (i.id === id ? { ...i, stock: next } : i)));
    if (next === 0 && it.stock > 0) toast(`${it.name} is now out of stock.`, "danger");
    else if (delta < 0 && next > 0 && next <= it.lowThreshold) toast(`${it.name} is low: ${formatStock(next, it.unit)} left.`, "warn");
    else if (delta > 0) toast(`${it.name} is now ${formatStock(next, it.unit)}.`, "success");
  };

  const deleteItem = (id) => {
    const it = items.find((i) => i.id === id);
    setItems((list) => list.filter((i) => i.id !== id));
    if (it) toast(`${it.name} removed.`, "info");
  };

  const applyCommand = (text) => {
    const res = parseCommand(text, items);
    if (res.error) { toast(res.error, "warn"); return { ok: false, message: res.error }; }
    const next = Math.max(0, res.item.stock + (res.op === "add" ? res.qty : -res.qty));
    setItems((list) => list.map((i) => (i.id === res.item.id ? { ...i, stock: next } : i)));
    const message = `${res.op === "add" ? "Added" : "Removed"} ${formatStock(res.qty, res.item.unit)} ${res.op === "add" ? "to" : "from"} ${res.item.name}. Now ${formatStock(next, res.item.unit)}.`;
    if (next === 0 && res.item.stock > 0) toast(`${res.item.name} is now out of stock.`, "danger");
    else toast(message, "success");
    return { ok: true, message };
  };

  const bulkAdd = (list) => {
    setItems((cur) => [...list, ...cur]);
    toast(`${list.length} item${list.length === 1 ? "" : "s"} imported.`, "success");
  };

  const addItem = (fields) => {
    if (!fields.name || !String(fields.name).trim()) { toast("Enter an item name.", "warn"); return false; }
    const it = makeItem(meta, { ...fields, kind: fields.kind || meta.kind });
    setItems((list) => [it, ...list]);
    toast(`${it.name} added.`, "success");
    return true;
  };

  const addCategory = (name) => {
    const clean = name.trim();
    if (!clean) return;
    if (meta.categories.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    setData((d) => ({ ...d, extraCats: [...(d.extraCats || []), clean] }));
    toast(`Category "${clean}" added.`, "success");
  };

  const addRecipe = (recipe) => {
    setData((d) => ({ ...d, recipes: [recipe, ...d.recipes] }));
    toast(`${recipe.name} added to the menu.`, "success");
    return true;
  };

  const deleteRecipe = (id) => {
    const r = recipes.find((x) => x.id === id);
    setData((d) => ({ ...d, recipes: d.recipes.filter((x) => x.id !== id) }));
    if (r) toast(`${r.name} removed from the menu.`, "info");
  };

  /* sale */
  const completeSale = (customer) => {
    const lines = taxLines(cart, items, recipes, registered);
    const need = {};
    cart.forEach((l) => {
      if (isRest) {
        recipes.find((d) => d.id === l.id)?.ingredients.forEach((ing) => {
          need[ing.itemId] = (need[ing.itemId] || 0) + ing.qty * l.qty;
        });
      } else {
        const it = items.find((i) => i.id === l.id);
        if (it && it.kind !== "service") need[l.id] = (need[l.id] || 0) + l.qty;
      }
    });

    const shortages = [];
    Object.entries(need).forEach(([id, q]) => {
      const it = items.find((i) => i.id === id);
      if (!it) shortages.push("an ingredient is missing");
      else if (it.stock < q) shortages.push(`${it.name}: need ${formatStock(q, it.unit)}, have ${formatStock(it.stock, it.unit)}`);
    });
    if (shortages.length) {
      setCheckoutOpen(false);
      toast(`Sale not completed. ${shortages.join(" · ")}`, "danger");
      return;
    }

    const tax = computeTax(lines, registered ? company.state : null, customer.state);
    const invoice = {
      id: uid(),
      number: `${new Date().getFullYear()}-${String(invoices.length + 1).padStart(4, "0")}`,
      createdAt: new Date().toISOString(),
      date: new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }),
      registered,
      company: { name: company.name, gstin: company.gstin, state: company.state, address: company.address, bank: company.bank || "", terms: company.terms || "" },
      customer,
      lines: lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price, gstRate: l.gstRate, hsn: l.hsn, unit: l.unit })),
      tax,
      total: tax.total,
    };

    setData((d) => {
      const nextItems = Object.keys(need).length ? d.items.map((i) => (need[i.id] ? { ...i, stock: i.stock - need[i.id] } : i)) : d.items;
      return { ...d, items: nextItems, invoices: [invoice, ...d.invoices] };
    });

    items.forEach((i) => {
      const q = need[i.id];
      if (!q) return;
      const after = i.stock - q;
      if (after <= 0) toast(`${i.name} is now out of stock.`, "danger");
      else if (after <= i.lowThreshold) toast(`${i.name} is running low (${formatStock(after, i.unit)}).`, "warn");
    });

    setCart([]);
    setCheckoutOpen(false);
    setViewInvoice(invoice);
    toast(`Invoice #${invoice.number} created.`, "success");
  };

  const printInv = (inv, paper = "a4") => {
    if (!openInvoicePrint(inv, paper)) {
      if (downloadInvoiceFile(inv, paper)) toast("Pop-ups are blocked, so the invoice downloaded as HTML. Open it to print.", "warn");
      else toast("Printing is blocked here. Open the app in its own browser tab.", "warn");
    }
  };
  const downloadInv = (inv) => {
    if (downloadInvoiceFile(inv)) toast("Invoice downloaded.", "success");
    else toast("Download is blocked here. Open the app in its own browser tab.", "warn");
  };

  const updateCompany = (c) => setData((d) => ({ ...d, company: c }));
  const clearData = () => {
    setData((d) => ({ ...d, items: [], recipes: [], invoices: [], extraCats: [] }));
    setCart([]);
    toast("All items, recipes and invoices were cleared.", "info");
  };
  const logout = () => onLogout();
  const restoreData = (d) => setData(d);
  const shareWhatsApp = (inv) => setWaInvoice(inv);

  const title = NAV.find((n) => n.key === page)?.label || "";
  const initials = account.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <aside className="border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white"><Store size={18} /></div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{company.name}</p>
            <p className="truncate text-xs text-slate-500">{meta.label}</p>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:pb-0">
          {NAV.map((n) => {
            const Icon = n.icon;
            const on = page === n.key;
            return (
              <button
                key={n.key}
                onClick={() => setPage(n.key)}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${on ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
              >
                <Icon size={16} />
                {n.label}
              </button>
            );
          })}
        </nav>
        <div className="hidden items-center gap-3 border-t border-slate-200 p-4 lg:flex">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">{initials}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{account.name}</p>
            <p className="truncate text-xs text-slate-500">{account.email}</p>
          </div>
          <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Log out"><LogOut size={16} /></button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-6 py-4 backdrop-blur">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
            <p className="text-xs text-slate-500">{registered ? `GST registered · ${company.gstin}` : "Not GST registered · bills of supply"}</p>
          </div>
          <div className="flex items-center gap-2">
            <Chip tone={registered ? "emerald" : "slate"}>{registered ? "GST on" : "GST off"}</Chip>
            <button onClick={logout} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 lg:hidden">Log out</button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-6">
          {page === "dashboard" && <Dashboard meta={meta} company={company} items={items} invoices={invoices} onNav={setPage} />}
          {page === "sell" && (
            <SellPage key="sell" meta={meta} items={items} recipes={recipes} cart={cart} setCart={setCart} onCheckout={() => setCheckoutOpen(true)} />
          )}
          {page === "invoices" && <InvoicesPage meta={meta} list={invoices} onOpen={setViewInvoice} />}
          {page === "gst" && <React.Suspense fallback={<p>Loading GST report…</p>}>
            <GstReports company={company} invoices={invoices} saveState={saveState} />
          </React.Suspense>}
          {page === "stock" && <StockPage meta={meta} items={items} onAdjust={adjustStock} onDelete={deleteItem} />}
          {page === "update" && (
            <UpdateStockPage meta={meta} items={items} onVoice={applyCommand} onScan={adjustStock} onBulk={bulkAdd} onAdjust={adjustStock} toast={toast} />
          )}
          {page === "add" && (
            <AddNewPage meta={meta} items={items} recipes={recipes} onAddItem={addItem} onAddRecipe={addRecipe} onDeleteRecipe={deleteRecipe} onAddCategory={addCategory} />
          )}
          {page === "settings" && (
            <Settings account={account} company={company} data={data} meta={meta} onSaveCompany={updateCompany} onLogout={logout} onClear={clearData} onRestore={restoreData} />
          )}
        </main>
      </div>

      {checkoutOpen && (
        <CheckoutModal company={company} lines={taxLines(cart, items, recipes, registered)} onConfirm={completeSale} onCancel={() => setCheckoutOpen(false)} />
      )}
      <InvoiceModal invoice={viewInvoice} onClose={() => setViewInvoice(null)} onPrint={printInv} onDownload={downloadInv} onWhatsApp={shareWhatsApp} />
      {waInvoice && <WhatsAppPrompt invoice={waInvoice} onClose={() => setWaInvoice(null)} />}
      <Toasts toasts={toasts} dismiss={dismiss} />
    </div>
  );
}

/* ───────────────────────── WhatsApp receipt (opens WhatsApp on this device) ───────────────────────── */

function receiptText(inv) {
  const t = inv.tax;
  const lines = inv.lines.map((l, i) => `${i + 1}. ${l.name} — ${l.qty} × ${money(l.price)} = ${money(l.qty * l.price)}`);
  const tax = !inv.registered ? [] : t.taxType === "IGST"
    ? [`Taxable: ${money(t.taxable)}`, `IGST: ${money(t.igst)}`]
    : [`Taxable: ${money(t.taxable)}`, `CGST: ${money(t.cgst)}`, `SGST: ${money(t.sgst)}`];
  return [
    `*${inv.company.name}*`,
    inv.company.gstin ? `GSTIN ${inv.company.gstin}` : "",
    `${inv.registered ? "Tax invoice" : "Bill of supply"} #${inv.number} · ${inv.date || ""}`,
    ...lines,
    ...tax,
    `*Total: ${money(inv.total)}*`,
    "Thank you for your business.",
  ].filter(Boolean).join("\n");
}

function WhatsAppPrompt({ invoice, onClose }) {
  const [phone, setPhone] = useState(invoice.customer?.phone || "");
  const [error, setError] = useState("");
  const send = () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length !== 10 && !(digits.length === 12 && digits.startsWith("91"))) return setError("Enter a valid 10-digit mobile number.");
    const link = whatsappLink(digits, receiptText(invoice));
    if (!link) return setError("Enter a valid 10-digit mobile number.");
    window.open(link, "_blank", "noopener");
    onClose();
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <h3 className="font-semibold text-slate-900">Send receipt on WhatsApp</h3>
        <p className="mt-1 text-xs text-slate-500">WhatsApp will open on this device with the receipt ready. Press send in WhatsApp to deliver it.</p>
        <div className="mt-4 space-y-3">
          <Field label="Customer's mobile number">
            <input value={phone} onChange={(e) => { setPhone(e.target.value); setError(""); }} onKeyDown={enterKey(send)} inputMode="tel" placeholder="10-digit mobile" className={INPUT} autoFocus />
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex gap-2">
            <button onClick={onClose} className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
            <button onClick={send} className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Open WhatsApp</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── root ───────────────────────── */

export default function Root() {
  // account: { name, email } from the Supabase session. company: server state for this owner.
  const [account, setAccount] = useState(null);
  const [company, setCompany] = useState(null); // { status, name, mustChange, data } | { missing: true }
  const [checking, setChecking] = useState(true);
  const [screen, setScreen] = useState("landing"); // landing | signin | signup | forgot
  const [notice, setNotice] = useState("");
  const [recovering, setRecovering] = useState(false);

  const loadCompany = async (user) => {
    setAccount({ name: user.user_metadata?.name || user.email, email: user.email });
    try {
      setCompany(await getCompany());
    } catch (e) {
      if (e.status === 403) setCompany({ missing: true });
      else setCompany({ error: e.message });
    }
  };

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (data.session?.user) loadCompany(data.session.user);
      setChecking(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") { setRecovering(true); return; }
      if (event === "SIGNED_OUT") { setAccount(null); setCompany(null); return; }
      if (session?.user && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) loadCompany(session.user);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const refresh = async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) await loadCompany(data.session.user);
  };
  const signOut = async () => {
    await supabase.auth.signOut();
    setAccount(null); setCompany(null); setRecovering(false); setScreen("landing"); setNotice("");
  };

  const createCompanyFor = async (c) => {
    await createCompany({ companyName: c.name, businessId: c.businessId, state: c.state, gstin: c.gstin, address: c.address, custom: c.custom || null });
    await refresh();
  };

  if (checking) return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">Loading…</div>;

  if (recovering && account) {
    return (
      <ChangePasswordScreen companyName={account.name} onLogout={signOut}
        onDone={async () => { setRecovering(false); await refresh(); }} />
    );
  }
  if (!account) {
    if (notice) return <SimpleCard><h1 className="text-lg font-semibold text-slate-900">Check your email</h1><p className="mt-2 text-sm text-slate-600">{notice}</p><button onClick={() => { setNotice(""); setScreen("signin"); }} className={`${primaryBtn} mt-6`}>Go to sign in</button></SimpleCard>;
    if (screen === "landing") return <Landing onAuth={setScreen} />;
    return <AuthScreen mode={screen} onBack={() => setScreen("landing")} onNotice={setNotice} />;
  }
  if (!company) return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">Loading…</div>;
  if (company.error) {
    return <SimpleCard><h1 className="text-lg font-semibold text-slate-900">Could not load your company</h1><p className="mt-2 text-sm text-slate-600">{company.error}</p><div className="mt-6 flex justify-center gap-3"><button onClick={refresh} className={primaryBtn}>Try again</button><button onClick={signOut} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700">Sign out</button></div></SimpleCard>;
  }
  if (company.missing) return <CompanySetup account={account} onSave={createCompanyFor} onSignOut={signOut} />;
  if (company.status !== "approved") return <PendingScreen name={company.name} status={company.status} onSignOut={signOut} onRefresh={refresh} />;
  if (company.mustChange) {
    return <ChangePasswordScreen companyName={company.name} onLogout={signOut} onDone={refresh} />;
  }
  return (
    <Workspace key={account.email} account={account} initialData={company.data} onLogout={signOut} />
  );
}
