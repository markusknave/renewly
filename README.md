# Renewly

Renewly is an offline-first money app for a phone: a daily expense tracker, a
subscription tracker, and a simulated wallet for Philippine cards and e-wallets.
There is no server, no account, no analytics, and no email forwarding. Every
transaction, card balance, goal, and setting lives in IndexedDB on the device.

Builds are published as GitHub Releases. The latest release is
[Renewly-v1-full](https://github.com/markusknave/renewly/releases/tag/Renewly-v1-full),
which carries the updated app source. The last signed Android build is
[beta-2.5-hotfix](https://github.com/markusknave/renewly/releases/tag/beta-2.5-hotfix),
and its release asset is the installable APK:

```text
renewly-beta-2.5-hotfix.apk
```

## What is new in Renewly-v1-full

- **A minimal interface across the app.** Home, Activity, Cards, Goals, Plan,
  Insights, More, and Appearance share one quiet layout: one accent, one font
  family, flat surfaces, and more room between elements.
- **Wallpapers stay readable.** Appearance accepts PNG and JPG images, samples
  their main colours, and offers three text styles with measured contrast for
  light and dark. The result is previewed before anything is applied.
- **Statement photos import.** PNG and JPG photos join text PDFs, CSV, Excel,
  JSON, and Money Manager backups. When a statement prints a running balance,
  the import uses it to decide debit versus credit, skips opening and closing
  balances, and flags rows that do not match.
- **Card faces follow the issuer.** BPI red, MariBank orange, BDO and Metrobank
  blue, GCash blue, and Maya black with mint; credit cards take a darker finish
  of the same hue.
- **Fewer bad import guesses.** Service charges stay expenses when the
  description mentions InstaPay or PESONet, and "other bank" is not offered as
  an account name.

## What is new in beta-2.5-hotfix

- **Receipt scanning works in the Android build.** Android strips the `.gz`
  suffix when packaging assets, so the packaged app had
  `eng.traineddata` while Tesseract requested `eng.traineddata.gz`. The engine
  now loads the uncompressed model with `gzip: false`, and the init step shows
  progress instead of leaving the dialog at “Reading the photo…”.
- **Initialization cannot hang silently.** Creating the offline OCR worker now
  has its own 45-second timeout, separate from the 60-second recognition
  timeout. A failed start reports an error and the next scan starts fresh.
- **Split totals prefer the amount after the label.** `TOTAL` followed by
  `244.00`, `CASH`, and `CHANGE` now fills 244.00 instead of the last item
  price or cash tendered.
- **Dates below OCR noise are found.** A receipt date that lands below several
  garbage lines is still used instead of falling back to today.
- **Language model packaged intact.** The model is shipped as uncompressed
  `eng.traineddata`, precached by the service worker, and covered by an asset
  test.

## What is new in beta-2.5

- **Camera photos scan again.** Receipt photos are decoded with their EXIF
  orientation, normalized to a 2400 px long edge instead of 1800 px, and handed
  to the OCR engine as JPEG. Camera frames are downscaled during decode, so a
  12–200 megapixel photo no longer has to be materialised at full size.
- **Sparse receipt layouts keep every field.** Sparse-text segmentation keeps
  the shop name, the label column, and the right-aligned amounts. Photographed
  receipts that used to fill the address as the merchant now fill the shop name.
- **Split totals are paired.** When OCR puts `TOTAL` and `694.40` on separate
  lines, the parser pairs the label with the adjacent amount and does not pick
  the cash tendered or change values.
- **A reopened dialog scans the next receipt.** Each scan has a run token. The
  in-flight scan from the previous dialog is discarded, and the photo chosen
  after reopening fills the form instead of being silently ignored.
- **Scans cannot hang forever.** A scan that does not finish within 60 seconds
  stops with an error, and the next scan starts a fresh worker.
- **Unsupported photos explain themselves.** A format the browser cannot decode
  reports a JPEG or PNG hint instead of the engine's internal error.

## What is new in beta-2.4-hotfix-2

- **Cash and Other accounts.** Imported account names that are not cards,
  e-wallets, bank accounts, or credit lines are still created. Names such as
  `Cash on Hand` become a Cash account; `GBonds`, `GFunds`, `Insurance`,
  `Binance`, and other unlisted names become Other accounts.
- **Default account in the account check.** When missing accounts are found, the
  modal now has a Default account selector. Rows that do not name an account
  use it, and unchecked missing accounts are linked to it instead of blocking
  the import.
- **The default follows the review.** Changing the default in the review updates
  every row that relied on it, and the same account is used when the rows are
  committed.
- **Container gutters.** Stacked panels on Cards, Settings, Insights, and other
  screens keep a consistent gap between their borders.

## What is new in beta-2.4-hotfix

- **Account pairs mean transfers.** An account value such as
  `GCash->MariBank` is read as a transfer from GCash to MariBank. It is never
  treated as one account named after both.
- **Each side is checked separately.** The pre-import account check lists GCash
  and MariBank on their own. If only one side is saved, only the other side is
  offered for creation or renaming.
- **Arrow and word forms.** `GCash->MariBank`, `GCash → MariBank`,
  `GCash -> MariBank`, and `GCash to MariBank` all map the same way in an
  account column. Arrows in descriptions or PDF statement lines are recognized
  too.
- **Money Manager pairs.** A `.mbak`/`.mmbak` asset named `BPI Debit->Maya`
  becomes a transfer between those two accounts instead of being skipped.
- **Review and balances stay correct.** Pair rows open as Transfer with From and
  To prefilled, are counted as transfers instead of expenses, and are
  re-linked after the account check creates either side.

## What is new in beta-2.3

- **Accounts are checked before an import.** After a CSV, Excel, PDF, or Money
  Manager file is read, Renewly compares every account named by the file with
  the accounts saved on the device. Missing ones open in a **Check the accounts**
  modal before the transaction review.
- **Create, rename, or skip each account.** The modal lists the detected type
  and row count for every missing account with an editable name. Rename one
  before it is created, keep the detected name, or uncheck it. Confirmed
  accounts start at zero on the earliest transaction date.
- **Renaming to an existing account links instead of duplicating.** If the new
  name already belongs to a saved account, the rows use that account. Transfer
  destinations named in descriptions such as `InstaPay to GCash` are included
  in the check.
- **Android back returns to the previous tab.** The system back button now walks
  the WebView's tab history and only closes the app at the first screen instead
  of exiting immediately.
- **Clearer import review.** Rows are re-linked and re-checked for duplicates
  after account creation, and files with no detectable account warn when the
  tracker has no accounts to assign.

## What is new in beta-2.2

- **Activity is the one place to log and review money.** It opens with three
  large entry buttons — Expense, Income, and Transfer funds — and keeps Import
  and Export in the top right. Both open focused modals instead of leaving the
  tab.
- **The + tab.** The mobile bar is now Home, Cards, Activity, Plan, and More,
  with Activity in the middle behind a `+` icon.
- **Centered dialogs.** Every dialog is centered on the phone and scrolls
  inside the viewport, including the expense form on short screens.
- **Readable import review.** Parsed rows stack as compact cards with date,
  description, type, category, account, and status. The review fits the modal
  width and never scrolls sideways.
- **Income categories.** Income now has Salary, Payments, Grants, Refunds,
  Investment, and Other income. Expenses gain Family and Social.
- **Custom categories.** Add your own expense or income category with a name and
  an icon from the bundled glossary. Each category gets a color, appears in the
  picker, labels saved rows, and rides in JSON backups. The backup format moves
  to version 6; older backups still import.
- **Category summary in Insights.** A new *Where your money goes* panel shows the
  month's expense split as a donut plus ranked rows with icons, amounts, shares,
  and progress bars.
- **Back buttons, not breadcrumbs.** Secondary screens under More use a `<` back
  button, so the header stays short on phones.

## What is new in beta-2.1

- **Transfers work across every account type.** Debit cards, credit cards,
  prepaid cards, bank accounts, e-wallets, credit/BNPL lines, and cash can all
  be a source or destination. A debit-to-e-wallet transfer lowers the debit and
  raises the wallet by the same amount; the total across accounts never changes.
- **Transfers in imports.** The preview shows **From** and **To** account
  pickers for transfer rows. A row that names only one side can use the default
  source, and a transfer that still lacks two distinct accounts is rejected
  instead of becoming a fake expense.
- **Focused dropdowns.** Every select opens a list anchored to the field, moves
  keyboard focus into the list, highlights the current value, and scrolls it into
  view. Account, provider, plan, and time-zone lists keep their search field.
- **Five themes and ten fonts.** Ivory, Linen, Bloom, Tide, and Midnight ship
  with complete palettes. Custom lets you choose the accent and background;
  contrast is derived automatically. Poppins, Inter, Roboto, Open Sans,
  Montserrat, Lato, Nunito Sans, DM Sans, Work Sans, and Manrope are bundled for
  offline use.
- **Issuer-accurate card colours.** Existing layouts stay, debit cards use
  everyday brand colours, credit cards use darker premium finishes, and
  e-wallets and credit/BNPL providers keep their own brand colours.
- **Minimalist redesign.** Quieter paper surfaces, larger type, softer cards,
  stronger hierarchy, and one primary action per screen.

## What is new in beta-1.5

- **Searchable account pickers.** Bank, wallet, credit, platform, plan, and
  time-zone dropdowns open a search field. Type part of a name, such as `bpi`,
  `maya`, or `atome`, and pick the filtered match.
- **Credit / BNPL accounts.** A new payment type covers Atome, BillEase, Home
  Credit, Salmon, Tala, Cashalo, Akulaku, JuanHand, UnaCash, Maya Credit, GLoan,
  SPayLater, and LazPayLater.
- **More Philippine banks.** Added PBCom, Philtrust, CTBC, Bank of China
  (Manila), MUFG Manila, Philippine Veterans Bank, Producers Bank, First
  Consolidated Bank, and Al-Amanah.
- **Any account pair can transfer.** The payment-method type is now **Bank
  account**, and transfers can move money from a bank to an e-wallet, an
  e-wallet to a bank, or between two accounts of the same type.
- **Automatic accounts from imports.** When a statement names a card or wallet
  that is not saved, the preview offers to create it with an inferred type and
  assigns the imported rows to it.
- **Reports the created accounts.** The import result names new accounts, for
  example `Imported 3 expenses and created BillEase, GCash`.

## What is new in beta-1.4

- **Transfers between accounts.** Choose **Transfer between accounts** when
  adding a transaction, or use **Transfer money** on the home screen or Cards &
  wallets screen. Pick the source and destination; both balances update and the
  total across accounts stays the same.
- **Transfers in imports.** CSV, Excel, PDF, JSON, and Money Manager imports
  recognize Transfer, InstaPay, PESONet, and "sent to"/"received from" rows. The
  preview matches the other account where it can and marks rows that still need
  one; transfers without both sides are not committed.
- **Receipt scanning.** **Scan receipt** in the add dialog reads a photo of a
  receipt, payslip, or bank transfer confirmation and fills the date, merchant
  or employer, total or net pay, category, and transaction type. Review and edit
  anything before saving.
- **Offline OCR.** Tesseract, its core, and the English model ship inside the
  app. Scanning uses no network, no CDN, and no model download.
- **Backups and reports.** JSON backups move to format version 5 and preserve
  both sides of a transfer. Reports show transfers as
  `Source → Destination` without counting them as spending or income.

## What is new in beta-1.3

- **Income is a first-class ledger type.** CSV, Excel, PDF, JSON, and Money
  Manager imports now store credits, deposits, salary, refunds, and income rows
  as income instead of skipping them or treating them as negative expenses.
- **Manual income entry.** The add/edit dialog has an Expense / Income selector.
  Income increases the selected card or wallet; expenses decrease it.
- **Type filter and totals.** The Expenses screen filters by All types,
  Expenses, or Income and shows expense, income, and net totals.
- **Reports and backups.** CSV, XLSX, PDF, Renewly JSON, and MMBAK paths keep
  income positive and preserve its type.
- **Import review.** The preview shows Type, expense/income counts, separate
  totals, net, and analyst categories before commit.

## What is new in beta-1.2-hotfix

- **Signing key rotation.** The old beta key was committed to this public
  repository. It is removed, retired, and replaced with a key stored in release
  secrets. New APKs are signed only from tag builds.
- **One-time reinstall required.** Android will not accept this APK as an
  in-place update of beta-1.2 or older. Export a JSON backup, uninstall once,
  install this APK, then restore the backup. See **Updating from beta-1.2 or
  earlier** below.
- **CSV formula injection fixed.** Text cells starting with `=`, `+`, `-`, `@`,
  TAB, or CR are prefixed with an apostrophe on export; amount cells stay
  numeric.
- **Import parser limits.** Files are capped at 25 MB, SQLite record headers and
  overflow chains are bounded, and ZIP/PDF decompression has byte and stream
  limits. A crafted statement can no longer wedge the app.

## What is new in beta-1.2

- **Statement import.** Read CSV, text PDF, Excel (.xlsx), JSON, and Realbyte
  Money Manager `.mbak`/`.mmbak` backups. Preview every row, see the local
  analyst's category summary, skip duplicates, and commit the expenses.
- **Back links.** Every module under **More** now shows a `<` back button
  instead of breadcrumbs, so the header stays short on phones.
- **Android home-screen widget.** A 2×1 Renewly widget opens the expense tracker
  and the add-expense dialog directly from the launcher.
- **Current bank name.** SeaBank Philippines is now MariBank, so the provider
  list and card theme use MariBank.

## What is new in beta-1.1

- **Expense tracker.** Log purchases, bills, and miscellaneous fees with a date,
  category, notes, and payment method. Balances update immediately.
- **Slick card dashboard.** The home screen shows the money in every card,
  wallet, bank, or cash account on a carousel of stylised Philippine card
  designs, plus this month's spend, a category donut, recent activity, goals,
  and renewals.
- **Interest that compounds.** Set an annual rate and choose daily or monthly
  compounding per payment method. Completed months post automatically to the
  ledger; the current month shows as pending interest on the card and is
  included in the balance.
- **Goals funded in-app.** Create a target and deadline, then move money from
  any card or wallet into the goal. No bank transfer happens; this is purely the
  money you already recorded.
- **CSV, Excel, and PDF exports.** Filter the expense view by date range,
  category, method, or search, then export exactly that view.
- **Local analyst.** An Insights tab with forecasts, category shifts, goal
  feasibility, and a chat that answers questions from this device's records.
  It has no network access, cannot open other apps, does not learn, and keeps
  chat history only in memory.
- **New shell.** Bottom navigation on phones, a desktop nav, dark mode, and a
  redesigned subscription tracker under **More**.

## Features

### Expenses and balances

- Add an expense, income entry, or account transfer with date, description,
  amount, category, notes, and payment method.
- Move money between any two saved accounts with a transfer, including bank to
  e-wallet and e-wallet to bank. The source is debited, the destination is
  credited, and the transfer is excluded from expense and income totals. The
  source must have enough balance on the entry date.
- Account, provider, platform, plan, and time-zone pickers are searchable: open
  the dropdown, type part of the bank, wallet, or credit provider name, and pick
  the match. Native form values are preserved, so imports and exports are
  unchanged.
- Scan a receipt, payslip, or bank transfer confirmation to prefill the dialog.
  The parser prefers a printed grand total, amount due, net pay, or net income
  and stays editable before saving.
- Categories: for expenses, food and drinks, groceries, transportation, bills
  and utilities, shopping, health, family, social, entertainment, education,
  travel, home, and other. For income, salary, payments, grants, refunds,
  investment, and other income. Pick a category from the icon grid, or add your
  own with a name and an icon from the bundled glossary. Custom categories are
  saved with your settings and travel in JSON backups.
- Every payment method has a starting balance and a balance date. Its current
  balance is the starting balance plus income and interest, minus expenses and
  goal deposits, plus goal withdrawals.
- Filter by this month, last month, last 7 days, last 30 days, this year, all
  time, or a custom range. Type, category, method, and text filters apply on
  top.
- Delete an entry to recalculate the payment method balance.

### Importing statements

- Supported files: CSV/TSV, text-based PDF, Excel `.xlsx`, JSON, Realbyte
  Money Manager `.mbak`/`.mmbak` (ZIP-wrapped or plain SQLite), and PNG/JPEG
  statement photos read by the bundled offline OCR engine.
- Open **Activity → Import** or **More → Import transactions**. Choose or drop a
  file, review the parsed rows in the modal, then import. The preview stacks
  each row as a card, so it fits the phone screen without horizontal scrolling.
- Statement photos and text PDFs share one reader. Each dated line becomes a
  row; when the statement prints a running balance, the balance movement
  decides debit versus credit, drops opening/closing balance lines, and flags
  rows whose amount does not match the balance change. Crop one page per photo
  for the best read; nothing leaves the device.
- The local analyst infers categories from the description and notes, and
  matches account/card names to your saved payment methods. Before the review
  opens, it checks every account named by the file against your tracker. Missing
  accounts appear in a **Check the accounts** modal with the detected type and
  row count. Each one can keep its name, be renamed, or be unchecked. Confirmed
  accounts are created with a zero starting balance on the earliest transaction
  date; renaming to an existing account links the rows to it instead of creating
  a duplicate.
- Debit, withdrawal, and expense rows become expenses. Credit, deposit, salary,
  refund, and income rows become income. Service charges and fees stay expenses
  even when the description names InstaPay or PESONet, and generic labels such
  as "other bank" are not offered as accounts. Transfer, InstaPay, PESONet, and
  "sent to"/"received from" rows become transfers; the preview matches the
  other account from the description or lets you pick it. Separate Debit/Credit
  columns and an explicit Type/Category column are both supported. The preview's
  Type column lets you correct an individual row before committing.
- Duplicate rows (same date, type, amount, normalized merchant, and method) are
  marked and excluded. Transfer duplicates also compare the other account. The
  commit step rechecks against the current ledger.
- Legacy `.xls` files are not supported; save them as `.xlsx` or CSV. Scanned
  image PDFs need OCR before import because there is no text layer to read.
- The import is local: the file is read in the browser/WebView and nothing is
  uploaded.

### Receipt scanning

- Open the add/edit transaction dialog and choose **Scan receipt**. The phone
  opens the camera; on the web you can choose an image file.
- The bundled OCR engine reads the photo in a Web Worker. Tesseract, its LSTM
  core, and the English fast model live under `public/vendor/tesseract` and are
  precached, so scanning works offline. Nothing is uploaded.
- Photos are decoded with their EXIF orientation, downscaled to a 2400 px long
  edge during decode, and read with sparse-text segmentation. A 12–200
  megapixel camera photo is never decoded at full size, and the shop name and
  right-aligned amounts survive the photo instead of collapsing into one block.
- Closing the dialog cancels the scan that was running. Reopening and choosing
  another photo scans that photo; the previous result is discarded.
- Receipts fill date, merchant, total, and category. Payslips prefer net pay
  over gross pay. Bank transfer confirmations set the transfer type, direction,
  and the matching saved account when the description names it.
- The parser prefers totals labeled Grand total, Total amount due, Amount due,
  Net pay, Net income, or Take home pay. Subtotal, VAT, cash tendered, change,
  and deductions are ignored. Always check the prefilled fields before saving.

### Cards and interest

- Cards, e-wallets, bank accounts, credit / BNPL accounts, cash, and other
  accounts.
- Transfers can connect any two saved account types: debit card to e-wallet,
  credit to debit, bank to cash, or two accounts of the same type. The source
  balance falls, the destination rises, and the total stays the same.
- The payment-method type is **Bank account** (not "bank transfer"); transfers
  are separate ledger entries and can connect any two account types.
- Credit / BNPL providers include Atome, BillEase, Home Credit, Salmon, Tala,
  Cashalo, Akulaku, JuanHand, UnaCash, Maya Credit, GLoan, SPayLater, and
  LazPayLater.
- Additional Philippine banks include PBCom, Philtrust, CTBC, Bank of China
  (Manila), MUFG Manila, Philippine Veterans Bank, Producers Bank, First
  Consolidated Bank, and Al-Amanah.
- Stylised card art for BPI, BDO, Metrobank, UnionBank, RCBC, Security Bank,
  Chinabank, LANDBANK, PNB, CIMB, Maya, GCash, GoTyme, Tonik, MariBank,
  Netbank, UNO, UnionDigital, Komo, DiskarTech, GrabPay, ShopeePay, PayPal, Wise,
  American Express, Citi, HSBC, Standard Chartered, Maybank, Atome, BillEase,
  Home Credit, Salmon, Tala, Cashalo, Akulaku, Maya Credit, and GLoan. Other
  providers use a clean fallback based on account type. SeaBank Philippines was
  renamed MariBank in 2025, so the app uses the current name.
- Set the instrument (debit, credit, prepaid, account, wallet, or cash), the
  network, the annual rate in percent (for example `3.25`), and daily or monthly
  compounding.
- Interest is gross of the 20% final tax on Philippine deposit interest. Renewly
  does not deduct tax automatically.
- Daily compounding: `balance × rate ÷ 365` each day, rounded to cents, added to
  the running balance.
- Monthly compounding: `balance × rate ÷ 12` on the last day of each month.
- A completed month becomes one `Interest earned` ledger row. The current month
  is shown as pending on the card and included in the displayed balance, so the
  card reflects daily accrual without creating partial rows.

### Goals

- Target amount, optional deadline, colour, and note.
- Move money from any payment method into a goal, or withdraw it back.
- Progress ring, remaining amount, three-month contribution pace, required
  monthly amount for the deadline, and a projected finish date.
- Deleting a goal removes its transfers and returns the money to the source
  payment methods.

### Reports

- **CSV** for spreadsheets and scripts.
- **Excel (.xlsx)** as a real OOXML workbook with a styled header, frozen top
  row, auto-filter, and currency formatting.
- **PDF** with a title, date range, totals, a monospaced table, page numbers,
  and automatic pagination.
- The export follows the current date range, type, category, method, and search
  filters. It includes expenses, income, interest, goal transfers, and account
  transfers in that range; income stays positive, expenses are negative, and
  transfers show `Source → Destination` without affecting the totals.

### Appearance

- Three colour modes: **System** (follows the phone), **Light**, and **Dark**.
- Five fixed accents: Blue, Violet, Green, Rose, and Graphite. Each has a light
  and a dark value; the primary action, active tab, and focus ring are the only
  places accent colour appears.
- Ten bundled Google Fonts: Inter (default), Manrope, DM Sans, Poppins, Roboto,
  Open Sans, Montserrat, Lato, Nunito Sans, and Work Sans. They work offline.
- Every dropdown opens a focused list anchored to its field, highlights the
  current value, and supports keyboard navigation. Account, provider, plan, and
  time-zone lists also offer search.
- Picking a mode, accent, or font previews it immediately; **Save appearance**
  writes it to the settings record, so it survives a reload and travels in JSON
  backups. Older backups with the retired Ivory/Linen/Bloom/Tide/Midnight
  palettes still import: Midnight becomes Dark, everything else becomes System.
- **Wallpaper.** PNG and JPG only; every other format is rejected by extension,
  MIME type, and file signature. Renewly samples the image's main colours on the
  device and offers three text styles (Neutral, Image tint, and Image ink), each
  showing its WCAG contrast in light and dark. Nothing is applied until you
  choose a style and press **Apply wallpaper**, and the image never leaves the
  device. Both mode variants are stored, so switching Light/Dark keeps text
  readable without re-analysing.

### Subscriptions

- Recurring subscriptions and one-time deals that expire.
- Custom groups such as Cars or Home, with a payment-method breakdown per group.
- One tracker per subscription type, plus a **Tracked for** owner when you pay
  for someone else's subscription of the same type.
- Monthly/yearly normalization, due-soon and overdue lists.
- Plan catalog for 26 mainstream platforms with Philippine prices, source links,
  and verification dates.
- Scheduled Android notifications that fire even when the app is closed.

### Local analyst and chat

- Answers questions such as "how much did I spend on food last month", "what is
  my balance", "will I reach my goals", "forecast my spending", and "how can I
  save more".
- Uses deterministic period summaries, category shares, a 30-day daily average,
  a least-squares trend, and goal pace math. Forecasts are straight-line
  estimates, not guarantees.
- Reads only Renewly's own IndexedDB. It makes no network requests, loads no
  remote model, sends no telemetry, and keeps chat messages in memory only.
- No training and no user profile: every answer is recomputed from the ledger
  for the current question.

## Download and install

Download the APK on the phone, tap it, and allow **Install unknown apps** for the
browser or file manager. The build is beta-signed, so it installs without the
Play Store. Android may warn that the app is from an unknown developer; that is
expected for a beta sideload.

```bash
adb install -r renewly-beta-2.5-hotfix.apk
```

### Updating from beta-2.5

Install beta-2.5-hotfix over beta-2.5. The signing key, IndexedDB schema version
3, and JSON backup format 6 are unchanged, so no uninstall or backup restore is
required. The OCR model path and parser only affect new scans; saved
transactions are not rewritten.

### Updating from beta-2.4-hotfix-2

Install beta-2.5-hotfix over beta-2.4-hotfix-2. The signing key, IndexedDB schema
version 3, and JSON backup format 6 are unchanged, so no uninstall or backup
restore is required. Receipt scans are local and no saved transaction or account
is rewritten.

### Updating from beta-2.4-hotfix

Install beta-2.4-hotfix-2 over beta-2.4-hotfix. The signing key, IndexedDB
schema version 3, and JSON backup format 6 are unchanged, so no uninstall or
backup restore is required. Cash/Other inference and the Default account
selector only change new imports; saved accounts stay as they are.

### Updating from beta-2.3

Install beta-2.4-hotfix-2 over beta-2.3. The signing key, IndexedDB schema version
3, and JSON backup format 6 are unchanged, so no uninstall or backup restore is
required. Imported account pairs are resolved when the file is read, missing
names keep their Cash or Other type, and the account check can assign one
default account to rows without an account. No saved data is rewritten.

### Updating from beta-2.2

Install beta-2.4-hotfix-2 over beta-2.2. The signing key, IndexedDB schema version
3, and JSON backup format 6 are unchanged, so no uninstall or backup restore is
required. The import account check only creates accounts you confirm.

### Updating from beta-2.1

Install beta-2.4-hotfix-2 over beta-2.1. The signing key, IndexedDB schema version
3, and all saved accounts stay in place, so no uninstall or backup restore is
required. Custom categories are added to the settings record; existing expenses
and income keep their categories.

### Updating from beta-1.5

Install beta-2.4-hotfix-2 over beta-1.5. It uses the same signing key and IndexedDB
schema version 3, so no uninstall or backup restore is required. Themes,
transfers, and custom categories use the existing settings and transaction
stores.

### Updating from beta-1.4

Install beta-2.4-hotfix-2 over beta-1.4. It uses the same signing key and the same
IndexedDB schema version 3, so no uninstall or backup restore is required. JSON
backup format 6 imports, and older format 5 backups still import.

### Updating from beta-1.3

Install beta-2.4-hotfix-2 over beta-1.3. It uses the same signing key and the same
IndexedDB schema version 3, so no uninstall or backup restore is required.
beta-2.4-hotfix-2 imports JSON backups in versions 1 through 6.

### Updating from beta-1.2-hotfix

Install beta-2.4-hotfix-2 over beta-1.2-hotfix. It uses the same rotated signing
key and the same IndexedDB schema, so no uninstall or backup restore is required.

### Updating from beta-1.2 or earlier

The signing key was rotated after the beta-1.2 audit. Android treats this as a
different signer, so it will reject an in-place update with
`INSTALL_FAILED_UPDATE_INCOMPATIBLE`. This is expected.

1. Export a JSON backup from **More → Settings**.
2. Uninstall Renewly once.
3. Install `renewly-beta-2.4-hotfix-2.apk`.
4. Restore the JSON backup.

The new certificate SHA-256 fingerprint is:

```text
33:8C:A3:F9:11:95:21:C8:3B:76:A1:75:0D:41:F5:90:E2:A3:7F:EF:6F:81:9A:C8:EC:34:56:88:A5:05:3D:E6
```

Verify it with:

```bash
apksigner verify --print-certs renewly-beta-2.4-hotfix-2.apk
```

### Updating from beta-1.1

Installing beta-2.4-hotfix-2 over beta-1.1 keeps the IndexedDB database, but the
signing key changed. Follow the one-time reinstall steps above. There is no
schema change; the import feature only adds rows through the existing expense
store.

## Run it locally

```bash
npm run serve          # http://127.0.0.1:8080
```

To test from a phone on the same network:

```bash
HOST=0.0.0.0 npm run serve
```

Chrome only offers PWA installation on HTTPS or `localhost`; for a real phone
install, use the APK above or serve `public/` over HTTPS.

## Android

The native project lives in `android/`. Capacitor copies `public/` into the app,
so the APK runs with no network and no configured server URL.

The Android system back button walks the WebView's tab history, so it returns to
the previous tab. It only closes the app when there is no earlier entry.

### Home-screen widget

Long-press the Android home screen, choose **Widgets → Renewly**, and place the
2×1 quick-add widget. Tapping it opens Renewly on the expense tracker and opens
the add-expense dialog. The widget is a native `AppWidgetProvider`; it does not
run a background service or collect data.

```bash
npm ci
npm run android:sync
npm run android:build
```

The debug APK is written to
`android/app/build/outputs/apk/debug/app-debug.apk`. Install it with
`adb install -r <apk>`, or copy it to the phone and tap it.

See [docs/ANDROID.md](docs/ANDROID.md) for SDK setup and troubleshooting.

## Data and privacy

- Storage: IndexedDB database `renewly` with `subscriptions`, `groups`,
  `paymentMethods`, `transactions`, `goals`, and `settings`. Schema version 3.
- App updates keep the database. beta-1.2-hotfix and newer use the new signing
  key; builds before the hotfix used the retired key and need the one-time
  reinstall migration.
- Receipt scanning is local: the photo is read by the bundled OCR engine in a
  Web Worker, and neither the image nor the extracted text leaves the device.
  The engine caches its English model in a separate IndexedDB store; that cache
  holds no personal data.
- Export produces a plain JSON file (format version 6). On Android the file is
  written to the app cache and handed to the system share sheet so it can be
  saved to Files, Drive, or another app; in a browser it uses the save picker or
  a normal download.
- Import accepts a file or pasted JSON and replaces all data on the device.
  Older backups still import; files written before the ledger existed simply
  have no transactions or goals.
- Subscription names, `Tracked for` labels, and group names are limited to 25
  characters. Expense descriptions are limited to 60, goal names to 40, and
  notes to 500.
- Erasing site data, clearing app storage, or uninstalling the APK deletes the
  database. Export first if you care about it.
- Interest, balances, and goals are simulations over the values you enter. They
  are not bank statements and do not connect to any bank.

## Notifications

- Android schedules one local notification per subscription per reminder day, at
  09:00 device-local time. Schedules use Android's alarm manager with
  `allowWhileIdle`, so they fire even when Renewly is closed, and the plugin
  restores pending notifications after a reboot.
- Grant the notification permission from **More → Settings → Notifications**.
  Android 13+ also asks on first use; Android 12+ may ask for alarm permission
  depending on the device.
- Reminders are rescheduled whenever subscriptions or settings change and on app
  launch. A long-closed app cannot know about data that changed elsewhere,
  because there is no server.
- The web/PWA build cannot wake itself in the background; notifications there
  only fire while the tab or installed PWA is open.

## Plan catalog

`public/data/plans.json` is the bundled catalog. It is a snapshot, not a live
feed: the app never scrapes, so prices work offline and cannot silently change.

- Prices are stored as PHP cents. Platforms that publish PHP pricing are used
  directly; USD prices are converted with the rate recorded in `fx`.
- Each plan carries a `sourceUrl` and `verifiedAt` date. The catalog UI links to
  both.
- Payment method and renewal/expiry dates are personal data, so they are not part
  of the catalog; you pick them when you add the subscription.

Refresh the catalog on a computer, not on the phone:

```bash
npm run plans:refresh -- --dry-run   # fetch sources, report drift/unreachable
npm run plans:refresh -- --fx        # refresh the USD→PHP rate
npm run plans:refresh -- --write     # record fetched fingerprints
```

## Limits

- No email, bank, or Plaid ingestion by design. Balances are only as accurate as
  the starting balance and transactions you enter.
- Interest rates are user-entered and gross of tax. Promotional tiers, missions,
  and balance caps are not modeled.
- Card designs are stylised recreations; no bank logos or card artwork are
  bundled. Each card uses its issuer's public brand colours (for example, BPI
  red, MariBank orange, GCash blue, Maya black-and-mint), with a darker finish
  for credit and a lighter one for prepaid.
- Web notifications only fire while the app is open; use the Android APK for
  closed-app reminders.
- Catalog prices are point-in-time snapshots and vary by region, plan, and
  promotions. Always confirm on the platform before paying.
- Wallpapers accept PNG and JPG only. The image is resized to at most 1600 px
  and stored in the settings record (about 2.6 MB of base64 at the cap), so
  every JSON backup carries it. Other formats are rejected before any pixels
  are read.
- Import reads selectable PDF text and PNG/JPEG statement photos with on-device
  OCR (one page per photo). Image-only PDFs are not rasterized; photograph the
  page instead. Receipts use the scan button for a single entry. Legacy `.xls`
  files must be saved as `.xlsx` or CSV. `.mbak`/`.mmbak` files must be Realbyte
  Money Manager backups with a readable `ZINOUTCOME` table. Import files are
  capped at 25 MB.
- Imported transactions are only as accurate as the statement's text and the
  account matching. Review the preview before committing; duplicate detection
  uses date, type, amount, merchant, and method and cannot catch every reworded
  merchant.
- The web app needs a modern browser with IndexedDB and, for Excel export,
  `CompressionStream`; without it the workbook is written uncompressed and still
  opens.

## Project layout

```text
public/
  index.html             app shell, bottom nav, desktop add button
  js/app.js              router, actions, dialogs, imports/exports, reminders
  js/db.js               IndexedDB backend (v3)
  js/store.js            validation, CRUD, groups, settings, subscriptions
  js/finance.js          balances, interest accrual, goals, periods
  js/insights.js         local analyst, forecasts, offline chat
  js/import.js           import orchestrator, expense/income/transfer mapping
  js/importers/          CSV, XLSX, PDF text, MMBAK/SQLite readers, limits
  js/export.js           CSV, XLSX, and PDF writers
  js/receipt.js          receipt, payslip, and transfer-note field parser
  js/ocr.js              offline Tesseract loader and image recognition
  js/backup.js           JSON backup build/validate/apply (v5)
  js/catalog.js          bundled catalog loader
  js/reminders.js        reminder occurrence computation
  js/notifications.js    Capacitor local-notification bridge
  js/views.js            view barrel
  js/views/              dashboard, expenses, goals, insights, import, cards,
                         more, appearance, subscriptions, shared helpers
  js/lib/dates.js        date, money, and cadence helpers
  js/lib/providers.js    Philippine banks, wallets, and credit providers
  js/lib/combobox.js     focused, searchable select enhancement
  js/lib/themes.js       colour mode, accent, and font resolution; migration
  tokens.css             the redesign's colour, type, space, radius, shadow
  js/lib/categories.js   expense categories, colors, icons, keywords
  js/lib/cardThemes.js   stylised PH card themes and instrument finishes
  js/lib/timezones.js    IANA zone list with current UTC offsets
  fonts/                 local WOFF2 files and @font-face rules
  data/plans.json        PH plan catalog
  vendor/tesseract/      bundled OCR engine, LSTM core, and English model
  sw.js                  offline shell cache
  styles.css             appearance-driven design system
scripts/
  serve.mjs              local static server
  refresh-plans.mjs      catalog refresh/drift report
  plans.sources.json     catalog sources
  generate-icons.mjs     icon generator
android/                 Capacitor Android project (includes QuickAddWidget)
```
