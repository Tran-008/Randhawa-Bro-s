import React, { useState, useMemo } from "react";
import { Download } from "lucide-react";
import { monthIST, prepareGstr1, units } from "./lib/gstr1.js";

const field = "block mt-1 w-full min-w-0 rounded-lg bg-white px-3 py-2 border border-slate-300 text-sm";
const currency = new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"});
export default function GstReports({company,invoices,saveState}) {
  const [period, setPeriod] = useState(()=>monthIST());
  const [quarter, setQuarter] = useState(false);
  const [digits, setDigits] = useState(6);
  const [edits, setEdits] = useState({});
  const [approved,setApproved] = useState(null);
  const report = useMemo(()=>prepareGstr1(company,invoices,period,quarter,edits,digits),
    [company,invoices,period,quarter,edits,digits]);
  const {data,errors,codes,totals,months,fp} = report;
  const change = (key,field,value)=>setEdits(old=>({...old,[key]:{...old[key],[field]:value}}));
  const ready = data && approved===report && saveState==="saved";
  function download() {
    if (!ready) return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="GSTR1_"+data.gstin+"_"+fp+".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  if (!company.gstin) return <div className="rounded-xl bg-white p-6">GSTR-1 export requires a registered business. Check the company GSTIN in Settings.</div>;
  return <div className="space-y-5 text-sm text-slate-700">
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-slate-900">GSTR-1 · Offline JSON</h2>
      <p className="mt-1">Regular domestic sales for {company.gstin}. Choose a month within your filing period. Dates use Indian Standard Time.</p>
      <div className="my-4 grid gap-3 sm:grid-cols-3">
        <label>Filing frequency<select className={field} value={quarter?"q":"m"} onChange={e=>{setQuarter(e.target.value==="q");setEdits({})}}>
          <option value="m">Monthly</option><option value="q">Quarterly</option></select></label>
        <label>Month<input className={field} type="month" min="2025-05" max={monthIST()} value={period} onChange={e=>{setPeriod(e.target.value);setEdits({})}}/></label>
        <label>Previous FY turnover<select className={field} value={digits} onChange={e=>setDigits(Number(e.target.value))}>
          <option value="6">Above ₹5 crore · 6+ digits</option><option value="4">Up to ₹5 crore · 4+ digits</option></select></label>
      </div>
      <p className="font-semibold">Period {months.join(" · ")} · {totals.count} invoices</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {[["Invoice value",totals.gross],["Value before GST",totals.base],["GST",totals.tax]].map(([title,n])=>
          <div key={title} className="rounded-xl bg-slate-50 p-4">{title}<b className="mt-1 block text-lg text-slate-900">{currency.format(n/100)}</b></div>)}
      </div>
      <p className="mt-3">Taxable invoices · B2B {totals.b2b} · B2C large {totals.b2cl} · B2C others {totals.b2cs}</p>
    </section>
    {!!codes.length && <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h3 className="font-bold">Review HSN, SAC and units</h3>
      <p className="mt-1 mb-4">Check codes against the GST portal. Changes apply to this export only and reset on a period change or leaving this page. Identical descriptions with the same code, unit and rate share a row.</p>
      <div className="max-h-80 overflow-auto">
        {codes.map(c=><div key={c.key} className="grid grid-cols-2 gap-3 border-t py-3 md:grid-cols-4">
          <div className="break-words font-semibold">{c.name}<span className="block text-xs font-normal">{c.rt}% · {c.unit || "No unit"}</span></div>
          <label>HSN / SAC<input className={field} maxLength={8} inputMode="numeric" value={c.code} onChange={e=>change(c.key,"hsn",e.target.value)}/></label>
          <label>GST unit<select className={field} disabled={c.uqc==="NA"} value={c.uqc} onChange={e=>change(c.key,"unit",e.target.value)}>
            <option value="">Select unit</option>{c.uqc==="NA" && <option value="NA">NA · Service</option>}
            {units.map(u=><option key={u}>{u}</option>)}</select></label>
          {c.rt===0 && <label>Supply type<select className={field} value={c.kind} onChange={e=>change(c.key,"kind",e.target.value)}>
            <option value="">Select type</option><option value="nil_amt">Nil rated</option><option value="expt_amt">Exempt</option><option value="ngsup_amt">Non-GST</option>
          </select></label>}
        </div>)}
      </div>
    </section>}
    {!!errors.length && <div className="rounded-xl bg-amber-50 p-4 text-amber-950" role="alert">
      <b>Resolve before export ({errors.length})</b><ul className="mt-2 max-h-48 list-disc overflow-auto pl-5">{errors.map(e=><li key={e}>{e}</li>)}</ul>
      <p className="mt-2">Totals may be incomplete until these issues are resolved.</p>
    </div>}
    <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
      <h3 className="font-bold">Review before uploading</h3>
      <p>This file covers Stockly sales only. Reconcile e-invoices and any IFF uploads to prevent duplicates. Handle exports, SEZ, reverse charge, cess, notes, amendments, advances, cancellations and special transactions separately.</p>
      {data && <div className="rounded-lg bg-slate-50 p-3">Documents issued · {data.doc_issue.doc_det[0].docs.map(d=><p key={d.num}>{d.from} to {d.to} · {d.totnum} issued · 0 cancelled</p>)}</div>}
      {data && <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={approved===report} onChange={e=>setApproved(e.target.checked?report:null)}/>I checked the period, registration, sales, codes and document numbers. These are regular domestic sales with no cancellations or special transactions.</label>}
      {saveState!=="saved" && <p>Wait for changes to save before downloading.</p>}
      <button className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-40" disabled={!ready} onClick={download}><Download size={16}/>Download GSTR-1 JSON</button>
      <p>On the <a className="text-indigo-700 underline" href="https://www.gst.gov.in/" target="_blank" rel="noreferrer">GST portal</a>, open Returns Dashboard → GSTR-1 → Prepare Offline. Check upload errors and reconcile the generated summary before filing. Stockly does not submit or file returns.</p>
    </section>
  </div>;
}
