# Stocks

Rank every stock of Nasdaq, NYSE and Cboe on the numbers a long-term holder cares about, tick stocks into a Watchlist and open a page per stock. A client-side app (Bun, Parcel, Tailwind CSS 4) that reads a static feed built from SEC EDGAR and Yahoo Finance. Live: <https://daggerok.github.io/Stocks/>

<!-- toc -->
<a id="toc"></a>

**Оглавление**

- [User guide](#user-guide)
- [Features](#features)
- [Возможности](#vozmozhnosti)
- [Getting started](#getting-started)
- [Data](#data)
- [Updating the data](#updating-the-data)
- [License](#license)
<!-- /toc -->

<a id="user-guide"></a>
## User guide

1. Open the live site. Type in the search box, pick Exchanges and Sectors, sort by a column header
2. Type a filter under a column header: a space means AND, a comma means OR, `!` means NOT, `?` matches an empty value. Text: `bank`, `"two words"`, `^starts`, `/regex/`. Numbers: `>10`, `10..50`, `>1B`. Dates: `2024-06`, `-7d..`, `-1y`
3. The badge in a header shows the column type: click to change it, Shift+click to detect it again
4. Tick Use to put a stock into the Watchlist tab; a ticker opens its page with statements, charts, peers, DCF and similar stocks
5. The `☰` menu copies tickers, exports .csv and .txt, edits the Blacklist and resets the page. `EN` and `RU` switch the language, the theme button cycles light, dark and system. Choices are kept in the browser
6. 🔍 shows the Screener: click a preset chip to use it, `¬` to exclude it, `▾` to see how many stocks are left after each condition. Hover a column header for its formula
7. The Sectors button (or `#sectors`) compares the 11 S&P 500 sectors with their own past and with the S&P 500 and Nasdaq-100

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
- Clear Filters, a button above the table while something narrows it: column filters, the search, screener presets and the Members filter go in one click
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
- Content fades out softly where the table, the lists and the windows scroll under a still edge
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
- Clear Filters («Очистить фильтры»), кнопка над таблицей, пока что-то её сужает: фильтры колонок, поиск, пресеты скринера и фильтр Members снимаются одним нажатием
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
- Содержимое мягко исчезает там, где таблица, списки и окна прокручиваются под неподвижный край
- Выбор запоминается в браузере

**Данные и автоматизация**
- Статичная лента из SEC EDGAR и Yahoo Finance, обновляется по расписанию через GitHub Actions
- Локальный обновлятор с настройками размера пачки, темпа, тикеров, бирж, диапазонов и другого
- Ваш список тикеров отмечает ваши акции и обновляет их первыми
- Публикуются файлы оценок, критериев, сигналов и P/E секторов для других приложений

[к оглавлению](#toc)

<a id="getting-started"></a>
## Getting started

```bash
bunx degit daggerok/Stocks#main ./12345 && cd $_
bun install
./scripts/update-data.ts --restore-from
bun run serve
open http://0:1234
```

`api/stocks` is not in git: `--restore-from` downloads the published feed once; without it the app shows an empty catalog. `bun run build` writes the production site to `dist`, `bun run build-github-pages` does the same for the `/Stocks/` public URL

Verification before every publish: `bun install --frozen-lockfile`, `bun test`, `bun build --target=bun scripts/update-data.ts --outfile=/dev/null`, `git diff --check`

The app is in `src/`; `src/core/` is the UI-independent core (i18n, metrics, scoring, screener, signals, DCF, similar stocks) with tests next to the code. `user-data/` holds public presets, peer groups and DCF inputs

[к оглавлению](#toc)

<a id="data"></a>
## Data

- Universe: the SEC company tickers table, Nasdaq, NYSE and Cboe only
- Fundamentals: SEC EDGAR XBRL companyfacts (10 fiscal years, 40 quarters, TTM), foreign issuers from 20-F and 40-F in USD; Yahoo fills gaps
- Prices, dividends, returns, market cap, sector and estimates: Yahoo Finance
- Logos: Wikidata (logo image, small logo or icon) -> Wikimedia Commons thumbnails, 120 px wide, public domain, CC0, CC BY and CC BY-SA files only; about a fifth of all tickers and most large companies have one. Files, their sources and the credits: `api/stocks/logos/index.json`, `attribution.json` and `credits.html`
- Percent values are plain numbers (`12.5` is 12.5%), money is USD, an unavailable value is empty and never `0`; banks and insurers have no operating income or capex metrics; NYSE Arca stocks, ETFs and funds are not covered
- Every metric is a table column; hover a header for its formula

[к оглавлению](#toc)

<a id="updating-the-data"></a>
## Updating the data

`./scripts/update-data.ts -h` prints every setting with its default (defaults live in `scripts/update-data.config.json`, an environment variable overrides them). The feed is not in git: a run restores it from the published site, updates it and publishes it

`./scripts/update-data.ts -l 3` runs only 3 stocks for a test (same as `MAX_FETCHES=3`), `-p 4` runs 4 at the same time (`CONCURRENCY=4`)

- `--restore-from` fills an empty `api/stocks` (`-y` replaces it); `--signals` also writes what changed; `--prune` removes delisted stocks; `--publish` builds the site and force-pushes `dist` to `gh-pages`, refusing an empty feed, code or data older than the published ones and a feed with less than 90% of the published companies (`-y` publishes anyway)
- `--logos` adds a short logo round to a data run (the workflow does it); `--logos-only` fills all logos without a data run and can be stopped and started again
- The GitHub workflow runs every workday at 8:09, 12:13, 16:23 and 22:14 New York time and by hand, and publishes only when the feed digest differs; a push to `main` builds and publishes the site
- `scripts/All.txt` is the owner's watchlist: it marks `isMine` and goes first in every run, it never narrows the feed
- Settings: `MAX_FETCHES`, `REQUEST_SLEEP`, `CONCURRENCY`, `EXCHANGES`, `TICKERS`, `MARKET_CAP`, `DIVIDEND_YIELD`, `HISTORY_RANGE`, `SKIP_YAHOO`, performance and total-return ranges; `SEC_UA` (SEC User-Agent with your contact, from the environment or `~/.config/daggerok/sec-ua`, never in a repo file) is required
- Filtered runs never shrink the feed: unselected or failed stocks keep their published data. Example: `TICKERS="AAPL MSFT" ./scripts/update-data.ts`

[к оглавлению](#toc)

<a id="license"></a>
## License

[MIT - same as all sibling repositories.](./LICENSE)

This is an independent, unofficial tool; it is not affiliated with, endorsed by, or sponsored by Nasdaq, NYSE, Cboe, the U.S. Securities and Exchange Commission, Yahoo or any listed company. All data is reproduced from public SEC EDGAR filings and Yahoo Finance for research purposes; nothing here is investment advice

Company logos under `api/stocks/logos` come from Wikimedia Commons (public domain, CC0, CC BY or CC BY-SA; source page of each file in `attribution.json`, authors and licences in [credits.html](https://daggerok.github.io/Stocks/api/stocks/logos/credits.html)); they are trademarks of their owners and are shown only to identify the company

[к оглавлению](#toc)
