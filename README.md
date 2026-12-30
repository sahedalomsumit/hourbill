# Invoices Master

**Invoices Made Simple.**

A private, single-owner invoice workspace for a freelance web design and development business.
Create invoices, track payments, export professional PDFs, email them to clients, and keep working
when the network drops — every change is saved on the device first and synced to Appwrite when a
connection is available.

Built with Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn/Radix primitives,
React Hook Form + Zod, IndexedDB (`idb`), `pdf-lib`, Appwrite (Auth, TablesDB, Storage) and Resend.

---

## Contents

1. [What it does](#what-it-does)
2. [Architecture](#architecture)
3. [Quick start](#quick-start)
4. [Appwrite setup](#appwrite-setup)
5. [Environment variables](#environment-variables)
6. [Owner account](#owner-account)
7. [Email (optional)](#email-optional)
8. [Deployment](#deployment)
9. [Offline behaviour](#offline-behaviour)
10. [Security model](#security-model)
11. [Invoice numbering](#invoice-numbering)
12. [Scripts](#scripts)
13. [Troubleshooting](#troubleshooting)
14. [Known limitations](#known-limitations)

---

## What it does

| Area | Highlights |
| --- | --- |
| Dashboard | Invoiced, collected, outstanding, overdue, client count, revenue this month and year, revenue chart, status breakdown, top clients, quick actions |
| Invoices | Draft → Sent → Partially paid → Paid, with overdue derived from the due date; line items with per-line VAT, percentage or fixed discounts, five VAT treatments, nine currencies, duplicate, cancel, archive, payment history |
| Clients | Full billing profile, invoice history, lifetime value, outstanding balance, archive, guarded delete |
| Payments | Partial and full payments, five methods, automatic balance and status recalculation |
| Reports | Date/client/status/currency filters, invoiced vs collected, revenue by service, payment register, CSV export, print layout |
| PDF | A4 invoices with embedded Montserrat, generated in the browser (works offline) or on the server (for email attachments) |
| Email | Branded HTML email with the PDF attached, delivery log, Resend webhook for delivery/bounce updates |
| Settings | Profile and business details, logo, numbering, bank details, email templates, appearance, CSV backup, sample data, sync tools |

Issued invoices are never silently rewritten: cancelling stores a cancellation record, and drafts are
excluded from revenue totals until they are issued.

---

## Architecture

```
┌─────────────────────────── browser ────────────────────────────┐
│  React UI ──► IndexedDB (source of truth) ──► outbox           │
│                    ▲                            │              │
│                    │                            ▼              │
│              pull / merge                 push (Appwrite SDK)  │
└────────────────────┼────────────────────────────┼──────────────┘
                     │                            │
              ┌──────▼────────────────────────────▼──────┐
              │  Appwrite: Auth · TablesDB · Storage     │
              └──────▲────────────────────────────▲──────┘
                     │                            │
      Next.js route handlers (JWT verify)   Resend (outbound email)
```

* **IndexedDB is the read/write source.** Every screen queries it, so the app is instant and works
  with no connection.
* **A durable outbox** records each change. It is flushed on load, 1.2 s after a local change, when
  the browser reconnects and every 60 s while anything is pending.
* **Pulls** page through each table and merge by `version`; overlapping edits are recorded as
  conflicts for you to resolve explicitly (keep mine / take theirs).
* **Appwrite row IDs are the local IDs**, so pushes are idempotent: re-running a failed push updates
  the same row instead of creating a duplicate.

---

## Quick start

```bash
npm install            # also prints a setup notice if Appwrite is not configured
cp .env.example .env.local
# fill in the Appwrite values (see below)
npm run appwrite:setup # creates the database, tables, indexes and storage bucket
npm run dev            # http://localhost:3000
```

Without Appwrite credentials the app still runs, in **local mode**: data lives in that browser only,
and login, email and cloud storage are disabled. Local mode is for evaluation — it is not a backup.

---

## Appwrite setup

1. **Create a project** at [cloud.appwrite.io](https://cloud.appwrite.io) in the region closest to
   you (this project uses `fra` / Frankfurt).
2. **Create an API key**: Console → *API keys* → *Create API key*, select all scopes. Copy the secret
   into `APPWRITE_API_KEY`. It is a server-only secret — never expose it to the browser.
3. **Provision the schema**:

   ```bash
   npm run appwrite:setup
   ```

   This creates the `invoicesmaster` database, eight tables (`profiles`, `user_settings`, `clients`,
   `invoices`, `invoice_items`, `payments`, `email_logs`, `invoice_sequences`), their columns and
   indexes — including a **unique index on `invoice_number`** — and the private `invoice-pdfs` bucket.
   It is idempotent: running it again only adds what is missing.
4. **Register the web app**: Console → *Apps* → *Add app* → *Web* → *Next.js*, and add one entry per
   hostname that will use the app (`localhost` for development, your production domain). Appwrite
   only accepts browser requests from registered hostnames.
5. **Create the owner account** (see below).

> Region note: the endpoint in `.env.local` must match the project region, e.g.
> `https://fra.cloud.appwrite.io/v1`.

---

## Environment variables

Copy `.env.example` to `.env.local` for local runs, and add the same keys to your hosting provider.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | public | Absolute site URL used in emails |
| `NEXT_PUBLIC_APPWRITE_ENDPOINT` | public | `https://fra.cloud.appwrite.io/v1` |
| `NEXT_PUBLIC_APPWRITE_PROJECT_ID` | public | Appwrite project ID |
| `NEXT_PUBLIC_APPWRITE_DATABASE_ID` | public | Defaults to `invoicesmaster` |
| `NEXT_PUBLIC_APPWRITE_BUCKET_ID` | public | Defaults to `invoice-pdfs` |
| `APPWRITE_API_KEY` | **server only** | Used by `/api/setup` and the Resend webhook |
| `SETUP_SECRET` | **server only** | Guards one-time owner creation; remove once the account exists |
| `RESEND_API_KEY` | **server only** | Sends invoice emails |
| `RESEND_FROM_EMAIL` | **server only** | Verified sender, e.g. `Invoices Master <invoices@your-domain>`. Falls back to `RESEND_FROM` |
| `RESEND_WEBHOOK_SECRET` | **server only** | Enables Svix signature verification on the webhook |

Anything without the `NEXT_PUBLIC_` prefix is read only inside route handlers and never ships to the
browser.

---

## Owner account

1. Open `/setup`.
2. Enter your name, email, a password of at least 10 characters, and the `SETUP_SECRET` value.
3. `/api/setup` creates the single Appwrite user, seeds the profile and settings rows, and then
   **narrows every table's create permission to that user ID** — so even an account created directly
   in the Appwrite console cannot write workspace data.
4. You are signed in automatically.
5. Delete `SETUP_SECRET` from the environment. The endpoint refuses to run once a user exists, and
   without the secret it stays disabled.

There is no public sign-up anywhere in the application.

---

## Email (optional)

1. Verify a sending domain in [Resend](https://resend.com).
2. Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
3. Optionally add a webhook pointing at `https://your-domain/api/webhooks/resend` with the events
   `email.sent`, `email.delivered`, `email.bounced`, `email.failed`, and store the signing secret in
   `RESEND_WEBHOOK_SECRET`.

Sending an invoice generates the PDF on the server, attaches it, stores a private copy in the
`invoice-pdfs` bucket, marks the invoice as sent and writes an entry to the email history. A failed
storage upload never blocks a sent email.

### Password reset emails

Appwrite sends verification and recovery emails through an SMTP provider you configure in
Messaging → Providers → Email. Resend works: host `smtp.resend.com`, port `465`, user `resend`,
password = your Resend API key. Until that is configured, use the Appwrite console to set a new
password.

---

## Deployment

The repository is a standard Next.js app: connect it to a Git host, provide the environment
variables, and deploy.

### Appwrite Sites (GitHub)

1. Push the repository to GitHub.
2. Appwrite Console → *Sites* → *Import from Git* → choose the repository and branch.
3. Framework: **Next.js**. Install command `npm install`, build command `npm run build`.
4. Add the environment variables from the table above (including `APPWRITE_API_KEY` and
   `SETUP_SECRET`).
5. Deploy, then add the resulting domain to **Apps → Web** in Appwrite so the browser SDK is allowed
   to call the project.
6. Set `NEXT_PUBLIC_APP_URL` to the deployed URL and redeploy.

Every push to the connected branch redeploys automatically.

### Any Node host

The app is a normal Next.js server (Node 22). Any host that runs `npm run build` + `npm start` and
lets you set environment variables works. Required build-time values: the `NEXT_PUBLIC_*` keys.
Required runtime values: `APPWRITE_API_KEY`, `SETUP_SECRET`, and the Resend keys if email is enabled.

### Post-deploy checklist

- [ ] `/setup` created the owner account (or returns "already exists")
- [ ] `SETUP_SECRET` removed from the environment
- [ ] The production hostname is registered under Appwrite → Apps → Web
- [ ] Sign in, create a client and an invoice, then confirm rows appear in Appwrite → Databases
- [ ] Reload in a private window: the invoice is pulled back from Appwrite
- [ ] PDF download and "Save PDF to cloud" both succeed
- [ ] Email the invoice to yourself (if Resend is configured)

---

## Offline behaviour

* The service worker precaches the app shell, icons and the Montserrat fonts, so PDF generation also
  works offline after the first visit.
* Creating, editing and deleting work offline; changes queue in the outbox with a visible "N pending"
  indicator.
* Reconnecting flushes the queue. Nothing is lost if the tab is closed first — the outbox lives in
  IndexedDB.
* A service worker is registered **in production builds only**, so development is never served from a
  stale cache.
* Signed-out caches are purged on sign-out so authenticated HTML is never left behind.

---

## Security model

* **Per-row permissions.** Every row is created with
  `read/update/delete("user:<ownerId>")`. Appwrite enforces those rules on every request, so another
  account — even one that exists in the project — sees nothing.
* **Creation rights.** Table-level create permission is narrowed to the owner after setup, so a stray
  account cannot insert rows at all.
* **Route handlers** verify a short-lived JWT (`Authorization: Bearer …`) minted by the browser, then
  use a client bound to that JWT. Appwrite's permission checks apply inside the handler too — the
  server never gains broader access than the user.
* **The API key stays server-side.** It is only used by `/api/setup` and the Resend webhook.
* **No sign-up UI, no anonymous access, no public file URLs.** PDFs live in a private bucket with
  per-file permissions.
* **Route protection** happens in the client guard plus the JWT checks in every route handler.
  Server-rendered HTML contains no workspace data — pages are shells filled from IndexedDB — so a
  direct request to a protected URL yields nothing.

---

## Invoice numbering

Format tokens: `{prefix}`, `{year}`, `{seq}`, `{seq:3}` (zero-padded). Default `{prefix}-{year}-{seq:3}`.

* While online, the number comes from a **per-year/per-prefix counter row incremented atomically** by
  Appwrite (`incrementRowColumn`). Two devices can never be handed the same number by the server.
* While offline, the local counter allocates instead, using the highest number already present on the
  device as a floor.
* On reconnect, the local floor is pushed into the server counter, so an offline backlog is never
  duplicated.
* A **unique index on `invoice_number`** is the last line of defence. If a collision still happens:
  * a **draft** is renumbered automatically and resynced;
  * an **issued** invoice keeps its number and is reported as a conflict, so you can duplicate it and
    issue it with a new number. Numbers are never reused, even after deleting or cancelling an
    invoice.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run appwrite:setup` | Provision database, tables, indexes and bucket (idempotent) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests (money maths, VAT, discounts, numbering, status, reports, PDF) |
| `npm run test:e2e` | Playwright flows (needs `npx playwright install chromium`) |
| `npm run icons` | Regenerate PWA icons from the logo |

---

## Troubleshooting

**"Appwrite tables are missing. Run `npm run appwrite:setup`."**
The database exists but a table or column is missing. Run the script again; it adds what is absent.

**Login fails with a network/permission error.**
The hostname is not registered in Appwrite → Apps → Web, or the endpoint/project ID do not match the
project region.

**"Unauthorized" from an API route.**
The JWT expired or the session was revoked. Reload the page; the app mints a new token automatically.

**Data appears on one device but not another.**
Wait for the sync indicator to show *Synced*, then reload. If a conflict chip appears, resolve it from
Settings → Data & sync.

**"Invoice number … is already used on another device."**
An issued invoice collided with one issued elsewhere while offline. Duplicate the invoice and issue it
with the new number; the original keeps its record.

**Nothing renders from the cache when offline.**
Open the app once while online so the service worker can precache the shell, and make sure you are
running a production build — the worker is disabled in `next dev`.

---

## Known limitations

* **No FX conversion.** Reports total each currency separately; amounts in different currencies are
  never converted into one number.
* **Background Sync API is not used** (support varies). Sync runs on load, shortly after a change, on
  reconnect and every 60 s while items are pending.
* **Offline detail pages need a cached shell.** Creating offline returns you to the invoice list; a
  detail page you have never visited is not in the cache.
* **Single owner by design.** The schema, permissions and setup flow all assume exactly one user.
* **No automated cloud integration tests.** Authentication, sync and email against a live Appwrite
  project are verified manually (see the post-deploy checklist) because they need real credentials.
