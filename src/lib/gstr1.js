import { isValidGSTIN, stateName, GST_RATES } from "./gst.js";

// Offline GSTR-1, ordinary domestic sales recorded by Stockly. Never submit from here.
const calendar = new Intl.DateTimeFormat("en-GB", { timeZone:"Asia/Kolkata", day:"2-digit", month:"2-digit", year:"numeric" });
export function monthIST(date = new Date()) {
  const [,m,y] = calendar.format(date).split("/");
  return y+"-"+m;
}
export const units = "BAG BAL BDL BKL BOU BOX BTL BUN CAN CBM CCM CMS CTN DOZ DRM GGK GMS GRS GYD KGS KLR KME LTR MLS MTR MTS NOS PAC PCS PRS QTL ROL SET SQF SQM SQY TBS TGM THD TON TUB UGS UNT YDS OTH".split(" ");
const aliases = {
  PIECE:"PCS", PIECES:"PCS", PC:"PCS", KG:"KGS", G:"GMS", GM:"GMS", GRAM:"GMS",
  ML:"MLS", L:"LTR", LITRE:"LTR", LITER:"LTR", M:"MTR", METER:"MTR", METRE:"MTR",
  PACK:"PAC", PACKET:"PAC", PKT:"PAC", BOTTLE:"BTL", PAIR:"PRS", UNIT:"UNT", ROLL:"ROL",
  DOZEN:"DOZ", CARTON:"CTN", CM:"CMS", SQFT:"SQF", NO:"NOS"
};
function unitCode(unit) {
  const u = String(unit || "").trim().toUpperCase().replace(/\.$/,"");
  return units.includes(u) ? u : aliases[u] || "";
}

function validGSTIN(id) {
  if (!isValidGSTIN(id) || !stateName(id.slice(0,2))) return false;
  let sum = 0;
  for (let i=0; i<14; i++) {
    const v = parseInt(id[i],36) * (1 + i%2);
    sum += Math.floor(v/36) + v%36;
  }
  return (36-sum%36)%36 === parseInt(id[14],36);
}
function bucket(map,key,create) {
  if (!map.has(key)) map.set(key,create());
  return map.get(key);
}
const paise = v => Math.round(v * 100);
const rs = v => v / 100;
const amounts = () => ({txval:0, iamt:0, camt:0, samt:0, csamt:0});
const values = map => [...map.values()];
const money = row => Object.fromEntries(Object.keys(amounts()).map(k=>[k,rs(row[k])]));
function add(row,line) {
  for (const key of Object.keys(amounts())) row[key] += line[key];
}

// Allocate rounding differences by cumulative share so all tables reproduce invoice totals.
function allocate(total, weights) {
  const sum = weights.reduce((a,b)=>a+b,0);
  let used = 0, running = 0;
  return weights.map((weight,i) => {
    running += weight;
    const next = i===weights.length-1 ? total : sum ? Math.round(total*running/sum) : 0;
    const delta = next-used;
    used = next;
    return delta;
  });
}

export function prepareGstr1(company, invoices, period, quarterly=false, edits={}, minDigits=4) {
  const gstin = String(company.gstin || "").trim().toUpperCase();
  const errors = new Set(), codes = new Map(), seen = new Set();
  const buyers = new Map(), large = new Map(), retail = new Map(), nil = new Map();
  const hsn = {hsn_b2b:new Map(),hsn_b2c:new Map()};
  const docs = new Map();
  const totals = {count:0,b2b:0,b2cl:0,b2cs:0,gross:0,base:0,tax:0};
  const [year,month] = period.split("-");
  const last = quarterly ? Math.ceil(Number(month)/3)*3 : Number(month);
  const fp = String(last).padStart(2,"0")+year;
  const months = Array.from({length:quarterly?3:1},(_,i)=>year+"-"+String(last-i).padStart(2,"0")).reverse();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || months[0] < "2025-05") errors.add("Choose a filing period starting May 2025 or later.");
  if (!validGSTIN(gstin) || gstin.slice(0,2)!==company.state) errors.add("Check the business GSTIN, checksum and state in Settings.");
  for (const inv of invoices) {
    const date = new Date(inv.createdAt);
    const num = String(inv.number || "");
    const fail = msg => errors.add((num || "Missing invoice number")+" · "+msg);
    if (!inv.createdAt || isNaN(date.getTime())) { fail("No usable invoice date. Check the source record."); continue; }
    if (!months.includes(monthIST(date))) continue;
    if (!inv.registered || inv.company?.gstin?.toUpperCase()!==gstin || inv.company?.state!==company.state) {
      fail("Registration or supplier differs from the selected business. Reconcile separately."); continue;
    }
    if (!/^[a-zA-Z0-9/-]{1,16}$/.test(num) || seen.has(num.toUpperCase())) {fail("Invalid or duplicate invoice number.");continue;}
    seen.add(num.toUpperCase());
    const pos = inv.customer?.state;
    const ctin = String(inv.customer?.gstin || "").trim().toUpperCase();
    if (!stateName(pos)) {fail("Missing or invalid place of supply.");continue;}
    if (ctin && (!validGSTIN(ctin) || ctin===gstin)) {fail("Check the buyer GSTIN and checksum.");continue;}
    const inter = pos!==company.state;
    const t = inv.tax;
    if (!Array.isArray(t?.rows) || !t.rows.length || t.taxType!==(inter?"IGST":"CGST+SGST") ||
        ![inv.total,t.taxable,t.igst,t.cgst,t.sgst].every(n=>Number.isFinite(n)&&n>=0) ||
        (inter ? t.cgst+t.sgst : t.igst) ||
        t.rows.some(r=>![r.taxable,r.tax,r.qty,r.gross].every(n=>Number.isFinite(n)&&n>=0) || !r.qty || !GST_RATES.includes(r.rate) ||
          Math.abs(r.gross/(1+r.rate/100)-r.taxable)>.011 || Math.abs(r.taxable+r.tax-r.gross)>.011)) {
      fail("Check item quantities, rates, tax type and values.");continue;
    }
    const gross = paise(inv.total), base = paise(t.taxable), tax = paise(t.igst+t.cgst+t.sgst);
    if (Math.abs(gross-base-tax)>1 || ["gross","taxable","tax"].some((key,i)=>
        Math.abs(t.rows.reduce((sum,r)=>sum+paise(r[key]),0)-[gross,base,tax][i])>Math.floor(t.rows.length/2))) {
      fail("Invoice totals do not reconcile with the items.");continue;
    }
    const [,prefix,serial] = num.match(/^(.*?)(\d+)$/) || [];
    if (!serial || !Number.isSafeInteger(Number(serial))) fail("Document series needs manual review.");
    else bucket(docs,prefix,()=>[]).push({num,serial:Number(serial)});
    totals.count++; totals.gross+=gross; totals.base+=base; totals.tax+=tax;
    const section = ctin ? "b2b" : inter && gross>10000000 ? "b2cl" : "b2cs";
    const grouped = new Map();
    const taxable = allocate(base,t.rows.map(r=>paise(r.taxable)));
    const weights = t.rows.map(r=>r.rate * r.gross / (100 + r.rate));
    const integrated = allocate(paise(t.igst),weights);
    const central = allocate(paise(t.cgst),weights);
    const state = allocate(paise(t.sgst),weights);
    t.rows.forEach((r,i)=>{
      const rt = r.rate;
      const key = JSON.stringify([r.name,r.unit,r.hsn,rt]);
      const edit = edits[key] || {};
      const code = String(edit.hsn ?? r.hsn ?? "").trim();
      const uqc = code.startsWith("99") ? "NA" : edit.unit ?? unitCode(r.unit);
      const info = {key,name:r.name,unit:r.unit,code,uqc,rt,kind:edit.kind || "",number:num};
      codes.set(key,info);
      if (!/^(\d{4}|\d{6}|\d{8})$/.test(code) || code.length<minDigits || code.startsWith("00") || (code.startsWith("99") && code.length>6)) fail(r.name+" needs a valid HSN/SAC.");
      if (!uqc || (uqc!=="NA" && !units.includes(uqc))) fail(r.name+" needs a GST unit code.");
      const line = {txval:taxable[i],iamt:integrated[i],camt:central[i],samt:state[i],csamt:0};
      const map = ctin ? hsn.hsn_b2b : hsn.hsn_b2c;
      const row = bucket(map,[code,uqc,rt].join("|"),()=>({hsn_sc:code,num:map.size+1,desc:r.name,uqc,qty:0,rt,...amounts()}));
      add(row,line);
      if (uqc!=="NA") {
        if (Math.abs(r.qty*1000-Math.round(r.qty*1000))>0.000001) fail(r.name+" has more than three quantity decimals.");
        row.qty+=Math.round(r.qty*1000);
      }
      if (!rt) {
        if (!["nil_amt","expt_amt","ngsup_amt"].includes(info.kind)) { fail(r.name+" needs a zero-rate classification.");return; }
        const sply_ty = (inter?"INTR":"INTRA")+(ctin?"B2B":"B2C");
        bucket(nil,sply_ty,()=>({sply_ty,nil_amt:0,expt_amt:0,ngsup_amt:0}))[info.kind]+=line.txval;
      } else add(bucket(grouped,rt,()=>({rt,...amounts()})),line);
    });
    if (!grouped.size) continue;
    totals[section]++;
    if (section==="b2cs") {
      for (const [rt,line] of grouped) add(bucket(retail,pos+"|"+rt,()=>({sply_ty:inter?"INTER":"INTRA",typ:"OE",pos,rt,...amounts()})),line);
    } else {
      const itms = values(grouped).map((row,i)=>{
        const itm_det = {rt:row.rt,...money(row)};
        if (!ctin) {delete itm_det.camt; delete itm_det.samt;}
        return {num:i+1,itm_det};
      });
      const detail = {inum:num,idt:calendar.format(date).replaceAll("/","-"),val:rs(gross),itms};
      if (ctin) bucket(buyers,ctin,()=>({ctin,inv:[]})).inv.push({...detail,pos,rchrg:"N",inv_typ:"R"});
      else bucket(large,pos,()=>({pos,inv:[]})).inv.push(detail);
    }
  }
  const ranges = values(docs).map((list,i)=>{
    list.sort((a,b)=>a.serial-b.serial);
    if (list.some((v,j)=>j && v.serial!==list[j-1].serial+1)) errors.add("Gap or duplicate in series "+list[0].num+". Reconcile missing or cancelled documents first.");
    return {num:i+1,from:list[0].num,to:list.at(-1).num,totnum:list.length,cancel:0,net_issue:list.length};
  });
  if (!totals.count) errors.add("No eligible sales in this period. This tool does not file nil returns.");
  const data = {gstin,fp,version:"GST3.2.4",hash:"hash"};
  if (buyers.size) data.b2b=values(buyers);
  if (large.size) data.b2cl=values(large);
  if (retail.size) data.b2cs=values(retail).map(row=>({...row,...money(row)}));
  if (nil.size) data.nil={inv:values(nil).map(r=>({...r,nil_amt:rs(r.nil_amt),expt_amt:rs(r.expt_amt),ngsup_amt:rs(r.ngsup_amt)}))};
  data.hsn={};
  for (const [key,map] of Object.entries(hsn)) if (map.size) data.hsn[key]=values(map).map(r=>({...r,qty:r.qty/1000,...money(r)}));
  data.doc_issue={doc_det:[{doc_num:1,docs:ranges}]};
  return {data:errors.size?null:data,errors:[...errors],codes:values(codes),totals,months,fp};
}
