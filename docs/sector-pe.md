# Sector P/E page

The Sectors button next to Signals (or the link `#sectors`) shows where each of the 11 S&P 500 sectors trades against its own past and against the S&P 500 and Nasdaq-100:

1. Read the chips first: cheap, normal or expensive against the S&P 500 and against the sector's own history, at most 10 years. Both agreeing is the strong signal
2. Tick the periods in Compare with (-1Q to -10Y, several at once) to see the P/E of those dates as grey bars next to the blue bar of today
3. Pick any month in Date to see the page as it was known then, or switch on Two dates to compare two months
4. The arrow at a name shows the five largest members and Open in the Stocks table: the table is narrowed to that sector with the valuation columns. The Members chip on the toolbar removes the filter and brings your columns back
5. The zoom button at a name opens the history chart of that sector

The page reads `api/stocks/sectors.json` and nothing else. Its logic is `src/core/sectors/view.ts` (tests next to it), its browser test is `stocks-sectors-uitest.ts` of the workspace tools. Choices are kept in `localStorage` under `stocks-sectors-view` and `stocks-members-filter`, and the Clear dialog resets both
