# Randhawa Bro's Inventory Manager

Stock, billing and GST for small businesses. Owners create their own company; a super admin approves it. Data is stored in Supabase, the app runs on Vercel.

## 1. Supabase project
1. Create a project at supabase.com (free tier is fine for testing).
2. **SQL Editor** → paste the whole of `schema.sql` → Run.
3. **Authentication → URL Configuration**: set *Site URL* to your Vercel address (e.g. `https://your-app.vercel.app`). Keep "Confirm email" on. Owners get a confirmation link by email.
4. **Authentication → Users → Add user**: create the super admin account (use a long, unique password and store it in a password manager). Tick "Auto Confirm User".
5. **SQL Editor**, run once (replace the email with the admin's):
   `insert into admins (user_id) select id from auth.users where email = 'admin@yourdomain.com';`
6. Copy from **Project Settings → API**: the Project URL and the `anon` key (public) and the `service_role` key (secret).

## 2. Vercel environment variables
Set these in **Project → Settings → Environment Variables**, then redeploy.

| Name | Where it is used | Secret? |
|---|---|---|
| `SUPABASE_URL` | server | no |
| `SUPABASE_SERVICE_ROLE_KEY` | server only (never shown to browsers) | **yes** |
| `VITE_SUPABASE_URL` | browser | no |
| `VITE_SUPABASE_ANON_KEY` | browser | no |
| `VITE_GOOGLE_CLIENT_ID` | optional, Google Drive backup | no |

Never paste keys into chat or commit them to git.

## 3. Deploy
Import the project into Vercel (framework: Vite) or upload the folder, add the variables, and deploy.

## 4. Check it works
1. Open the site → **Create account** → confirm the email link → sign in.
2. Fill in company details → **Send company for approval**. The owner sees "Waiting for approval".
3. Open `/admin` and sign in with the super admin account → **Approvals** → **Approve**.
4. The owner refreshes (or signs in again) and opens the workspace.

The owner app never links to `/admin`. The admin area is separate and read-only for company data.

## Notes
- WhatsApp receipts: tapping **Share on WhatsApp** asks for the customer's mobile number, then opens WhatsApp on the device for the owner to press send. WhatsApp text cannot attach the PDF.
- Backups: USB/local folder (Chrome/Edge) or download; Google Drive needs `VITE_GOOGLE_CLIENT_ID` and Google's OAuth approval.
- Customer data is visible to the platform operator. Tell owners this in your terms (DPDP Act 2023).

## Local development
```
npm install
npm run dev
```
Create a `.env.local` with the two `VITE_` variables. The `/api` routes need `vercel dev`.
