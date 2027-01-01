# Plume & Plush · Studio OS

Internal CRM and operations dashboard. Next.js (App Router) + TypeScript + Tailwind, Supabase (Postgres, Auth, Storage), deployed on Vercel.

## What's in this first slice
- Sign in, forgot password, invite-only accounts (`/login`, `/set-password`)
- Folding left menu; areas a user has no access to are hidden
- Settings › Users & access: role presets (Super admin, Operations, Event coordinator, Finance, View only, Custom), per-area No access / View / Edit, 7 sensitive switches, optional access end date
- Full database schema with row level security, audit trail, numbering, bank accounts, VAT watch view (`supabase/migrations/0001_init.sql`)
- Placeholder pages for Dashboard, Pipeline, Planning, Clients, Artists, Quotes & Invoices, Artist Payments, Reports

## One-time setup
1. **Supabase**: create a project (London region). In SQL editor, open `supabase/migrations/0001_init.sql`, replace the two `REPLACE-ME` emails with Leo's and Anna's real emails, and run it.
2. In Supabase › Authentication › Sign In / Providers: turn **off** "Allow new users to sign up" (invite only).
3. In Supabase › Authentication › URL configuration: set Site URL to the Vercel URL and add `https://<your-vercel-url>/auth/callback` to Redirect URLs.
4. Invite Leo and Anna from Supabase › Authentication › Users › Invite user. They become super admins automatically.
5. **Vercel**: import the GitHub repo and add the environment variables from `.env.example`.

## Placeholders to fill in Settings
- Second bank account (shown as "[Second account]", EUR)
- Numbering: guessed as YY + 4 digits (quote 25 0260 → next 26 0261, invoice 26 0314 → next 26 0315). Change in the `numbering` table.

## Local development
```
cp .env.example .env.local   # fill in keys
npm install
npm run dev
```

## Messages (email and WhatsApp)
Settings › Messages has three modes: Off (default), Test (everything goes to one test address) and Live. Keys live only in Vercel's environment variables:
- Email: `SMTP_USER` (the Google Workspace mailbox that sends) and `SMTP_PASSWORD` (a Google app password). Optional: `SMTP_FROM`, `SMTP_HOST`, `SMTP_PORT`.
- WhatsApp: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, plus the four approved templates listed in `docs/whatsapp-templates.md`.

The database runs `notifications_tick()` every 10 minutes; it calls `/api/notifications/run` with a key stored in `notification_private`.
