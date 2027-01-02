# Status

Dutyback, first version. Checked January 2, 2027. Port 5234.

## Tests
- Unit and API: 343 passed, 20 files.
- Browser: 16 passed, 8 journeys on laptop and phone. One of them checks that the menu takes one row.
- `npm audit`: 0 known problems.

## Acceptance criteria
| # | Criterion (full text in `docs/PRODUCT.md`) | State | Proof |
|---|---|---|---|
| 1 | Sign-up to refund file without help | Met | `tests/e2e/journey.spec.ts`, laptop and phone |
| 2 | Columns found or matched by hand, bad rows listed | Met on made-up reports | `tests/unit/engine/import.test.ts`, browser test with odd columns. Not tried on a real report |
| 3 | 42 hand-worked cases right, comparison published | Met | `npm run eval`, `tests/unit/engine/eval.test.ts` |
| 4 | Rule, source and check date on each date | Met | Entry page, "The rules we use", letter |
| 5 | Refund file holds only ticked, claimable, checked numbers | Met | `tests/api/refunds.test.ts`, browser test. Never loaded into ACE |
| 6 | Paid money and possible money kept apart | Met | `tests/unit/engine/findings.test.ts` |
| 7 | Court facts changed in one file | Met | `rules/rules.json`, README table, test that turns `class_open` on |
| 8 | Correct, undo, delete, history | Met | API and browser tests |
| 9 | Follow a claim to payment | Met | `tests/api/refunds.test.ts` |
| 10 | Isolation, roles, limits, export, deletion | Met | `tests/api/isolation.test.ts`, `plans.test.ts`, `accounts.test.ts` |
| 11 | axe WCAG 2.1 AA, 360 and 1280 px | Met | Browser tests visit every page |
| 12 | Works with no outside key | Met | All tests run without keys |

## Check in a browser before launch
cbp.gov refused our reader, so we stopped there. A person should open the official page for each of these. Then change `kind` to `official` in `rules/rules.json` and set the source. Until then the product marks them "second-hand" on screen and in the letter.

| Rule id | What we say | Where we read it |
|---|---|---|
| `ieepa_from` | Goods entered from February 4, 2025. | [GingerControl, CAPE error decoder](https://gingercontrol.com/blog/cape-error-decoder-pillar) |
| `ieepa_to` | Customs stopped collecting them on goods entered from February 24, 2026. | [GingerControl, CAPE error decoder](https://gingercontrol.com/blog/cape-error-decoder-pillar) |
| `ieepa_codes` | Rows whose number starts 9903.01 or 9903.02, with duty above zero. | [GingerControl, CAPE error decoder](https://gingercontrol.com/blog/cape-error-decoder-pillar) |
| `cape_types_blocked` | Duty deferral (08), reconciliation (09), warehouse entries (21 and 22), temporary import bond (23) and drawback (47). For warehouse goods the withdrawal entries are claimed instead. | [GingerControl, CAPE error decoder](https://gingercontrol.com/blog/cape-error-decoder-pillar) |
| `cape_protest_block` | Customs rejects entries that have an open or suspended protest. | [GingerControl, CAPE error decoder](https://gingercontrol.com/blog/cape-error-decoder-pillar) |
| `cape_drawback_block` | Customs rejects entries that are on a drawback claim. | [GingerControl, CAPE error decoder](https://gingercontrol.com/blog/cape-error-decoder-pillar) |
| `cape_locked` | Once a declaration is accepted it can't be changed or withdrawn, and other corrections wait until customs liquidates the entry. Fix other mistakes on the entry first. | [SKU.io, CAPE declaration guide](https://www.sku.io/cape-declaration/) |
| `cape_file` | A CSV with one column titled Entry Number, 11 characters each, no repeats, at most 9,999 rows. | [SKU.io, CAPE declaration guide](https://www.sku.io/cape-declaration/) |
| `cape_pay_days` | Customs says about 60 to 90 days after it accepts a declaration. Entries on hold wait until they liquidate. | [es-003.com, CAPE errors](https://es-003.com/cape-errors-guide) |
| `cape_offset` | Unpaid customs bills, and other corrections on the same entry, can make the refund smaller. | [es-003.com](https://es-003.com/) |

Also second-hand, not in that file:
- The report is called ES-003, and its column names. Both come from guides. A real report must be tried.
- The rejection messages in "What customs said", and our advice for each.
- That the exclusion heading 9903.88.69 covers each listed tariff number the way we match it. We match on the tariff number and list, and always ask a person to compare the wording.

## China tariff exclusions
All 178 end on January 9, 2027. On January 2, 2027 we looked for a longer date and found none: the Federal Register has nothing on them after 91 FR 72610 of November 10, 2026, and nothing is waiting to be printed. The last four extensions were printed from one to five days after the old end date, so look again every few days until January 15. README says what to change.

The pages work out their words from the day of each visit, so nobody has to change them on January 10. From then on the home page and "The rules we use" say that the last exclusions ended by the notices we have read, and that an extension can be printed a few days late. Once `checked` in `rules/exclusions.json` is a day after the end, they say plainly that the exclusions ended. Goods entered before the end keep their finding. For goods entered after it, while nobody has looked since the end, the entry shows a question and no sum: was the exclusion extended? `tests/unit/engine/words.test.ts` checks this on dates before and after.

## Whose importer number
A report can name more than one importer, most often a courier. While the workspace has no number of its own and the report names more than one, nothing counts as money to file. The ledger asks "Which importer number is yours?" and lists the numbers. Days that run out, such as the 80 days for the emergency tariffs, still show. With one number in the report, its entries count and the ledger says that the number was taken as yours. An entry without any importer number counts as yours too. `tests/unit/engine/importers.test.ts` checks this.

## Forced-labor tariffs of July 24, 2026
They have their own group: 9903.05.20 to 9903.05.84, read in the notice (91 FR 47318) on January 1, 2027. 9903.05.85 to 9903.06.21 are exemptions and show as "Other special tariff".

This duty is in no refund sum:
- Drawback: customs wrote on August 18, 2026 that it can be claimed back (CSMS 69567203). We show that as a note beside a drawback item.
- USMCA: goods that enter free under USMCA don't pay it. Whether a claim made after import brings it back is not in the notice or in customs' guidance (CSMS 69326983). We show it as a question for the broker.
- CAFTA-DR: the notice frees textiles and clothing of six countries that enter free under that agreement. We ask the same question for goods of tariff chapters 50 to 63. The notice points to a list in the tariff schedule that we could not open. It may name a few goods of other chapters, such as textile bags. We don't ask about those.

When an entry has no other duty to claim, the same words are on its page. They are not in the ledger list or the letter.

## Other special tariffs
On January 1, 2027 we searched the Federal Register for every notice since January 2025 that adds special tariff numbers, and read the numbers and the drawback clause in each one. Ten groups came out of it. They are in `rules/rules.json`, each with its source: `s232_metals`, `s232_autos`, `s232_wood`, `s232_chips`, `s232_medicine`, `s232_solar`, `s232_drones`, `s203_quartz`, `s301_brazil` and `s301_nicaragua`. None of them is in a refund sum. Beside a drawback item we say for each one whether drawback covers it, by the entry date.

- Where every number we read under the same six digits belongs to one tariff, the group takes all of them, so a new number for that tariff is found too. Where tariffs share their first digits, the group takes only the numbers in the notice.
- The notices for quartz surfaces, Nicaragua and the 2026 surcharge say nothing about drawback. We say that, and send people to a drawback broker.
- Nicaragua's tariff was zero in 2026 and is 10 percent from January 1, 2027. Goods that originate under CAFTA-DR don't pay it. We don't ask yet whether a late claim brings it back.
- The proclamations on critical minerals, aircraft, wind turbines and robotics only order talks. They add no tariff numbers.

These still show as "Other special tariff", because we have not read a notice for them:
- Older tariffs with no notice since 2025, such as the solar safeguard (numbers starting 9903.45.2) and the higher rates on goods of Russia (9903.90).
- Exemptions that add no duty, such as 9903.05.02 to 9903.05.09, 9903.05.85 to 9903.06.21, and the aircraft numbers starting 9903.96.
- Farm safeguards (starting 9904) and temporary changes by Congress (9901 and 9902).

## Not proven
- Whether ACE limits the time that one ES-003 report can cover. We found no official limit, and one guide uses more than a year. Help says to load the report in parts if it is too big to run.
- In which time zone a customs deadline ends. None of our rules or their notes says it. So days left, and whether a deadline has passed, count from the later of today in the workspace and today in New York (`src/product/count-day.ts`). A user in Los Angeles sees a deadline close at 9 pm on its last day. Dates on letters, packs and claims go by the workspace's day. The page "The rules we use" says this too.
- The refund file has never been loaded into ACE, and no real report has been read.
- Stripe: the code follows the shared kit and its tests use a stand-in. No real payment was made.
- Mail: messages go to the outbox. No mail server was tried.
- Docker: the image was built and run on one computer, with the health check and sample working. It was not deployed anywhere.
- No importer or broker has used it.
- Interest is an estimate. It uses the published quarterly rates, and customs works out the final sum.

## Needs a lawyer
`src/app/privacy/page.tsx` and `src/app/terms/page.tsx` are drafts and say so in the code. Also the wording on protests, the class order, and "not a customs broker".

## The owner must supply
Web address, mail server, contact address, Stripe keys and two prices ($49 and $149 a month), a broker's view of the letter, a lawyer's review, and one real report with permission.

## Changes to the shared kit's tests
The kit's tests used notes, which this product doesn't have. They now use entries. In `tests/api/isolation.test.ts` only the lines about notes changed, and `isolation-cases.ts` covers all the new tables. `tests/unit/kit.test.ts` and `plans.test.ts` use this product's plans.

## Sample workspace
Every screen has something in it: the ledger, two loaded reports, two packs to download (one already sent, with one refund paid and one late), files and history. `tests/api/sample.test.ts` checks this.

The same test checks that each sample line has every special tariff that was in force on its entry date, at the right rate, and no other. The dates and rates come from Federal Register notices, for China, Mexico and Vietnam. The ordinary rates come from the US tariff schedule to the Korea agreement on trade.gov, which is older than the entries. The official tariff schedule at hts.usitc.gov refused our reader. Someone should open it and check these for the sample:
- The ordinary rates: 9.1% for 6302.60.0020, 7% for 4202.92.0807, 6% for 9405.21.6010, 16.5% for 6109.10.0012, and free for 9401.69.6001, 9403.99.5005 and 9503.00.0073.
- The last two digits of each goods number.
- That China list 3 still covers desk lamps and crib liners. It names them by their numbers from before 2022, 9405.20.60 and 9403.90.60.

The sample shows less to file than a new account with the same report, because two of its entries are claimed already. The ledger says so, with both sums. `tests/api/sample.test.ts` compares the two.

Customs closes an entry within a year, unless it extends it. The emergency tariffs ended on February 23, 2026, so entries that paid them can't keep moving with today. The story follows the date by itself. The entries that wait for a claim are ones that customs extended and closed a short while ago, and the others closed at the end of their year. The test checks this on days through November 30, 2029. After that, entries would close more than four years after they were entered, which the law doesn't allow, and the sample needs a new story.

## No share links
`src/product/shares.ts` is empty on purpose. The papers hold money and importer numbers, so they are downloaded and sent by the user, not opened by a link.

## Speed
Lighthouse 13 on the production build, on one computer. Performance on mobile: home 97, how it works 99, pricing 91. On desktop: 100 for all three. Accessibility, best practices and search are 100 on each. The home page sends 259 KB on a phone. On a laptop it is 302 KB without pictures, and 53 KB of that is other pages fetched early for faster clicks.
