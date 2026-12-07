# Local test run

Measured on this VM on 7 Dec 2026. Worker: `wrangler dev` 3.114 (Miniflare, local D1). Relay: `scripts/mock-relay.js` on 127.0.0.1:8799. No call to Google, and no email left the machine. Reproduce with `node scripts/e2e.js` after the steps in the README.

`npm test`: 17 tests, all passing. That includes the 50-employee full-month golden table (in-payroll gross 13,16,328), the worked scenarios, and one regression each for the join-date, zero-days, month-label, list/detail gross, and inactive-master defects.

## Payroll generate and finalize

Wall clock includes the synthetic inserts for that step.

| Month | Employees in the run | Wall clock |
|---|---|---|
| October 2026 | 5 (a June 2027 joiner was excluded) | one compute request, about 30 ms |
| November 2026 | 20 | 62 ms |
| December 2026 | 100 | 238 ms |
| January 2027 | 500 | 976 ms |

January gross was 1,31,54,382. The finalized grid still shows each employee's CTC and status.

## 500 payslips

Four shards at once, test mode, cap raised so the mock could accept every message.

| | |
|---|---|
| Wall clock, render + mock upload + mock email | **3.4 s** |
| Render | 500 slips, 2,557 ms summed across shards, **about 5 ms/slip** (shard averages 4, 5, 6 and 6 ms) |
| Mock upload | 500 files, 2,728 ms summed across shards |
| Mock email | 500 messages, 2,042 ms summed across shards |
| Second pass of the same job | **325 ms**, 0 new uploads |

Shard lines from the first pass:

- Shard 0: 126 slips, render 532 ms, upload 575 ms, email 499 ms
- Shard 1: 124 slips, render 600 ms, upload 687 ms, email 499 ms
- Shard 2: 125 slips, render 694 ms, upload 736 ms, email 540 ms
- Shard 3: 125 slips, render 731 ms, upload 730 ms, email 504 ms

The mock ended at 505 stored files and 5 idempotent hits. The hits are the October slips, which were uploaded once and then seen again by name. The January rerun did not add files. 507 mock "emails" is the October cap test (2), the October resume (3), and January (500).

These upload and email times are against a local stub. Drive and Gmail will be slower. The render cost itself, which is what the Actions runners spend CPU on, is a few seconds for 500 slips, not minutes.

## Other checks in the same run

- Cap 2: 2 emailed, 3 `email_deferred`. After the cap was raised, the same job emailed the other 3 and uploaded 0 again.
- Payable days 0 with a 5,000 bonus and a 500 recovery: gross 0, net 0, no negative-net error.
- After reopen and a recalc, the runs list and the month detail both showed gross 46,946.
- Slip title: `Salary Slip with Year-to-Date — October 2026`.
- Search `DRM-001` returned that one employee.
- Signed-in UI checked in headless Chrome: employee list, finalized January grid (CTC and status visible), nav wraps at 375 px and the page width stays 375 px (the grid scrolls sideways).

Login on this VM was about 9–20 ms of wall clock. That request does the PBKDF2 work, so it is the one most likely to press the Workers Free CPU limit in production.
