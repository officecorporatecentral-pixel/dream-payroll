# Dream Payroll

A zero-cost payroll app for one company. The admin UI, the payroll API, and the payslip pipeline run on Cloudflare Workers (free plan only). A second Worker renders each PDF with pdf-lib. A Google Apps Script relay stores the file in Drive and sends it with the Gmail advanced service. GitHub Actions (`payslips.yml`) is an optional fallback, not the default.

Statutory rates in the seed data are placeholders (PF 12% / 12% on min(Basic, 15000), ESIC 0.75% / 3.25% when full-month gross is under 21000, professional tax off). A chartered accountant still has to confirm them.

## Architecture

```
Browser  →  Worker (dream-payroll) + D1
                 │  Generate payslips / Send by email
                 │  one slip per SELF service-binding call, about 22 in flight
                 │  cron every minute resumes anything stuck
                 ▼
            Worker (dream-payroll-pdf)   pdf-lib, one slip
                 │
                 ▼
            Apps Script relay  →  Drive folder per month
                                 → Gmail.Users.Messages.send (MailApp is a fallback)
```

The payroll math lives in `engine/` and is shared by the Worker and the test suite. The UI Worker does not import pdf-lib. Each payroll request computes at most 20 employees so it can stay inside the Workers Free CPU budget. Each PDF invocation renders one slip.

Queues and Workflows are on the free plan, and neither is used. Queues allow 10,000 operations a day, and a message typically costs three (write, read, delete), so a 500-person generate plus email is already about 3,000 operations before retries. Workflows allow 3,000 steps a day, and the same month is about 1,000 steps before a second run or a retry. The next pump is a service binding named `SELF` that points at `dream-payroll` itself. A `fetch` of this Worker's own `workers.dev` URL is blocked as a same-worker subrequest, so that call was dying after one slip and only the cron moved the job. Each slip is still its own invocation (10 ms CPU, wait on the relay does not count). A D1 counter (`pipeline_slots`) keeps about 22 relay calls in flight. The cron, once a minute, refills every free slot when no slip has finished for 15 seconds. A failed chain is logged as `payslip chain failed` and counted on `pipeline_slots.chain_failures`.

## What you deploy

| Piece | Path |
|---|---|
| UI Worker bundle | `worker/dist/worker.js` |
| PDF Worker bundle | `worker/dist/pdf-worker.js` |
| Wrangler config | `worker/wrangler.toml`, `worker/wrangler.pdf.toml` |
| D1 schema | `worker/schema.sql` |
| Apps Script relay | `relay/Code.gs`, `relay/appsscript.json` |
| Actions workflow (optional fallback) | `.github/workflows/payslips.yml` |

`compatibility_date` is **`2024-12-01`**. There are **no compatibility flags**.

Worker name: `dream-payroll`. Intended URL: `https://dream-payroll.rdk-payroll.workers.dev`.

### D1 binding

| Binding | Database name | database_id |
|---|---|---|
| `DB` | `dream-payroll` | `6b050ce5-56d4-4eb4-8de7-c60d74ffc001` |

Apply the schema once (statements are idempotent):

```bash
npx wrangler d1 execute dream-payroll --remote --file=worker/schema.sql --config worker/wrangler.toml
```

If you upload the scripts through the Cloudflare API instead of Wrangler, create these on the account. Nothing here is a paid add-on.

| What | API object | Value |
|---|---|---|
| PDF script | Worker script | name `dream-payroll-pdf`, module from `worker/dist/pdf-worker.js`, `compatibility_date` `2024-12-01` |
| Service binding on `dream-payroll` | `services` binding | name `PDF_RENDERER`, service `dream-payroll-pdf` |
| Service binding on `dream-payroll` | `services` binding | name `SELF`, service `dream-payroll` (this script; required for the pump chain) |
| Cron on `dream-payroll` | trigger | `* * * * *` |
| D1 binding | `d1_databases` | name `DB`, database `dream-payroll` (`6b050ce5-56d4-4eb4-8de7-c60d74ffc001`) |

A multipart script upload that sets `keep_bindings` to `["secret_text"]` keeps the secrets and drops every other binding unless you send them again in `metadata.bindings`. Include all three:

```json
{"type":"service","name":"SELF","service":"dream-payroll"}
{"type":"service","name":"PDF_RENDERER","service":"dream-payroll-pdf"}
{"type":"d1","name":"DB","id":"6b050ce5-56d4-4eb4-8de7-c60d74ffc001"}
```

Do not point the chain at `https://dream-payroll.rdk-payroll.workers.dev`. That URL is fine for the browser. It is not a subrequest target.

Do not create a Queue or a Workflow. The bundles do not embed bindings.

An existing database grows these on the next payslip request (`ensurePipelineSchema`). New databases get them from `schema.sql`.

| Change | Statement |
|---|---|
| `jobs.worker_origin` | `ALTER TABLE jobs ADD COLUMN worker_origin TEXT NOT NULL DEFAULT ''` |
| `job_items.deferred_until` | `ALTER TABLE job_items ADD COLUMN deferred_until TEXT NOT NULL DEFAULT ''` |
| in-flight cap | `CREATE TABLE pipeline_slots (id INTEGER PRIMARY KEY CHECK (id = 1), inflight INTEGER NOT NULL DEFAULT 0, chain_failures INTEGER NOT NULL DEFAULT 0)` and one row `(1, 0, 0)` |
| chain counter on an existing slots row | `ALTER TABLE pipeline_slots ADD COLUMN chain_failures INTEGER NOT NULL DEFAULT 0` |
| status index | `DROP INDEX IF EXISTS idx_job_items_job` (it added a write on every insert and status change) |
| daily send counter | `CREATE TABLE email_daily (day TEXT PRIMARY KEY, sent INTEGER NOT NULL DEFAULT 0)` |
| setting | `INSERT INTO settings (key, value) VALUES ('EMAIL_DAILY_LIMIT', '500')` |

### Worker secrets

| Secret | Purpose |
|---|---|
| `ADMIN_PASSWORD` | Password for the `admin` user. Checked with PBKDF2-SHA256, 10,000 iterations (WebCrypto). |
| `SESSION_SECRET` | Mixed into the session-token hash. Rotating it signs everyone out. |
| `GH_TOKEN` | Only for the GitHub Actions fallback. Fine-grained: Actions read/write on this repo is enough. The two admin buttons do not use it. |
| `RELAY_URL` | Apps Script web app `/exec` URL. |
| `RELAY_SECRET` | Same value as the relay's Script Property `RELAY_SECRET`. |
| `TEST_EMAIL` | Inbox that receives every message while email mode is `test`. Defaults to `office.corporatecentral@gmail.com` if unset. |

Optional secret `GH_REF` (default `main`) is the branch GitHub Actions dispatches.

Nothing in this repo is a live password, token, or folder id.

## Relay

1. Create an Apps Script project owned by the consumer Gmail account that should send the mail.
2. Paste `relay/Code.gs` and `relay/appsscript.json`. Copy `relay/Config.example.gs` to `relay/Config.gs` (that file is gitignored) if you cannot set Script Properties from clasp.
3. Set `RELAY_SECRET` and `ROOT_FOLDER_ID`, either as Script Properties or in `RELAY_CONFIG`. Optional `ALLOWED_RECIPIENTS` is a comma-separated list; when it is set, mail to any other address is rejected.
4. Run `authorizeRelay` once from the editor and accept the consent screen. After this version (it adds `gmail.send` and the Gmail advanced service), run `authorizeRelay` **again** and accept the new screen. That is a one-time re-authorization. The function does not call `Gmail.Users.getProfile`, so it does not ask for `gmail.readonly`.
5. Deploy a new web app version: execute as **me**, access **anyone**.
6. Put the `/exec` URL in `RELAY_URL` and the same secret in `RELAY_SECRET`.

`doPost` checks the secret in constant time. Actions:

- `ping` — returns `MailApp.getRemainingDailyQuota()`.
- `ensureFolder` — `{ folderPath }` finds or creates the month folder under the root and returns its id. Generate calls this once. Folder create takes a short script lock so two callers cannot make a second folder with the same name.
- `upload` — batch of `{ name, folderId or folderPath, base64 }`. A `folderId` is used as-is. A path is resolved under the same lock. If a file with that name already exists in the folder, the existing file id is returned.
- `sendFromDrive` — `{ to, subject, html, driveFileId, filename }`. The default mailer reads the PDF from Drive and sends it with `Gmail.Users.Messages.send` (a MIME message, base64url, no padding). That counts against the account's Gmail sending limit, about **500 a day** on consumer Gmail, not the MailApp quota of about 100. A quota or rate error comes back `deferred: true`. `ALLOWED_RECIPIENTS` still rejects anyone else and does not send.
- `email` — the old MailApp path, still used by the GitHub Actions fallback. Set script property `RELAY_MAILER` to `mailapp` (or `RELAY_CONFIG.RELAY_MAILER`) and `sendFromDrive` uses MailApp too.

The Worker stores `EMAIL_DAILY_LIMIT` in D1 (default 500). When that counter is full, or the relay returns a quota error, the item is `email_deferred` with `deferred_until` at the next UTC midnight. The one-minute cron moves those rows back to `pending` and continues. The attempt cap is not burned for a quota deferral. A hard failure still stops after 3 attempts.

## Run a month

1. Sign in as `admin`.
2. Company, masters, pay heads, and the STD structure are seeded. Add employees, import a CSV, or use **Add synthetic** (`scripts/synthetic.js` does the same through the API).
3. Payroll → pick the month (it stays put when you leave the screen) → **Generate**. The page calls compute in batches of 20. The toast gross is the sum of the lines, including miscellaneous earnings.
4. Edit payable days, hold, and miscellaneous items. **Save & recalculate**. Payable days of 0 zeros earnings, fixed items, statutory amounts, and miscellaneous items, so a leftover recovery cannot create a negative net.
5. **Finalize** (two confirmations). The grid still shows CTC and status.
6. **Generate payslips**. The Worker renders one PDF at a time in `dream-payroll-pdf`, uploads it through the relay, and keeps going by fetching itself. The page polls every 2 seconds: uploaded X of N, failed, and a **Retry failed** button. When the run is finished the page says **All N payslips generated**. Slips that already have a Drive file are skipped.
7. **Send by email** stays disabled until that confirmation. It queues one message per employee who has not already been sent this run. Test mode still replaces every recipient with `TEST_EMAIL`, and the lifetime `TEST_EMAIL_CAP` (default 100) is counted in D1. Production still requires the phrase `ENABLE PRODUCTION EMAIL` on the Email screen. A second click does not send a second copy.
8. **GitHub Actions fallback** is the old path (shards, `payslips.yml`). It is not used by the two buttons. Its progress page still has per-employee status, logs, and a CSV export.

Email mode stays **test** until an admin switches it to production and types `ENABLE PRODUCTION EMAIL`. Switching back requires `DISABLE PRODUCTION EMAIL`.

## Recovery

Items are unique on `(run_id, employee_id, kind)`.

| Status | What a retry does |
|---|---|
| `pending`, `failed`, `pdf_done` without a Drive id | Render and upload again. Upload is idempotent by file name. |
| `uploaded`, `email_deferred`, or any row that already has a Drive file id | Send the email only. The PDF is not uploaded again. |
| `emailed` | Left alone. A new finalization (the month was reopened and finalized again) clears that item so the slip can be reissued. |

A second Drive-only job does not queue slips that already have a Drive file. If nothing is left to do, the Worker does not dispatch Actions and says so. A shard that is given no rows exits successfully.

**Retry** on the progress page rotates the job token and dispatches the workflow again. If `GH_TOKEN` is missing, the API returns the runner token once so you can run a shard yourself:

```bash
WORKER_URL=https://dream-payroll.rdk-payroll.workers.dev \
JOB_ID=JOB-... JOB_TOKEN=... SHARD=0 SHARDS=4 \
node scripts/shard.js
```

The shard masks `JOB_TOKEN`, `RELAY_URL`, and `RELAY_SECRET` with `::add-mask::` when it runs in GitHub Actions. The relay secret is not a dispatch input; the runner reads it from the job API, and only while that job is still running.

The job token lives for 30 minutes and is cleared when the last shard finishes the work. A value copied from the Actions run page cannot fetch the relay secret after that, or after the token expires. Retry issues a new token and resets items that have failed. A shard stops when a page of work all fails again, and a failed item is not offered again after 3 attempts. A test-mode send that fails outright returns its reserved slot to `TEST_EMAIL_CAP`, the same as a deferred send.

An already-created D1 database grows `jobs.token_expires_at` and `jobs.finished_at` on the next job request. New databases get those columns from `schema.sql`.

Reopen (type `REOPEN`) unlocks a finalized month and keeps payable days, hold, and miscellaneous items. **Generate / regenerate** on a draft resets payable days and hold and keeps miscellaneous items. List gross and detail gross are both `SUM(run_lines.gross)`, so they cannot drift apart.

## Payroll rules

Ported as pure functions in `engine/` (structure split, proration, miscellaneous items, validation).

- CTC includes employer PF and ESIC. Benefits (C-series, not the statutory employer heads) come out of CTC first. Earnings are solved in dependency order, then employer cost is iterated until it settles.
- PF is a ceiling: employee and employer 12% of min(earned Basic, 15000). The ceiling itself is not prorated.
- ESIC is a gate on **full-month** gross. At or above 21000 there is no ESIC, even for one day worked. Below the gate, 0.75% / 3.25% of earned gross.
- Professional tax is off.
- Miscellaneous earnings increase gross and are **not** fed back into PF or ESIC. A miscellaneous deduction that drives net negative blocks finalize.
- Someone who joins after the month ends is left out of the run. If they are forced through the calculator, payable days and every amount are 0.
- Exited statuses (Resigned, Terminated, Retired, Absconding, Deceased) are left out.
- Slips say `November 2026`, not an ISO date. Net pay is in figures and in words. The ESIC IP line is always printed, blank when the employee has none. C-series heads are never on the slip.
- Inactive masters are not offered on a new employee. An existing record still shows the old value as “(no longer in the list)”.
- Rounding can leave gross plus employer cost up to 2 rupees away from the input CTC. The original engine warns only when the gap is greater than 2, and this app keeps that. CTC 25000 with PF and no ESIC computes to 24999. CTC 22000 with PF and ESIC (the synthetic DRM-010 case) computes to 21998.

`npm test` runs the golden cases (the 50-employee full-month table and the worked scenarios) plus a regression test for each defect called out above.

## Local development

```bash
npm install
npm test
npm run build
# worker/.dev.vars holds local secrets (gitignored)
npx wrangler d1 execute dream-payroll --local --file=worker/schema.sql --config worker/wrangler.toml --persist-to .wrangler/state
npx wrangler dev --config worker/wrangler.toml --port 8787 --persist-to .wrangler/state
RELAY_SECRET=test-relay-secret PORT=8799 node scripts/mock-relay.js
node scripts/e2e.js
```

`scripts/e2e.js` talks only to wrangler and the mock relay. It does not call Google and it does not send mail. Numbers from the last run are in `TESTING.md`.

## Free-tier limits

| Limit | Budget | How this stays inside it |
|---|---|---|
| Workers Free CPU | 10 ms per invocation | Payroll is chunked (20 employees). One slip per PDF invocation. Login is the heavy UI request (PBKDF2, 10,000 iterations). |
| Workers requests | 100,000 / day | One request per slip, plus the cron (1,440/day). Subrequests (the relay fetch, the service binding) are not extra requests. 50 subrequests per invocation; a pump uses a handful. |
| Workers duration | not billed on Free | Waiting on Drive or Gmail is not CPU. |
| Queues Free | 10,000 operations / day | Not used. See Architecture. |
| Workflows Free | 3,000 steps / day, still 10 ms CPU per step | Not used. See Architecture. |
| Cron | counts as a request | `* * * * *` on `dream-payroll` only. |
| D1 Free | 5 million reads / day, 100,000 writes / day, reset 00:00 UTC (05:30 IST) | Login and the schema check do not write when nothing changed. An idle cron minute writes 0 rows. A write-limit error is shown as “Free database daily write limit reached; resets 05:30 IST” and the job stays resumable. |
| GitHub Actions | 2,000 minutes / month on a public repo | Optional fallback only. |
| Gmail send | about 500 recipients / day on consumer Gmail | `sendFromDrive` via the advanced service. `EMAIL_DAILY_LIMIT` defaults to 500. Quota leftovers are `email_deferred` until the next UTC day. |
| MailApp | about 100 recipients / day | Used only when `RELAY_MAILER` is `mailapp`, and by the Actions fallback `email` action. |
| Test emails | `TEST_EMAIL_CAP` default 100, lifetime, counted in D1 | Test mode overrides every recipient. A hard failure returns the reserved slot. Hitting the cap marks the item failed and does not retry it forever. |
| Drive | consumer storage quota | PDFs live in the owner's Drive, not in D1. |

## Assumptions

- One company, one admin user (`admin`). There is no separate HR login.
- Employee ids are `DRM-001` and go up. The counter never goes down.
- Financial year starts in April. YTD sums finalized months in this database only.
- The on-screen slip is HTML. The PDF is the same figures in an A4 layout (Helvetica, “Rs” because the built-in font has no rupee sign).
- Company logo upload is not stored (no R2). Company name, address, and codes are text.
- Bank, PF ECR, and ESIC files are not generated. A draft month says why those downloads are absent.
- The GitHub fallback's `workflow_dispatch` only works after `.github/workflows/payslips.yml` is on the default branch (`main`, or `GH_REF`). The two buttons do not need it.
- Node wall time for `renderPayslipPdf` on the November sample slip (about 2.8 KB) is the stand-in for Workers CPU, not an isolate trace. The first call in a process, which also warms Helvetica, took 30 ms. The next 40 calls were min 1.5 ms, median 2.0 ms, mean 2.7 ms, p95 6.7 ms, max 7.5 ms. Warm calls fit in 10 ms. The cold call does not, so a brand-new PDF isolate can fail its first slip; the item is retried (3 attempts) and later calls on that isolate stay under the cap. That is why each invocation renders one slip, on the PDF Worker, with the font touched once per isolate.
