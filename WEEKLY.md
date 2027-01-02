# Weekly refresh of the fundamentals

Prices, flows and network figures refresh by themselves each weeknight. This routine
covers what no feed can know: rules, upgrades, launches, announcements.

1. `git fetch`, bring the development branch up to date with `main`, run
   `python tools/weekly_due.py`. It lists every hand-written entry by age, the
   deadlines passed and those within 14 days.
2. Research the past seven days, in this order: passed deadlines; Ethereum upgrades
   (Glamsterdam, Hegotá, Izar) and ether against bitcoin; quantum protection (NIST,
   Bitcoin, Solana, banks); exchanges and tokenised shares; consumer apps; bank
   programmes; stablecoin and market rules; Fed, inflation, unemployment claims;
   fund flows; SharpLink and Strategy filings.
3. Keep a change only if it is dated and confirmed by an official page or two
   independent outlets. A briefing, a post or a single article is a lead, not a source.
   When sources disagree, print the range or leave the entry and say so.
4. Edit `adoption.json`, `usage.json` and `notes.json`, both languages, with the source
   and a new `as_of`. Look for what contradicts the thesis as hard as for what supports
   it, and correct older entries that the news makes wrong. Update `as_of` only on
   entries actually checked. Keep about 16 events, and close or move passed dates.
5. Never touch: `data.json`, `config.json`, `assumptions.json` (the price targets),
   `index.html`, `update.py`, or the drawings in `scenarios.json`. If ETH/BTC closes a
   week above `confirm` or falls below `void`, say that the paths need redrawing.
6. `node tools/check_pages.js` must report 0 problems. Commit and push.
7. Publish: merge `main` into the branch if it moved, check again, push the branch to
   `main` (never forced) and wait for the "update" run to succeed. If a check fails, the
   merge conflicts or the run fails, leave `main` alone and say so.
8. Notify the owner's phone, whether it was published or not, then report in under 200
   words: what changed, what was checked and did not change, what could not be confirmed.
