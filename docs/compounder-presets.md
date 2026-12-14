# Compounder presets

How to find stocks with a long record of quality and a price the own 10 years allow:

1. Open <https://daggerok.github.io/Stocks/> and press 🔍 at the right end of the toolbar to show the Screener
2. Click the chip `Compounder quality 10Y`: ten business conditions (ROIC, 5-year revenue, EPS and FCF growth, FCF margin, capex share, operating margin, cash conversion, the worst revenue year of 10)
3. Click `Compounder allowed by own history 10Y` instead to add the price check: P/E and P/FCF not above 25, or always this expensive, or falling while the business grows (`Buy: Own 10Y history rule` is 0 or more)
4. `▾` on a chip shows the funnel: how many stocks are left after each condition
5. The columns `Buy: P/E by own 10Y rule` and the other eight `Buy:` compounder columns show the integer (-3 worst to +3 best), the value columns (`P/E on SEC 12 months`, `P/E percentile in 10 years`, `CapEx to operating cash flow 5Y`, `Worst revenue year in 10Y` and the rest) the numbers behind it; hover a header for the formula

These measures are not in the feed: the page reads them from the data repo [compounders-scores](https://github.com/daggerok/compounders-scores) (<https://daggerok.github.io/compounders-scores/api/index.json>, parts `values` and `levels`, about 1.1 MB) and merges them into every row once it answers. Until then, or when it does not answer, those columns are empty and both presets list nothing, with the missing fields named in the funnel; the rest of the page works as before. Locally (`bun run serve`) the page tries `../compounders-scores/api/` next to it first and then the published site; `?api=remote` or `?api=local` picks one, as for the feed
