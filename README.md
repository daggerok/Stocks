# Stocks

Rank every stock of Nasdaq, NYSE and Cboe on the numbers a long-term holder cares about, tick stocks into a Watchlist and open a page per stock. A client-side app (Bun, Parcel, Tailwind CSS 4) that reads a static feed built from SEC EDGAR and Yahoo Finance. Live: <https://daggerok.github.io/Stocks/>

<!-- toc -->
<a id="toc"></a>

**Оглавление**

- [User guide](#user-guide)
- [Features](#features)
- [Возможности](#vozmozhnosti)
- [Using Bun](#using-bun)
- [Updating the static Stocks data](#updating-the-static-stocks-data)
- [TypeScript and verification](#typescript-and-verification)
- [Exchanges table](#exchanges-table)
- [Sibling applications](#sibling-applications)
- [License](#license)
<!-- /toc -->

<a id="user-guide"></a>
## User guide

1. Open the live site. The table lists every stock; type in the search box, pick Exchanges and Sectors, sort by a column header
2. Type a filter under a column header. A space means AND, a comma means OR, `!` means NOT, `?` matches an empty value

| Column type | Filter examples |
| --- | --- |
| Text | `bank`, `"two words"`, `!bank`, `=exact`, `^starts`, `ends$`, `/regex/`, `tech, health` |
| Number, percentage, money | `>10`, `>=10 <50`, `10..50`, `..50`, `10..`, `>1B` (suffixes K M B T) |
| Date | `>2024-06-01`, `2024`, `2024-06`, `2024-01..2024-06`, `-7d..`, `-1y` |

3. The badge in a header shows the column type: click to change it, Shift+click to detect it again
4. Tick Use to put a stock into the Watchlist tab; a ticker opens its page with statements, charts, peers, DCF and similar stocks
5. The `☰` menu copies tickers, exports .csv and .txt, edits the Blacklist and resets the page with Clear. `EN` and `RU` switch the language, the theme button cycles light, dark and system. Choices are kept in the browser

### Screener and compounders

Press 🔍 at the right end of the toolbar to show the Screener. Click a preset chip to use it, `¬` to exclude it, `▾` to see how many stocks are left after each condition. `Compounder quality 10Y` needs ten business conditions (ROIC, 5-year revenue, EPS and FCF growth, FCF margin, capex share, operating margin, cash conversion, the worst revenue year of 10); `Compounder allowed by own history 10Y` adds a price check (P/E and P/FCF not above 25, or always this expensive, or falling while the business grows). The `Buy:` columns show an integer from -3 (worst) to +3 (best); hover a header for its formula

### Sector P/E

The Sectors button (or `#sectors`) shows where each of the 11 S&P 500 sectors trades against its own past and against the S&P 500 and Nasdaq-100. Read the chips first: cheap, normal or expensive against both. Tick periods in Compare with to see older P/E as grey bars, pick a month in Date or switch on Two dates. The arrow at a name opens its five largest members and Open in the Stocks table

[к оглавлению](#toc)

<a id="features"></a>
## Features

**Catalog table**
- Every stock of Nasdaq, NYSE and Cboe in one searchable table, with the count of stocks shown at the top
- Search box with filter suggestions and search examples
- Exchanges and Sectors pickers, and Hide stale to drop stocks whose prices are older than a chosen number of days
- Columns menu to show or hide any column, with search, All, Clear, Toggle and Reset
- Filter row under the headers: text, number, percentage, money, date and time filters with ranges, AND, OR and NOT
- Column type badge: click to change the type, Shift+click to detect it again
- Sticky # numbers the rows by their rank in the sorted table
- Sort by any column, with column tooltips that explain each metric
- Metrics: dividends and growth, payout, valuation multiples, margins, ROIC, debt and liquidity, growth rates, momentum from 1 day to 52 weeks, price and total returns up to 10 years

**Selection and Watchlist**
- Use checkbox to tick stocks into the Watchlist tab
- Detail tabs per ticked stock: Overview, Fundamentals, Dividends and History
- Blacklist to hide stocks from the catalog, with add, remove and clear
- Copy Tickers, Export .csv and Export .txt of the filtered rows, with the rank column first
- Clear dialog to reset chosen parts of the page to the first-visit view

**Screener**
- Preset chips with AND and OR modes, NOT, refinement chips and chip pickers for horizon, benchmark and level
- Compounder presets (Compounder quality 10Y and Compounder allowed by own history 10Y) with their Buy columns
- Condition editor with a funnel that shows how many stocks are left after each condition
- Own presets: save, export, import and copy a link
- Peer groups editor with export and import
- Scores, archetype, status, Why and flags for every stock, with Buy criteria from -3 to +3

**Ticker page**
- Overview with key figures, scores, status, Why and flags
- Embedded SEC charts in four tabs: Income Statement, Cash Flow, Balance Sheet and Per Share and Other
- Statements: income, balance sheet and cash flow for up to five years plus TTM
- Long-run charts of revenue, income, cash flow and margins
- Peers comparison
- DCF with bear, base and bull scenarios, margin of safety, and export and import of inputs
- Similar stocks on four metric groups, with Add to peer group and Make a filter

**Signals**
- What changed since the last data run: stocks entering or leaving a preset, flags, status, archetype and score changes, filtered by date and type

**Sector P/E**
- P/E of the 11 sectors against the S&P 500, the Nasdaq-100 and their own history
- Compare with older periods, pick a month or two dates, and open a history chart per sector
- Open a sector in the Stocks table

**Page**
- Guide with every metric, its formula and how the screener works, with search
- English and Russian switch
- Light, dark and system theme
- Choices are remembered in the browser

**Data and automation**
- Static feed from SEC EDGAR and Yahoo Finance, updated on a schedule by GitHub Actions
- Local updater with controls for batch size, pacing, tickers, exchanges, ranges and more
- Your own ticker list marks and refreshes your stocks first
- Published scores, criteria, signals and sector P/E files for other apps

[к оглавлению](#toc)

<a id="vozmozhnosti"></a>
## Возможности

**Таблица каталога**
- Все акции Nasdaq, NYSE и Cboe в одной таблице с поиском, количество акций показано вверху
- Строка поиска с подсказками фильтров и примерами запросов
- Выбор бирж и секторов, и Hide stale, чтобы скрыть акции с ценами старше выбранного числа дней
- Меню Columns: показать или скрыть любую колонку, с поиском, All, Clear, Toggle и Reset
- Строка фильтров под заголовками: текст, число, процент, деньги, дата и время, диапазоны, И, ИЛИ и НЕ
- Бейдж типа колонки: клик меняет тип, Shift+клик снова определяет его сам
- Sticky # нумерует строки по месту в отсортированной таблице
- Сортировка по любой колонке, подсказки к колонкам объясняют каждую метрику
- Метрики: дивиденды и их рост, payout, мультипликаторы, маржа, ROIC, долг и ликвидность, темпы роста, импульс от 1 дня до 52 недель, ценовая и полная доходность до 10 лет

**Выбор и Watchlist**
- Флажок Use добавляет акцию во вкладку Watchlist
- Вкладки по каждой отмеченной акции: Overview, Fundamentals, Dividends и History
- Чёрный список скрывает акции из каталога: добавить, убрать, очистить
- Copy Tickers, Export .csv и Export .txt для отфильтрованных строк, колонка с рангом первая
- Диалог Clear сбрасывает выбранные части страницы к виду первого визита

**Скринер**
- Чипы пресетов с режимами И и ИЛИ, НЕ, уточняющие чипы и выбор горизонта, бенчмарка и уровня на чипе
- Пресеты компаундеров (Compounder quality 10Y и Compounder allowed by own history 10Y) с колонками Buy
- Редактор условий с воронкой: сколько акций остаётся после каждого условия
- Свои пресеты: сохранить, экспортировать, импортировать и скопировать ссылку
- Редактор групп аналогов с экспортом и импортом
- Оценки, архетип, статус, Why и флаги для каждой акции, а также критерии покупки от -3 до +3

**Страница акции**
- Overview: ключевые цифры, оценки, статус, Why и флаги
- Встроенные графики SEC в четырёх вкладках: Income Statement, Cash Flow, Balance Sheet и Per Share and Other
- Отчёты: доходы, баланс и денежный поток до пяти лет плюс TTM
- Длинные графики выручки, прибыли, денежного потока и маржи
- Сравнение с аналогами
- DCF со сценариями bear, base и bull, запасом прочности, экспортом и импортом вводных
- Похожие акции по четырём группам метрик, с Add to peer group и Make a filter

**Сигналы**
- Что изменилось с прошлого обновления данных: акции вошли в пресет или вышли из него, флаги, статус, архетип и изменения оценок, с фильтрами по дате и типу

**P/E секторов**
- P/E 11 секторов в сравнении с S&P 500, Nasdaq-100 и собственной историей
- Сравнение со старыми периодами, выбор месяца или двух дат, график истории по каждому сектору
- Открыть сектор в таблице Stocks

**Страница**
- Guide: каждая метрика, её формула и как работает скринер, с поиском
- Переключатель английского и русского
- Светлая, тёмная и системная тема
- Выбор запоминается в браузере

**Данные и автоматизация**
- Статичная лента из SEC EDGAR и Yahoo Finance, обновляется по расписанию через GitHub Actions
- Локальный обновлятор с настройками размера пачки, темпа, тикеров, бирж, диапазонов и другого
- Ваш список тикеров отмечает ваши акции и обновляет их первыми
- Публикуются файлы оценок, критериев, сигналов и P/E секторов для других приложений

[к оглавлению](#toc)

<a id="using-bun"></a>
## Using Bun

```bash
bunx degit daggerok/Stocks#main ./12345 && cd $_
bun install
./scripts/update-data.ts --restore-from
bun run serve
open http://0:1234
```

`api/stocks` is not in git: `--restore-from` downloads the published feed once; without it the app builds and shows an empty catalog. `bun run serve` is the Parcel dev server, `bun run build` writes the production site to `dist` and `bun run build-github-pages` does the same for the `/Stocks/` public URL

[к оглавлению](#toc)

<a id="updating-the-static-stocks-data"></a>
## Updating the static Stocks data

```bash
bun test
./scripts/update-data.ts
```

`./scripts/update-data.ts -h` prints every setting with its default. The feed is not in git (`api/stocks/` is ignored): a data run restores it from the published site, updates it and publishes it

- `./scripts/update-data.ts --restore-from` fills an empty `api/stocks` from the site; `-y` replaces an existing one
- `--signals` also writes what changed since the last run; `--prune` removes folders of delisted stocks; `--publish` (or `bun run publish-local`) builds the site and force-pushes `dist` to the `gh-pages` branch as one commit, refusing an empty feed
- The GitHub workflow runs every workday at 8:09, 12:13, 16:23 and 22:14 New York time and by hand: restore, update, compare the feed digest with the published one, then build and publish only when it differs. A push to `main` builds and publishes the site the same way
- `scripts/All.txt` (or `All.csv`) is the owner's watchlist: it marks `isMine` and goes first in every full run, it never narrows the feed

### Data sources

- Universe: the SEC company tickers table, Nasdaq, NYSE and Cboe rows only
- Fundamentals: SEC EDGAR XBRL companyfacts (10 fiscal years, 40 quarters, TTM); foreign issuers from 20-F and 40-F, converted to USD; Yahoo fundamentals fill the gaps
- Prices, dividends, returns: Yahoo Finance chart API; market cap, forward valuation, sector and analyst estimates: Yahoo quoteSummary

### Metrics and caveats

Every stock has a `metrics` object, and every metric is a table column: valuation, dividends, growth, margins, balance sheet, SEC TTM, own valuation, performance, total return, price and swings. Hover a header for the formula

- Percent values are plain numbers (`12.5` is 12.5%), money is USD, an unavailable value is empty and never `0`
- Growth, margins and balance ratios describe the latest fiscal year of the 10-K; the quarter metrics use the SEC TTM
- Banks, insurers and issuers without operating income or capex have those metrics empty; an annual-only TTM older than 12 months has no multiples
- Share classes (GOOG and GOOGL) share fundamentals and differ in market data; NYSE Arca stocks, ETFs and funds are not covered
- Price history is month-end rows plus daily rows for the last 31 days; `ranges.json`, `candles.json`, `scores.json`, `signals.json` and `sectors.json` sit next to `index.json`

### Update controls

Defaults live in `scripts/update-data.config.json`; an environment variable overrides them, in the workflow the inputs and the `advanced` JSON do. Invalid values are errors

| Control | Default | Meaning |
| --- | --: | --- |
| `MAX_FETCHES` | `0` (all) | Stop after that many stocks; the next run continues after the saved cursor |
| `REQUEST_SLEEP` | `1` | Seconds between request starts of one worker lane; `0` turns pacing off |
| `CONCURRENCY` | `24` | Parallel workers, bound by the SEC gate of 8 requests per second |
| `MAX_RETRIES` | `2` | Integer >= 1; network errors and HTTP 403, 408, 425, 429 and 5xx are retried |
| `EXCHANGES` | `Nasdaq,NYSE,CBOE` | Listing exchanges to include |
| `TICKERS` | empty (all) | Ticker allowlist; a run with it never moves the cursor |
| `MARKET_CAP` | `:` | Market cap range in USD, bounds may use `K`, `M`, `B`, `T`, for example `10B:` |
| `DIVIDEND_YIELD` | `:` | Dividend-yield range in % |
| `HISTORY_RANGE` | `max` | Yahoo chart range (`max`, `10y`, `5y`, ...) |
| `HISTORY_PAGE_SIZE` | `1000` | Rows in each history JSON page |
| `SKIP_YAHOO` | `false` | Keep published market data while refreshing SEC fundamentals |
| `SEC_UA` | required | SEC User-Agent with your contact (`<your name> <your email>`): the environment variable, else the line of `~/.config/daggerok/sec-ua`; never in a repo file. A data run without it stops before any request |
| `VERBOSE` | `false` | Print per-stock retry and fallback notices |
| `USE_SYSTEM_CA` | `auto` | `auto` restarts once with `--use-system-ca` on an untrusted-certificate error; set through `advanced` or the environment |
| `PERFORMANCE_1D` to `PERFORMANCE_10Y` | `:` | Price change ranges in % (the windows of the `perf*` metrics) |
| `TOTAL_RETURN_YTD`, `_1Y`, `_3Y`, `_5Y`, `_10Y` | `:` | Total return ranges in % |

Filters combine with AND, and a stock without a value for an active range does not match. Filtered runs never shrink the feed: unselected or failed stocks keep their published data; only a stock gone from the SEC table with no price for 60 days is dropped

### Examples

```bash
TICKERS="AAPL MSFT JPM XOM" ./scripts/update-data.ts
MAX_FETCHES=500 ./scripts/update-data.ts
MARKET_CAP="10B:" ./scripts/update-data.ts
DIVIDEND_YIELD="2:" TOTAL_RETURN_5Y="50:" ./scripts/update-data.ts
SKIP_YAHOO=true ./scripts/update-data.ts
./scripts/update-data.ts --signals   # the update, then api/stocks/signals.json against the index before the run
```

[к оглавлению](#toc)

<a id="typescript-and-verification"></a>
## TypeScript and verification

The app is in `src/` (Parcel build into `dist`); `src/core/` is the UI-independent core (i18n, metrics registry, scoring, screener engine and its panel, signals, DCF, similar stocks) with tests next to the code. The ETFs hub mounts the same screener panel as a git dependency. `user-data/` holds public presets, peer groups and DCF inputs

Verification before every publish:

```bash
bun install --frozen-lockfile
bun test
bun build --target=bun scripts/update-data.ts --outfile=/dev/null
git diff --check
```

[к оглавлению](#toc)

<a id="exchanges-table"></a>
## Exchanges table

| Exchange | Where to get the data |
| --- | --- |
| **Nasdaq** | [sec.gov company tickers](https://www.sec.gov/files/company_tickers_exchange.json) \| [Stocks](https://daggerok.github.io/Stocks/) |
| **NYSE** | [sec.gov company tickers](https://www.sec.gov/files/company_tickers_exchange.json) \| [Stocks](https://daggerok.github.io/Stocks/) |
| **Cboe** | [sec.gov company tickers](https://www.sec.gov/files/company_tickers_exchange.json) \| [Stocks](https://daggerok.github.io/Stocks/) |

[к оглавлению](#toc)

<a id="sibling-applications"></a>
## Sibling applications

| Application | Data provider | Repository |
| --- | --- | --- |
| ETFs | The generated `./api/<slug>` static feeds of the 29 ETF brand repositories (issuer pages, SEC EDGAR N-PORT-P and Yahoo Finance) | [ETFs](https://github.com/daggerok/ETFs) |

[к оглавлению](#toc)

<a id="license"></a>
## License

[MIT - same as all sibling repositories.](./LICENSE)

This is an independent, unofficial tool; it is not affiliated with, endorsed by, or sponsored by Nasdaq, NYSE, Cboe, the U.S. Securities and Exchange Commission, Yahoo or any listed company. All trademarks, company names and tickers referenced here are the property of their respective owners. All data is reproduced from public SEC EDGAR filings and Yahoo Finance for research purposes; nothing here is investment advice

[к оглавлению](#toc)
