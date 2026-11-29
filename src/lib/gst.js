// GST helpers for Indian invoices.
// Prices entered in the app are GST-inclusive (MRP style). Tax is backed out of the price.
// Same state (place of supply == company state): CGST + SGST, each half of the tax.
// Different state: IGST, the full tax.

export const GST_RATES = [0, 5, 12, 18, 28];

export const INDIAN_STATES = [
  ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"],
  ["05", "Uttarakhand"], ["06", "Haryana"], ["07", "Delhi"], ["08", "Rajasthan"], ["09", "Uttar Pradesh"],
  ["10", "Bihar"], ["11", "Sikkim"], ["12", "Arunachal Pradesh"], ["13", "Nagaland"], ["14", "Manipur"],
  ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"], ["18", "Assam"], ["19", "West Bengal"],
  ["20", "Jharkhand"], ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"], ["24", "Gujarat"],
  ["26", "Dadra and Nagar Haveli and Daman and Diu"], ["27", "Maharashtra"], ["29", "Karnataka"],
  ["30", "Goa"], ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"], ["34", "Puducherry"],
  ["35", "Andaman and Nicobar Islands"], ["36", "Telangana"], ["37", "Andhra Pradesh"], ["38", "Ladakh"],
];

export const stateName = (code) => INDIAN_STATES.find(([c]) => c === code)?.[1] || "";

// GSTIN: 2-digit state code, 5 letters, 4 digits, 1 letter, 1 entity char, 'Z', 1 checksum char.
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const isValidGSTIN = (g) => GSTIN_RE.test(String(g || "").toUpperCase());
export const stateFromGSTIN = (g) => String(g || "").slice(0, 2);

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * lines: [{ name, qty, price (incl. GST), gstRate }]
 * companyState / placeState: 2-digit state codes
 */
export function computeTax(lines, companyState, placeState) {
  const interstate = Boolean(companyState && placeState && companyState !== placeState);
  let taxable = 0;
  let tax = 0;
  let total = 0;
  const rows = lines.map((l) => {
    const rate = Number(l.gstRate) || 0;
    const gross = l.qty * l.price;
    const base = gross / (1 + rate / 100);
    const lineTax = gross - base;
    taxable += base;
    tax += lineTax;
    total += gross;
    return { ...l, rate, gross: round2(gross), taxable: round2(base), tax: round2(lineTax) };
  });
  const cgst = interstate ? 0 : round2(tax / 2);
  const sgst = interstate ? 0 : round2(round2(tax) - cgst);
  const igst = interstate ? round2(tax) : 0;
  return {
    rows,
    taxType: interstate ? "IGST" : "CGST+SGST",
    taxable: round2(taxable),
    cgst,
    sgst,
    igst,
    totalTax: round2(tax),
    total: round2(total),
  };
}
