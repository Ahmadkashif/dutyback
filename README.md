# Dutyback

Dutyback reads a customs entry report, finds the tariff refunds a small US importer is owed, shows the last day to act on each entry, and makes the refund file and broker letter. It doesn't file anything with customs and isn't legal advice.

![The ledger](docs/screenshots/ledger.png)

## Run it
Needs Node 24 or newer.

```sh
npm ci
npm run dev          # http://127.0.0.1:5234
```

The database is made on first start. "Try it with sample data" on the home page opens a made-up importer without an account. `npm run seed` makes a sample account you can sign in to.

For production: copy `.env.example` to `.env`, fill in what you need, then run `npm run build && npm start`, or `docker compose up --build`. `GET /api/health` answers 200 when the app and database work.

| Without this | What happens |
|---|---|
| `SMTP_URL` | Messages stay in an outbox: `npm run outbox` |
| Stripe keys | Everyone is on the free trial, and no payment page is shown |
| `CONTACT_EMAIL` | Contact page messages go to the outbox |

## Tests
```sh
npm run typecheck
npm test                       # engine, API, isolation between workspaces
npx playwright install chromium
npm run test:e2e               # laptop and phone, with accessibility checks. PW_CHANNEL=chrome uses installed Chrome
npm run eval                   # the comparison below
```

## Does the sorting work?
We wrote 42 made-up entries and worked out each answer by hand from the rules before running the program (`eval/cases.ts`). The question: how much emergency duty can be filed for today?

| Way of sorting | Right to the cent | Total it says you can file for |
|---|---|---|
| Dutyback | 42 of 42 | $8,105 (the true total) |
| Spreadsheet: add up every 9903.01 and 9903.02 row | 27 of 42 | $19,194 |
| Careful spreadsheet: the same, only open entries or liquidated within 80 days | 34 of 42 | $10,174 |

Dutyback also gets every route, last day and amount right in all 42. Read this with care: the person who wrote the cases also wrote the program, and many cases are awkward on purpose. It shows that the rules are applied as written. It doesn't show how often customs pays. No real entry data is public, and none was used.

## Changing a rule or a court date
Each date and limit is one record in `rules/rules.json`, with its source link and the day it was checked. The site shows them on "The rules we use". Change the record, set `checked` to today, run `npm test`, then build and restart.

| When this happens | Change |
|---|---|
| Customs opens filing for old entries under the class order | `class_open` to `true`. Old entries move from "Wait" to "File now" |
| The government appeals, or the time for it passes | `class_appeal`, value and text |
| The court moves a date | `class_program_by`, `class_ready_by` |
| A court settles when the two years to sue begin | `sue_years`, text |
| New quarterly interest rates | `interest_rates` |
| China tariff exclusions are extended | `rules/exclusions.json`: `through`, `checked` and the newest source. From the day after the end, the pages say that an extension can be printed late. If you look again after the end and find none, set `checked` to that day. Then the pages say plainly that they ended |

`kind` is `official` when we read the official page, and `second-hand` when we could only read someone else's account of it. Change it to `official` after a person has checked it.

## Where things are
| Folder | What |
|---|---|
| `src/engine` | The rules at work. Plain TypeScript, no framework |
| `src/product`, `src/client`, `src/app` | Screens and API |
| `src/server` | Accounts, workspaces, plans, mail, files |
| `rules` | Dated facts and exclusions |
| `migrations` | Database changes, run on start |
| `eval` | The 42 cases |
| `brand` | Logo and colours |

## Backup and restore
`npm run backup` copies the database, files and secret to `backups/<time>`. It is safe while the app runs. To restore, stop the app, put those files in `DATA_DIR`, and start it again. Test a restore before you have customers.

See `STATUS.md` for what is proven and what isn't, `docs/PRODUCT.md`, `docs/MARKET.md` and `DATA_LICENSES.md`.

## Licence

Copyright (c) 2026 Ahmad Kashif. AGPL-3.0, see `LICENSE`: if you host a changed version for others, you must share your changes. Fonts, data and packages by others keep their own licences, listed in `DATA_LICENSES.md`.
