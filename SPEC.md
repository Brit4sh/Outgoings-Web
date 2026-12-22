# Outgoings (Android) — Features & Calculations Spec

Derived from the Java sources and layout XML under `app/src/main` of `Outgoings2-master`. No source files were modified.

---

## 1. Overview

"Outgoings" is a personal-budget / bill-tracking Android app (package `com.mashsoftware.outgoings`). It lets the user:

- Keep a list of recurring debits/bills (payee, price, due date, frequency in months, optional remaining amount, expiry note, notes).
- Add, edit, and permanently delete debits.
- See on a pie chart how monthly income is split between upcoming debits, a budget, and left-over spending money.
- Configure income(s), pay date, and budget mode in settings.
- Back up / restore all debits as JSON.
- See a one-time welcome/onboarding walkthrough.

---

## 2. Data Model

### 2.1 `Debit` (Room entity, table `Debits`)

| Field | Type | Notes |
|---|---|---|
| `iD` | `int` | Auto-generated primary key |
| `dueOn` | `long` | Due date as Unix epoch **seconds** |
| `notes` | `String` | Free text |
| `price` | `double` | Amount of the debit |
| `amountLeft` | `double` | Optional remaining amount (informational; not used in calculations) |
| `expires` | `String` | Free-text expiry note (e.g. `"30th"`) |
| `payee` | `String` | Name of payee |
| `archived` | `int` | `0` = active, `1` = archived |
| `frequency` | `int` | Recurrence in **months** (default `1` = monthly) |

Constructors:
- Default no-arg constructor.
- 3-arg convenience constructor (`ID, payee, price`): `amountLeft=0`, `expires=""`, `dueOn=1L`, `notes=""`, `archived=0`, `frequency=1`.
- Full constructor (ignored by Room): all fields.

Derived / behaviour:
- `getDueOnDate()`: converts epoch seconds to a `LocalDate` in the system default time zone.
- `getNextDueOnDate()`: starts at `getDueOnDate()` and repeatedly adds `frequency` months **while the date is before today**, returning the first occurrence on or after today.
- `compareTo`: orders debits by `getNextDueOnDate()` ascending (used to sort the main list).
- Setters exist for all fields except `frequency` (note: there is no `setFrequency`).

### 2.2 `DateHelper.setDueString(LocalDate)`

Formats the day-of-month as an English ordinal:
- `1` → `1st`, `2` → `2nd`, `3` → `3rd`, `11` → `11th`, `12` → `12th`, `13` → `13th`, all others → `<day>th` (including 4–9, 10, 14–20, etc.).

### 2.3 `MyValueFormatter`

Chart value formatter: `"£" + DecimalFormat("###,###,##0.00")`.

### 2.4 `InputFilterMinMax`

`InputFilter` that allows integer input only within `[min, max]` (inclusive, order-agnostic). Rejects non-numeric or out-of-range input by returning `""`.

---

## 3. Persistence

### 3.1 `DatabaseHelper` (SQLite, `Outgoings.db`, version 4)

Table `Debits`:

```sql
CREATE TABLE Debits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Due_on INTEGER,
  Notes TEXT,
  Price NUMERIC NOT NULL,
  Amount_left NUMERIC,
  Expires TEXT,
  Payee TEXT NOT NULL,
  Archived INTEGER,
  Frequency INTEGER DEFAULT 1
);
```

On first creation a seed row is inserted:
- `Due_on = strftime('%s','now')` (now, epoch seconds)
- `Notes = 'Add some notes'`
- `Price = 100.00`
- `Amount_left = 600.00`
- `Expires = '30th'`
- `Payee = "🏠 Rent"` (U+1F3E0 house emoji + " Rent")
- `Archived = 0`, `Frequency = 1`

Operations:
- `insertData(tableName, payee, price, dueOn, amountLeft, expires, notes, frequency)` — inserts with `Archived = 0`.
- `getAllDebitData()` — all rows.
- `getNonArchivedDebitData()` — `WHERE Archived = 0`.
- `getArchivedDebitData()` — `WHERE Archived = 1`.
- `getDebitByID(id)` — single row; returns empty `Debit` if not found.
- `updateData(id, payee, price, dueOn, amountLeft, expires, notes, frequency)` — updates all fields except `Archived`; always returns `true`.
- `deleteData(id)` — hard delete, returns rows deleted.
- `archiveDebit(id)` — sets `Archived = 1` (method exists; no active UI currently calls it because the archive option in the delete dialog is commented out).

Migrations (`onUpgrade`):
- From versions 1/2: adds missing legacy columns (`Due_on`, `Notes`, `Price`, `Amount_left`, `Expires`, `Payee`, `Archived`).
- From versions 3/4: adds `Frequency` column if missing; treats old `Due_on` values as a day-of-month integer and rewrites each row's `Due_on` to a full timestamp (`Calendar` with that day-of-month in the current month, converted to epoch seconds), setting `Frequency = 1`.

### 3.2 Backup / Export / Import

- `exportData()`: JSON array of all debits with keys `ID`, `Due_on` (epoch seconds long), `Notes`, `Price`, `Amount_left`, `Expires`, `Payee`, `Archived`, `Frequency`.
- `importData(json)`: inside a transaction, deletes **all** rows and re-inserts every JSON object (preserving original IDs and archive flags).

`MainActivity` wiring:
- **Create backup**: launches system "create document" (`application/json`) default filename `outgoings_backup.json`; writes `exportData()`. Toasts "Backup created successfully" / "Failed to create backup".
- **Import backup**: launches system "open document" (`application/json` or `application/octet-stream`), reads whole text, calls `importData`, refreshes list. Toasts "Backup imported successfully" / "Failed to import backup".

---

## 4. Calculations (`ResultsHelper`)

All calculations read/write the default `SharedPreferences` (`PreferenceManager.getDefaultSharedPreferences`).

### 4.1 Preference keys used

| Key | Type | Default | Purpose |
|---|---|---|---|
| `etFirstIncome` | string | `"0"` | First income |
| `etSecondIncome` | string | `"0"` | Second income |
| `etOther` | string | `"0"` | Other income |
| `cbTwoIncomes` | boolean | `false` | Include second income |
| `swGuideBudget` | boolean | `true` | Use guided (60%) budget vs fixed |
| `etFixedBudget` | string | `"0"` | Fixed budget amount |
| `etPayDate` | string | `"0"` | Pay day of month (1–31) |

Numeric string prefs are parsed with `Float.parseFloat`; empty or non-numeric strings become `0`.

### 4.2 `getPayDate()`

Parses `etPayDate` as an integer; empty/unparseable → `0`.

### 4.3 `getTotalDeb()` — total upcoming debits

Uses **non-archived** debits. Returns `0` if none or if `payDay <= 0`.

```
today       = LocalDate.now()
payDayStart = today.withDayOfMonth(min(today.lengthOfMonth(), payDay))
payDayEnd   = same as payDayStart
if payDayStart < today:  payDayEnd = payDayEnd.plusMonths(1)
```

For each non-archived debit:
```
due = debit.getNextDueOnDate()
if due > payDayEnd AND debit.frequency != 1:  skip
else: total += debit.price
```

Consequences / observations:
- All **monthly** debits (`frequency == 1`) are always included regardless of their next due date relative to the payday window.
- Non-monthly debits are included only when their next due date is on or before `payDayEnd`.
- `payDayEnd` is the next occurrence of the pay date (this month if payday is today or later, otherwise next month). When `payDay == today`, `payDayStart` is not before today, so `payDayEnd` is today.
- Payday is clamped to the last day of shorter months.

### 4.4 `getTotalRemaining()` (private) — income left after debits

```
if cbTwoIncomes:   totalIncome = firstIncome + secondIncome + otherIncome
else:              totalIncome = firstIncome + otherIncome
totalRemaining = totalIncome - getTotalDeb()
```

### 4.5 `getBudget()`

```
if swGuideBudget (default true):
    budget = (totalRemaining / 100) * 60      // 60% of remaining
else:
    budget = parseFloat(etFixedBudget) or 0
```

### 4.6 `getTotalSpending()` — "Left Over"

```
totalSpending = totalRemaining - budget
```
(Under guided budget this is 40% of `totalRemaining`.)

### 4.7 `getFoodAndFuel()` — displayed as "Budget"

```
if totalSpending > 0:
    return budget
else:
    return budget + totalSpending     // equals totalRemaining when spending <= 0
```
So the "Budget" slice is normally `getBudget()`, but shrinks to the total remaining if spending would otherwise be negative/zero.

### 4.8 `getTotalRemDeb()` — remaining debits until payday

Uses non-archived debits. Returns `0` if none or `payDay <= 0`.

```
today   = LocalDate.now()
payDate = today.withDayOfMonth(min(today.lengthOfMonth(), payDay))
if payDate < today: payDate = payDate.plusMonths(1)

sum price of debits where getNextDueOnDate() <= payDate
```

Difference from `getTotalDeb()`: this includes **every** non-archived debit whose next due date is on or before the next payday (no frequency exemption), and is shown as the chart centre text rather than a slice.

---

## 5. Screens & UI Behaviour

### 5.1 Welcome / Onboarding (`WelcomeActivity`, `activity_welcome.xml`, `welcome_slide1–4.xml`)

- 4-slide `ViewPager` with bottom dot indicators (active/inactive dot colours from resources), a "Skip" button and a "Next" button.
- Slides: 1 = app icon + title/desc; 2 = plus icon; 3 = pay icon; 4 = pie-chart icon. Each slide has centered image + bold title + description text.
- On last slide: Next button text becomes `@string/start` ("GOT IT") and Skip is hidden.
- Next advances pages; on the last page, or Skip at any time, launches `MainActivity` and finishes.
- `PrefManager` uses SharedPreferences file `android-welcome`, key `IsFirstTimeLaunch` (default `true`).
  - On first launch, sets default-pref key `swHelp` to `false` and shows onboarding.
  - If **not** first launch and `swHelp` is `false`, immediately goes to `MainActivity` and finishes. (If `swHelp` is `true`, onboarding is shown again.)
  - `launchHomeScreen()` marks first launch done.

### 5.2 Main list (`MainActivity`, `activity_main.xml`, `item.xml`)

- Toolbar titled with app name on `colorPrimary`.
- `RecyclerView` of non-archived debits, sorted by `Debit.compareTo` (next due date ascending).
- Each item is a `MaterialCardView` containing:
  - Payee (`txtPayee`, 40sp)
  - Due day ordinal (`txtDue`, e.g. "12th") from `getDueOnDate()` via `DateHelper.setDueString`
  - Price (`txtPrice`, `£` + `%.2f`, e.g. "£20.30")
- Tapping an item opens `UpdateActivity` with extra `ID`.
- FAB (`plus_new` icon, bottom-right) opens `AddActivity`; disabled while Add is being launched and re-enabled in `onResume`. (`startActivityForResult` is used with request code 1.)
- Options menu (from `R.menu.menu_main`, not read here): Settings, Results, About, Create backup, Import backup.
  - About shows an `AlertDialog` with title `action_about` and message `about`.
- List is refreshed after import in `refreshData()`.

### 5.3 Add Debit (`AddActivity`, `add_activity.xml`)

Form fields (in a ScrollView):
| View ID | Hint | Input type |
|---|---|---|
| `editTextPayee` | Payee | textCapWords |
| `editTextPrice` | Price | numberDecimal |
| `editTextDueOn` | Start date | non-focusable/clickable, opens `DatePickerDialog` |
| `editTextFrequency` | Frequency | number |
| `editTextAmountLeft` | Remaining | numberDecimal |
| `editTextExpires` | Expires | date |
| `editTextNotes` | Notes | text |

- Due date field opens a `DatePickerDialog` initialised to today; selection writes `d-m-yyyy` (no zero padding) into the field.
- If frequency text equals `"0"`, it is replaced with `"1"`.
- FAB (`checkmark`) validates and inserts:
  - Payee must be non-empty → toast "Payee is a required field".
  - Price must be non-empty → "Price is a required field"; must be `>= 0` → "Price has to be greater than or equal to 0".
  - Frequency, if non-empty, must be `> 0` → "Frequency has to be greater than 0".
- Defaults when saving: `dueOn = 1L` (epoch 1 second), `frequency = 1`, `amountLeft = 0`, `expires = ""`, `notes = ""`.
  - Due date parsed with `SimpleDateFormat("dd-MM-yyyy", Locale.ENGLISH)`; if parsed millis > 0, stored as `millis / 1000`.
  - `amountLeft` stored only if non-empty and `> 0`.
  - `expires` and `notes` stored only if non-empty.
  - `frequency` parsed only if non-empty (otherwise 1).
- Calls `insertData("Debits", ...)`; toasts "Data not added" if insert returned false, otherwise "Data added" (note: the "Data added" toast runs regardless of insertion result), then opens `MainActivity` clearing top.
- Options menu: Help → opens `Help` activity.

### 5.4 Update / Delete Debit (`UpdateActivity`, `update_activity.xml`)

- Receives `ID` via intent extras; restores `ID` from saved instance state on recreation.
- Loads debit via `getDebitByID`. If payee is null or empty, finishes immediately.
- Prefills fields:
  - due date formatted `dd-MM-yyyy`
  - frequency
  - payee
  - price `%.2f`
  - amount left `%.2f`
  - expires, notes
- Due date field works the same as Add (DatePicker writing `d-m-yyyy`).
- If frequency equals `"0"`, replaced with `"1"`.
- Two FABs: `fabEdit` (checkmark, bottom-right) and `fabDelete` (delete icon, bottom-left).
- **Edit** validates with the same rules/toasts as Add, then calls `updateData(...)`. On success: toast "Data Updated" and return to `MainActivity`; on failure: "Data not Updated".
- **Delete** opens an `AlertDialog`:
  - Title "Remove Debit", message "Are you sure you want to permanently remove this debit?"
  - Positive "Delete" → hard delete; on 1 row deleted toast "Debit removed" and return to Main; otherwise "Debit failed to remove".
  - Neutral Cancel → does nothing.
  - Archive negative button is present only as commented-out code.
- Options menu: Help.

### 5.5 Results (`Results`, `results_activity.xml`)

- Shows a `PieChart` (MPAndroidChart) with three slices:
  1. `getTotalSpending()` — label "Left Over" — yellow_green
  2. `getFoodAndFuel()` — label "Budget" — cornflower_blue
  3. `getTotalDeb()` — label "Debits" — coral
- Slice values formatted with `MyValueFormatter` (`£###,###,##0.00`), value text size 15.
- If `getPayDate() > 0`, centre text is:
  ```
  Remaining Debits:
   £<getTotalRemDeb() formatted #0.00>
  ```
- Chart description disabled; hole/transparent-circle colour set to theme `colorSurface`; centre text, entry labels, legend text and value text set to theme `colorOnSurface` (dark-mode support).

### 5.6 Settings (`Settings`, `SettingsFragment`, `activity_settings.xml`)

- `Settings` activity hosts `SettingsFragment` (`PreferenceFragmentCompat`) in `settings_container`, loading `R.xml.preferences` (preference definitions themselves live outside the reviewed files).
- References keys: `cbTwoIncomes` (CheckBox), `etSecondIncome` (EditText), `swGuideBudget` (Switch), `etFixedBudget` (EditText), `etPayDate` (EditText).
- Initial enabling:
  - `etSecondIncome` enabled iff `cbTwoIncomes` is checked.
  - `etFixedBudget` enabled iff `swGuideBudget` is **not** checked.
- `etPayDate` input filtered to integers `1..31` via `InputFilterMinMax`.
- Change listener behaviour (as written):
  - On `cbTwoIncomes` change: `etSecondIncome.setEnabled(!pref.isChecked())` (note: uses the *old* checked state and inverted).
  - On `swGuideBudget` change: `etFixedBudget.setEnabled(pref.isChecked())` (uses old checked state, not inverted).
  - This appears inconsistent with the initial enabling logic above; preserving it as documented behaviour is advisable for a port unless fixing bugs.

### 5.7 Help (`Help`, `help.xml`)

- Static scrollable text view showing `@string/helpText` (20sp) beneath a toolbar titled "Help".

### 5.8 Menus referenced by activities (XML not in scope)

- `menu_main`: `action_settings`, `action_results`, `action_about`, `action_create_backup`, `action_import_backup`.
- `help_main`: `help`.

---

## 6. Notable Quirks / Edge Cases in the Existing Implementation

1. `ResultsHelper.getTotalDeb()` always includes monthly (`frequency == 1`) debits even if their next due date falls after the next payday, while `getTotalRemDeb()` applies a strict `nextDue <= nextPayday` cutoff to all debits — the two values can disagree.
2. `getTotalSpending()` can be negative (if income is less than debits or fixed budget exceeds remaining); the pie chart still receives that negative value as "Left Over" and `getFoodAndFuel()` reduces the "Budget" slice to `totalRemaining` in that case.
3. `ResultsHelper.getTotalDeb()`/`getTotalRemDeb()` return 0 when pay date is unset/0, while `getTotalRemaining()` still subtracts that 0.
4. Income values are parsed as `float`, while totals are `double`.
5. New debits with no due date get `dueOn = 1L` (epoch 1 Jan 1970), so `getNextDueOnDate()` advances by `frequency` months from 1970 until reaching today.
6. `getNextDueOnDate()` uses a while-loop adding months; if a debit's frequency were 0 or negative (e.g. from imported JSON, since add/edit enforce > 0) this could loop forever or move backwards.
7. Add date picker writes non-zero-padded day/month (`d-m-yyyy`) but parsing uses `dd-MM-yyyy` (Java's lenient `SimpleDateFormat` still parses single digits).
8. `amountLeft` and `expires` are stored and displayed for editing but are not shown in the list or used in any calculation.
9. Settings change-listener enabling looks inverted/stale relative to initial state (see §5.6).
10. Import deletes existing debits before inserting and relies on a transaction; invalid JSON aborts and rolls back.
11. `updateData` ignores `Archived`, and `archiveDebit` has no active UI entry point.
12. The Add screen shows "Data added" even if insertion failed (it only shows "Data not added" if `!isInserted`, without returning).
13. `Debit` has no setter for `frequency` despite the field being updated directly in constructors/DB code.
