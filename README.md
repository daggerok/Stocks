# Stocks

Rank every stock of Nasdaq, NYSE and Cboe on the numbers a long-term holder cares about, tick stocks into a Watchlist and open a page per stock. A client-side app that reads a static feed built from SEC EDGAR and Yahoo Finance, in English and Russian. Live at https://daggerok.github.io/Stocks/

<a id="toc"></a>

- [Contents](#english)
  - [How to use](#how-to-use)
  - [Features](#features)
  - [Getting started](#getting-started)
  - [Data](#data)
  - [Updating the data](#updating-the-data)
  - [Disclaimer](#disclaimer)
- [Оглавление](#russian)
  - [Как пользоваться](#kak-polzovatsya)
  - [Возможности](#vozmozhnosti)
  - [Запуск для разработки](#zapusk)
  - [Данные](#dannye)
  - [Обновление данных](#obnovlenie-dannyh)
  - [Отказ от ответственности](#otkaz)

---

<a id="english"></a>

<a id="how-to-use"></a>
## How to use

1. Open https://daggerok.github.io/Stocks/ and type in the search box, pick Exchanges and Sectors, sort by a column header
2. Type a filter under a column header: a space means AND, a comma means OR, `!` means NOT, `?` matches an empty value:
   - Text: `bank`, `"two words"`, `^starts`, `/regex/`
   - Numbers: `>10`, `10..50`, `>1B`
   - Dates: `2024-06`, `-7d..`, `-1y`
3. The badge in a header shows the column type: click to change it, Shift+click to detect it again
4. Tick Use to put a stock into the Watchlist tab; click a ticker to open its page: price chart, scores, financial statements, dividends, similar companies and DCF
5. Press 🔍 for the Screener: click a preset chip to use it, `¬` to exclude it, `▾` to see how many stocks are left after each condition
6. Press Sectors to compare the 11 S&P 500 sectors with their own past and with the S&P 500 and the Nasdaq-100, and Signals to see what changed lately
7. The `☰` menu copies tickers, exports .csv and .txt, edits the Blacklist and resets the page
8. `EN` and `RU` switch the language, the theme button cycles light, dark and system. Hover a column header for a short explanation, or press `📖` for the full Guide
9. On a phone swipe up to move the panels away and swipe down at the top of the table to bring them back

[back to contents](#toc)

<a id="features"></a>
## Features

**Catalog table**
- Every stock of Nasdaq, NYSE and Cboe in one searchable table, with the count of stocks shown at the top
- Search box with filter suggestions and search examples
- Exchanges and Sectors pickers, and Hide stale to drop stocks whose prices are older than a chosen number of days
- Columns menu to show or hide any column, with search, All, Clear, Toggle and Reset; every column is shown at first
- Ready column sets: Valuation, Growth, Quality, Dividends, Swings and Scores, one click each
- Your own column sets: save the shown columns under a name, bring them back or remove them
- Switches for whole groups of columns
- Filter row under the headers: text, number, percentage, money, date and time filters with ranges, AND, OR and NOT
- Column type badge: click to change the type, Shift+click to detect it again
- Clear Filters, a button above the table while something narrows it: column filters, the search, screener presets and the Members filter go in one click
- Sticky # numbers the rows by their rank in the sorted table
- Sort by any column
- Short tooltips on columns, scores and buttons: what it is, an example and how to read it; press and hold on a touch screen
- Metrics: dividends and growth, payout, valuation multiples, margins, ROIC, debt and liquidity, growth rates, momentum from 1 day to 52 weeks, price and total returns up to 10 years
- One-off dividends stand in their own column and are marked in the Dividends tab, the dividend yield leaves them out
- A small date beside a market cap or a multiple when Yahoo gives no new one, so an old number is never taken for today's

**Selection and Watchlist**
- Use checkbox to tick stocks into the Watchlist tab
- Detail tabs per ticked stock: Overview, Fundamentals, Dividends and History
- Blacklist to hide stocks from the catalog, with add, remove and clear
- `Export .csv` saves the filtered rows with all their columns, the rank column first
- `Export .txt` saves only the tickers of the filtered rows, one per line in the shown order, each once. It is off on a table without a `Ticker` column
- Copy Tickers copies the tickers of the filtered rows
- Clear dialog to reset chosen parts of the page to the first-visit view

**Screener**
- Preset chips with AND and OR modes, NOT, refinement chips and chip pickers for horizon, benchmark and level
- Compounder presets (Compounder quality 10Y and Compounder allowed by own history 10Y) with their Buy columns
- Condition editor with a funnel that shows how many stocks are left after each condition
- Own presets: save, export, import and copy a link
- Peer groups editor with export and import
- Five scores (Cheap, Quality, Safety, Dividend, Entry point), archetype, status, Why and flags for every stock, with Buy criteria from -3 to +3

**Ticker page**
- One long page per company, with links to its sections that follow the scroll, also on a phone
- TradingView price chart: monthly, weekly, daily or several at once
- Overview with key figures, scores, status, Why, flags and Buy criteria
- Financial statements as charts or as a table, one view at a time: detailed SEC charts with years, quarters and TTM for the companies of the fundamentals app, long-run charts of revenue, net income, cash flow and margins for the others
- The statements table: income, balance sheet and cash flow for up to five years plus TTM with the change over a year, in USD or in the currency of the reports
- Dividends per share by year, dividend growth, streak and payout, and the latest payments
- Price history for 1 to 10 years or all of it, and the returns with and without dividends
- Peers comparison
- Similar stocks on four metric groups, with Add to peer group and Make a filter
- DCF with bear, base and bull scenarios, margin of safety, and export and import of inputs
- `⤢` opens a single chart over the whole window

**Signals**
- What changed since the last data run: stocks entering or leaving a preset, flags, status, archetype and score changes, filtered by date and type

**Sector P/E**
- P/E of the 11 sectors against the S&P 500, the Nasdaq-100 and their own history
- Today and the history counted the same way, from SEC reports, with the number of companies that have no four quarterly reports and of those left out
- Compare with older periods, pick a month or two dates, and open a history chart per sector
- For the two indexes the fall from the all-time high, the deepest fall since that high by month ends, and the -10% buy ladder
- Open a sector in the Stocks table

**Page**
- Settings of the scoring rules: rank weights, missing data, dividend cut window, stops, ROIC and Chowder bars, Balanced compounder and the 0-100 scores, with a reset per group
- Guide behind the `📖` button with every metric, its formula, the levels of every buy criterion, every scoring rule and setting, and how the screener works, with search
- English and Russian switch
- Light, dark and system theme
- On a phone the panels scroll away with the page, so the table and its column header take the whole screen, and Signals, Sectors, Settings, Filters, Sticky #, Hide stale and the language switch live in the `☰` menu
- Content fades out softly where the table, the lists and the windows scroll under a still edge
- Links that open a view: `#ticker=AAPL`, `#ticker=AAPL&tab=dividends` at a section, `#sectors` and `#signals`
- Choices are remembered in the browser

**Data and automation**
- Static feed from SEC EDGAR and Yahoo Finance, updated on a schedule by GitHub Actions
- Local updater with controls for batch size, pacing, tickers, exchanges, ranges and more
- Your own ticker list marks and refreshes your stocks first
- Only stocks traded on Nasdaq, NYSE or Cboe: one that moves to OTC or another venue leaves the feed by itself
- Only ordinary shares, with REITs, partnerships, business development companies and ADRs: no closed-end funds, units, warrants, preferred shares or notes
- Prices, valuation and dividend figures from TradingView can be published for chosen tickers, see [Updating the data](#updating-the-data)
- Published scores, criteria, signals and sector P/E files for other apps
- `?embed=1#ticker=AAPL` shows only the ticker page without the price chart, for a frame in another app, `theme` and `lang` set its look

[back to contents](#toc)

<a id="getting-started"></a>
## Getting started

```bash
bunx degit daggerok/Stocks#main ./stocks && cd stocks
bun install
./scripts/update-data.ts --restore-from   # downloads the published feed once
bun run serve                             # http://localhost:1234
bun run build                             # the production site into dist/
```

- `api/stocks` is not in git: without `--restore-from` the app reads the published feed from GitHub Pages
- `bun run build-github-pages` builds for the `/Stocks/` public URL
- Checks before every publish: `bun install --frozen-lockfile`, `bun test`, `bun build --target=bun scripts/update-data.ts --outfile=/dev/null`, `git diff --check`
- Stack: Bun, Parcel, Tailwind CSS 4 and plain TypeScript. The app is in `src/`, and `src/core/` is the core without UI (i18n, metrics, scoring, screener, signals, DCF, similar stocks) with tests next to the code
- `user-data/` holds public presets, peer groups and DCF inputs
- Deploy: a push to `main` builds the site with the published feed and pushes it to the `gh-pages` branch

[back to contents](#toc)

<a id="data"></a>
## Data

- Universe: the SEC company tickers table, Nasdaq, NYSE and Cboe only; NYSE Arca stocks, ETFs and funds are not covered
- A stock that moves to another venue (OTC, TXSE) leaves the feed in the next full run: by the exchange in the SEC table, also when its company is there only under OTC tickers, or in its Yahoo chart
- `REMOVED_STOCKS` in `scripts/update-data.ts` lists the stocks that a source still shows on an exchange although they moved to OTC, were merged, liquidated or delisted, each with its proof; `MOVED_STOCKS` lists the old tickers and the new ones that replace them
- `scripts/metrics/share-kind.ts` tells ordinary shares from the rest: `CLOSED_END_FUNDS` lists the funds, a unit or a warrant is found by the tickers of its company, and `ORDINARY_SHARES` lists the shares the rules cannot prove. A proven share is published without a market cap too
- When Yahoo gives no market cap, the last one and the multiples stay with their date in `valuationAsOf`, prices go on; the field is empty while the valuation is as new as the price
- Yahoo's price history starts in 1962 for the oldest stocks, such as KO and IBM
- Fundamentals: SEC EDGAR XBRL companyfacts (10 fiscal years, 40 quarters, TTM), foreign issuers from 20-F and 40-F in USD; Yahoo fills gaps
- Prices, dividends, returns, market cap, sector and estimates: Yahoo Finance
- Logos: Wikidata (logo image, small logo or icon) -> Wikimedia Commons thumbnails, 120 px wide, public domain, CC0, CC BY and CC BY-SA files only; about a fifth of all tickers and most large companies have one. Files, their sources and the credits: `api/stocks/logos/index.json`, `attribution.json` and `credits.html`
- Percent values are plain numbers (`12.5` is 12.5%), money is USD, an unavailable value is empty and never `0`; most banks and insurers have no operating margin
- Every metric is a table column; its formula is in the Guide (`📖`)

[back to contents](#toc)

<a id="updating-the-data"></a>
## Updating the data

```bash
./scripts/update-data.ts -h                    # every setting with its default
./scripts/update-data.ts -l 3                  # a test on 3 stocks, the same as MAX_FETCHES=3
TICKERS="AAPL MSFT" ./scripts/update-data.ts   # only these stocks
./scripts/update-data.ts --publish             # build the site and publish it
```

- Defaults live in `scripts/update-data.config.json`, an environment variable overrides them: `MAX_FETCHES`, `REQUEST_SLEEP`, `CONCURRENCY` (or `-p 4`), `EXCHANGES`, `TICKERS`, `MARKET_CAP`, `DIVIDEND_YIELD`, `HISTORY_RANGE`, `SKIP_YAHOO`, performance and total-return ranges
- `SEC_UA` is required: the SEC User-Agent with your contact, from the environment or `~/.config/daggerok/sec-ua`, never in a repo file
- `--restore-from` fills an empty `api/stocks` (`-y` replaces it); `--signals` also writes what changed; `--prune` removes delisted stocks
- `--publish` builds the site and force-pushes `dist` to `gh-pages`; it refuses an empty feed, code or data older than the published ones and a feed with less than 90% of the published companies (`-y` publishes anyway)
- `--logos` adds a short logo round to a data run (the workflow does it); `--logos-only` fills all logos without a data run and can be stopped and started again
- The GitHub workflow runs every workday at 8:09, 12:13, 16:23 and 22:14 New York time and by hand: it takes the published feed, updates it and publishes only when the feed digest differs
- `scripts/All.txt` is the owner's watchlist: it marks `isMine` and goes first in every run, it never narrows the feed
- Filtered runs never shrink the feed: unselected or failed stocks keep their published data
- `update-data.sh --tradingview --publish` of the [investments](https://github.com/daggerok/investments#tradingview) repo writes prices, valuation and dividend figures from TradingView into the feed and publishes it. For 60 minutes the data runs on GitHub leave those tickers alone (`api/stocks/tradingview.json`), then a run updates them from SEC and Yahoo again; a run on your own machine does not wait

[back to contents](#toc)

<a id="disclaimer"></a>
## Disclaimer

This is an independent, unofficial tool; it is not affiliated with, endorsed by, or sponsored by Nasdaq, NYSE, Cboe, the U.S. Securities and Exchange Commission, Yahoo, TradingView or any listed company. All data is reproduced from public SEC EDGAR filings, Yahoo Finance and, for some tickers, TradingView for research purposes; nothing here is investment advice

Company logos under `api/stocks/logos` come from Wikimedia Commons (source page of each file in `attribution.json`, authors in [credits.html](https://daggerok.github.io/Stocks/api/stocks/logos/credits.html)); they are trademarks of their owners and are shown only to identify the company

[back to contents](#toc)

---

<a id="russian"></a>

Сравни все акции Nasdaq, NYSE и Cboe по цифрам, важным для долгосрочного владельца, отметь нужные в «Избранное» и открой страницу каждой. Приложение работает целиком в браузере и читает статичные данные, собранные из SEC EDGAR и Yahoo Finance, на английском и русском. Открыто на https://daggerok.github.io/Stocks/

<a id="kak-polzovatsya"></a>
## Как пользоваться

1. Открой https://daggerok.github.io/Stocks/ и набери запрос в строке поиска, выбери «Биржи» и «Секторы», отсортируй таблицу по заголовку колонки
2. Набери фильтр под заголовком колонки: пробел значит И, запятая ИЛИ, `!` НЕ, `?` находит пустые значения:
   - Текст: `bank`, `"two words"`, `^starts`, `/regex/`
   - Числа: `>10`, `10..50`, `>1B`
   - Даты: `2024-06`, `-7d..`, `-1y`
3. Бейдж в заголовке показывает тип колонки: клик меняет его, Shift+клик определяет заново
4. Отметь «Выбор», чтобы добавить акцию во вкладку «Избранное»; клик по тикеру открывает её страницу: график цены, оценки, отчётность, дивиденды, похожие компании и DCF
5. Нажми 🔍, чтобы открыть скринер: клик по чипу включает пресет, `¬` исключает его, `▾` показывает, сколько акций остаётся после каждого условия
6. Кнопка «Секторы» сравнивает 11 секторов S&P 500 с их прошлым, с S&P 500 и Nasdaq-100, а «Сигналы» показывают, что изменилось за последнее время
7. Меню `☰` копирует тикеры, экспортирует .csv и .txt, редактирует чёрный список и сбрасывает страницу
8. `EN` и `RU` переключают язык, кнопка темы меняет светлую, тёмную и системную. Наведи на заголовок колонки, чтобы увидеть короткое объяснение, или нажми `📖`, там полная справка
9. На телефоне свайп вверх убирает панели, а свайп вниз в начале таблицы возвращает их

[к оглавлению](#toc)

<a id="vozmozhnosti"></a>
## Возможности

**Таблица каталога**
- Все акции Nasdaq, NYSE и Cboe в одной таблице с поиском, количество акций показано вверху
- Строка поиска с подсказками фильтров и примерами запросов
- Выбор бирж и секторов, и «Скрыть старые», чтобы убрать акции с ценами старше выбранного числа дней
- Меню «Колонки»: показать или скрыть любую колонку, с поиском, кнопками «Все», «Очистить», «Обратить» и «Сбросить»; сначала видны все колонки
- Готовые наборы колонок: оценка стоимости, рост, качество, дивиденды, свинги и оценки, каждый одним нажатием
- Свои наборы колонок: сохранить показанные под названием, вернуть их или удалить
- Переключатели для целых групп колонок
- Строка фильтров под заголовками: текст, число, процент, деньги, дата и время, диапазоны, И, ИЛИ и НЕ
- Бейдж типа колонки: клик меняет тип, Shift+клик определяет его заново
- «Очистить фильтры», кнопка над таблицей, пока что-то её сужает: фильтры колонок, поиск, пресеты скринера и фильтр «Состав» снимаются одним нажатием
- Sticky # нумерует строки по месту в отсортированной таблице
- Сортировка по любой колонке
- Короткие подсказки у колонок, оценок и кнопок: что это, пример и как читать; на сенсорном экране нажми и подержи
- Метрики: дивиденды и их рост, доля выплат, мультипликаторы, маржа, ROIC, долг и ликвидность, темпы роста, импульс от 1 дня до 52 недель, ценовая и полная доходность до 10 лет
- Разовые дивиденды стоят в отдельной колонке и помечены на вкладке «Дивиденды», дивидендная доходность их не считает
- Маленькая дата рядом с капитализацией или мультипликатором, когда Yahoo не даёт новую: старое число не примешь за сегодняшнее

**Выбор и «Избранное»**
- Флажок «Выбор» добавляет акцию во вкладку «Избранное»
- Вкладки по каждой отмеченной акции: «Обзор», «Фундаментал», «Дивиденды» и «История»
- Чёрный список скрывает акции из каталога: добавить, убрать, очистить
- «Экспорт .csv» сохраняет отфильтрованные строки со всеми колонками, колонка с рангом первая
- «Экспорт .txt» сохраняет только тикеры отфильтрованных строк, по одному в строке в показанном порядке, каждый один раз. Он выключен на таблице без колонки `Ticker`
- «Копировать тикеры» копирует тикеры отфильтрованных строк
- Диалог «Очистить» сбрасывает выбранные части страницы к виду первого визита

**Скринер**
- Чипы пресетов с режимами И и ИЛИ, НЕ, уточняющие чипы и выбор горизонта, бенчмарка и уровня на чипе
- Пресеты компаундеров («Качество компаундера 10 лет» и «Компаундер, допустимый по своей истории 10 лет») с колонками критериев покупки
- Редактор условий с воронкой: сколько акций остаётся после каждого условия
- Свои пресеты: сохранить, экспортировать, импортировать и скопировать ссылку
- Редактор групп пиров с экспортом и импортом
- Пять оценок («Дёшево», «Качественно», «Безопасно», «Дивиденд», «Точка входа»), архетип, статус, «Почему» и флаги для каждой акции, а также критерии покупки от -3 до +3

**Страница акции**
- Одна длинная страница на компанию, ссылки на разделы следуют за прокруткой, и на телефоне тоже
- График цены TradingView: по месяцам, неделям, дням или сразу несколько
- «Обзор»: ключевые цифры, оценки, статус, «Почему», флаги и критерии покупки
- Финансовая отчётность графиками или таблицей, один вид за раз: подробные графики SEC с годами, кварталами и TTM у компаний из приложения fundamentals, графики за годы с выручкой, чистой прибылью, денежным потоком и маржами у остальных
- Таблица отчётности: прибыли, баланс и денежный поток до пяти лет плюс TTM с изменением за год, в USD или в валюте отчётности
- Дивиденды на акцию по годам, их рост, серия и доля прибыли, последние выплаты
- История цены за 1-10 лет или вся и доходность с дивидендами и без них
- Сравнение с пирами
- Похожие акции по четырем группам метрик, с «Добавить в группу пиров» и «Сделать фильтр»
- DCF со сценариями «Медвежий», «Базовый» и «Бычий», запасом прочности, экспортом и импортом вводных
- `⤢` открывает один график на всё окно

**Сигналы**
- Что изменилось с прошлого обновления данных: акции вошли в пресет или вышли из него, флаги, статус, архетип и изменения оценок, с фильтрами по дате и типу

**P/E секторов**
- P/E 11 секторов в сравнении с S&P 500, Nasdaq-100 и собственной историей
- Сегодняшнее значение и история считаются одинаково, по отчётам SEC, с числом компаний без четырёх квартальных отчётов и числом неучтённых
- Сравнение со старыми периодами, выбор месяца или двух дат, график истории по каждому сектору
- Для двух индексов падение от исторического максимума, самое глубокое падение после него по концам месяцев и лестница покупок через -10%
- Открыть сектор в таблице Stocks

**Страница**
- «Настройки» правил оценки: веса ранга, нет данных, окно снижения дивиденда, стопы, планки ROIC и Chowder, «Сбалансированный компаундер» и оценки 0-100, со сбросом каждой группы
- Справка по кнопке `📖`: каждая метрика, её формула, уровни каждого критерия покупки, каждое правило и настройка оценок и как работает скринер, с поиском
- Переключатель английского и русского
- Светлая, тёмная и системная тема
- На телефоне панели уезжают вместе со страницей, и таблица с заголовками колонок занимает весь экран, а «Сигналы», «Секторы», «Настройки», «Фильтры», Sticky #, «Скрыть старые» и переключатель языка лежат в меню `☰`
- Содержимое мягко исчезает там, где таблица, списки и окна прокручиваются под неподвижный край
- Ссылки, которые открывают нужный вид: `#ticker=AAPL`, `#ticker=AAPL&tab=dividends` сразу на разделе, `#sectors` и `#signals`
- Выбор запоминается в браузере

**Данные и автоматизация**
- Статичные данные из SEC EDGAR и Yahoo Finance, обновляются по расписанию через GitHub Actions
- Локальный скрипт обновления с настройками размера пачки, темпа, тикеров, бирж, диапазонов и другого
- Твой список тикеров отмечает твои акции и обновляет их первыми
- Только акции, которые торгуются на Nasdaq, NYSE или Cboe: бумага, ушедшая на OTC или другую площадку, сама исчезает из данных
- Только обыкновенные акции, вместе с REIT, партнёрствами, компаниями развития бизнеса (BDC) и ADR: без закрытых фондов, юнитов, варрантов, привилегированных акций и нот
- Для выбранных тикеров можно опубликовать цены, оценку стоимости и дивидендные показатели из TradingView, см. [Обновление данных](#obnovlenie-dannyh)
- Публикуются файлы оценок, критериев, сигналов и P/E секторов для других приложений
- `?embed=1#ticker=AAPL` показывает только страницу акции без графика цены, для фрейма в другом приложении, `theme` и `lang` задают её вид

[к оглавлению](#toc)

<a id="zapusk"></a>
## Запуск для разработки

```bash
bunx degit daggerok/Stocks#main ./stocks && cd stocks
bun install
./scripts/update-data.ts --restore-from   # один раз скачивает опубликованные данные
bun run serve                             # http://localhost:1234
bun run build                             # сборка сайта в dist/
```

- `api/stocks` не хранится в git: без `--restore-from` приложение читает опубликованные данные с GitHub Pages
- `bun run build-github-pages` собирает сайт для публичного адреса `/Stocks/`
- Проверки перед каждой публикацией: `bun install --frozen-lockfile`, `bun test`, `bun build --target=bun scripts/update-data.ts --outfile=/dev/null`, `git diff --check`
- Стек: Bun, Parcel, Tailwind CSS 4 и обычный TypeScript. Приложение лежит в `src/`, а `src/core/` это ядро без интерфейса (i18n, метрики, оценки, скринер, сигналы, DCF, похожие акции), тесты рядом с кодом
- В `user-data/` лежат публичные пресеты, группы пиров и вводные DCF
- Публикация: push в `main` собирает сайт с опубликованными данными и отправляет его в ветку `gh-pages`

[к оглавлению](#toc)

<a id="dannye"></a>
## Данные

- Список акций: таблица тикеров SEC, только Nasdaq, NYSE и Cboe; акции NYSE Arca, ETF и фонды не входят
- Акция, перешедшая на другую площадку (OTC, TXSE), исчезает из данных при следующем полном запуске: по бирже в таблице SEC, в том числе когда компания есть там только под тикерами OTC, или в графике Yahoo
- `REMOVED_STOCKS` в `scripts/update-data.ts` перечисляет акции, которые источник все еще показывает на бирже, хотя они ушли на OTC, поглощены, ликвидированы или сняты с биржи, у каждой есть доказательство; `MOVED_STOCKS` перечисляет старые тикеры и новые, которые их заменяют
- `scripts/metrics/share-kind.ts` отличает обыкновенные акции от остального: `CLOSED_END_FUNDS` перечисляет фонды, юнит или варрант виден по тикерам его компании, а `ORDINARY_SHARES` перечисляет акции, которые правила доказать не могут. Доказанная акция публикуется и без капитализации
- Когда Yahoo не даёт капитализацию, последняя и мультипликаторы остаются с датой в `valuationAsOf`, а цены обновляются; пока оценка такая же свежая, как цена, поле пустое
- История цен Yahoo у самых старых акций, например KO и IBM, начинается с 1962 года
- Фундаментальные данные: SEC EDGAR XBRL companyfacts (10 финансовых лет, 40 кварталов, TTM), иностранные эмитенты из 20-F и 40-F в USD; пробелы заполняет Yahoo
- Цены, дивиденды, доходности, капитализация, сектор и прогнозы: Yahoo Finance
- Логотипы: Wikidata (логотип, малый логотип или иконка) -> миниатюры Wikimedia Commons шириной 120 px, только файлы public domain, CC0, CC BY и CC BY-SA; логотип есть примерно у пятой части тикеров и у большинства крупных компаний. Файлы, их источники и авторы: `api/stocks/logos/index.json`, `attribution.json` и `credits.html`
- Проценты записаны обычными числами (`12.5` это 12.5%), деньги в USD, недоступное значение пустое и никогда не `0`; у большинства банков и страховщиков нет операционной маржи
- Каждая метрика это колонка таблицы; её формула в справке (`📖`)

[к оглавлению](#toc)

<a id="obnovlenie-dannyh"></a>
## Обновление данных

```bash
./scripts/update-data.ts -h                    # все настройки и их значения по умолчанию
./scripts/update-data.ts -l 3                  # проба на 3 акциях, то же, что MAX_FETCHES=3
TICKERS="AAPL MSFT" ./scripts/update-data.ts   # только эти акции
./scripts/update-data.ts --publish             # собрать сайт и опубликовать его
```

- Значения по умолчанию лежат в `scripts/update-data.config.json`, переменная окружения их меняет: `MAX_FETCHES`, `REQUEST_SLEEP`, `CONCURRENCY` (или `-p 4`), `EXCHANGES`, `TICKERS`, `MARKET_CAP`, `DIVIDEND_YIELD`, `HISTORY_RANGE`, `SKIP_YAHOO`, диапазоны изменения цены и полной доходности
- `SEC_UA` обязателен: User-Agent для SEC с твоим контактом, из переменной окружения или `~/.config/daggerok/sec-ua`, никогда не в файле репозитория
- `--restore-from` заполняет пустую `api/stocks` (`-y` заменяет её); `--signals` ещё записывает, что изменилось; `--prune` удаляет акции, снятые с торгов
- `--publish` собирает сайт и отправляет `dist` в `gh-pages` через force push; отказывается от пустых данных, от кода или данных старше опубликованных и от данных, где меньше 90% опубликованных компаний (`-y` публикует все равно)
- `--logos` добавляет к обновлению короткий раунд логотипов (так делает workflow); `--logos-only` загружает все логотипы без обновления данных, его можно остановить и запустить снова
- Workflow на GitHub работает по будням в 8:09, 12:13, 16:23 и 22:14 по Нью-Йорку и вручную: берёт опубликованные данные, обновляет их и публикует, только если они изменились
- `scripts/All.txt` это список акций владельца: он ставит метку `isMine` и идёт первым в каждом запуске, но никогда не сужает данные
- Запуск с фильтром не уменьшает данные: невыбранные акции и акции с ошибкой сохраняют опубликованные значения
- `update-data.sh --tradingview --publish` из репозитория [investments](https://github.com/daggerok/investments#tradingview-ru) записывает в данные цены, оценку стоимости и дивидендные показатели из TradingView и публикует их. 60 минут запуски на GitHub не трогают эти тикеры (`api/stocks/tradingview.json`), потом запуск снова обновляет их из SEC и Yahoo; запуск на твоей машине этого не ждёт

[к оглавлению](#toc)

<a id="otkaz"></a>
## Отказ от ответственности

Это независимый неофициальный инструмент; он не связан с Nasdaq, NYSE, Cboe, Комиссией по ценным бумагам и биржам США (SEC), Yahoo, TradingView или компаниями из списка, не одобрен и не спонсируется ими. Все данные взяты из открытых отчётов SEC EDGAR, Yahoo Finance и, для некоторых тикеров, TradingView в исследовательских целях; ничто здесь не является инвестиционной рекомендацией

Логотипы компаний в `api/stocks/logos` взяты из Wikimedia Commons (страница источника каждого файла в `attribution.json`, авторы в [credits.html](https://daggerok.github.io/Stocks/api/stocks/logos/credits.html)); это товарные знаки их владельцев, они показаны только для обозначения компании

[к оглавлению](#toc)
