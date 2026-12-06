<div align="center">

<img src="./assets/banner.svg" alt="Randhawa Bro's Inventory Manager" width="100%" />

<br/><br/>

[![React](https://img.shields.io/badge/React-19-0f172a?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.4-0f172a?style=for-the-badge&logo=vite&logoColor=646CFF)](https://vite.dev/)
[![Neon Postgres](https://img.shields.io/badge/Neon-Serverless_Postgres-0f172a?style=for-the-badge&logo=postgresql&logoColor=34D399)](https://neon.tech/)
[![Vercel](https://img.shields.io/badge/Vercel-Serverless_API-0f172a?style=for-the-badge&logo=vercel&logoColor=FFFFFF)](https://vercel.com/)
[![GST Ready](https://img.shields.io/badge/India_GST-CGST_%7C_SGST_%7C_IGST-0f172a?style=for-the-badge&color=FBBF24)](#-indian-gst--billing-engine)

**A multi-tenant Indian MSME inventory, POS billing, and GST management platform — supporting 9 tailored business presets, voice & barcode stock updates, Google Drive / local backups, Neon Postgres persistence, and a dedicated Super Admin console.**

</div>

---

## ✨ Key Features

- **9 Pre-Configured Business Presets:** Tailored categories, units, expiry/ISBN/brand metadata, and low-stock thresholds for:
  - 🛒 **Kirana / Grocery** · 🍽️ **Restaurant & Cafe** *(recipe-driven raw ingredient deduction)* · 📚 **Book Depot** *(ISBN-first)*
  - ⚡ **Electrical Shop** · 🚗 **Auto Spares & Garage** · 🔧 **Service Center** *(non-stock labour/repairs)*
  - 🔨 **Hardware & Tools** · 💊 **Medical Store / Pharmacy** · 👕 **Garments & Boutique**
- **Indian GST Billing Engine (`src/lib/gst.js`):**
  - Supports standard GST slabs (`0%`, `5%`, `12%`, `18%`, `28%`) with GST-inclusive MRP tax extraction.
  - Validates 15-character **GSTIN** format and automatically splits **CGST + SGST** (intra-state) vs. **IGST** (inter-state) across 36 Indian states/UTs.
- **Voice & Barcode Stock Workflows:** Natural-language voice commands (e.g., *"Add 25 packets of Maggi"*, *"Sold 2 pcs of Air Filter"*) and barcode scanning alongside printable invoices.
- **Multi-Tenant Architecture & Super Admin (`/admin`):**
  - Owner dashboard at `/` with per-company JSONB state in **Neon Postgres** (`companies`, `users`, `audit_log`).
  - Super Admin portal at `/admin` to onboard businesses, issue one-time temporary owner passwords (`must_change`), reset credentials, and inspect the timestamped audit trail.
- **Resilient Backups (`src/lib/backup.js`):** One-click JSON export to local disk (`showSaveFilePicker` / download) or the owner's **Google Drive** (`drive.file` scope).

---

## 📂 Project Structure

```text
Randhawa-Bro-s/
├── index.html & admin.html                 # Owner POS app (/) and Super Admin console (/admin)
├── schema.sql                              # Neon Postgres schema (companies, users, audit_log)
├── api/
│   ├── login.js & change-password.js       # Salted auth & mandatory first-login password rotation
│   ├── company.js                          # Authenticated company inventory & billing sync
│   ├── _lib/auth.js                        # Token & password hashing helpers
│   └── admin/                              # Super Admin endpoints (companies, company, reset-password, audit)
├── src/
│   ├── App.jsx & admin/Admin.jsx           # Main POS workspace & Super Admin UI
│   └── lib/
│       ├── gst.js                          # GSTIN validation & CGST/SGST/IGST math
│       ├── backup.js                       # Local disk + Google Drive JSON backup & restore
│       ├── inventory.jsx                   # Shared presets & stock helpers
│       └── api.js                          # Frontend API client
└── Randhawa Bro's Inventory Manager Pitch Deck.pptx
```

---

## 🚀 Setup & Run

### 1. Database & Vercel Setup
1. In **Vercel → Storage**, create a **Neon Postgres** database (automatically injects `DATABASE_URL`).
2. Open the **Neon SQL Editor**, paste [`schema.sql`](schema.sql), and execute it.
3. Under **Vercel → Settings → Environment Variables**, add:
   - `AUTH_SECRET`: random secret (at least 32 characters)
   - `SUPER_ADMIN_PASSWORD_HASH`: `salt:hash` credential string
   - `VITE_GOOGLE_CLIENT_ID` *(optional)*: OAuth client ID for Google Drive backup
4. Redeploy.

### 2. Run Locally

```bash
git clone https://github.com/Tran-008/Randhawa-Bro-s.git
cd Randhawa-Bro-s
npm install
npm run dev
```

> Use `vercel dev` if you want the serverless `/api/*` routes running locally alongside the Vite frontend.

---

<div align="center">

Built by **[Tran-008](https://github.com/Tran-008)**

</div>
