import test from "node:test";
import assert from "node:assert/strict";
import {computeTax} from "../src/lib/gst.js";
import {prepareGstr1} from "../src/lib/gstr1.js";

const company = {gstin:"03ABCDE1234F1ZA",state:"03"};
const buyer = "07ABCDE1234F1Z2";
const item = {name:"Test appliance",qty:1,price:118,hsn:"841510",unit:"pcs",gstRate:18};
function sale(n,state="03",gstin="",lines=[item]) {
  const tax=computeTax(lines,company.state,state);
  return {number:"2026-"+n,createdAt:"2026-06-30T18:31:00Z",registered:true,company,
    customer:{state,gstin,name:"Private",phone:"9999999999"},tax,total:tax.total};
}
const report=(invs,edits={})=>prepareGstr1(company,invs,"2026-07",false,edits);
test("Indian dates, B2B grouping, GST and private customer data",()=>{
  const {data}=report([sale(1,"07",buyer),sale(2,"07",buyer),sale(3)]);
  assert.equal(data.fp,"072026");
  assert.equal(data.b2b.length,1);
  assert.equal(data.b2b[0].inv.length,2);
  const first=data.b2b[0].inv[0];
  assert.equal(first.idt,"01-07-2026");
  assert.equal(first.itms[0].itm_det.iamt,18);
  assert.equal(data.hsn.hsn_b2b[0].qty,2);
  assert.equal(data.hsn.hsn_b2c[0].uqc,"PCS");
  assert.equal(data.doc_issue.doc_det[0].docs[0].net_issue,3);
  assert.doesNotMatch(JSON.stringify(data),/Private|9999999999/);
});
test("large interstate threshold, same-state and consolidated B2CS",()=>{
  const big = (n,state,price)=>sale(n,state,"",[{...item,price}]);
  const {data}=report([big(1,"07",100000),big(2,"07",100000.01),big(3,"03",120000),sale(4)]);
  assert.equal(data.b2cl[0].inv.length,1);
  assert.equal(data.b2cl[0].inv[0].inum,"2026-2");
  assert.equal(data.b2cs.length,2);
  assert.equal(data.b2cs.find(x=>x.sply_ty==="INTRA").txval,101794.92);
});
test("quarterly filtering and first day in India",()=>{
  const list=[sale(1),{...sale(2),createdAt:"2026-09-29T01:00:00Z"}];
  assert.equal(report(list).totals.count,1);
  const q=prepareGstr1(company,list,"2026-08",true);
  assert.equal(q.totals.count,2); assert.equal(q.data.fp,"092026");
  assert.equal(prepareGstr1(company,list,"2026-06").data,null);
});
test("invalid, duplicate or missing invoice details block export",()=>{
  for(const list of [[sale(1),sale(1)],[sale(1),sale(3)],[sale(1,"07","07ABCDE1234F1Z5")],
    [{...sale(1),total:5}],[{...sale(1),registered:false}],[sale(1,"99")],[]]){
    assert.equal(report(list).data,null);
  }
});
test("export-only code resolution and nil classification",()=>{
  const list=[sale(1,"03","",[{...item,gstRate:0,unit:"packets",hsn:""}])];
  const {data,codes}=report(list);
  assert.equal(data,null);
  const fixed=report(list,{[codes[0].key]:{hsn:"100610",unit:"PAC",kind:"nil_amt"}}).data;
  assert.equal(fixed.nil.inv[0].nil_amt,118);
  assert.equal(fixed.b2cs,undefined);
  assert.equal(list[0].tax.rows[0].hsn,"");
});
test("mixed rates, SAC and rounding",()=>{
  const invoice=sale(1,"03","",[{...item,price:40000},{...item,price:40000},{...item,price:105,gstRate:5,hsn:"996331"}]);
  const {data}=report([invoice]);
  assert.equal(data.hsn.hsn_b2c[1].uqc,"NA");
  assert.equal(data.hsn.hsn_b2c[1].qty,0);
  assert.equal(data.b2cs.length,2);
  for(const [key,field] of [["txval","taxable"],["camt","cgst"],["samt","sgst"]]){
    const sum=data.b2cs.reduce((s,r)=>s+Math.round(r[key]*100),0);
    assert.equal(sum,Math.round(invoice.tax[field]*100));
  }
});
