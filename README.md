# Hour Bill

**Time tracking and invoicing, together.**

A public invoice-management web app. Anyone can create an account; each account's business data is private.
Create invoices, track payments, export professional PDFs, email them to clients, and keep working
when the network drops — every change is saved on the device first and synced to Appwrite when a
connection is available.

The app is a **static site**. There is no Node server: the browser reads and writes IndexedDB and
talks to Appwrite directly. It is built for GitHub Pages and can be served from any static host.

Built with Next.js 15 (App Router, static export), TypeScript, Tailwind CSS, shadcn/Radix primitives,
React Hook Form + Zod, IndexedDB (`idb`), `pdf-lib`, Appwrite (Auth, TablesDB, Storage, Functions) and
Resend.

**Live:** <https://sahedalomsumit.github.io/hourbill/>

---

## Contents

1. [What it does](#what-it-does)
2. [Architecture](#architecture)
3. [Quick start](#quick-start)
4. [Appwrite setup](#appwrite-setup)
5. [Environment variables](#environment-variables)
6. [Owner account](#owner-account)
7. [Email](#email)
8. [Deployment (GitHub Pages)](#deployment-github-pages)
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
| Invoices | Draft → Sent → Partially paid → Paid, with overdue derived from the due date; line items with per-line VAT, percentage or fixed discounts, five VAT treatments, nine currencies, duplicate, cancel, delete, payment history |
| Clients | Full billing profile, invoice history, lifetime value, outstanding balance, delete with related invoices and payments |
| Payments | Partial and full payments, five methods, automatic balance and status recalculation |
| Reports | Date/client/status/currency filters, invoiced vs collected, revenue by service, payment register, CSV export, print layout |
| PDF | A4 invoices with embedded Montserrat, generated in the browser so it works offline; the same file is uploaded to Appwrite Storage for the record |
| Email | Branded HTML email with the PDF attached, delivery log, Resend webhook for delivery/bounce updates |
| Settings | Profile and business details, logo, numbering, bank details, email templates, appearance, CSV backup, sample data, sync tools |

Issued invoices are never silently rewritten: cancelling stores a cancellation record, and drafts are
excluded from revenue totals until they are issued.

---

## Architecture

```
┌──────────────────────────── browser ─────────────────────────────┐
│  React UI ──► IndexedDB (source of truth) ──► outbox             │
│                    ▲                            │                │
│                    │                            ▼                │
│              pull / merge                 push (Appwrite SDK)    │
│                                                                  │
│  service worker: app shell + route payloads + fonts              │
└────────────────────┼────────────────────────────┼────────────────┘
                     │                            │
              ┌──────▼────────────────────────────▼──────┐
              │  Appwrite: Auth · TablesDB · Storage     │
              └──────▲────────────────────────────▲──────┘
                     │                            │
      Function `resend-webhook`            Function `send-invoice`
      (Svix-verified delivery events)      (Resend, PDF attachment)
```

Static export means the deployment is just files:

* **Every screen is pre-rendered HTML** filled from IndexedDB at runtime, so a page load never shows
  workspace data from the server.
* **Detail pages use query strings** — `/invoice?id=…`, `/invoice/edit?id=…`, `/client?id=…` — because
  a static export cannot pre-render an unknown dynamic segment.
* **IndexedDB is the read/write source.** A durable outbox records each change and is flushed on load,
  1.2 s after a local change, on reconnect and every 60 s while anything is pending.
* **Pulls** do a full table scan on first sync, then request rows changed since a per-table cursor;
  a short overlap protects timestamp boundaries. Rows merge by `version`; overlapping edits are
  recorded as conflicts for you to resolve explicitly (keep mine / take theirs).
* **Appwrite row IDs are the local IDs**, so pushes are idempotent: re-running a failed push updates the
  same row instead of creating a duplicate. The outbox coalesces repeated edits to the same record.

---

## Quick start

```bash
npm ci
cp .env.example .env.local     # fill in the Appwrite values
npm run appwrite:setup         # database, tables, indexes, storage bucket
npm run appwrite:owner -- --email you@example.com --password "at-least-10-chars" --name "Your Name"
npm run appwrite:functions     # deploys the two Appwrite Functions
npm run dev                    # http://localhost:3000
```

To look at the exact production output locally:

```bash
npm run build
npm run preview                # serves out/ on http://127.0.0.1:3000
```

Without Appwrite credentials the app still runs, in **local mode**: data lives in that browser only,
and login, email and cloud storage are disabled. Local mode is for evaluation — it is not a backup.

---

## Appwrite setup

1. **Create a project** at [cloud.appwrite.io](https://cloud.appwrite.io) in the region closest to
   you (this project uses `fra` / Frankfurt, project `6b355056003930eb7a97`).
2. **Create an API key**: Console → *Overview* → *Integrations* → *API keys* → *Create API key* with
   the TablesDB, Storage, Functions and Users scopes. Put the secret in `APPWRITE_API_KEY`
   (`.env.local`). It is used by the setup scripts only and never ships to the browser.
3. **Provision the schema**:

   ```bash
   npm run appwrite:setup
   ```

   Creates the `invoicesmaster` database, eight tables (`profiles`, `user_settings`, `clients`,
   `invoices`, `invoice_items`, `payments`, `email_logs`, `invoice_sequences`), their columns and
   indexes — including a **unique index on `invoice_number`** — and the private `invoice-pdfs` bucket.
   Idempotent: running it again only adds what is missing.
4. **Create an account** from the app's sign-in page (or use the optional bootstrap script below).
5. **Deploy the functions** — see [Email](#email).
6. **Register the web platform**: Console → *Overview* → *Integrations* → *Platforms* → *Add platform*
   → *Web*. One entry per hostname that will use the app. Appwrite rejects browser requests from
   unregistered origins, so add both `localhost` and the production host
   (`sahedalomsumit.github.io`).

> Region note: the endpoint must match the project region, e.g. `https://fra.cloud.appwrite.io/v1`.

---

## Environment variables

The build is static, so everything below is inlined into the browser bundle at build time. Real
secrets live in Appwrite Functions, not in the bundle.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_BASE_PATH` | build | Sub-path the site is served from. `/hourbill` for the GitHub Pages project site, empty at a domain root |
| `NEXT_PUBLIC_APP_URL` | build | Absolute site URL used in links and emails |
| `NEXT_PUBLIC_APPWRITE_ENDPOINT` | build | `https://fra.cloud.appwrite.io/v1` |
| `NEXT_PUBLIC_APPWRITE_PROJECT_ID` | build | Appwrite project ID |
| `NEXT_PUBLIC_APPWRITE_DATABASE_ID` | build | Defaults to `invoicesmaster` (legacy ID kept so existing Appwrite data stays connected) |
| `NEXT_PUBLIC_APPWRITE_BUCKET_ID` | build | Defaults to `invoice-pdfs` |
| `NEXT_PUBLIC_APPWRITE_EMAIL_FUNCTION_ID` | build | Defaults to `send-invoice` |
| `APPWRITE_API_KEY` | **scripts only** | Provisioning and function deployment. Never part of the build |
| `RESEND_API_KEY` | **function secret** | Copied into the `send-invoice` function by `appwrite:functions` |
| `RESEND_FROM_EMAIL` | **function secret** | Verified sender, e.g. `Hour Bill <invoices@your-domain>` |
| `RESEND_WEBHOOK_SECRET` | **function secret** | Enables Svix signature verification on the webhook |

`.env.example` lists all of them. Local runs read `.env.local`; the Pages build receives the public
values from `.github/workflows/deploy.yml`.

---

## Accounts and data privacy

Users can register or sign in from the app's login page. New accounts are provisioned directly by
Appwrite Auth; no server-side API key is exposed to the browser. Appwrite's email/password sign-up
must be enabled for the project, and the production hostname must be registered under Appwrite →
*Platforms* → *Web*.

Run `npm run appwrite:setup` after configuring Appwrite. It grants authenticated users permission to
create rows, while row security and per-row user permissions ensure each account can only read or
modify its own data. Existing projects should rerun setup to apply the public registration policies.
Do not disable row security or grant broad read/update/delete table permissions.

---

## Email

Email is optional: without Resend the app still creates, exports and stores invoices.

1. Verify a sending domain in [Resend](https://resend.com) and create an API key.
2. Put `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in `.env.local`.
3. Deploy the functions:

   ```bash
   npm run appwrite:functions
   ```

   This creates (or updates) both functions, stores the secrets as function variables, uploads the
   code and waits for the build:

   | Function | Trigger | Job |
   | --- | --- | --- |
   | `send-invoice` | signed-in users | sends the email through Resend with the PDF attached, writes `email_logs` |
   | `resend-webhook` | anyone (Svix signature is the auth) | records `email.delivered`, `bounced`, `failed`, … |

4. Point the Resend webhook at
   `https://fra.cloud.appwrite.io/v1/functions/resend-webhook/executions`, subscribe to
   `email.sent`, `email.delivered`, `email.bounced` and `email.failed`, and copy the signing secret
   into `RESEND_WEBHOOK_SECRET` before re-running `npm run appwrite:functions`.

Sending an invoice generates the PDF in the browser, uploads it to the private `invoice-pdfs` bucket,
marks the invoice as sent and writes an email-history entry. A failed upload never blocks a sent email.

### Password reset emails

Appwrite sends recovery emails through the SMTP provider configured in
Messaging → Providers → Email. Resend works: host `smtp.resend.com`, port `465`, user `resend`,
password = your Resend API key. Until then, set passwords from the Appwrite console.

---

## Deployment (GitHub Pages)

Pages is the production host, served from a project sub-path.

1. **Repository settings** → *Pages* → *Source*: **GitHub Actions**.
2. Push to `main`. `.github/workflows/deploy.yml` typechecks, lints, runs the unit tests, builds the
   static export and publishes `out/`.
3. The workflow supplies the public environment values, including
   `NEXT_PUBLIC_BASE_PATH=/hourbill` — the same path as the repository name. If you rename the
   repository (or attach a custom domain), update that value and `NEXT_PUBLIC_APP_URL`.
4. Add the production hostname under Appwrite → *Platforms* → *Web*.

The workflow copies `out/404/index.html` to `out/404.html` (GitHub Pages serves it for unknown paths)
and writes `.nojekyll` so the `_next` directory is published.

### Other static hosts

Any host that serves the contents of `out/` works: Netlify, Cloudflare Pages, S3, Appwrite Sites.
Build with the same public variables and set `NEXT_PUBLIC_BASE_PATH` to the sub-path you serve from
(empty for a domain root).

### Post-deploy checklist

- [ ] The production hostname is registered under Appwrite → *Platforms* → *Web*
- [ ] Create an account and sign in
- [ ] Create a client and an invoice; rows appear in Appwrite → *Databases*
- [ ] Reload in a private window (empty IndexedDB): data is pulled back from Appwrite
- [ ] "Save PDF to cloud" stores an object in the `invoice-pdfs` bucket
- [ ] An invoice detail URL is shareable: `/invoice/?id=…`
- [ ] Email the invoice to yourself (if Resend is configured), then check delivery events

---

## Offline behaviour

* The service worker precaches the app shell, icons and the Montserrat fonts, so PDF generation also
  works offline after the first visit.
* Next.js route payloads (`*.txt`) are cached, so client-side navigation keeps working offline. If a
  payload was never cached, the router falls back to a full page load; the worker redirects those
  payload URLs back to the real route and serves the cached page.
* Creating, editing and deleting work offline; changes queue in the outbox with a visible "N pending"
  indicator.
* Reconnecting flushes the queue. Nothing is lost if the tab is closed first — the outbox lives in
  IndexedDB.
* The worker is registered **in production builds only**, so `next dev` is never served from a stale
  cache.
* Signed-out caches are purged on sign-out so authenticated HTML is never left behind.

---

## Security model

* **No server, no server secrets.** The deployed site is HTML, CSS, JS, fonts and icons. The Appwrite
  API key exists only in the provisioning scripts and in Appwrite Function variables.
* **Appwrite Auth** issues the session in the browser; every row request is made as that user.
* **Per-row permissions.** Every row is created with `read/update/delete("user:<ownerId>")`. Appwrite
  enforces those rules on every request, so another account — even one that exists in the project —
  sees nothing.
* **Creation rights.** Table-level create permission is narrowed to the owner, so a stray account
  cannot insert rows at all.
* **Functions run with their own scoped key**, which is how email logs and webhook updates are
  written; `resend-webhook` authenticates callers with the Svix signature instead of a session.
* **No anonymous data access or public file URLs.** PDFs live in a private bucket with
  per-file permissions.
* **Route protection** happens in the client guard. Pre-rendered HTML contains no workspace data, so a
  direct request to a protected URL yields an empty shell.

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
| `npm run build` | Static export into `out/` |
| `npm run preview` | Serve the built `out/` on port 3000, like Pages |
| `npm run appwrite:setup` | Provision database, tables, indexes and bucket (idempotent) |
| `npm run appwrite:owner -- --email … --password …` | Optional initial account bootstrap |
| `npm run appwrite:functions` | Create/update both Appwrite Functions and store their secrets |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests (money maths, VAT, discounts, numbering, status, reports, PDF) |
| `npm run test:e2e` | Playwright flows against the static build (needs `npx playwright install chromium`) |
| `npm run icons` | Regenerate PWA icons from the logo |

---

## Troubleshooting

**"Appwrite tables are missing. Run `npm run appwrite:setup`."**
The database exists but a table or column is missing. Run the script again; it adds what is absent.

**Login fails with a network/permission error.**
The hostname is not registered in Appwrite → *Platforms* → *Web*, or the endpoint/project ID do not
match the project region.

**The site loads but every asset 404s on Pages.**
`NEXT_PUBLIC_BASE_PATH` does not match the URL prefix (`/hourbill`). Fix it in the workflow and
redeploy.

**A detail page shows "not found" or an empty shell after a refresh on Pages.**
Pages has no server rewrites; detail pages must use the query-string routes (`/invoice/?id=…`,
`/invoice/edit/?id=…`, `/client/?id=…`). Old path-style links (`/invoices/<id>`) are not used.

**"Invoice number … is already used on another device."**
An issued invoice collided with one issued elsewhere while offline. Duplicate the invoice and issue it
with the new number; the original keeps its record.

**"Email is not configured yet" when sending.**
`RESEND_API_KEY` / `RESEND_FROM_EMAIL` were missing when `appwrite:functions` ran. Add them to
`.env.local` and run it again — the values are stored as function variables, not baked into the site.

**Nothing renders from the cache when offline.**
Open the app once while online so the worker can precache the shell, and make sure you are looking at
a production build — the worker is disabled in `next dev`.

**Delivery events never appear in the email log.**
Check the Resend webhook URL (`…/v1/functions/resend-webhook/executions`) and that
`RESEND_WEBHOOK_SECRET` matches the endpoint's signing secret.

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
