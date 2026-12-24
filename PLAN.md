# Outgoings Web — Implementation Plan

Port of the Android "Outgoings" app described in [SPEC.md](SPEC.md) to a static web app.

## 1. Goal and constraints

- Plain HTML, CSS and JavaScript only. No frameworks, no bundler, no build step, no server, no third-party code, no network requests at runtime.
- Runs by opening `index.html` directly (`file://`). That rules out ES modules, `fetch()` of local files, and external fonts/icons. Everything else in modern JavaScript (ES2020+: `const`/`let`, arrow functions, template literals, optional chaining, array methods) and modern CSS (custom properties, grid, `prefers-color-scheme`, `:focus-visible`) is encouraged where it makes the code shorter or the UI nicer.
- JavaScript is the whole implementation. Prefer native browser features (date input, `<dialog>`, `<template>`, CSS) over hand-rolled equivalents.
- All data lives in `localStorage`. Export writes a JSON file; import reads one and replaces all debits.
- **SPEC.md is a feature reference, not a parity contract.** Where the Android code is quirky, inconsistent or full of legacy baggage, choose the simplest behaviour a user would expect and record it in §3. Do not port bugs or dead code. Do not drop user-facing features.
- Every app and test file stays under 150 lines (hard cap, comments included). Split a file when it passes ~130 lines; never squeeze code to fit.
- Scope: debits CRUD, seed row, settings, calculations, results pie chart, JSON backup/restore, 4-slide onboarding, help/about.

## 2. Architecture and conventions

**Runtime shape.** Each JS file is an IIFE that attaches one object to a single global namespace, e.g. `(function (O) { O.Date = {...}; })(globalThis.Outgoings = globalThis.Outgoings || {});`. This works from `file://` and lets Node tests load the same files with `require()`. Script order is fixed in `index.html` (deps first, `app.js` last).

**Layers.** Pure logic (`date`, `model`, `prefs`, `calc`, `chart`, `backup`) never touches the DOM or `localStorage`. Stateful pieces are factories that take their backend: `Storage.create(backend, todayISO)` and `Prefs.create(backend)`. Views are plain render functions that receive `{ root, store, prefs, navigate, refresh }`.

**Single page shell.** `index.html` holds the header/nav, `<main id="view">`, a toast region, `<dialog>` elements for confirm and info, a hidden `<input type="file">`, and the script tags. Views render into `#view`. Navigation is hash-based:

| Route | Screen |
|---|---|
| `#/` | Main list |
| `#/add` | Add debit |
| `#/edit/<id>` | Edit / delete debit |
| `#/results` | Results chart |
| `#/settings` | Settings |
| `#/welcome` | Onboarding (nav hidden) |
| `#/help` | Help (About is a dialog opened from the nav, no route) |

**Stored data.** Two `localStorage` keys, both JSON. Export uses the same debit shape as storage, so there is no mapping layer.

| Key | Value |
|---|---|
| `outgoings.debits.v1` | Array of `{ id, payee, price, dueOn, frequencyMonths, amountLeft, expires, notes }` |
| `outgoings.prefs.v1` | `{ income1, income2, otherIncome, twoIncomes, guidedBudget, fixedBudget, payDate, welcomeSeen }` |

- `id`: integer, assigned by storage (max existing + 1). `payee`, `expires`, `notes`: strings. `price`: number ≥ 0. `dueOn`: ISO date string `"YYYY-MM-DD"`. `frequencyMonths`: integer ≥ 1. `amountLeft`: number ≥ 0, informational only.
- `amountLeft`, `expires` and `notes` are kept because the SPEC lists them as debit fields; they are edited and exported but never used in calculations or shown on the list card.
- `Storage.create` seeds one rent debit (adapted from SPEC §3.1) only when the debits key is absent. An empty array after deleting everything is valid and is not re-seeded.
- Prefs are stored as real numbers/booleans (`payDate` 1–31, default 1; money amounts default 0; `twoIncomes` false; `guidedBudget` true; `fixedBudget` 0; `welcomeSeen` false). Text inputs are parsed on save.

**Dates.** Dates are ISO strings `"YYYY-MM-DD"` everywhere outside `js/date.js`. Helpers convert to local-midnight `Date` objects built from parts (`new Date(y, m - 1, d)`) and never use `new Date("YYYY-MM-DD")` (UTC pitfall). `addMonths` clamps the day (31 Jan + 1 month → 28/29 Feb). Functions depending on "today" take a `todayISO` argument (defaulting to the current local date) so tests pin the clock. ISO strings compare lexicographically, so "on or before" checks are plain string comparisons.

**Money.** Numbers in storage and calculations, formatted only for display: `formatGBP(n)` = `"£" + n.toLocaleString("en-GB", {minimumFractionDigits: 2, maximumFractionDigits: 2})` (e.g. `£1,140.00`, `£-80.00`) for chart legend values; `formatGBPPlain(n)` = `"£" + n.toFixed(2)` for list prices and the chart centre. No rounding of stored values.

**Tests.** Logic is tested in Node with the built-in runner: `node --test tests/` (Node 20+; nothing to install). UI is checked manually in the browser; console snippets use the `Outgoings` global. `tests/fake-storage.js` provides an in-memory `localStorage` stand-in and fixture builders. `tests/check-lines.js` enforces the 150-line cap.

## 3. Behaviour decisions

Where this port knowingly differs from SPEC.md. Everything else in SPEC §2–§5 is implemented as written. The guiding rule: one clear rule beats two clever ones.

| # | Topic | Decision |
|---|---|---|
| D1 | Upcoming debits (replaces SPEC §4.3 and §4.8) | One rule for both the Debits slice and the chart centre: a debit counts if its next due date is on or before the next payday, whatever its frequency. The payday window always exists because `payDate` is always 1–31 (default 1, clamped to short months). Monthly debits due after payday are counted in the next pay cycle instead of always being included. `getTotalRemDeb` and the monthly exemption disappear. |
| D2 | Budget and left over (replaces SPEC §4.5–4.7) | `remaining = income − upcoming`. Guided: `budget = max(0, remaining × 0.6)`. Fixed: `budget = fixedBudget` (never negative). `leftOver = remaining − budget` and may be negative. The separate "shrink budget slice" step disappears. The chart draws only positive slices; zero and negative values stay in the legend, negatives marked in red. |
| D3 | Data model | Clean camelCase keys instead of SQLite column names; `dueOn` is an ISO date string instead of epoch seconds. The unused `archived` flag is dropped (no UI sets it), so list and Results always include every stored debit. A debit always has a due date: a blank date is saved as today. Android backup files (`ID`, `Due_on`, …) are converted on import: field names are mapped, epoch-second `Due_on` values become local ISO dates, archived rows are skipped and duplicate IDs are renumbered. |
| D4 | Frequency | Blank → 1. Otherwise must be an integer ≥ 1, else "Frequency has to be greater than 0". No automatic `"0"` → `"1"` rewrite. Imported values that are not integers ≥ 1 are normalised to 1, so the next-due loop can never spin. |
| D5 | Settings | Enable/disable follows the current state: second income enabled iff "Two incomes" is checked; fixed budget enabled iff "Guided budget" is off. Pay date can never be empty: input is accepted only if it matches `^(?:[1-9]|[12][0-9]|3[01])$`, otherwise the previous value is kept. Income and budget fields save on change, with blank or invalid treated as 0. |
| D6 | Onboarding | Shown once, on first launch, until skipped or finished. The flag is `welcomeSeen` in prefs. The SPEC's hidden `swHelp` re-trigger is dropped; to see onboarding again, clear site data. |
| D7 | Import (SPEC §3.2) | Validate and normalise the whole file in memory first, then replace the debits key with a single `setItem`. Any failure leaves existing data untouched. IDs are preserved when valid and assigned after the current max otherwise; missing optional fields get defaults. |
| D8 | Platform UI | Toasts become a toast region; `AlertDialog` becomes a native `<dialog>`; the overflow menu becomes a visible nav bar; MPAndroidChart becomes a hand-built SVG donut. Colours kept: Left Over `#9acd32`, Budget `#6495ed`, Debits `#ff7f50`. User-facing messages and toasts from the SPEC are kept verbatim, except that add shows one accurate toast. The date picker is a native `<input type="date">`, so the old `d-m-yyyy` leniency bug is gone. |
| D9 | Copy not in SPEC | Help text, About text and slide titles/descriptions (inline SVG/emoji art) are drafted in tasks 17–18 and flagged there for review. |
| D10 | Not carried over | Archive methods, legacy migrations, float-vs-double parsing, Android column names. Nothing user-visible is lost. |

## 4. File map

Line counts are estimates; the cap is 150.

| File | Responsibility | Est. |
|---|---|---|
| `index.html` | Shell, nav, dialogs, toast region, file input, script order | 95 |
| `css/base.css` | Reset, design tokens, light/dark variables, header/nav, layout, toast | 110 |
| `css/components.css` | Buttons, dialog, empty state, FAB | 100 |
| `css/forms.css` | Form layout, fields, labels, errors, toggles | 65 |
| `css/views.css` | List, results/chart, settings, welcome, help | 110 |
| `js/date.js` | ISO date helpers: `todayISO`, `toISO`, `fromISO`, `addMonths`, `nextDue`, `nextPayday`, `ordinal`, `formatShort` | 100 |
| `js/model.js` | Defaults, form validation with exact messages, `sort`, `nextId` | 100 |
| `js/storage.js` | Repository factory: seed, `all/get/insert/update/remove/replaceAll` | 90 |
| `js/prefs.js` | Prefs factory: defaults, strict numeric parsing, `save`, `filterPayDate` | 80 |
| `js/calc.js` | Pure `compute({debits, prefs, todayISO})` implementing D1–D2 | 70 |
| `js/chart.js` | Money formatters, slice model, donut geometry (pure), SVG builder | 125 |
| `js/backup.js` | `exportJSON(records)`, `parseImport(text, todayISO)`, `applyImport` | 95 |
| `js/ui.js` | DOM helpers, toast, confirm/info dialogs, formatter re-exports | 110 |
| `js/view-list.js` | List cards, sort, empty state, FAB | 90 |
| `js/form-fields.js` | Shared add/edit form markup, fill and read helpers | 100 |
| `js/view-form.js` | Add, edit, delete flows and toasts | 110 |
| `js/view-results.js` | Results screen: compute, chart mount, legend | 85 |
| `js/view-settings.js` | Settings form, conditional enabling, pay-date filter, save on change | 130 |
| `js/view-welcome.js` | 4 slides, dots, Skip/Next/GOT IT, `welcomeSeen` flag | 105 |
| `js/view-info.js` | Help text and About content | 70 |
| `js/backup-actions.js` | Create/import backup DOM actions and toasts | 45 |
| `js/mobile-nav.js` | Mobile bottom tabs, More sheet and active-tab sync | 55 |
| `js/app.js` | Boot, routes, nav wiring, onboarding redirect, refresh-after-change | 110 |
| `tests/check-lines.js` | Fails if any scanned file has more than 150 lines | 50 |
| `tests/fake-storage.js` | In-memory storage backend, `iso(y,m,d)` and `makeDebit(overrides)` fixtures | 65 |
| `tests/*.test.js` | `date`, `model`, `storage`, `prefs`, `calc`, `chart`, `backup` suites | ≤130 each |

## 5. Tasks

Work top to bottom. Every task ends with a test that can be run before moving on. "Automated" means `node --test tests/`; "Manual" means open `index.html` in a browser with DevTools open. After each task run `node tests/check-lines.js`.

### Phase A — Foundation

**1. App shell and hash router** ✅
- Files: `index.html`, `css/base.css`, `js/app.js`.
- Work: header titled "Outgoings"; nav with Results, Settings, Help, About, Create backup, Import backup; hidden file input; `<main id="view">`; toast region; confirm and info `<dialog>` elements; scripts in dependency order. `app.js` maps the routes in §2 to placeholder renderers, re-renders on `hashchange`, sends unknown routes to `#/`, and marks the active nav item with `aria-current="page"`. Expose `Outgoings.App = { start, navigate, refresh, store, prefs }`.
- Test (Manual): double-click `index.html`; each nav item changes the hash and shows its placeholder; browser Back works; reloading `index.html#/settings` lands on Settings; console and network tab show no errors or requests.

**2. Line-limit guard and test fixtures** ✅
- Files: `tests/check-lines.js`, `tests/fake-storage.js`.
- Work: guard scans `index.html`, `css/`, `js/`, `tests/`, splits on `/\r?\n/`, prints the five longest files, exits 1 listing any file over 150 lines. Fixtures export an in-memory storage backend (`getItem/setItem/removeItem/clear`) and helpers `iso(y, m, d)` → zero-padded `"YYYY-MM-DD"` and `makeDebit(overrides)` (defaults `{id: 1, payee: "Test", price: 10, dueOn: "2026-01-15", frequencyMonths: 1, amountLeft: 0, expires: "", notes: ""}`).
- Test (Automated): `node tests/check-lines.js` exits 0 and lists line counts. Append 160 blank lines to a scratch file `js/scratch.js`, rerun → exits 1 naming the file; delete the scratch file. `node -e "console.log(require('./tests/fake-storage.js').iso(2026,2,10))"` prints `2026-02-10`.

**3. Date helpers** ✅
- Files: `js/date.js`.
- Work: expose `Outgoings.Date` with `todayISO()`, `toISO(date)`, `fromISO(iso)` (local midnight), `addMonths(iso, n)` (clamped day), `nextDue(dueOnISO, frequencyMonths, todayISO)` (step `addMonths` from `dueOnISO` until on or after today; non-integer or < 1 step counts as 1), `nextPayday(todayISO, payDay)` (this month's `payDay` clamped to month length; plus one month, clamped, if before today), `ordinal(day)`, `formatShort(iso)` (`"25 Dec"`).
- Test (Automated, `tests/date.test.js`): ordinals 1→1st, 2→2nd, 3→3rd, 4→4th, 11→11th, 12→12th, 13→13th, 21→21st, 22→22nd, 23→23rd, 31→31st. `toISO(fromISO("2026-03-10")) === "2026-03-10"`. `addMonths`: `("2026-01-31", 1)` → `"2026-02-28"`, `("2024-01-31", 1)` → `"2024-02-29"`, `("2026-01-31", 2)` → `"2026-03-31"`, `("2026-12-15", 1)` → `"2027-01-15"`. `nextDue`: `("2026-01-15", 3, "2026-03-10")` → `"2026-04-15"`; due today returns today; `("2026-01-31", 1, "2026-03-10")` → `"2026-03-28"`; `("2026-01-15", 0, "2026-03-10")` → `"2026-03-15"`; `("2026-01-15", 1.5, "2026-03-10")` behaves as 1. `nextPayday`: `("2026-02-10", 31)` → `"2026-02-28"`, `("2026-03-26", 25)` → `"2026-04-25"`, `("2026-03-25", 25)` → `"2026-03-25"`, `("2026-12-22", 1)` → `"2027-01-01"`. `formatShort("2026-12-25")` → `"25 Dec"`, `formatShort("2027-01-01")` → `"1 Jan"`.

**4. Debit model and validation** ✅
- Files: `js/model.js`.
- Work: `Model.validate(input, todayISO)` → `{ ok, errors, record }` where `input` holds raw form strings and `record` has `{ payee, price, dueOn, frequencyMonths, amountLeft, expires, notes }` with real types. Errors are ordered `{ field, message }` using the SPEC §5.3 wording: payee blank after trimming → "Payee is a required field"; price blank → "Price is a required field"; price not a finite number or < 0 → "Price has to be greater than or equal to 0"; frequency not an integer ≥ 1 (after a blank means 1) → "Frequency has to be greater than 0". Defaults: blank `dueOn` → `todayISO`; blank frequency → 1; `amountLeft` not a finite number > 0 → 0; `expires` and `notes` trimmed strings, `""` when blank. Also expose `Model.FIELDS` (the seven record keys after `id`, in export order), `Model.sort(records, todayISO)` (by next due date, then id) and `Model.nextId(records)` (max id + 1, 1 when empty).
- Test (Automated, `tests/model.test.js`): each error's message and field for blank payee, whitespace payee, blank price, price −1, price "abc", frequency "0", "−2", "1.5"; error order is payee, price, frequency; blank frequency and blank date pass with 1 and the pinned today; valid full form yields trimmed strings, numeric price/amountLeft, integer frequencyMonths, `dueOn` echoed; minimal form `{payee: " Rent ", price: "100"}` yields defaults (`amountLeft` 0, `expires` "", `notes` "", `frequencyMonths` 1, `dueOn` today); `amountLeft` of `"-5"`, `"abc"`, `""` → 0 and `"12.5"` → 12.5; `sort` orders by next due date rather than raw `dueOn` (e.g. a past monthly debit), ties broken by id; `nextId` on `[]` → 1 and on `[{id: 3}, {id: 7}]` → 8.

**5. Local storage repository** ✅
- Files: `js/storage.js`.
- Work: `Storage.create(backend, todayISO = Date.todayISO())` with `all()`, `get(id)` (null when absent), `insert(draft)` (adds `id: nextId`), `update(id, draft)` (keeps `id`, boolean result), `remove(id)` (boolean), `replaceAll(records)` (single `setItem`). Key `outgoings.debits.v1`. When the key is absent, write and return the seed `{ id: 1, payee: "🏠 Rent", price: 100, dueOn: todayISO, frequencyMonths: 1, amountLeft: 600, expires: "30th", notes: "Add some notes" }`. Corrupt JSON falls back to the seed. Never re-seed an existing empty array.
- Test (Automated, `tests/storage.test.js`): first `all()` on an empty backend returns exactly the seed with `dueOn` equal to the supplied today; a second `create()` on the same backend does not duplicate it; insert assigns the next id and returns the stored record; update changes fields, keeps the id and returns true, returns false for a missing id; remove deletes and returns true/false; removing everything then reloading returns `[]`; replaceAll replaces the list using exactly one `setItem` call; invalid stored JSON yields the seed.

**6. Preferences** ✅
- Files: `js/prefs.js`.
- Work: `Prefs.create(backend)` over key `outgoings.prefs.v1`. Expose `Prefs.DEFAULTS` = `{ income1: 0, income2: 0, otherIncome: 0, twoIncomes: false, guidedBudget: true, fixedBudget: 0, payDate: 1, welcomeSeen: false }`, `Prefs.num(value)` (number or trimmed string → finite number, else 0), `Prefs.filterPayDate(prev, next)` (returns `next` only when it matches `^(?:[1-9]|[12][0-9]|3[01])$`, else `prev`). Instance: `all()`, `get(key)`, `save(patch)`. `save` ignores unknown keys, coerces numeric keys with `Prefs.num`, coerces booleans, and ignores a `payDate` that is not an integer 1–31. Missing or corrupt stored JSON falls back to defaults.
- Test (Automated, `tests/prefs.test.js`): defaults match; `num` for `""`, `"abc"`, `"12abc"`, `NaN`, `null` → 0 and `"12.5"`, `" 7 "`, `7` → 12.5, 7, 7; `save({income1: "2500.50", bogus: 1})` persists 2500.5 and drops `bogus`; `save({payDate: 40})` and `save({payDate: "x"})` leave the previous pay date; `save({welcomeSeen: true})` round-trips through a new instance; corrupt JSON yields defaults. `filterPayDate`: `("5","3")` → `"3"`, `("3","31")` → `"31"`, `("3","32")` → `"3"`, `("5","0")` → `"5"`, `("5","")` → `"5"`, `("5","abc")` → `"5"`, `("1","01")` → `"1"`.

### Phase B — List and debit CRUD

**7. Calculations: income, upcoming debits, remaining** ✅
- Files: `js/calc.js`.
- Work: pure `Calc.compute({ debits, prefs, todayISO })` returning `{ today, payday, income, upcoming, remaining, budget, leftOver }`. For this task implement `payday = Date.nextPayday(todayISO, payDate)`, `upcoming = sum of price for debits whose Date.nextDue(dueOn, frequencyMonths, todayISO) <= payday` (plain string compare, every debit counts regardless of frequency), `income = income1 + otherIncome + (twoIncomes ? income2 : 0)`, `remaining = income - upcoming`. `prefs` is the full prefs object; tolerate missing keys via `Prefs.DEFAULTS`.
- Test (Automated, `tests/calc.test.js`): today `"2026-03-10"`, payDate 25 → `payday` `"2026-03-25"`. Debits: rent 100 every 1 month due `"2026-03-28"` (after payday → out), mobile 40 every 1 month due `"2026-03-15"` (in), car tax 50 every 6 months due `"2026-03-20"` (in), insurance 60 every 12 months due `"2026-05-01"` (out) → `upcoming` 90, `remaining` 910 for income 1000. Incomes 1000/500/100: `twoIncomes` false → 1100, true → 1600; `otherIncome` always counted. Past monthly due `"2026-01-28"` on `"2026-03-10"` gets next due `"2026-03-28"` → out. Today `"2026-02-10"` payDate 31 → `payday` `"2026-02-28"`; due `"2026-02-28"` in, due `"2026-03-01"` out. Today `"2026-03-25"` payDate 25 → payday today; due today in, due `"2026-03-26"` out. Today `"2026-03-26"` payDate 25 → payday `"2026-04-25"`; due `"2026-04-25"` in, due `"2026-04-26"` out. No debits → `upcoming` 0, `remaining` = income.

**8. Calculations: budget and left over** ✅
- Files: `js/calc.js`.
- Work: extend `compute` with `budget = guidedBudget ? Math.max(0, remaining * 0.6) : Math.max(0, num(fixedBudget))` and `leftOver = remaining - budget`.
- Test (Automated, add to `tests/calc.test.js`): income 2000, upcoming 100, guided → remaining 1900, budget 1140, leftOver 760. Remaining 1000 guided → 600 / 400. Guided off with fixedBudget 450, remaining 1000 → 450 / 550. Fixed budget `-10` or `"abc"` → budget 0. Remaining −200 guided → budget 0, leftOver −200. Remaining 200, fixed 500 → budget 500, leftOver −300. Guided on ignores `fixedBudget`.

**9. Money formatting, chart model and SVG donut** ✅
- Files: `js/chart.js`.
- Work: expose `formatGBP(n)` (`"£" + n.toLocaleString("en-GB", {minimumFractionDigits: 2, maximumFractionDigits: 2})`), `formatGBPPlain(n)` (`"£" + n.toFixed(2)`), `model(result)` → `{ slices, centre, empty }`. `slices` in SPEC §5.5 order: Left Over (`#9acd32`, value `leftOver`), Budget (`#6495ed`, value `budget`), Debits (`#ff7f50`, value `upcoming`), each `{ key, label, colour, value, display: formatGBP(value), negative: value < 0 }`. `centre = { top: "Due by " + Date.formatShort(result.payday), bottom: formatGBPPlain(result.upcoming) }`. `empty` is true when no slice is positive. `segments(slices)` → `[{ key, colour, startFraction, endFraction }]` from 12 o'clock using positive values only, `[]` when none. `svg(model)` returns an SVG string: donut arcs, two centre lines, legend entries for all three slices (negative ones carry a `negative` class for red text), and "Nothing to chart yet" when `empty`.
- Test (Automated, `tests/chart.test.js`): formats 0 → `£0.00`, 1234.5 → `£1,234.50`, −5 → `£-5.00`; plain 1234.5 → `£1234.50`. Model order, labels and colours match; centre for payday `"2026-03-25"` and upcoming 90 is `{ top: "Due by 25 Mar", bottom: "£90.00" }`. Segments for values [760, 1140, 100] sum to 1, start at 0 and are contiguous; [0, 500, 300] skips the zero; [−200, 0, 300] has one segment; all non-positive → `[]` and `empty` true. `svg` marks `£-300.00` with the negative class and includes "Nothing to chart yet" when empty. (Manual): paste sample output into a scratch HTML file and look at it.

**10. UI helpers and main list** ✅
- Files: `js/ui.js`, `js/view-list.js`; wire `#/` in `app.js`.
- Work: `UI` provides DOM helpers, `toast(message)` (~2.5 s, `aria-live="polite"`), `confirm({title, message, confirmLabel, cancelLabel})` → Promise<boolean> around a `<dialog>`, `info({title, message})` with one OK button. List view sorts `store.all()` with `Model.sort(records, Date.todayISO())` and renders cards: payee, next due day ordinal (`ordinal(Number(nextDue.slice(8, 10)))`), price `formatGBPPlain(price)`, and a subline "Every N months" only when `frequencyMonths > 1`. The whole card links to `#/edit/<id>`. Empty state text plus a FAB "＋" (`aria-label="Add debit"`) linking to `#/add`.
- Test (Automated): existing suites still pass. (Manual): seeded list shows "🏠 Rent", today's ordinal, `£100.00`, no subline; add fixtures with `Outgoings.App.store.insert(...)` (then `Outgoings.App.refresh()`): mobile due on the 15th, car tax every 6 months due on the 20th, rent due on the 28th → order mobile, car tax, rent regardless of today, and "Every 6 months" appears only on car tax; delete all → empty state with FAB; card click → `#/edit/1` placeholder; `Outgoings.UI.toast('Data added')` appears and fades; `Outgoings.UI.confirm({title: 'Remove Debit', message: 'Are you sure?', confirmLabel: 'Delete', cancelLabel: 'Cancel'}).then(console.log)` resolves true for Delete and false for Cancel or Esc.

**11. Add debit form** ✅
- Files: `js/form-fields.js`, `js/view-form.js`; wire `#/add` in `app.js`.
- Work: shared labelled form: Payee; Price (`type="number" step="0.01" min="0" inputmode="decimal"`); Due date (`type="date"`, default today); Frequency in months (`type="number" step="1" min="1"`, placeholder "1"); Remaining (`step="0.01" min="0"`); Expires (text); Notes (text); Save and Cancel buttons. Put `novalidate` on the form so the app's own messages always run instead of the browser's bubbles. `readForm(form)` returns raw strings. Add flow: `Model.validate(values, Date.todayISO())` → on errors show inline messages linked with `aria-describedby`, toast the first error, focus that field; on success `store.insert(record)`, toast "Data added" (on failure "Data not added", stay), navigate `#/`.
- Test (Manual): blank payee → "Payee is a required field", no new row; payee only → "Price is a required field"; price −1 → "Price has to be greater than or equal to 0"; frequency 0 and −2 → "Frequency has to be greater than 0" and the field keeps the bad value; clear frequency → saves `frequencyMonths: 1`; clear date → saves today's date; blank optional fields → `amountLeft: 0`, `expires: ""`, `notes: ""` (inspect `JSON.parse(localStorage.getItem('outgoings.debits.v1'))`, check camelCase keys and the new `id`); full entry with date 2026-06-15, frequency 3, remaining 25.5 → stored as those values with numeric types; after save the list shows the new card and "Data added", sorted correctly, and survives reload.

**12. Edit and delete debit** ✅
- Files: `js/form-fields.js`, `js/view-form.js`; wire `#/edit/<id>` in `app.js`.
- Work: load by numeric id; missing record → replace route with `#/`. Prefill all fields; price and remaining as `toFixed(2)`, date from `dueOn`. Add a Delete button. Save reuses validation and `store.update(id, record)` → toast "Data Updated" then `#/` (on failure "Data not Updated", stay). Delete opens the confirm dialog: title "Remove Debit", message "Are you sure you want to permanently remove this debit?", buttons "Delete" and "Cancel"; Delete → `store.remove(id)` → toast "Debit removed" → `#/`, failure → "Debit failed to remove"; Cancel or Esc → nothing.
- Test (Manual): edit every field and save → list updates, reload keeps values, id unchanged; validation messages match task 11; clearing the date and saving stores today; delete dialog text matches exactly; Cancel leaves the row; Delete removes it and toasts "Debit removed"; `#/edit/999` redirects to `#/`; `#/edit/1` survives a page reload; Cancel on a dirty form returns to the list without saving.

### Phase C — Settings, results, backup

**13. Settings screen** ✅
- Files: `js/view-settings.js`; wire `#/settings` in `app.js`.
- Work: controls bound to the clean prefs keys: First income (`income1`), Second income (`income2`), Other income (`otherIncome`), Two incomes checkbox (`twoIncomes`), Guided budget switch (`guidedBudget`, default on), Fixed budget (`fixedBudget`), Pay date (`payDate`, text with `inputmode="numeric"` and `maxlength="2"`). Money inputs are `type="number" step="0.01" min="0"` and save `Prefs.num(value)` on change. Enable state per D5 (`income2` enabled only when `twoIncomes` is checked; `fixedBudget` enabled only when `guidedBudget` is off), applied on render and after each toggle. Pay date input runs `Prefs.filterPayDate(prev, value)` on `beforeinput`/`input`, restoring `prev` when rejected, and saves the accepted integer.
- Test (Manual): defaults show 0s, Guided on, Pay date 1, Second income and Fixed budget disabled; checking Two incomes enables Second income only; turning Guided budget off enables Fixed budget only; toggling back disables again; enter values, reload → values persist; clearing an income saves 0 and shows 0 after reload; typing `0`, `32`, `abc`, or deleting the pay date leaves the previous value; changing `1` to `15` by selecting the field and typing works; Settings → Results reflects every change immediately.

**14. Results screen** ✅
- Files: `js/view-results.js`, `css/views.css`; wire `#/results` in `app.js`.
- Work: on each render compute `Calc.compute({ debits: store.all(), prefs: prefs.all(), todayISO: Date.todayISO() })`, build `Chart.model(result)` and mount `Chart.svg(model)` into the view. The legend always lists all three slices; negative values render in red with the `negative` class. When `model.empty`, show the empty ring with "Nothing to chart yet".
- Test (Manual, check the screen against `Outgoings.Calc.compute({debits: Outgoings.App.store.all(), prefs: Outgoings.App.prefs.all(), todayISO: Outgoings.Date.todayISO()})` in the console; set up each case via Settings or `Outgoings.App.prefs.save(...)`):

  | Scenario (today 10 Mar, pay date 25 unless stated) | Expected |
  |---|---|
  | Income 2000, rent 100 monthly due 20 Mar, guided | Left Over £760.00, Budget £1,140.00, Debits £100.00; centre "Due by 25 Mar" / "£100.00" |
  | As above plus a monthly debit due 28 Mar and a yearly debit due 1 May | Unchanged: both fall after payday and are excluded (differs from Android by design) |
  | Pay date 31, today 10 Feb, debit due 28 Feb | Centre "Due by 28 Feb"; the debit counts |
  | Income 100, debits 300, guided | Remaining −200: Left Over `£-200.00` in red (not drawn), Budget `£0.00`, Debits `£300.00`; only Debits drawn |
  | Income 500, debits 300, Guided off, fixed budget 500 | Left Over `£-300.00` in red, Budget `£500.00`, Debits `£300.00`; ring shows Budget and Debits |
  | All incomes 0, no debits | Empty ring + "Nothing to chart yet" |

  Also: edit a debit's price and revisit Results → numbers change with no reload.

**15. Create backup (export)** ✅
- Files: `js/backup.js`, `js/app.js`.
- Work: `Backup.exportJSON(records)` returns pretty-printed JSON (`JSON.stringify(list, null, 2)`), each record rebuilt in the exact key order `id, payee, price, dueOn, frequencyMonths, amountLeft, expires, notes` so no extra keys can leak. The nav "Create backup" action downloads it as `outgoings-backup.json` (`Blob` type `application/json`, temporary object URL revoked afterwards) and toasts "Backup created successfully"; any thrown error toasts "Failed to create backup".
- Test (Automated, `tests/backup.test.js`): export of two records parses back to the same objects, each with exactly the eight keys in order; empty list exports `[]`. (Manual): click Create backup; run `Get-Content "$env:USERPROFILE\Downloads\outgoings-backup.json" -Raw | ConvertFrom-Json` in PowerShell and check the fields; the file contains the seeded row and any added rows.

**16. Import backup** ✅
- Files: `js/backup.js`, `js/app.js`.
- Work: `Backup.parseImport(text, todayISO)` validates and normalises the whole file before returning `{ ok: true, list }` or `{ ok: false, error }`. Rules: JSON array; every item a non-null object; `price` must be a finite number; `payee` a string (missing → `""`, non-string → error); `dueOn` a valid real ISO date (missing → `todayISO`, anything else → error); `frequencyMonths` kept when an integer ≥ 1, else 1; `amountLeft` kept when a finite number > 0, else 0; `expires`/`notes` kept when strings, else `""`; `id` kept when a positive integer, otherwise assigned `maxId + 1` in file order. `Backup.applyImport(text, store, todayISO)` calls `replaceAll` only when parsing succeeded. The nav "Import backup" action clicks the hidden `<input type="file" accept="application/json,.json">`; on change it reads the text, applies it, refreshes the view, toasts "Backup imported successfully" or "Failed to import backup", and clears the input value so the same file can be chosen again.
- Test (Automated, `tests/backup.test.js`): rejects invalid JSON, `{}`, `[null]`, `[{"payee": 5, "price": 1}]`, `[{"payee": "x", "price": "12"}]`, `[{"payee": "x"}]`, `[{"payee": "x", "price": 1, "dueOn": "2026-02-30"}]`, `[{"payee": "x", "price": 1, "dueOn": "15/06/2026"}]`; accepts `[]`; fills missing optionals including `dueOn = todayISO`; normalises `frequencyMonths` 0, 1.5 and `amountLeft` −5 to 1 and 0; preserves ids and assigns ids for id-less rows after the max; round trip `parseImport(exportJSON(list), today).list` deep-equals `list`; with a fake store, a failed `applyImport` leaves contents unchanged and `replaceAll` is not called. (Manual): export → delete a row → import the file → the row returns with the same id and the success toast; import a file containing `{bad` → failure toast, list unchanged; import `[]` → empty list, still empty after reload.

### Phase D — Onboarding, help, polish

**17. Welcome / onboarding** ✅
- Files: `js/view-welcome.js`, `css/views.css`, `js/app.js`.
- Work: on boot, if `!prefs.get("welcomeSeen")`, route to `#/welcome` (including when the hash names another screen); the nav and FAB are hidden there. Render 4 slides: 1 app icon + title/description, 2 plus icon, 3 pay icon, 4 pie-chart icon (inline SVG or emoji, no external images), dot indicators with an active style, Skip and Next buttons. Next advances; on slide 4 Next reads "GOT IT" and Skip is hidden. Skip or GOT IT calls `prefs.save({ welcomeSeen: true })` and navigates to `#/`. Slide copy is drafted in this file and flagged for review (D9).
- Test (Manual): `localStorage.clear()` + reload → onboarding slide 1, nav hidden; Next walks the slides with the dot moving; slide 4 shows GOT IT and no Skip; GOT IT → list with seeded rent; reload → straight to list. `localStorage.clear()`, reload, Skip on slide 2 → list; reload → straight to list. `Outgoings.App.prefs.save({welcomeSeen: false})`, reload → onboarding again. Deep link `#/settings` with cleared storage → onboarding first; GOT IT lands on the list.

**18. Help and About** ✅
- Files: `js/view-info.js`, `css/views.css`, `js/app.js`.
- Work: `#/help` shows scrollable help text covering adding/editing/deleting debits, reading Results (including "counts if due on or before payday"), Settings fields, and backup/import. The "About" nav item opens `UI.info` (native dialog) titled "About" over the current screen without changing the route, with one OK button. Copy is drafted here and flagged for review (D9).
- Test (Manual): About from the list, Results and the Add form opens the dialog over the current screen and closes with OK or Esc without navigating or losing unsaved form input; Help scrolls on a short window; Back returns to the previous screen; no dead nav items remain.

**19. Styling and accessibility pass** ✅
- Files: `css/base.css`, `css/components.css`, `css/views.css` (markup tweaks only where needed).
- Work: CSS custom properties for surface, on-surface, primary, outline, danger; dark theme via `@media (prefers-color-scheme: dark)`, with the chart hole = surface and centre/legend text = on-surface. Responsive down to 360 px (cards wrap, nav scrolls or wraps, FAB stays reachable). Visible `:focus-visible` outlines, labels tied to every input, inline errors linked with `aria-describedby`, toast region `aria-live="polite"`, FAB `aria-label`, nav active item `aria-current="page"`. Minimum 44 px touch targets. Smooth but minimal touches that improve feel (card hover/press feedback, toast slide-in) without adding dependencies.
- Test (Manual): DevTools device toolbar at 360×640 → no horizontal scrolling on list, add, settings, results, welcome; emulate dark mode → text readable, donut hole matches background, negative legend stays legible; complete add, edit, delete, navigation and backup with the keyboard only and a visible focus ring; zoom to 200% → forms stay usable; the Accessibility pane shows names for all buttons and inputs.

**20. Final verification** ✅
- Files: none new (fixes only); update the file map in §4 if files were split during implementation.
- Work: spot-check decisions D1–D9; confirm no `fetch`, `XMLHttpRequest`, module scripts, external URLs or third-party code exist (search the folders).
- Test: `node --test tests/` → all pass. `node tests/check-lines.js` → exit 0 with every file ≤ 150 lines. Manual end-to-end from cleared `localStorage`: onboarding → seeded rent → add a debit due before payday and one due after it → only the first appears in Debits and the centre → check list order → Results numbers against the table in task 14 → change income, budget mode and pay date in Settings and watch Results change → Create backup → delete all debits → Import the file → list, ids and Results match the pre-export state → edit one debit, delete another → reload and confirm persistence → Network tab shows zero requests besides the local files.

## 6. Definition of done

- `index.html` opens from disk in current Chrome, Edge and Firefox with no console errors and no network requests.
- Every feature in SPEC §2–§5 exists, with the simplifications listed in §3 only.
- `node --test tests/` and `node tests/check-lines.js` pass; no file exceeds 150 lines.
- Debits and preferences persist across reloads; onboarding shows exactly once; export/import round-trips ids and values, and a failed import changes nothing.
