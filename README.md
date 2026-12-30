# Invoices Master

**Invoices Made Simple.**

A private, offline-first invoice management workspace for a freelance business. Create invoices, manage clients, track payments, send branded PDF invoices by email, and keep your finances organized — even without an internet connection.

<p align="center">
  <img src="public/icons/icon.svg" width="72" alt="Invoices Master logo" />
</p>

---

## Table of contents

1. [What it does](#what-it-does)
2. [Technology](#technology)
3. [How it works](#how-it-works)
4. [Project structure](#project-structure)
5. [Quick start (local mode)](#quick-start-local-mode)
6. [Supabase setup](#supabase-setup)
7. [Owner account and login](#owner-account-and-login)
8. [Environment variables](#environment-variables)
9. [Resend email setup](#resend-email-setup)
10. [Offline behaviour](#offline-behaviour)
11. [Invoice rules and financial logic](#invoice-rules-and-financial-logic)
12. [Testing](#testing)
13. [GitHub and Netlify deployment](#github-and-netlify-deployment)
14. [Custom domain](#custom-domain)
15. [Backups and data ownership](#backups-and-data-ownership)
16. [Troubleshooting](#troubleshooting)
17. [Security notes](#security-notes)

---

## What it does

| Area | Capabilities |
| --- | --- |
| **Dashboard** | 8 live KPI cards, monthly and yearly revenue charts, invoice status distribution, revenue by client, paid vs unpaid, recent invoices/payments/clients/emails, quick actions. |
| **Invoices** | Sequential numbering (`INV-2026-001`), line items, quantities, units, per-line VAT, discounts (% or fixed), multiple currencies, five VAT treatments, drafts, issue/cancel/archive/duplicate, payment tracking, PDF generation, printing, emailing. |
| **Clients** | Full billing profile, contact details, VAT number, notes, invoice and payment history, lifetime value, outstanding balance, archive (safe) and guarded delete. |
| **Payments** | Full and partial payments, several payments per invoice, bank transfer / cash / PayPal / Wise / other, references and notes, automatic balance and status updates. |
| **Reports** | Date-range, client, status and currency filters, invoiced vs collected totals, revenue by service, payment history, invoice register, CSV export and printable reports. |
| **Settings** | Personal and business profile, logo upload, invoice numbering, VAT defaults, payment/bank details, email templates, theme, backup, sample data and sync tools. |
| **Offline** | IndexedDB-first data, installable PWA, offline invoice creation, offline PDF generation, automatic sync with conflict review. |
| **Security** | Supabase Auth (single owner), Row Level Security on every table, private PDF storage, server-only secrets, no public registration. |

The brand palette is exactly:

| Token | Colour | Hex |
| --- | --- | --- |
| Turquoise Blue | primary | `#71C9CE` |
| Light Turquoise | secondary | `#A6E3E9` |
| Pale Aqua | highlight | `#CBF1F5` |
| Ice Blue | background accent | `#E3FDFD` |

Montserrat is the only typeface in the app and is embedded in generated PDFs. Dark mode is the default for first-time visitors; Light and System are available in the header and in **Settings → Appearance**.

---

## Technology

- **Next.js 15 (App Router)** + React 19 + TypeScript
- **Tailwind CSS** + shadcn/ui-style primitives (Radix UI) + Lucide icons
- **React Hook Form** + **Zod**
- **Supabase**: PostgreSQL, Auth, Storage, Row Level Security
- **IndexedDB (idb)** + custom Service Worker for offline-first data
- **pdf-lib** with embedded Montserrat for PDFs (runs in the browser _and_ on the server)
- **Resend** for invoice emails (React-free HTML template)
- **Recharts** for charts
- **Vitest** + **Playwright** for tests
- **Netlify** with the official Next.js runtime for hosting

> Deployment targets GitHub + Netlify only. There is no Vercel configuration anywhere in this repository.

---

## How it works

```
┌────────────────────────────── Browser ──────────────────────────────┐
│  React UI                                                           │
│     │  read / write                                                  │
│     ▼                                                               │
│  IndexedDB (clients, invoices, items, payments, settings, outbox)   │
│     │  background sync (startup, reconnect, every 60s, manual)       │
└─────┼───────────────────────────────────────────────────────────────┘
      ▼
 Supabase Postgres (RLS)  ← →  Storage (private PDFs)  ← →  Resend (email)
```

- **Local first.** Every read and write goes through IndexedDB, which is why the whole app works offline and feels instant.
- **Sync queue.** Each change is written locally and appended to an `outbox` store. When the browser is online and a Supabase session exists, the queue is pushed and the remote tables are pulled back.
- **Idempotent.** Records use UUIDs generated on the device, and upserts are keyed by `id`, so retries never duplicate invoices.
- **Conflicts are explicit.** If a record changed both locally and remotely, the local copy is kept and a conflict entry is created; nothing is silently overwritten. Resolve it in the sync panel or **Settings → Data & sync**.
- **Server-side work** handles secrets: PDF rendering for email attachments, Resend calls, storage uploads and the webhook. API routes verify the Supabase session and rely on RLS.

### Local mode

If Supabase environment variables are missing, the app runs as a **single-user local workspace**: data stays in this browser, login is replaced by a local workspace entry point, and email/cloud storage are disabled. This makes the project runnable immediately for evaluation. Configure Supabase to enable real authentication, sync and email.

---

## Project structure

```text
invoicesmaster/
├── public/
│   ├── fonts/                 # Montserrat TTFs embedded in PDFs
│   ├── icons/                 # PWA + favicon icons
│   ├── manifest.webmanifest   # installable PWA manifest
│   └── sw.js                  # service worker (app shell caching)
├── scripts/
│   ├── check-env.mjs          # friendly setup notice after install
│   └── generate-icons.mjs     # regenerates PWA icons from the SVG mark
├── src/
│   ├── app/
│   │   ├── (app)/             # authenticated shell: dashboard, invoices, clients,
│   │   │                      # payments, reports, settings
│   │   ├── api/               # PDF, email, setup and Resend webhook routes
│   │   ├── auth/callback/     # Supabase PKCE callback
│   │   ├── login/ …           # login, forgot/reset password, setup
│   │   ├── offline/           # offline fallback page
│   │   ├── globals.css        # design tokens, light/dark themes, print styles
│   │   └── layout.tsx         # Montserrat, metadata, providers
│   ├── components/
│   │   ├── dashboard/         # stat cards, charts, activity, quick actions
│   │   ├── invoices/          # form, document preview, email dialog
│   │   ├── clients/           # client form
│   │   ├── payments/          # payment form
│   │   ├── layout/            # sidebar, topbar, theme toggle, sync indicator
│   │   ├── settings/          # settings forms
│   │   ├── providers/         # theme, auth, sync, service worker, guard
│   │   └── ui/                # buttons, dialogs, tables, inputs, badge…
│   ├── hooks/                 # local query, online status
│   ├── lib/
│   │   ├── offline/           # IndexedDB, repositories, sync engine
│   │   ├── invoices/          # calculation, numbering, status rules
│   │   ├── pdf/               # invoice PDF renderer + browser/server fonts
│   │   ├── email/             # template and Resend client
│   │   ├── supabase/          # browser, server and admin clients, queries
│   │   ├── reports/           # aggregations
│   │   ├── utils/             # money, dates, CSV, images, cn
│   │   ├── constants.ts       # app identity and defaults
│   │   └── sample-data.ts     # optional demo data (never automatic)
│   ├── schemas/               # Zod validation schemas
│   ├── types/                 # domain types
│   └── middleware.ts          # server-side route protection
├── supabase/migrations/       # 0001_init.sql, 0002_storage.sql
├── tests/                     # unit tests + Playwright e2e
├── .env.example
├── netlify.toml
└── README.md
```

---

## Quick start (local mode)

Requirements: **Node.js 22+** and npm.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. With no environment variables you will see the login screen with a **Local mode is active** notice. Choose **Open my workspace** — everything is stored in this browser's IndexedDB.

Useful commands:

```bash
npm run dev        # development
npm run build      # production build
npm run start      # run the production build
npm run typecheck  # TypeScript
npm run lint       # ESLint
npm test           # unit tests (Vitest)
npm run test:e2e   # Playwright end-to-end tests
npm run icons      # regenerate PWA icons
```

To try the interface with realistic content: **Settings → Data & sync → Load sample data**. Sample records are ordinary data and can be edited or deleted; the dashboard stays empty until records actually exist.

---

## Supabase setup

1. Create a project at <https://supabase.com> (free tier is enough).
2. Open **SQL Editor** and run the migrations in order:
   - [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql)
   - [`supabase/migrations/0002_storage.sql`](supabase/migrations/0002_storage.sql)

   Or, with the Supabase CLI:

   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

   The migration creates:
   - `profiles`, `user_settings`, `clients`, `invoices`, `invoice_items`, `payments`,
     `email_logs`, `invoice_number_sequences`, `sync_metadata`, `audit_logs`
   - UUID primary keys, foreign keys, check constraints, indexes, unique invoice numbers
   - RLS enabled **and forced** on every table, with owner-only policies
   - The atomic `allocate_invoice_number(prefix, year, format)` function
   - An audit trigger that records every invoice/item/payment change
   - Triggers that protect issued invoices (numbers cannot change, non-drafts cannot be deleted)
   - A private `invoice-pdfs` storage bucket with owner-only policies
   - A trigger that creates a profile and settings row for each new user

3. Copy the project URL and anon/publishable key from **Project Settings → API** into `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_xxx   # or the legacy anon key
   SUPABASE_SERVICE_ROLE_KEY=eyJ...                   # server only
   SETUP_SECRET=<a long random string>
   ```

4. **Disable public registration**: Authentication → Sign In / Providers → Email → turn **off** “Allow new users to sign up”. Only the owner account created below can exist.
5. Authentication → URL Configuration:
   - Site URL: `http://localhost:3000` (and your Netlify URL later)
   - Redirect URLs: `http://localhost:3000/auth/callback`, `https://your-site.netlify.app/auth/callback`
6. Restart `npm run dev`.

---

## Owner account and login

Public sign-up is disabled in the app and should be disabled in Supabase. Create the single owner account once:

1. Set `SETUP_SECRET` in `.env.local` (and later in Netlify).
2. Open `/setup`, enter your email, a strong password and the setup secret.
3. The server uses the service-role key to create the confirmed user, and only while **no user exists**. After that the endpoint refuses to create more accounts.
4. Sign in at `/login`.

Password reset is available at `/forgot-password`; the email link returns through `/auth/callback` to `/reset-password`.

> After creating your account you can remove `SETUP_SECRET` from production to disable `/setup` completely.

---

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL. Safe to expose. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Publishable/anon key. Safe **only because RLS is enabled**. |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Bypasses RLS. Used by one-time setup and the Resend webhook. Never expose it to the browser. |
| `SETUP_SECRET` | **server only** | Enables the one-time `/setup` endpoint. |
| `RESEND_API_KEY` | **server only** | Sends invoice emails. |
| `RESEND_FROM_EMAIL` | **server only** | Verified sender, e.g. `Invoices <invoices@yourdomain.com>`. |
| `RESEND_WEBHOOK_SECRET` | **server only** | Optional; verifies delivery webhooks (Svix signature). |
| `NEXT_PUBLIC_APP_URL` | public | Public base URL used for links (no trailing slash). |

Never commit `.env.local` or real credentials. `.gitignore` excludes all `.env*` files except `.env.example`.

---

## Resend email setup

1. Create an account at <https://resend.com> and add your sending domain.
2. Add the DNS records Resend gives you (SPF, DKIM, and DMARC recommended), then wait for verification.
3. Create an API key with sending permission.
4. Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (must use the verified domain).
5. Optional but recommended: add a webhook pointing to `https://your-site.netlify.app/api/webhooks/resend` for the events `email.sent`, `email.delivered`, `email.bounced` and `email.complained`, then set `RESEND_WEBHOOK_SECRET` to the signing secret so the endpoint verifies signatures.

Behaviour and limits:

- Emails are only sent while online with a valid Supabase session; the PDF is generated **on the server** from the database and attached.
- A success response means Resend **accepted** the message; delivery status arrives later via the webhook and is shown in the invoice’s email history.
- The PDF is uploaded to the private `invoice-pdfs` bucket (`<user-id>/<invoice-id>/<number>.pdf`). There are no public URLs.
- The default subject and message are editable in **Settings → Email**; placeholders such as `{{client_name}}`, `{{invoice_number}}`, `{{total}}` are replaced automatically.

---

## Offline behaviour

**What works offline**

- Opening previously visited pages (app shell cached by the service worker)
- Viewing cached dashboard, clients, invoices, payments and settings
- Creating and editing draft invoices, including clients, line items and totals
- Viewing invoice details for invoices whose page was cached
- Downloading/printing PDFs after the fonts have been cached once
- CSV exports and JSON backups

**What needs a connection**

- Signing in and syncing with Supabase
- Sending email
- Saving PDFs to Supabase Storage
- Opening a page that was never visited before (you will see the offline screen)

**How sync behaves**

- Runs automatically at startup, when the connection returns, every 60 seconds while changes are pending, and manually from the status pill.
- Each record carries a `version` and `updated_at`. If the same record changed on two devices, the local copy is preserved and a **conflict** is logged instead of overwriting financial data.
- Resolve conflicts with **Keep my version** / **Use server version** in the sync panel or Settings → Data & sync.
- Invoice numbers created offline are allocated locally, then reconciled with the server sequence. Drafts can be renumbered if two devices picked the same number; issued invoices are never silently renumbered — the sync reports the problem instead.

**Installing the PWA**

Open the site in Chrome/Edge → install icon in the address bar, or “Add to Home screen” on Android. The manifest provides a standalone window, icons and shortcuts to new invoice, invoices and clients.

Background Sync API support is not universal; the app prefers startup/visibility/reconnect/manual synchronization, which is reliable everywhere.

---

## Invoice rules and financial logic

- **Drafts are not revenue.** Summary cards, reports and charts only count issued invoices (sent, partially paid, paid). Drafts are visible in invoice lists but excluded from invoiced totals.
- **Overdue is derived**, never stored: an issued invoice with an unpaid balance past its due date is overdue automatically.
- **Money is calculated in integer cents** and rounded half-up to two decimals. Discounts are allocated proportionally across lines so VAT stays auditable.
- **VAT is never assumed.** Default rate is 0%. Each line carries its own rate, and each invoice has a tax treatment: standard, zero-rated, exempt, reverse charge or outside scope. Zero-VAT treatments produce no tax.
- **Numbering** follows `{prefix}-{year}-{seq:3}` by default (configurable). The sequence only moves forward; cancelled or deleted numbers are never reused. The database enforces `unique (user_id, invoice_number)`.
- **Issued invoices are protected.** The UI locks financial edits, and database triggers prevent changing an issued invoice number or deleting non-draft invoices. Corrections are done by cancelling the invoice (a cancellation record with timestamp is kept) and creating a replacement or a duplicate.
- **Payments** can be partial or multiple. Deleting a payment restores the invoice balance; every financial change is written to `audit_logs` by database triggers.
- **Multi-currency** is supported per invoice; reports can be filtered by currency. No FX conversion is applied.

---

## Testing

```bash
npm run typecheck   # TypeScript, zero errors expected
npm run lint        # ESLint
npm test            # 37 unit tests
npm run test:e2e    # Playwright: local mode, offline creation, PDF, settings
npm run build       # production build
```

Unit tests cover:

- Invoice maths: fractional quantities, rounding, percentage/fixed discounts, discount allocation, multi-rate VAT, reverse charge, balances
- Invoice numbering: formatting, padding, prefix handling, sequence extraction
- Status rules: overdue derivation, partial payments, drafts excluded from revenue
- Email template placeholders and HTML escaping
- Report aggregation, CSV escaping
- PDF rendering: real Montserrat embedding, multi-page documents, cancellation watermark, safe file names

Playwright runs against a production build in local mode and verifies:

- Sign-in/workspace entry, client creation, invoice creation with live totals, sequential numbering
- **PDF download generated fully in the browser**
- Dashboard reflecting real records and persistence after reload
- **Offline**: create an invoice with the network disabled, reopen the app offline and find it again
- Theme default (dark), theme persistence and profile persistence

Run `npx playwright install chromium` once before the e2e suite.

---

## GitHub and Netlify deployment

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "Invoices Master — offline-first invoice management"
git branch -M main
git remote add origin https://github.com/<you>/invoicesmaster.git
git push -u origin main
```

Check that `.env.local` is **not** committed. Only `.env.example` belongs in Git.

### 2. Connect Netlify

1. Go to <https://app.netlify.com> → **Add new project** → **Import an existing project**.
2. Choose GitHub and select the repository.
3. Netlify detects Next.js. Confirm:
   - Build command: `npm run build`
   - Publish directory: `.next`
   - Node version: 22 (also set in `netlify.toml`)
4. The official **@netlify/plugin-nextjs** runtime is declared in `netlify.toml`; it enables App Router SSR, API routes, middleware and image handling.

### 3. Environment variables

Add the same variables from `.env.example` in **Site configuration → Environment variables**:

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
SETUP_SECRET
RESEND_API_KEY
RESEND_FROM_EMAIL
RESEND_WEBHOOK_SECRET (optional)
NEXT_PUBLIC_APP_URL=https://your-invoice-app.netlify.app
```

### 4. Deploy

Trigger a deploy. Your app will be available at `https://your-invoice-app.netlify.app`.

### 5. Post-deploy checklist

- Add the Netlify URL and `/auth/callback` to Supabase **URL Configuration**.
- Create the owner account at `/setup` (then optionally remove `SETUP_SECRET`).
- Sign in, add your business details, logo, bank details and invoice defaults.
- Send a test invoice to yourself and confirm the PDF attachment.
- Install the PWA and verify offline mode on your phone.
- Confirm HTTPS (automatic on Netlify).

---

## Custom domain

1. In Netlify: **Domain management → Add a domain**.
2. Add the domain and follow the DNS instructions (Netlify DNS or an `A`/`CNAME` record at your registrar).
3. Enable **HTTPS** (Let’s Encrypt certificate is provisioned automatically).
4. Update `NEXT_PUBLIC_APP_URL` to the custom domain and redeploy.
5. Add `https://yourdomain.com` and `https://yourdomain.com/auth/callback` to Supabase **URL Configuration**, and update the Resend webhook URL.

---

## Backups and data ownership

- **Settings → Data & sync → JSON backup** downloads every local record as a JSON file.
- **Export CSV** downloads clients and invoices as spreadsheets.
- Reports can export invoice and payment registers as CSV.
- Supabase provides its own database backups depending on your plan.
- “Clear local data” only wipes the current browser; cloud data stays and can be pulled again on sync.

Your data belongs to you: no analytics, no third-party trackers, no payment gateway.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| “Local only” badge | Supabase env vars are missing or the dev server was not restarted after adding them. |
| Login says invalid credentials | Create the owner account at `/setup` (requires `SETUP_SECRET`), or reset the password. |
| `Database tables are missing` during sync | Run both SQL migrations in the Supabase SQL Editor. |
| Emails fail with “not configured” | Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`; the sender must use a verified domain. |
| Emails accepted but not received | Check the Resend dashboard for bounce/complaint events and your domain’s DNS records. |
| Sync says “permission denied” | RLS blocked the write. Make sure you are signed in as the owner and the migrations ran completely. |
| PDF fonts missing | `public/fonts/Montserrat-*.ttf` must exist. The PDF falls back to Helvetica if loading fails. |
| PWA not installable | Production build over HTTPS (or localhost); service workers are disabled in `next dev`. |
| Offline page appears | That page was never visited while online. Visit it once to cache the shell. |
| Charts look empty right after loading | Fixed — animations are disabled so charts render immediately. |
| Theme flashes on load | Should not happen; `next-themes` injects a blocking script. Ensure you did not remove `<Providers>`. |

---

## Security notes

- All secrets live in server-only environment variables.
- Every table has RLS enabled **and forced**, with owner-only `using`/`with check` policies on `auth.uid()`.
- The service-role key is used only by `/api/setup` (one time, guarded by `SETUP_SECRET`, refuses if any user exists) and the Resend webhook (signature verified when a secret is configured).
- Public sign-up is disabled in the UI and should be disabled in Supabase Auth settings.
- Middleware refreshes the session and redirects unauthenticated visitors away from app routes.
- API routes verify the authenticated user before doing any work.
- Invoice PDFs live in a private bucket; access policies restrict objects to the owner’s folder.
- Security headers (`nosniff`, `SAMEORIGIN`, referrer policy, permissions policy) are set in `next.config.ts` and `netlify.toml`.

---

Built for **Sahed Alom Sumit** — Web Designer & Developer, Helsinki, Finland.

_Private workspace. Registration disabled. Invoices Made Simple._
