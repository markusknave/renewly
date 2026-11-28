<div align="center">

<img src="docs/readme/icon.svg" width="80" height="80" alt="Renewly app icon" />

# Renewly

**An offline money app for your phone: expenses, cards, goals, and subscriptions in one ledger.**

[![Latest release](https://img.shields.io/badge/release-v1--full-1858bf?style=flat-square)](https://github.com/markusknave/renewly/releases/latest)
[![Android 7.0+](https://img.shields.io/badge/Android-7.0%2B-3ddc84?style=flat-square&logo=android&logoColor=white)](#android)
[![Web](https://img.shields.io/badge/Web-modern%20browser-1858bf?style=flat-square)](#web)
[![Tests](https://github.com/markusknave/renewly/actions/workflows/ci.yml/badge.svg?style=flat-square)](https://github.com/markusknave/renewly/actions/workflows/ci.yml)
[![No telemetry](https://img.shields.io/badge/telemetry-none-166943?style=flat-square)](#privacy-and-limits)

No account. No server. No bank connection. Every number comes from what you enter, stored on the device.

</div>

## Screenshots

| Overview, light | Overview, dark |
| --- | --- |
| <img src="docs/screenshots/home-light.png" alt="Renewly overview in light mode" width="100%" /> | <img src="docs/screenshots/home-dark.png" alt="Renewly overview in dark mode" width="100%" /> |

| Activity | Cards and wallets |
| --- | --- |
| <img src="docs/screenshots/activity.png" alt="Renewly activity list with expenses and a transfer" width="100%" /> | <img src="docs/screenshots/cards.png" alt="Renewly card faces for BPI, GCash, and BPI Credit" width="100%" /> |

## What is Renewly

Renewly is a personal finance tracker built for a phone in the Philippines. It keeps one ledger for bank accounts, e-wallets, debit and credit cards, cash, and BNPL lines, then shows what each account holds, what you spent this month, and what renews next.

Everything runs on the device. There is no sign-in, no sync, no telemetry, and no connection to a bank. Data lives in IndexedDB and travels only when you export a JSON backup.

## Features

### One ledger for every account

- Log expenses, income, interest, and account transfers with a date, description, amount, category, notes, and payment method.
- Transfers move money between any two accounts and stay out of expense and income totals.
- Each account balance is derived from its starting balance plus income and interest, minus expenses and goal deposits, plus goal withdrawals.
- Filter by date range, type, category, account, or search text. Category pickers include a bundled icon set and custom categories.

### Cards, wallets, and interest

- Account types: bank account, e-wallet, debit card, credit card, credit or BNPL line, cash, and other.
- Provider lists cover Philippine banks, e-wallets, and credit providers, including BPI, BDO, Metrobank, UnionBank, RCBC, Security Bank, Chinabank, LANDBANK, PNB, CIMB, GCash, Maya, GoTyme, Tonik, MariBank, Netbank, UNO, Komo, DiskarTech, GrabPay, ShopeePay, Atome, BillEase, Home Credit, and more.
- Card faces use each issuer's public brand colours, with a darker finish for credit and a lighter one for prepaid.
- Set an annual rate and daily or monthly compounding. Completed months become interest rows; the current month accrues on the card balance.

### Subscriptions and goals

- Track recurring subscriptions and one-time deals with cadence, status, group, and an optional "Tracked for" owner.
- See due-soon and overdue renewals, a monthly breakdown per group, and a price snapshot for 26 platforms with Philippine pricing.
- Android reminders fire even when the app is closed.
- Goals hold a target, deadline, colour, and note. Move money in or out, and see progress, required monthly pace, and a projected finish date.

### Import, receipts, and reports

- Import CSV/TSV, Excel `.xlsx`, text PDFs, JSON, Money Manager `.mbak`/`.mmbak`, and PNG or JPG photos of bank statements.
- Statement photos are read offline. A printed running balance decides debit versus credit, and rows that do not match the balance are flagged before review.
- Missing accounts are detected before import, with a choice to create, rename, or link them. Duplicate rows are marked and excluded.
- Scan a receipt, payslip, or transfer confirmation to prefill the add dialog. The OCR engine and English model are bundled and run in a worker.
- Export the current view as CSV, styled Excel, or paginated PDF. JSON backup includes accounts, transactions, goals, subscriptions, settings, and wallpaper.

### Appearance

- System, Light, and Dark colour modes, with five accents: Blue, Violet, Green, Rose, and Graphite.
- Ten bundled fonts, all available offline.
- Optional PNG or JPG wallpaper. Renewly samples the image's main colours and offers text styles with measured contrast for both modes before you apply it.

### Local analyst

- Ask about spending, balances, goal pace, or a forecast. Answers use deterministic summaries, category shares, a 30-day average, and a least-squares trend.
- The analyst reads only Renewly's IndexedDB. It makes no network requests and keeps chat messages in memory.

## Install

### Android

1. Open the [latest release](https://github.com/markusknave/renewly/releases/latest).
2. Download `renewly-v1-full.apk`.
3. Tap the file and allow **Install unknown apps** for the browser or file manager.

With adb:

```bash
adb install -r renewly-v1-full.apk
```

Requires Android 7.0 (API 24) or newer. The APK is signed for sideloading, not published on Google Play. A 2×1 home-screen widget opens the add-expense dialog.

### Web

```bash
npm ci
npm run serve
```

Open <http://127.0.0.1:8080>. To test from a phone on the same network:

```bash
HOST=0.0.0.0 npm run serve
```

The web build stores data in the browser's IndexedDB. Installing it as a PWA requires HTTPS or localhost; for a phone install, use the APK.

### Build the Android app

```bash
npm ci
npm run android:sync
npm run android:build
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. See [docs/ANDROID.md](docs/ANDROID.md) for SDK setup and signing.

## Updating from beta to full release

The full APK uses the same package ID and signing key as the beta builds, so it installs over them without touching the local database.

1. Export a backup first from **More → Settings → Export backup**, and keep the JSON somewhere off the phone.
2. Download the full APK and install it over the installed beta build. Do not uninstall the beta first; uninstalling deletes the database.
3. Open Renewly and check the account balances and the latest transactions.

If Android reports `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, the installed build is older than the beta-1.2-hotfix key rotation. Export the backup, uninstall Renewly, install the full APK, then restore the backup from **More → Settings → Import backup**.

Web users need no migration: deploy the new files or reload the page. Data stays in the browser's IndexedDB.

## Tech stack

| Layer | Implementation |
| --- | --- |
| UI | Plain HTML, CSS custom properties, and vanilla ES modules. No framework and no build step. |
| Data | IndexedDB schema v3. JSON backup format v6. |
| Android | Capacitor 8 shell with a native `AppWidgetProvider` for the quick-add widget. |
| OCR | Tesseract.js with the English model bundled under `public/vendor/tesseract`. |
| Fonts | Ten self-hosted WOFF2 families, no remote font requests. |
| Tests | Vitest for the web modules; Robolectric for the Android shell. |
| CI | GitHub Actions runs tests, security checks, CodeQL, and the signed APK build. |
| Hosting | Static files only. No application server and no API. |

## Privacy and limits

- No account, no cloud, and no telemetry. Nothing is uploaded at runtime.
- Clearing site data, clearing app storage, or uninstalling the APK deletes the database. Export a backup first.
- Balances and interest are simulations over the values you enter. Renewly does not connect to a bank.
- Interest is gross of the 20% final tax on Philippine deposit interest.
- Web notifications fire only while the page is open. Android reminders use local notifications and work when the app is closed.
- Image-only PDFs are not read. Photograph or screenshot the page and import it as an image instead.
