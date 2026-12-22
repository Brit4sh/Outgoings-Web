# Outgoings Web — Test Report

Date: 2026-12-22
Environment: Windows, Node v24.14.1, Chromium (OpenCode browser; `prefers-color-scheme: dark` active, viewport 912×626), app served from `http://127.0.0.1:8765` for real form submission/download/upload tests. Browser "today" was 2026-12-22.

> **Post-fix update:** D-01, D-02, D-03, D-04, D-05 and D-06 have been fixed. Re-run after fixes: `node --test tests/*.test.js` → **105/105 pass**; `node tests/check-lines.js` → exit 0; targeted browser re-checks for duplicate-ID renumbering + single-record delete, negative-price rejection, malformed stored JSON reset + error toast, negative settings clamping, settings storage-failure recovery and the 44px title link all pass.

## 1. Summary

| Suite | Checks | Passed | Failed | Notes |
|---|---:|---:|---:|---|
| Node unit/integration (`node --test tests/*.test.js`) | 103 | 101 | 2 | 47 existing + 56 new tests |
| Browser E2E on local HTTP | 121 | 110 | 11 | Real clicks, typing, uploads, downloads, reloads, error injection |
| Browser E2E in `oc-preview` frame | 32 | 22 | 0 app failures | 10 add-form checks blocked by the frame's missing `allow-forms`; re-run on HTTP passed |
| **Total executed** | **256** | **233** | **13 app failures** | 10 environment-blocked checks excluded from app failures |

Line-limit guard: `node tests/check-lines.js` exits **0** (five longest: `tests/calc.extra.test.js` 135, `tests/calc.test.js` 125, `tests/storage.extra.test.js` 122, `tests/model.extra.test.js` 119, `tests/prefs.extra.test.js` 114).

The 13 failing checks map to **6 distinct defects/gaps** (§2). All other tested behaviour matched `PLAN.md` / `SPEC.md`.

Tooling note: `node --test tests/` fails on Node v24.14.1 with `Cannot find module '...\tests'`; `node --test` and `node --test tests/*.test.js` work and were used.

## 2. Defects found

### D-01 (High) Import accepts duplicate positive IDs; deleting one record deletes all records sharing that ID

Failing checks (4):
- Node `backup.extra.test.js` → `imported ids must be unique`
- Browser → `import: duplicate positive ids are rejected or renumbered`
- Browser → `import: deleting one duplicate-id record leaves the other record intact`
- Browser → `import: duplicate-id cards should resolve to distinct edit screens`

Repro:
1. Import `tests/fixtures/duplicate-ids.json` (two records, both `id: 1`).
2. Result: toast "Backup imported successfully"; store contains both records with `id: 1`; both cards link to `#/edit/1` and open "First".
3. Open the first card, tap Delete and confirm.
4. Result: toast "Debit removed" and the store becomes `[]` — both records are deleted.

Expected: imported IDs are unique (reject duplicates or assign new IDs to duplicates). Actual: duplicates preserved, so edit links collide and `Storage.remove(id)` deletes every matching row (`js/storage.js:71-77`). Root cause: `parseImport` preserves any positive integer `id` without a uniqueness check (`js/backup.js:58-60`).

### D-02 (Medium-High) Import accepts negative `price`, corrupting calculations and the chart

Failing checks (3):
- Node `backup.extra.test.js` → `negative price is rejected as invalid data`
- Browser → `import: negative price is rejected`
- Browser → `import: negative-price record cannot corrupt Results totals`

Repro:
1. Import `tests/fixtures/negative-price.json` (`price: -100`).
2. Result: success toast; list card shows `£-100.00`; stored `price` is `-100`.
3. With income `£1000`, pay date 25, Results shows Left Over `£440.00`, Budget `£660.00`, Debits `£-100.00`, centre `Due by 25 Dec` / `£-100.00`; only Left Over and Budget are drawn.

Expected: reject the file (data model in `PLAN.md` §2 requires `price` to be a number ≥ 0). Actual: `parseImport` only checks `typeof price === "number" && Number.isFinite(price)` (`js/backup.js:50-52`), and `Calc.compute` adds the negative price into `upcoming`, inflating remaining/budget. Note: `PLAN.md` task 16 says "`price` must be a finite number", which is looser than the §2 data model; clarify the plan and enforce `price >= 0`.

### D-03 (Low-Medium, corrupt-storage robustness) Structurally malformed stored debit arrays crash the list view

Failing checks (3):
- Browser → `storage: structurally invalid [null] debit array does not crash the app`
- Browser → `storage: structurally invalid [{}] debit array does not crash the app`
- Browser → `storage: structurally invalid [1] debit array does not crash the app`

Repro: set `localStorage["outgoings.debits.v1"]` to `[null]`, `[{}]` or `[1]` and reload. The list renders blank and logs `TypeError: Cannot read properties of null (reading 'dueOn')` or `... undefined (reading 'slice')` at `js/view-list.js:21-22`. Valid JSON non-array values and invalid JSON (`{bad`) do correctly fall back to the seed. Expected: validate/ignore malformed items (or fall back to seed). Root cause: `Storage.read` returns any parsed array as-is (`js/storage.js:31-37`) and `view-list.js` assumes every entry is a complete record. Normal UI/import flows only write valid records, so impact is limited to corrupted/tampered storage.

### D-04 (Low-Medium) Settings accepts and saves negative money values despite `min="0"`

Failing check (1):
- Browser → `VALIDATION GAP: negative money input is accepted and saved despite min=0`

Repro: Settings → First income → type `-5` and trigger change (blur/Enter). Result: stored `income1` becomes `-5` even though the input has `min="0"`. Same handler/code path applies to First income, Second income, Other income and Fixed budget. Expected per D5: invalid values are treated as `0`/rejected. Root cause: change handlers save `Prefs.num(input.value)` without clamping (`js/view-settings.js:51-56`), and `Prefs.num` accepts any finite number (`js/prefs.js:18-25`).

### D-05 (Low, failure-path robustness) Settings save throws uncaught error when `localStorage.setItem` fails

Failing check (1):
- Browser → `errors: settings save with failing localStorage does not crash and recovers UI`

Repro: make `Storage.prototype.setItem` throw `QuotaExceededError`, then change First income to `500`. Result: uncaught `QuotaExceededError` from the change handler; no toast or error feedback; input shows `500` while stored `income1` remains `0`. Add/update/delete/import already catch storage failures and show their error toasts. Expected: catch the failure, report it and keep UI and storage consistent. Root cause: `Prefs.save` calls `backend.setItem` unguarded (`js/prefs.js:70-73`) and `view-settings.js` has no try/catch.

**Fixed:** `js/view-settings.js` now wraps every save in a `commit(patch, revert)` helper that catches storage errors, toasts `Settings failed to save` and restores the last persisted value for money inputs, toggles, enable states and pay date. Browser re-check with failing `localStorage` confirms no uncaught errors, toasts shown, values restored and normal saves still work.

### D-06 (Low, accessibility polish) Header title link is below the 44px minimum touch target

Failing check (1):
- Browser → `responsive: visible buttons, nav links, form fields and toggle labels meet 44px touch target`

Repro: at 360×640, measure the header `Outgoings` link: height ≈ 28.8px (width ≈ 106px). All other visible controls meet 44px (nav links/buttons 44px, inputs 44px, toggle labels 44px, FAB 56px). Expected: PLAN §19 minimum 44px touch targets. Root cause: `.app-title a` in `css/base.css:43-44` is inline text without `min-height`/padding.

## 3. What passed

### Automated Node tests (105 tests: all pass after fixes; pre-fix run: 103 tests, 2 pass failures)

New test files added (all ≤150 lines): `tests/date.extra.test.js`, `tests/model.extra.test.js`, `tests/storage.extra.test.js`, `tests/prefs.extra.test.js`, `tests/calc.extra.test.js`, `tests/chart.extra.test.js`, `tests/backup.extra.test.js`.
New fixtures added: `tests/fixtures/{valid-backup,normalizing-backup,empty-backup,duplicate-ids,negative-price,xss-backup,invalid-second,invalid-date,invalid-json,wrong-shape,invalid-item,empty-file}.json`.

Test names by file (`✖` = failing):
- `backup.test.js` (7 pass): exportJSON rebuilds keys in order and drops extras; parseImport rejects invalid files; parseImport accepts empty array and fills optional defaults; parseImport normalises frequencyMonths and amountLeft; parseImport preserves ids and assigns missing ones after the max; export and import round trip; applyImport only replaces data when parsing succeeds.
- `backup.extra.test.js` (7 pass, 2 fail): exportJSON keeps values, types and pretty formatting; parseImport rejects non-null non-object and non-array files; parseImport rejects invalid items and fields; parseImport validates dueOn as a real ISO date; parseImport normalises frequencyMonths, amountLeft and optional strings; parseImport assigns ids after the max for invalid or missing ids; applyImport skips replaceAll when any item is invalid; **✖ imported ids must be unique**; **✖ negative price is rejected as invalid data**.
- `calc.test.js` (7 pass): upcoming sums debits due on or before next payday; income includes other income and optional second income; payday window boundaries; past monthly debits advance by their frequency; no debits leaves upcoming at 0; missing prefs keys fall back to defaults; budget and leftOver in guided and fixed modes.
- `calc.extra.test.js` (6 pass): leap-year and month-end payday boundaries; yearly and monthly due dates advance before comparison; income strings and optional second income parse numerically; empty or missing inputs produce safe defaults; fractional guided budget and fixed budget with negative remaining; zero-price and zero-remaining debits are tolerated.
- `chart.test.js` (6 pass): money formatters; model slices order, labels, colours and centre; segments cover positive slices contiguously; segments skip zero and negative values; all non-positive gives empty model and no segments; svg marks negative legend values and draws centre and legend.
- `chart.extra.test.js` (7 pass): money formatters handle zero, negatives and grouping; model flags negative and zero slices and formats centre plainly; model tolerates missing result fields; segments handle single, equal and fractional slices; svg draws one segment per positive slice and skips negatives; empty svg shows placeholder ring and all three legend rows; svg escapes dynamic text and attributes.
- `date.test.js` (6 pass): ordinal; toISO / fromISO round trip and todayISO; addMonths clamps the day; nextDue steps forward by frequency; nextPayday clamps and rolls over; formatShort.
- `date.extra.test.js` (7 pass): toISO pads parts and fromISO returns local midnight; addMonths handles rollover, clamping and zero/negative steps; nextDue advances until the date is on or after today; nextDue treats non-integer or sub-one frequencies as monthly; nextPayday clamps short months, leap years and year end; ordinal handles larger numbers and the teens; formatShort formats every month with no zero padding.
- `model.test.js` (8 pass): validate errors have exact fields and messages; errors are ordered payee, price, frequency; blank frequency and date pass with defaults; valid full form yields typed, trimmed record; minimal form fills defaults; amountLeft normalises non-positive and invalid values; sort uses next due date then id and does not mutate; nextId and FIELDS.
- `model.extra.test.js` (8 pass): price validation boundaries; frequency blank is monthly, invalid values report the exact error; text fields are trimmed, unicode and inner whitespace preserved; amountLeft keeps only finite positive values; missing input and error ordering; successful record has FIELDS keys in export order; sort orders by next due date then id and leaves input intact; nextId ignores non-positive and non-integer ids.
- `prefs.test.js` (7 pass): defaults match on an empty backend; num parses numbers and trimmed strings; save coerces numerics and drops unknown keys; save ignores invalid payDate and round-trips welcomeSeen; save coerces booleans; corrupt stored JSON yields defaults; filterPayDate.
- `prefs.extra.test.js` (11 pass): num parses finite numbers and rejects everything else; filterPayDate accepts 1-31 without leading zeros; save merges partial patches across all keys; invalid numeric strings are stored as zero; payDate only accepts integers from 1 to 31; welcomeSeen and booleans coerce to booleans; corrupt or non-object stored JSON falls back to defaults; partial stored object merges defaults and ignores unknown keys; stored payDate string or out of range value keeps the default; save tolerates non-object patches; money prefs clamp negative values to zero.
- `storage.test.js` (6 pass): seeds once on first all and does not duplicate; insert assigns next id and returns the stored record; update changes fields, keeps id, and reports misses; remove deletes and reports misses, empty list is not re-seeded; replaceAll uses one setItem call; invalid stored JSON yields the seed.
- `storage.extra.test.js` (10 pass): KEY and seed shape; seed is only written once, not on every read; default todayISO uses Date.todayISO; non-array or invalid stored JSON falls back to the seed; insert uses max id + 1 despite gaps and drops extra keys; update replaces only the target record and keeps its id; remove only deletes the matching record and keeps order; replaceAll with empty list uses one write and is not re-seeded; insert after replaceAll assigns id after imported max; malformed stored arrays fall back to seed and report the error.

### Browser E2E — 121 checks on local HTTP (110 pass, 11 fail)

Passing areas:
- Onboarding: exact 4 slides/copy/emoji/dots/aria-hidden/buttons, Next/GOT IT/Skip paths, nav hidden, welcomeSeen persistence, re-show when false, deep-link redirect, reload redirect, no duplicate seeding.
- List/navigation: sort order, card text/links, FAB, empty state, active nav, unknown/invalid edit route redirects, history back/forward, HTML escaping.
- Add: form structure/defaults, every validation rule and exact message/focus/toast/aria-invalid, blank date/frequency optional defaults, zero price, trimming and numeric types, full valid form, invalid step rejection, Cancel discard, insert-failure false/throw handling.
- Edit/delete: two-decimal prefill, validation, valid update/trim/id/order/toast, Cancel discard, exact dialog copy/labels, Delete/Cancel/Esc, remove/update failure false/throw paths.
- Settings: defaults/attributes, enable rules for Second income/Fixed budget, toggles persist, change-only saving, blank/invalid → 0, pay-date accept/reject for every range including beforeinput/input filtering, reload persistence, Results live update.
- Results: structure/accessibility/nav, empty ring placeholder, guided/fixed/negative/large/zero-price scenarios, two incomes/other income, due-after-payday exclusion and due-on-payday inclusion, payDate today, edit reflected without reload, thousands formatting.
- Backup/Help/About: real download `outgoings-backup.json` (MIME, filename, pretty JSON, key order, empty `[]`), export error toast, About dialog copy/OK/route unchanged/reopen, Help 4 sections/active nav/copy/scroll/navigation.
- Import: real file upload for valid/invalid fixtures, malformed/non-array/empty/invalid-item/invalid-date/atomic failure cases, empty array clear + empty state, normalizing defaults/IDs, XSS text stored literally and rendered inertly on list/edit, import from Results refreshes chart, same-file re-import after success/failure, no-file change ignored, unreadable file rejection toast/input reset.
- Persistence: add/edit/delete survive in-page reload with exact values; empty store stays empty after reload with empty state/FAB (no re-seed).
- Storage recovery: missing key seeds rent; corrupt/non-array/non-object fallback to seed/defaults with onboarding; string price stored record safe.
- Error injection: failing `localStorage` for add/update/delete/import shows exact failure toasts and keeps data/form; Settings failure originally failed (D-05, now fixed).
- Keyboard: real Tab/Enter completes onboarding Skip and Add save; real Escape closes delete dialog; real confirm click deletes.
- Cross-cutting: all seven routes fit 360×640 with no horizontal overflow, FAB on screen; dark theme contrast AA (min 6.12:1) across text/buttons/cards/muted/settings/errors/toast/dialog/welcome, Results negative red 10.88:1 and donut hole transparent showing surface; accessible names for all controls/buttons/links/screens/dialogs; valid labels/aria-describedby/unique ids/dialog/nav/svg attributes; real Tab solid focus outline; no console errors in normal flows; all requests local app files with no failures/third-party HTTP; touch targets ≥44px except title link (D-06).

Full HTTP browser test list by phase:
- **add-http (10 pass):** add: form structure, labels and defaults; add: empty submit shows required errors, focus and toast without saving; add: whitespace payee is rejected and only that error remains; add: blank price with valid payee shows price error; add: negative price is rejected and value retained; add: invalid frequencies are rejected and retained; add: multiple errors ordered, then cleared as fields are fixed; add: minimal valid form saves defaults and returns to list; add: zero price is accepted; add: Cancel discards dirty form and returns to list.
- **add-clean (3 pass):** add: full valid form stores trimmed typed values; add: number inputs sanitize non-numeric entries and invalid step is rejected on submit; add: insert failure (false and throw) shows Data not added and stays.
- **edit-delete (13 pass):** edit: prefilled fields use two-decimal price/remaining and all stored values; edit: empty payee rejected with error, focus, toast and no storage change; edit: blank price rejected; edit: negative price and zero/negative frequency rejected; edit: valid update trims, keeps id, preserves order and shows Data Updated; edit: Cancel discards changes and returns to list; edit: Delete opens confirmation dialog and Cancel keeps record; edit: Delete confirm removes record, shows toast and returns to list; edit: Escape closes confirmation without deleting; edit: remove failure shows Debit failed to remove and stays; edit: remove throwing shows Debit failed to remove and stays; edit: update failure (false) shows Data not Updated and stays; edit: update failure (throw) shows Data not Updated and stays.
- **settings (10 pass):** settings: structure, attributes and defaults; settings: default enable state (income2 and fixedBudget disabled); settings: toggling Two incomes enables only income2 and saves boolean; settings: toggling Guided budget off enables only fixedBudget and saves boolean; settings: input event alone does not save money fields; settings: blank or invalid money input saves 0; settings: deleting pay date restores previous value; settings: valid pay dates 2..31 accepted and saved as integers; settings: invalid pay dates 0, 32, 01, letters restore previous; settings: values persist and display after in-page reload.
- **settings-2 (3 pass, 1 fail):** settings: money fields save on change with decimals and coercion; settings: beforeinput and input filters restore previous pay date on invalid edit; settings: browser number input rejects non-numeric characters before saving; **✖ VALIDATION GAP: negative money input is accepted and saved despite min=0**.
- **results (8 pass):** results: structure, accessibility and active nav; results: empty scenario all zero, no debits -> empty ring and placeholder; results: guided budget scenario (income 2000, rent 100 due before payday); results: negative remaining scenario (income 100, debit 300) marks Left Over red and undrawn; results: fixed budget scenario (guided off, income 1000, fixed 450, no debits); results: fixed budget larger than remaining (income 200, fixed 500, no debits); results: large values use thousands separators in legend and plain centre; results: zero-price debit appears in centre but adds no Debits segment.
- **results-2 (5 pass):** results: two incomes and other income counted only when enabled; results: due date after payday is excluded, due on payday included; results: payDate today counts a debit due today; results: settings change then nav to Results reflects new values immediately; results: list card edit change reflected when returning to Results.
- **backup (1 pass):** backup: real Create backup click downloads outgoings-backup.json with formatted JSON matching store.
- **backup-info (7 pass):** backup: export captures key order, indentation, MIME and filename; backup: empty store exports [] with a success toast; backup: export error path shows Failed to create backup; about: nav button opens info dialog titled About over current route without changing hash; about: dialog can be reopened after closing; help: renders four sections of help copy and active nav state; help: HTML and link navigation still work after viewing Help.
- **import (8 pass):** import: malformed JSON shows Failed to import backup and keeps data; import: non-array JSON shows failure toast and keeps data; import: string price item fails with failure toast and keeps data; import: invalid calendar date fails and keeps data; import: one invalid item fails whole import without partial replace; import: empty file fails with failure toast and keeps data; import: empty backup array succeeds, clears store and shows empty state; import: normalizing fixture defaults optional fields and reassigns invalid ids.
- **import-2 (4 pass, 5 fail):** **✖ import: duplicate positive ids are rejected or renumbered**; **✖ import: deleting one duplicate-id record leaves the other record intact**; **✖ import: duplicate-id cards should resolve to distinct edit screens**; **✖ import: negative price is rejected**; **✖ import: negative-price record cannot corrupt Results totals**; import: hostile payee and notes are stored literally and rendered inertly on list; import: hostile payee and notes stay inert on the edit screen; import: importing from Results keeps route and refreshes the chart; import: same backup file can be imported again after success or failure.
- **storage-browser (7 pass, 3 fail):** storage: missing debits key seeds rent and writes storage; storage: corrupt debit JSON falls back to seed without console errors; storage: non-array debit JSON falls back to seed; storage: corrupt prefs JSON falls back to defaults and shows onboarding; storage: finishing onboarding after corrupt prefs keeps existing debits; storage: non-object prefs JSON falls back to defaults; **✖ storage: structurally invalid [null] debit array does not crash the app**; **✖ storage: structurally invalid [{}] debit array does not crash the app**; **✖ storage: structurally invalid [1] debit array does not crash the app**; storage: debit with valid date but string price is handled safely.
- **onboarding-persistence (5 pass):** onboarding: all four slides show exact icon, title, copy, dots, aria-hidden and button states; onboarding: GOT IT after walking all slides finishes to list and sets welcomeSeen; persistence: added debit survives an in-page reload with values intact; persistence: edited debit survives an in-page reload; persistence: deleted debit stays deleted after an in-page reload.
- **keyboard (3 pass):** keyboard: Tab order reaches Skip/Next and Enter on Skip finishes onboarding; keyboard: real fill and Enter submit Add Debit form and create record; keyboard: real Escape cancels delete dialog and real confirm click deletes record.
- **errors (4 pass, 1 fail):** errors: add with failing localStorage shows Data not added and keeps form; errors: update with failing localStorage shows Data not Updated and keeps old values; errors: delete with failing localStorage shows Debit failed to remove and keeps record; errors: import with failing localStorage shows Failed to import backup and keeps records; **✖ errors: settings save with failing localStorage does not crash and recovers UI**.
- **cross-cutting (19 pass, 1 fail):** responsive: 360x640 list/add/edit/settings/results/help/welcome screens have no horizontal overflow and list FAB stays on screen (7); **✖ responsive: visible buttons, nav links, form fields and toggle labels meet 44px touch target**; dark mode: prefers-color-scheme dark is active and CSS dark theme tokens are applied; dark mode: body, header, nav, cards, muted metadata, buttons and FAB meet WCAG AA contrast; dark mode: Results legend, centre text, negative red value and donut hole remain legible and match surface; dark mode: form labels/inputs, inline error, toast, About dialog and welcome text meet WCAG AA contrast; accessibility: every visible input, button and link has an accessible name across all screens and dialogs; accessibility: labels, aria-describedby targets, unique ids and dialog/nav/svg accessible attributes are valid; keyboard: real Tab focus shows a visible solid focus outline on title and nav links; console/network: normal app flows produce no console errors; console/network: all requests are local app files with no failures and no third-party HTTP requests; import: change event with no file selected is ignored; import: unreadable file shows Failed to import backup, resets input and keeps records; storage: empty debits array stays empty with empty state and FAB after reload (not re-seeded).

### Browser E2E — 32 checks in `oc-preview` frame (22 pass, 10 environment-blocked)

Passes (22):
- onboarding: first launch shows slide 1 with nav hidden; slide 2/3 via Next; slide 4 shows GOT IT and hides Skip; GOT IT finishes to seeded list; reload after finishing stays on list without duplicating seed; visiting #/welcome when already seen redirects to list; welcomeSeen=false setup persisted for reload; welcomeSeen=false shows onboarding before list on reload; Skip on slide 1 finishes to list and sets welcomeSeen; Skip on slide 2 finishes to list; deep link #/settings on first launch shows onboarding first; finishing from deep link lands on list, not settings (13).
- list: cards sorted by next due then id with correct text and links; card click navigates to edit screen; FAB links to add screen; empty state, FAB and no cards; nav: structure, links and active state; router: unknown and invalid edit routes redirect to list; router: history back and forward between routes; security: payee HTML is escaped in list and edit form (8).
- add: form structure, labels and defaults (1).

Environment-blocked (10, not app failures): the remaining add checks in the `oc-preview://` frame failed because the frame is sandboxed without `allow-forms`, so real form submission was blocked (`toast=null`, waits timed out). The same cases were re-run on `http://127.0.0.1:8765` and pass (`add-http`, `add-clean`).
