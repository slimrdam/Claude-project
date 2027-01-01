# The debasement trade

An eight-part investment thesis published as a live dashboard app on GitHub Pages.
Every figure that can refresh itself does; everything else carries a visible date.

**https://slimrdam.github.io/Claude-project/**

## The eight parts

| | Page | What it argues |
|---|---|---|
| 00 | `index.html` | Home. Sets the scene, live tickers, routes into the argument. |
| 01 | `thesis.html` | The case: euro debasement against what the Ethereum network actually settles. |
| 02 | `allocation.html` | How much. A hypothetical €100,000 portfolio, fully editable. |
| 03 | `adoption.html` | Adoption, in five views (`#case`, `#uses`, `#banks`, `#signals`, `#dates`): the two narratives with evidence on both sides; fees, market shares, eleven uses and who holds the ether; 24 bank programmes and the actors behind them; 19 signals rated by published rules and a relative-value simulator; dates and news. |
| 04 | `path.html` | The path. ETH and BTC scenario paths to December 2030, with the drawdowns. |
| 05 | `sentiment.html` | Price against the Crypto Fear & Greed Index, daily since February 2018. |
| 06 | `sbet.html` | Treasury companies: how they are financed and what the market pays for them. |
| 07 | `case.html` | SharpLink (SBET) priced against the ether on its balance sheet. |
| 08 | `strategy.html` | Strategy: MSTR, STRC, and what would force a sale. |

Shared code lives in `assets/`: `app.css` (one dark design system), `i18n.js`
(the full FR/EN dictionary), `shell.js` (nav, language toggle, formatting, data
loading), and one script per page.

## Language

Full French/English toggle in the header, on every page, including generated
chart labels and numbers. French is the default; the choice is remembered in the
reader's browser. Both dictionaries are checked for key parity — a missing key
falls back to English and logs rather than rendering blank.

## Where the numbers come from

**Refreshed automatically** by `update.py` into `data.json`, run by GitHub Actions:

| Figure | Source |
|---|---|
| SBET daily close and volume | stockanalysis.com, Nasdaq fallback |
| ETH and BTC daily closes | CoinGecko |
| EUR/USD, euro-area inflation, purchasing power lost since 2000 | European Central Bank Data Portal |
| Stablecoin float and DeFi TVL by chain | DefiLlama |
| Fear & Greed latest reading | alternative.me |
| Fear & Greed full history and 8 years of daily prices | fetched live in the browser on the sentiment page, refreshed every 5 minutes |

**Also refreshed automatically**, by `tracker.py` into `tracker.json`. It never
fails the job: a source that is down keeps its previous value and is listed in
the file's `stale` field.

| Figure | Source |
|---|---|
| Market values and supply, treasury holdings | CoinGecko |
| Stablecoins, DeFi, fees, x402 agent payments | DefiLlama |
| Staked ether, issuance, base fee | ultrasound.money |
| Active addresses and transactions, with layer twos | growthepie |
| US spot fund flows | Farside |
| Strategy's bitcoin, debt, preferred shares, dollar reserve | strategy.com |
| Fed target range, Treasury yields | New York Fed, US Treasury |
| Bitcoin's average purchase price | bitcoin-data.com |
| Layer-two fees, rent paid to Ethereum | growthepie |
| Ether issued and burned, block size | ultrasound.money, a public node |
| Bank and payment tokens in circulation | DefiLlama, by token |
| Deposits per application, Polymarket volume | DefiLlama |
| Tokenised shares, value of the 500 largest | CoinGecko |
| Robinhood Chain trading, 30 days | DefiLlama |
| ETH/BTC weekly closes, 200-day and 200-week averages | Binance public archive |
| Euro-area inflation | Eurostat |
| Status line of the main upgrade proposals | ethereum/EIPs, bitcoin/bips |

`shell.js` merges it over `data.json` when a page loads (`enrich`). Inflation is
the case that matters: the ECB series `update.py` reads ended in December 2025,
when Eurostat changed its classification, so the newer Eurostat reading replaces it.

The `update.py` market feeds are **non-fatal**: if the ECB or DefiLlama is down, the run
keeps the previous value, records it in `market.stale`, and the app shows a
banner. Only the SBET and crypto price feeds can fail the job, because those are
what the dashboard is actually for.

**Maintained by hand** — no free API publishes these reliably:

| File | What |
|---|---|
| `config.json` | SharpLink's ether held and share count, from company filings. Staleness banner after 30 days. |
| `assumptions.json` | The canonical price targets every page reads, so they cannot drift apart. |
| `notes.json` | Editorial: allocator quotes, forecasts, treasury companies, ETH/BTC historical averages. Each block carries its own `as_of`. |
| `adoption.json` | Editorial half of the adoption page: targets, evidence, events, calendar, with sources. Shown as soon as it is published. |
| `usage.json` | The adoption page's uses, bank programmes, actors and a few dated figures, with sources. |
| `scenarios.json` | The drawn scenario paths. Illustrative, not forecasts. |

Do not edit `data.json` — it is generated, and it carries history further back
than CoinGecko's free window reaches.

### Keeping the adoption page current

Three speeds, one rule: nothing goes stale unannounced.

1. **Nightly, no hands.** Every amount a free feed publishes. A bank token still to
   be listed (EURQI, JPMD, SOFIUSD) appears by itself once DefiLlama counts it.
2. **Worked out from the rows.** Programme counts per network, the calendar, the
   launch feed and the supply split are computed from `usage.json` and
   `adoption.json`. A programme is written once and shows up in each place.
3. **By hand, when flagged.** `tracker.py` lists in `tracker.json > review` every
   deadline that has passed and every entry older than 45 days. The run's summary
   shows a warning, the page footnote gives the count, and passed deadlines move to
   "outcome to confirm" by the reader's own clock.

The Access view reads `venues` (exchange hours, and the network of each tokenised
market) and `apps` from `usage.json`. When an exchange names public Ethereum, set its
`rail` to `public`: the count at the top of the view follows. `hours` is the open time
in a normal week, out of 168.

To settle a flagged programme or venue in `usage.json`: if it launched, set `state` to `live`,
add `launch` (YYYY-MM-DD) and drop the step from `next`; if it slipped, change
`next[].to` and its label. Either way, update `as_of`. For a calendar row in
`adoption.json`, set `"closed": true` or move it to `events`.

`reach` in `uses` (lock, fees, little, none) and the order of the actor groups are
judgements. They replace the numerical scores of the source paper, which had no
published method.

The weekly routine for these entries is in `WEEKLY.md`.

## The scenario paths

`scenarios.json` holds 49 monthly points per asset per case, December 2026 to
December 2030, written by `node tools/draw_paths.js <eth> <btc> <date>` from a
few waypoints per path. Two things are drawn, bitcoin and ETH/BTC; ether is their
product. `ratio` holds the resistance line and the levels the page watches: a weekly
close above `confirm` confirms the December 2026 break, a ratio under `void` cancels
the assumption, and the page then says both routes have to be redrawn. The 2030 targets come from `assumptions.json`. `previous`
keeps the outgoing drawing's anchor and expectation, and the page states how it fared.

These are drawings, not predictions. Live spot is plotted over them and the page
states how far price has drifted from the anchor it was drawn at. Past 25% drift
it says so in a banner — that is the signal to re-author the early months.

## Schedule

`15 22 * * 1-5`: 22:15 UTC, Monday to Friday, about two hours after the US close.

The job commits `data.json` and `tracker.json` on every run even when nothing moved. That is
deliberate: GitHub disables scheduled workflows after 60 days of repository
inactivity, and a daily commit keeps the cron alive.

## Setting it up elsewhere

1. Push these files to a **public** repository.
2. **Settings → Pages → Source: GitHub Actions.** Once, by hand — GitHub refuses
   the create-a-Pages-site API call from a workflow token, so `configure-pages`
   with `enablement: true` cannot do it for you the first time.
3. **Actions → Refresh dashboard → Run workflow.**

Not investment advice. Digital assets can lose all of their value.
