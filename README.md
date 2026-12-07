# Dream Payroll

A zero-cost payroll app for one company. The admin UI and the payroll API run on a Cloudflare Worker with D1. Payslip PDFs are rendered in GitHub Actions (pdf-lib, no Chromium) and a Google Apps Script relay stores them in Drive and sends the mail.

Statutory rates in the seed data are placeholders (PF 12% / 12% on min(Basic, 15000), ESIC 0.75% / 3.25% when full-month gross is under 21000, professional tax off). A chartered accountant still has to confirm them.

## Architecture

```
Browser  →  Worker (dream-payroll) + D1
                 │  creates a job, one item per employee
                 ▼
            GitHub Actions  payslips.yml   (up to 25 shards)
                 │  pdf-lib renders A4 slips
                 │  fetches relay URL + secret from the job API
                 ▼
            Apps Script relay  →  Drive folder per month, MailApp
                 │
                 └─ reports status back to the Worker
```

The payroll math lives in `engine/` and is shared by the Worker and the test suite. The Worker never builds a PDF. Each request computes at most 20 employees so it can stay inside the Workers Free CPU budget.

## What you deploy

| Piece | Path |
|---|---|
| Worker bundle (upload this one file) | `worker/dist/worker.js` |
| Wrangler config | `worker/wrangler.toml` |
| D1 schema | `worker/schema.sql` |
| Apps Script relay | `relay/Code.gs`, `relay/appsscript.json` |
| Actions workflow | `.github/workflows/payslips.yml` (must be on `main` before dispatch works) |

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

If you upload the script through the Cloudflare API instead of Wrangler, attach the D1 binding `DB` to that database yourself. The bundle does not embed the binding.

### Worker secrets

| Secret | Purpose |
|---|---|
| `ADMIN_PASSWORD` | Password for the `admin` user. Checked with PBKDF2-SHA256, 10,000 iterations (WebCrypto). |
| `SESSION_SECRET` | Mixed into the session-token hash. Rotating it signs everyone out. |
| `GH_TOKEN` | GitHub token that can dispatch `payslips.yml` on `officecorporatecentral-pixel/dream-payroll`. Fine-grained: Actions read/write on this repo is enough. |
| `RELAY_URL` | Apps Script web app `/exec` URL. |
| `RELAY_SECRET` | Same value as the relay's Script Property `RELAY_SECRET`. |
| `TEST_EMAIL` | Inbox that receives every message while email mode is `test`. Defaults to `office.corporatecentral@gmail.com` if unset. |

Optional secret `GH_REF` (default `main`) is the branch GitHub Actions dispatches.

Nothing in this repo is a live password, token, or folder id.

## Relay

1. Create an Apps Script project owned by the consumer Gmail account that should send the mail.
2. Paste `relay/Code.gs` and `relay/appsscript.json`. Copy `relay/Config.example.gs` to `relay/Config.gs` (that file is gitignored) if you cannot set Script Properties from clasp.
3. Set `RELAY_SECRET` and `ROOT_FOLDER_ID`, either as Script Properties or in `RELAY_CONFIG`. Optional `ALLOWED_RECIPIENTS` is a comma-separated list; when it is set, mail to any other address is rejected.
4. Run `authorizeRelay` once from the editor and accept the Drive and Mail consent screen.
5. Deploy as a web app: execute as **me**, access **anyone**.
6. Put the `/exec` URL in `RELAY_URL` and the same secret in `RELAY_SECRET`.

`doPost` checks the secret in constant time. Actions:

- `ping` — returns `MailApp.getRemainingDailyQuota()`.
- `ensureFolder` — `{ folderPath }` finds or creates the month folder under the root and returns its id. The Worker calls this once before it dispatches a job. Folder create takes a short script lock so parallel shards cannot make a second folder with the same name.
- `upload` — batch of `{ name, folderId or folderPath, base64 }`. A `folderId` is used as-is. A path is resolved under the same lock. If a file with that name already exists in the folder, the existing file id is returned.
- `email` — batch via `MailApp`. When the daily quota is 0, remaining items come back `deferred`.

A consumer Gmail account can send on the order of **100 recipients a day**. The runner stops when the quota is exhausted and marks the rest `email_deferred`. Run **Retry** the next day and it continues from Drive file ids already stored; it does not upload or email those slips again. Production volume of 500 emails a day needs Google Workspace or Gmail API OAuth. This relay cannot do that on a free Gmail account.

## Run a month

1. Sign in as `admin`.
2. Company, masters, pay heads, and the STD structure are seeded. Add employees, import a CSV, or use **Add synthetic** (`scripts/synthetic.js` does the same through the API).
3. Payroll → pick the month (it stays put when you leave the screen) → **Generate**. The page calls compute in batches of 20. The toast gross is the sum of the lines, including miscellaneous earnings.
4. Edit payable days, hold, and miscellaneous items. **Save & recalculate**. Payable days of 0 zeros earnings, fixed items, statutory amounts, and miscellaneous items, so a leftover recovery cannot create a negative net.
5. **Finalize** (two confirmations). The grid still shows CTC and status.
6. **Generate & email slips**. Choose send-email, an optional limit, and 1–25 shards. In test mode every recipient is replaced with `TEST_EMAIL`, and a D1 counter enforces `TEST_EMAIL_CAP` (default 100, lifetime).
7. Open the progress page for live counts, per-employee status, logs, and a CSV export.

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
| Workers Free CPU | 10 ms per request | Payroll is chunked (20 employees). Lists are paginated. No PDF work in the Worker. Login is the heavy request (PBKDF2, 10,000 iterations). |
| Workers requests | 100,000 / day | Slip rendering runs on GitHub Actions, not in the Worker. |
| D1 Free | 5 million reads / day, 100,000 writes / day, 500 MB | Batched statements. One line plus its register rows per employee. |
| GitHub Actions | 2,000 minutes / month on a public repo | pdf-lib, no browser. Matrix of up to 25 shards. Upload batches of about 40 files stay under the Apps Script 6-minute cap. |
| Apps Script mail | about 100 recipients / day on consumer Gmail | Cap is checked, leftovers are `email_deferred`, retry resumes. |
| Drive | consumer storage quota | PDFs live in the owner's Drive, not in D1. |

## Assumptions

- One company, one admin user (`admin`). There is no separate HR login.
- Employee ids are `DRM-001` and go up. The counter never goes down.
- Financial year starts in April. YTD sums finalized months in this database only.
- The on-screen slip is HTML. The PDF is the same figures in an A4 layout (Helvetica, “Rs” because the built-in font has no rupee sign).
- Company logo upload is not stored (no R2). Company name, address, and codes are text.
- Bank, PF ECR, and ESIC files are not generated. A draft month says why those downloads are absent.
- `workflow_dispatch` only works after `.github/workflows/payslips.yml` is on the default branch (`main`, or `GH_REF`).
