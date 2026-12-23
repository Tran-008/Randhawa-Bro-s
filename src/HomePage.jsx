import React, {useState} from "react";
import {ArrowUpRight, ArrowRight, ScanBarcode, Check, Printer, Boxes, MessageCircle, Minus, Plus, Bell, Receipt} from "lucide-react";
import "./home.css";

function Parcel(){
  return <svg className="parcel" viewBox="0 0 420 425" aria-hidden="true">
    <defs>
      <linearGradient id="kraft" x2="1" y2=".5"><stop stopColor="#ffdc9e"/><stop offset="1" stopColor="#edb76c"/></linearGradient>
      <linearGradient id="edge" x2=".7" y2="1"><stop stopColor="#b7773b"/><stop offset="1" stopColor="#db9850"/></linearGradient>
      <pattern id="code" width="14" height="30" patternUnits="userSpaceOnUse"><path fill="#162e25" d="M0 0h2v30H0zM4 0h5v30H4zM12 0h1v30h-1z"/></pattern>
    </defs>
    <path fill="url(#edge)" d="M23 106 211 16l185 90v204l-185 96L23 310z"/>
    <path fill="url(#kraft)" d="M23 106l188 91v209L23 310z"/>
    <path fill="#ffe3af" d="M23 106 211 16l185 90-185 91z"/>
    <path stroke="#9c632f" strokeWidth="2" d="M118 61l185 91v87"/>
    <path fill="#c0f779" d="M279 49l46 22-184 92v73l-8-9-9 2-9-10-9 2-10-9v-71z"/>
    <path fill="#94cd51" d="M279 49l46 22-184 92-45-22z"/>
    <path stroke="#fff" opacity=".6" d="m23 106 188 91 185-91" fill="none" strokeWidth="3"/>
    <g transform="matrix(1 .51 0 1 46 250)" fill="#163f31">
      <path d="m0 9 16-9 16 9-16 9zM0 17l6-3 10 6 10-6 6 3-16 9zM0 25l6-3 10 6 10-6 6 3-16 9z"/>
      <text x="38" y="28" fontSize="29" fontWeight="800" letterSpacing="-1.4">Stockly</text>
    </g>
    <g transform="matrix(1 -.515 0 1 241 285)">
      <rect width="110" height="62" fill="ivory" rx="4"/>
      <rect x="11" y="10" width="88" height="30" fill="url(#code)"/>
      <text x="11" y="53" fontFamily="monospace" fontSize="10" letterSpacing="2">8 4012 0512</text>
    </g>
  </svg>
}

function CheckoutMotion(){
  return <div className="sk-track" aria-hidden="true">
    <div className="sk-belt"/>
    <div className="sk-runner">
      <div className="sk-pack"><span/><b>Stockly</b><i/></div>
      <div className="sk-slip"><Receipt size={16}/><b>₹350</b><span>✓ Paid</span></div>
    </div>
    <div className="sk-gate"><ScanBarcode size={26}/></div>
    <div className="sk-ticket"><Check size={16}/> Stock updated</div>
  </div>
}

const tools = [
  [ScanBarcode,"Inventory","Scan a barcode, speak a stock update or import a supplier’s CSV. Check low stock and expiry alerts before you reorder."],
  [Printer,"GST billing","Calculate GST from inclusive prices and print A4 invoices or 3-inch receipts. Issue a bill of supply if you’re unregistered."],
  [MessageCircle,"WhatsApp receipts","Enter a mobile number and review the full text receipt in WhatsApp before you send it."],
];
function Sale(){
  const [qty,setQty]=useState(2);
  const [sold,setSold]=useState(false);
  return <section id="demo" className="sk-demo">
    <div><small>Interactive demo</small><h2>One sale updates<br/>your shelves.</h2>
    <p>Try a sample sale. Choose how many coffee packs to bill and watch the stock count change.</p></div>
    <div className="sk-sale">
      <div><strong>House coffee · 250 g</strong><span>₹350 each</span></div>
      <div><span>In stock</span><strong>{sold?12-qty:12} packs</strong></div>
      <div><span>Quantity</span><div className="sk-step"><button aria-label="Remove one" disabled={sold||qty===1} onClick={()=>setQty(qty-1)}><Minus size={16}/></button>{qty}<button aria-label="Add one" disabled={sold||qty===12} onClick={()=>setQty(qty+1)}><Plus size={16}/></button></div></div>
      <div aria-live="polite"><b>{sold?"Billed":"Total"} ₹{(350*qty).toLocaleString("en-IN")}</b>
      <button className="sk-btn" onClick={()=>setSold(!sold)}>{sold?"Reset demo":"Create bill"} <ArrowRight size={17}/></button></div>
    </div>
  </section>
}
export function HomePage({onLaunch,onSignIn}){
  const brand=<span className="sk-brand"><img src="/stockly.svg" width="38" height="38" alt=""/>Stockly</span>;
  return <div className="sk">
    <header>{brand}<nav><a href="#features">Features</a><a href="#demo">How it works</a><a href="#businesses">Businesses</a></nav>
    <div><button onClick={onSignIn}>Sign in</button><button className="sk-btn" onClick={onLaunch}>Get started <ArrowUpRight size={18}/></button></div></header>
    <main>
      <section className="sk-hero">
        <div className="sk-copy">
          <small><span/> Inventory management &amp; billing</small>
          <h1>Stock in.<br/><em>Bills out.</em></h1>
          <p>Track inventory, create GST bills and share receipts on WhatsApp. Built for small businesses across India.</p>
          <div><button className="sk-btn" onClick={onLaunch}>Create account <ArrowRight size={19}/></button><a href="#demo">Try the demo <ArrowUpRight size={16}/></a></div>
        </div>
        <div className="sk-art" aria-label="Sample inventory and billing activity">
          <div className="sk-orbit"/><Parcel/>
          <div className="sk-float sk-stock"><i><Boxes/></i><div>Stock received<b>+48 units</b></div></div>
          <div className="sk-float sk-bill"><div><Receipt size={19}/> Invoice #1042</div><strong>₹2,450.00</strong><span><Check size={14}/> Paid</span></div>
          <div className="sk-float sk-alert"><i><Bell size={18}/></i> Low stock · 3 items</div>
        </div>
      </section>
      <div id="businesses"><small>Made for</small>{["Kirana stores","Cafés","Pharmacies","Garages","Bookshops","Garments"].map(x=><b key={x}>{x}</b>)}</div>
      <CheckoutMotion/>
      <section id="features"><small>Stockly tools</small><h2>From shelf to checkout.</h2>
        <div>{tools.map(([Icon,title,description])=><article key={title}><i><Icon size={27}/></i><h3>{title}</h3><p>{description}</p></article>)}</div>
      </section>
      <Sale/>
    </main>
    <footer>{brand}<button onClick={onLaunch}>Get started <ArrowUpRight size={18}/></button></footer>
  </div>
}
