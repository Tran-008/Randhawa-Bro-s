# Randhawa Bro's Inventory Manager

Owner app: `/`. Super admin: `/admin`. Server API: `api/`. Database: Neon Postgres (`schema.sql`).

## Setup (once)
1. Vercel → this project → **Storage → Create Database → Neon**. This adds `DATABASE_URL`.
2. Neon → **SQL Editor** → paste `schema.sql` → **Run**.
3. Vercel → **Settings → Environment Variables**, add:
   - `AUTH_SECRET`: a long random string (at least 32 characters).
   - `SUPER_ADMIN_PASSWORD_HASH`: the line from the hash command (salt:hash).
   - `VITE_GOOGLE_CLIENT_ID` (optional, for Google Drive backup): your OAuth client ID.
4. Redeploy.

## Run locally
    npm install
    npm run dev

Use `vercel dev` instead if you want the `/api` routes to run locally.
