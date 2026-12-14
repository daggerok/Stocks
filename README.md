# Stocks

Rank every stock of Nasdaq, NYSE and Cboe on the numbers a long-term holder cares about, tick stocks into a Watchlist and open a page per stock. A client-side app (Bun, Parcel, Tailwind CSS 4) that reads a static feed built from SEC EDGAR and Yahoo Finance. Live: <https://daggerok.github.io/Stocks/>

## Using Bun

```bash
bunx degit daggerok/Stocks#main ./12345 && cd $_
bun install
./scripts/update-data.ts --restore-from
bun run serve
open http://0:1234
```

`api/stocks` is not in git: `./scripts/update-data.ts --restore-from` downloads the published feed from <https://daggerok.github.io/Stocks/api/stocks/> into an empty `api/stocks` once (see [Publishing](docs/updating-data.md#publishing)). Without it the app builds and shows an empty catalog

`bun run serve` is the Parcel dev server (it copies `api/`, the base presets `src/core/screener/presets`, `user-data/` and the scoring config `src/core/scoring/config.json` as `scoring.json` into `dist` first); `bun run build` writes the production site to `dist` and `bun run build-github-pages` does the same for the `/Stocks/` public URL

The published application is available at <https://daggerok.github.io/Stocks/>

### Compounder presets

How to find stocks with a long record of quality and a price the own 10 years allow:

1. Open <https://daggerok.github.io/Stocks/> and press 🔍 at the right end of the toolbar to show the Screener
2. Click the chip `Compounder quality 10Y`: ten business conditions (ROIC, 5-year revenue, EPS and FCF growth, FCF margin, capex share, operating margin, cash conversion, the worst revenue year of 10)
3. Click `Compounder allowed by own history 10Y` instead to add the price check: P/E and P/FCF not above 25, or always this expensive, or falling while the business grows (`Buy: Own 10Y history rule` is 0 or more)
4. `▾` on a chip shows the funnel: how many stocks are left after each condition
5. The columns `Buy: P/E by own 10Y rule` and the other eight `Buy:` compounder columns show the integer (-3 worst to +3 best), the value columns (`P/E on SEC 12 months`, `P/E percentile in 10 years`, `CapEx to operating cash flow 5Y`, `Worst revenue year in 10Y` and the rest) the numbers behind it; hover a header for the formula

More: [Compounder presets](docs/compounder-presets.md)

### Sector P/E page

The Sectors button next to Signals (or the link `#sectors`) shows where each of the 11 S&P 500 sectors trades against its own past and against the S&P 500 and Nasdaq-100:

1. Read the chips first: cheap, normal or expensive against the S&P 500 and against the sector's own history, at most 10 years. Both agreeing is the strong signal
2. Tick the periods in Compare with (-1Q to -10Y, several at once) to see the P/E of those dates as grey bars next to the blue bar of today
3. Pick any month in Date to see the page as it was known then, or switch on Two dates to compare two months
4. The arrow at a name shows the five largest members and Open in the Stocks table: the table is narrowed to that sector with the valuation columns. The Members chip on the toolbar removes the filter and brings your columns back
5. The zoom button at a name opens the history chart of that sector

More: [Sector P/E](docs/sector-pe.md)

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

## Updating the static Stocks data

```bash
bun test
./scripts/update-data.ts
```

`./scripts/update-data.ts -h` prints every setting with its default. Details, publishing and the watchlist file: [Updating data](docs/updating-data.md)

### Data sources

SEC EDGAR XBRL filings, the SEC company ticker table and Yahoo Finance. Details: [Data sources](docs/data-sources.md)

### Metrics and caveats

What each metric means and where it can mislead: [Metrics and caveats](docs/metrics-and-caveats.md)

### Update controls

Environment variables of the updater (batch size, pacing, tickers, exchanges, ranges): [Update controls](docs/update-controls.md)

### Examples

```bash
TICKERS="AAPL MSFT JPM XOM" ./scripts/update-data.ts
MAX_FETCHES=500 ./scripts/update-data.ts
MARKET_CAP="10B:" ./scripts/update-data.ts
DIVIDEND_YIELD="2:" TOTAL_RETURN_5Y="50:" ./scripts/update-data.ts
SKIP_YAHOO=true ./scripts/update-data.ts
./scripts/update-data.ts --signals   # the update, then api/stocks/signals.json against the index before the run
```

## TypeScript and verification

Source of the app: `src/` (Parcel build into `dist`). Layout of the screener core: [Development](docs/development.md)

Verification before every publish:

```bash
bun install --frozen-lockfile
bun test
bun build --target=bun scripts/update-data.ts --outfile=/dev/null
git diff --check
```

`bun test` also covers the controls table in [Update controls](docs/update-controls.md), the config file, `--help` and the workflow

## More docs

- [Compounder presets](docs/compounder-presets.md)
- [Column types and filters](docs/column-types-and-filters.md)
- [Screener, guide and language](docs/screener.md)
- [Sector P/E page](docs/sector-pe.md)
- [Updating the static Stocks data](docs/updating-data.md)
- [Data sources](docs/data-sources.md)
- [Metrics and caveats](docs/metrics-and-caveats.md)
- [Update controls](docs/update-controls.md)
- [Development](docs/development.md)
- [Overview](docs/overview.md)

## Exchanges table

| Exchange | Where to get the data |
| --- | --- |
| **Nasdaq** | [sec.gov company tickers](https://www.sec.gov/files/company_tickers_exchange.json) \| [Stocks](https://daggerok.github.io/Stocks/) |
| **NYSE** | [sec.gov company tickers](https://www.sec.gov/files/company_tickers_exchange.json) \| [Stocks](https://daggerok.github.io/Stocks/) |
| **Cboe** | [sec.gov company tickers](https://www.sec.gov/files/company_tickers_exchange.json) \| [Stocks](https://daggerok.github.io/Stocks/) |

## Sibling applications

| Application | Data provider | Repository |
| --- | --- | --- |
| ETFs | The generated `./api/<slug>` static feeds of the 29 ETF brand repositories (issuer pages, SEC EDGAR N-PORT-P and Yahoo Finance) | [ETFs](https://github.com/daggerok/ETFs) |

## License

[MIT - same as all sibling repositories.](./LICENSE)

This is an independent, unofficial tool; it is not affiliated with, endorsed by, or sponsored by Nasdaq, NYSE, Cboe, the U.S. Securities and Exchange Commission, Yahoo or any listed company. All trademarks, company names and tickers referenced here are the property of their respective owners. All data is reproduced from public SEC EDGAR filings and Yahoo Finance for research purposes; nothing here is investment advice
