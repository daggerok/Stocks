/// <reference lib="esnext" />
/**
 * The metric registry: one entry for every key of `metrics` in the Stocks feed and the 29 ETF brand feeds, the screener's
 * row fields and, with `source: 'planned'`, any metric a preset references before the updater publishes it (none at the moment).
 * Formulas follow scripts/update-data.ts (Stocks) and the brand updaters (ETFs). Families (growth, margins, performance
 * windows, issuer text companions) are generated from small tables so every entry gets a full name, short text and guide
 */
import { COMPOUNDER_DEFS, GROUP_TITLES as BUY_GROUP_TITLES, STOCK_DEFS, STOCK_GROUPS, STOP_TITLES } from '../scoring/buy-criteria';
import { criterionLevels } from '../scoring/criterion-levels';
import { COMPOUNDER_VALUE_FIELDS } from '../screener/compounders';
import type { AssetType, Basis, Direction, MetricDef, Source, Text, Unit } from './types';

export const REGISTRY_SCHEMA_VERSION = 1;

const STOCK: AssetType[] = ['stock'];
const ETF: AssetType[] = ['etf'];
const BOTH: AssetType[] = ['stock', 'etf'];

const ADR_NULL: Text = {
  en: 'the multiple is not positive, Yahoo has no value, or the price currency differs from the reporting currency (ADRs)',
  ru: 'мультипликатор не положителен, у Yahoo нет значения или валюта цены отличается от валюты отчётности (ADR)',
};
/** pe, ps, pFcf, pb, enterpriseValue of a foreign issuer (plan 1.3): market cap over its SEC amounts in USD */
const FOREIGN_NULL: Text = {
  en: 'the multiple is not positive or Yahoo has no value; a foreign issuer (20-F or 40-F, or amounts in another currency) instead takes market cap over its SEC amount converted to USD, empty without a fresh SEC layer',
  ru: 'мультипликатор не положителен или у Yahoo нет значения; у иностранного эмитента (20-F или 40-F либо суммы в другой валюте) вместо этого берётся капитализация к сумме из SEC в USD, без свежего слоя SEC пусто',
};
/** pe, ps, pFcf, pb and evEbitda (owner answer N29): no multiple over a TTM too old for the last close (staleTtm of src/core/fiscal) */
const STALE_TTM_NULL: Text = {
  en: 'the TTM ended more than 200 days before the last close (more than 12 months for an issuer of annual 20-F or 40-F reports)',
  ru: 'TTM закончился больше чем за 200 дней до последней цены (больше 12 месяцев у эмитента с годовыми отчётами 20-F или 40-F)',
};
const MULTIPLE_NULL: Text = { en: `${FOREIGN_NULL.en}; also empty when ${STALE_TTM_NULL.en}`, ru: `${FOREIGN_NULL.ru}; также пусто, когда ${STALE_TTM_NULL.ru}` };
const FIN_NOTE: Text = {
  en: 'Banks and insurers have no meaningful EBITDA, current ratio or free cash flow; compare them on P/B and ROE-type measures instead',
  ru: 'У банков и страховых EBITDA, текущая ликвидность и свободный денежный поток не имеют смысла: их сравнивают по P/B и доходности капитала',
};

type Spec = Omit<MetricDef, 'appliesTo'> & { appliesTo?: AssetType[] };
const def = (spec: Spec): MetricDef => ({ ...spec, appliesTo: spec.appliesTo ?? STOCK });

// ---------------------------------------------------------------------------
// market data (Yahoo)

const MARKET: MetricDef[] = [
  def({
    id: 'marketCap', name: { en: 'Market cap', ru: 'Капитализация' }, formula: 'price × shares outstanding (Yahoo quoteSummary)',
    unit: 'usd', basis: 'snapshot', source: 'yahoo-summary', direction: 'neutral',
    short: { en: 'Market value of all shares in USD', ru: 'Рыночная стоимость всех акций в USD' },
    guide: {
      en: 'Market capitalization is the price times the shares outstanding, taken from the Yahoo quoteSummary snapshot. It sizes the company: below $2B is small cap, $2B to $10B mid cap, above $10B large cap. Small caps move more and trade thinner, so presets often set a floor such as $2B. Share classes (GOOG and GOOGL) carry the cap of the whole company',
      ru: 'Капитализация - цена, умноженная на число акций в обращении, из снимка Yahoo quoteSummary. Она задаёт размер компании: до $2 млрд - малая, от $2 до $10 млрд - средняя, выше $10 млрд - крупная. Малые компании колеблются сильнее и торгуются тоньше, поэтому пресеты часто ставят нижнюю границу, например $2 млрд. Классы акций (GOOG и GOOGL) несут капитализацию всей компании',
    },
  }),
  def({
    id: 'enterpriseValue', name: { en: 'Enterprise value', ru: 'Стоимость компании (EV)' }, formula: 'market cap + debt - cash (Yahoo quoteSummary enterpriseValue); foreign issuers: market cap + debt + minority interest + preferred - cash - short-term investments of the SEC layer in USD',
    unit: 'usd', basis: 'snapshot', source: 'yahoo-summary', direction: 'neutral', nullWhen: FOREIGN_NULL,
    sectorNotes: { en: 'Empty for banks and insurers: deposits and funding are their raw material, so debt-based EV says nothing about them (compare them on P/B, P/TBV and ROE-type measures)', ru: 'У банков и страховых пусто: вклады и фондирование - их сырьё, поэтому EV на основе долга о них ничего не говорит (сравнивай по P/B, P/TBV и доходности капитала)' },
    short: { en: 'Price of the whole business: equity plus net debt', ru: 'Цена всего бизнеса: капитал плюс чистый долг' },
    guide: {
      en: 'Enterprise value is what a buyer would pay for the whole business: market cap plus debt minus cash, as reported by Yahoo. Unlike market cap it does not reward a company for borrowing, so it is the numerator of EV/EBITDA. A value far above market cap means heavy debt; below it means a cash pile',
      ru: 'EV - сколько покупатель заплатил бы за весь бизнес: капитализация плюс долг минус кэш, по данным Yahoo. В отличие от капитализации EV не поощряет компанию за долг, поэтому стоит в числителе EV/EBITDA. EV намного выше капитализации означает большой долг, ниже - запас кэша',
    },
  }),
  def({
    id: 'price', name: { en: 'Price', ru: 'Цена' }, formula: 'last daily close, unadjusted (Yahoo chart)',
    unit: 'usd', basis: 'price', source: 'yahoo-chart', direction: 'neutral',
    short: { en: 'Last close in USD', ru: 'Последнее закрытие в USD' },
    guide: {
      en: 'The last daily close of the Yahoo chart, not adjusted for dividends, as of performanceAsOf. A price alone says nothing about value; read it together with the multiples and the 52-week range. During a trading session the last candle can be partial',
      ru: 'Последнее дневное закрытие из графика Yahoo без поправки на дивиденды, на дату performanceAsOf. Сама по себе цена ничего не говорит о стоимости: её читают вместе с мультипликаторами и годовым диапазоном. Во время торговой сессии последняя свеча может быть неполной',
    },
  }),
  def({
    id: 'week52High', name: { en: '52-week high', ru: 'Максимум за 52 недели' }, formula: 'highest daily close of the last 52 weeks (stocks: the Yahoo chart; ETFs: the published history)',
    unit: 'usd', basis: 'price', source: 'computed', direction: 'neutral', appliesTo: BOTH,
    short: { en: 'Highest price of the last 52 weeks', ru: 'Самая высокая цена за 52 недели' },
    guide: {
      en: 'The top of the one-year range: the highest daily close, never an intraday high, so it is never above the all-time high close. Stocks take the closes of the Yahoo chart (a stock younger than a year: its closes since listing); ETFs the closes of their published history (a fund younger than a year uses its history since launch, see range52wSince). A price near the high is strength or an exit zone for a swing trader',
      ru: 'Верх годового диапазона: самое высокое дневное закрытие, а не внутридневной максимум, поэтому он никогда не выше исторического максимума закрытия. У акций - закрытия графика Yahoo (у акции моложе года - с начала торгов); у ETF - закрытия опубликованной истории (у фонда моложе года - с даты запуска, см. range52wSince). Цена у максимума - сила тренда или зона продажи для свинга',
    },
  }),
  def({
    id: 'week52Low', name: { en: '52-week low', ru: 'Минимум за 52 недели' }, formula: 'lowest daily close of the last 52 weeks (stocks: the Yahoo chart; ETFs: the published history)',
    unit: 'usd', basis: 'price', source: 'computed', direction: 'neutral', appliesTo: BOTH,
    short: { en: 'Lowest price of the last 52 weeks', ru: 'Самая низкая цена за 52 недели' },
    guide: {
      en: 'The bottom of the one-year range, from the same sources as the 52-week high. A price near the low can be a buying zone for a stock with intact fundamentals or a warning for one whose business is deteriorating, so pair it with quality metrics',
      ru: 'Низ годового диапазона, из тех же источников, что и максимум. Цена у минимума может быть зоной покупки для бумаги с крепким бизнесом или предупреждением для бумаги, у которой бизнес портится, поэтому её сочетают с метриками качества',
    },
  }),
  def({
    id: 'range52w', name: { en: '52-week range position', ru: 'Положение в годовом диапазоне' }, formula: '(last close - 52w low) / (52w high - 52w low) × 100, clamped to 0..100',
    unit: 'percent', basis: 'price', source: 'computed', direction: 'neutral', appliesTo: BOTH, thresholds: { good: 25 },
    nullWhen: { en: 'a value is missing or the high is not above the low', ru: 'нет одного из значений или максимум не выше минимума' },
    short: { en: 'Where the price sits in its 1-year range: 0 at the low, 100 at the high', ru: 'Где цена в годовом диапазоне: 0 у минимума, 100 у максимума' },
    guide: {
      en: 'Position of the last close between the 52-week low and high: 0 means at the low, 100 at the high, two decimals. Buy-low investors look below 25, profit takers above 85. Both use daily closes; a stock\'s price can be the same day\'s live Yahoo price, so a price slightly outside is clamped. A flat window gives an empty value, never a made-up 50',
      ru: 'Положение последнего закрытия между минимумом и максимумом за 52 недели: 0 - у минимума, 100 - у максимума, два знака. Кто добирает ниже, смотрит значения до 25, кто фиксирует прибыль - выше 85. У акций и ETF берутся дневные закрытия; цена акции может быть текущей ценой Yahoo того же дня, поэтому цена чуть за границей прижимается к 0 или 100. Ровный диапазон даёт пустое значение, а не выдуманные 50',
    },
  }),
  def({
    id: 'beta', name: { en: 'Beta', ru: 'Бета' }, formula: 'Yahoo beta: sensitivity of monthly returns to the S&P 500 over 5 years',
    unit: 'ratio', basis: 'snapshot', source: 'yahoo-summary', direction: 'neutral', thresholds: { good: 1 },
    short: { en: 'How strongly the stock moves with the market', ru: 'Насколько сильно бумага движется вместе с рынком' },
    guide: {
      en: 'Beta measures how much the stock moved with the S&P 500 over the last five years of monthly returns (Yahoo). 1 moves with the market, below 1 is calmer, above 1.5 amplifies swings, a negative beta moves against it. Stable dividend payers usually sit below 1. Beta is backward looking and says nothing about company-specific risk',
      ru: 'Бета показывает, насколько бумага двигалась вместе с S&P 500 по месячным доходностям за пять лет (Yahoo). 1 - движется как рынок, ниже 1 - спокойнее, выше 1,5 - усиливает колебания, отрицательная - движется против рынка. У стабильных дивидендных бумаг бета обычно ниже 1. Бета смотрит в прошлое и не учитывает риски самой компании',
    },
  }),
  def({
    id: 'sharesOutstanding', name: { en: 'Shares outstanding', ru: 'Акций в обращении' }, formula: 'Yahoo defaultKeyStatistics.sharesOutstanding',
    unit: 'count', basis: 'snapshot', source: 'yahoo-summary', direction: 'neutral',
    sectorNotes: { en: 'REITs, BDCs and regulated utilities issue shares by design (REITs 2-5% a year, utilities 1-3%); judge them by per-share growth. See the Guide section Sectors: what to use and what to ignore', ru: 'REIT, BDC и регулируемые коммунальные компании выпускают акции по своей природе (REIT 2-5% в год, коммунальные 1-3%); оценивайте их по росту на акцию. См. раздел Guide «Отрасли: что смотреть и что не смотреть»' },
    short: { en: 'Number of shares in circulation', ru: 'Число акций в обращении' },
    guide: {
      en: 'The number of shares in circulation from the Yahoo snapshot. On its own it is a scale figure; its change over time matters more: a falling count means buybacks that lift EPS, a rising one means dilution from stock compensation or issuance',
      ru: 'Число акций в обращении из снимка Yahoo. Само по себе это просто масштаб, важнее динамика: сокращение означает выкупы, которые поднимают EPS, рост - размытие за счёт выплат акциями сотрудникам или допэмиссий',
    },
  }),
];

// ---------------------------------------------------------------------------
// valuation (Yahoo quoteSummary TTM and forward snapshot)

const VALUATION: MetricDef[] = [
  def({
    id: 'pe', name: { en: 'P/E (TTM)', ru: 'P/E (TTM)' }, formula: 'price / diluted EPS of the trailing twelve months (Yahoo trailingPE); foreign issuers: market cap / TTM net income of the SEC layer in USD',
    unit: 'ratio', basis: 'ttm', source: 'yahoo-summary', direction: 'lower-is-better', thresholds: { good: 15, bad: 30 }, nullWhen: { en: 'the company has a loss (EPS not positive) or ' + MULTIPLE_NULL.en, ru: 'у компании убыток (EPS не положителен) или ' + MULTIPLE_NULL.ru },
    sectorNotes: { en: 'Cyclicals look cheapest at the peak of profits; fast growers carry high P/E for years; REITs are read on P/FFO (pFfo), because depreciation hides their cash earnings', ru: 'Циклические компании выглядят дешевле всего на пике прибыли, у быстрорастущих P/E годами высокий; REIT читают по P/FFO (pFfo), потому что амортизация скрывает их денежную прибыль' },
    short: { en: 'Years of current earnings the price pays for', ru: 'Сколько лет текущей прибыли стоит цена' },
    guide: {
      en: 'P/E divides the price by the diluted earnings per share of the last twelve months, taken from the Yahoo snapshot. 10 to 15 is cheap for a mature business, 25 and more prices in growth. A loss leaves it empty, never negative. Compare P/E within a sector or against the company\'s own history: a bank at 10 and a software company at 30 can be equally fair',
      ru: 'P/E делит цену на разводнённую прибыль на акцию за последние двенадцать месяцев, из снимка Yahoo. 10-15 - дёшево для зрелого бизнеса, от 25 - в цене уже заложен рост. При убытке метрика пустая, а не отрицательная. P/E сравнивают внутри сектора или с собственной историей компании: банк с P/E 10 и софтверная компания с 30 могут быть оценены одинаково честно',
    },
  }),
  def({
    id: 'forwardPe', name: { en: 'Forward P/E', ru: 'Форвардный P/E' }, formula: 'price / consensus EPS of the next fiscal year (Yahoo forwardPE); with another reporting currency the EPS estimate is converted to USD at the market rate',
    unit: 'ratio', basis: 'forward', source: 'yahoo-summary', direction: 'lower-is-better', thresholds: { good: 15, bad: 30 },
    nullWhen: {
      en: 'the expected EPS is not positive, Yahoo has no estimate, or for an ADR the converted estimate is more than 25% away from Yahoo\'s forwardEps',
      ru: 'ожидаемая EPS не положительна, у Yahoo нет прогноза или у ADR пересчитанный прогноз расходится с forwardEps Yahoo больше чем на 25%',
    },
    short: { en: 'Price over next year\'s expected earnings', ru: 'Цена к ожидаемой прибыли следующего года' },
    guide: {
      en: 'Forward P/E divides the price by the analysts\' consensus EPS for the next fiscal year (Yahoo). Below the TTM P/E means earnings are expected to grow, above it means a decline. It depends on forecasts that are revised often, so read it next to the TTM P/E. The cheap-earnings preset compares it with the market, sector and peers as percentiles',
      ru: 'Форвардный P/E делит цену на консенсус-прогноз EPS аналитиков на следующий финансовый год (Yahoo). Ниже P/E TTM - ждут роста прибыли, выше - снижения. Он зависит от прогнозов, которые часто пересматривают, поэтому его читают рядом с P/E TTM. Пресет «Дёшево по прибыли» сравнивает его с рынком, сектором и пирами через перцентили',
    },
  }),
  def({
    id: 'ps', name: { en: 'P/S (TTM)', ru: 'P/S (TTM)' }, formula: 'market cap / revenue of the trailing twelve months (Yahoo priceToSalesTrailing12Months); foreign issuers: over the SEC TTM revenue in USD',
    unit: 'ratio', basis: 'ttm', source: 'yahoo-summary', direction: 'lower-is-better', thresholds: { good: 2, bad: 10 }, nullWhen: MULTIPLE_NULL,
    short: { en: 'Price over a year of sales', ru: 'Цена к годовой выручке' },
    guide: {
      en: 'P/S divides the market cap by the revenue of the last twelve months. It works for companies without profits, where P/E is empty, which makes it the main yardstick for growth stocks. Low-margin businesses (retail, distributors) trade below 1, high-margin software at 10 and more, so compare within a sector',
      ru: 'P/S делит капитализацию на выручку за последние двенадцать месяцев. Он работает и для компаний без прибыли, где P/E пуст, поэтому это главный ориентир для растущих бумаг. Низкомаржинальный бизнес (ритейл, дистрибуция) торгуется ниже 1, высокомаржинальный софт - от 10, поэтому сравнивают внутри сектора',
    },
  }),
  def({
    id: 'forwardPs', name: { en: 'Forward P/S', ru: 'Форвардный P/S' }, formula: 'market cap / consensus revenue of the next fiscal year (Yahoo earningsTrend +1y)',
    unit: 'ratio', basis: 'forward', source: 'computed', direction: 'lower-is-better', nullWhen: { en: 'no positive revenue consensus or ' + ADR_NULL.en, ru: 'нет положительного консенсуса по выручке или ' + ADR_NULL.ru },
    short: { en: 'Price over next year\'s expected sales', ru: 'Цена к ожидаемой выручке следующего года' },
    guide: {
      en: 'Forward P/S divides the market cap by the analysts\' revenue consensus for the next fiscal year from Yahoo earningsTrend. A forward P/S well below the TTM P/S means fast expected growth. Useful for unprofitable growers; forecasts are often too optimistic for young companies',
      ru: 'Форвардный P/S делит капитализацию на консенсус-прогноз выручки на следующий финансовый год из Yahoo earningsTrend. Если он заметно ниже P/S TTM, ждут быстрого роста. Полезен для растущих компаний без прибыли; у молодых компаний прогнозы часто слишком оптимистичны',
    },
  }),
  def({
    id: 'pFcf', name: { en: 'P/FCF', ru: 'P/FCF' }, formula: 'market cap / (operating cash flow - capex) of the trailing twelve months (SEC); Yahoo freeCashflow only without an SEC layer',
    unit: 'ratio', basis: 'ttm', source: 'computed', direction: 'lower-is-better', thresholds: { good: 15, bad: 30 }, nullWhen: { en: 'free cash flow is not positive or ' + MULTIPLE_NULL.en, ru: 'свободный денежный поток не положителен или ' + MULTIPLE_NULL.ru }, sectorNotes: FIN_NOTE,
    short: { en: 'Price over a year of free cash flow', ru: 'Цена к годовому свободному денежному потоку' },
    guide: {
      en: 'P/FCF divides the market cap by the free cash flow of the last twelve months: operating cash flow minus capex from the SEC filings, the same free cash flow as FCF margin, FCF yield, the percentile and the DCF (Yahoo\'s own free cash flow is used only for a stock without an SEC layer; before 2026-12 it was Yahoo\'s for everyone and differed by more than 25% for half of the stocks). Cash is harder to dress up than earnings, so a low P/FCF next to a high P/E often means accounting charges, and the reverse means heavy investment. Below 15 is cheap, above 30 expensive for a mature company. Empty when FCF is zero or negative',
      ru: 'P/FCF делит капитализацию на свободный денежный поток за последние двенадцать месяцев: операционный поток минус капзатраты по отчётности SEC, тот же свободный поток, что в марже FCF, доходности FCF, перцентиле и DCF (собственный свободный поток Yahoo берётся только для акции без слоя SEC; до декабря 2026 он брался у всех и расходился с SEC больше чем на 25% у половины акций). Деньги труднее приукрасить, чем прибыль, поэтому низкий P/FCF при высоком P/E часто означает бумажные списания, а обратная картина - большие инвестиции. Ниже 15 - дёшево, выше 30 - дорого для зрелой компании. Пусто при нулевом или отрицательном FCF',
    },
  }),
  def({
    id: 'evEbitda', name: { en: 'EV/EBITDA', ru: 'EV/EBITDA' }, formula: 'EV / EBITDA TTM; EV = market cap + debt + minority interest + preferred stock - cash - short-term investments (balance of the last quarter), EBITDA = operating income + D&A, TTM (SEC 10-K and 10-Q)',
    unit: 'ratio', basis: 'ttm', source: 'computed', direction: 'lower-is-better', thresholds: { good: 10, bad: 20 }, nullWhen: { en: `EBITDA or EV is zero or negative, or cash, operating income or D&A is not tagged, or debt is not tagged at the last quarter of an issuer that reported debt in the last 3 years (one without any debt line counts 0), or ${STALE_TTM_NULL.en}`, ru: `EBITDA или EV нулевые или отрицательные, либо не размечены кэш, операционная прибыль или амортизация, либо долг не размечен на последний квартал у эмитента, отражавшего долг в последние 3 года (у эмитента без строк долга он равен 0), либо ${STALE_TTM_NULL.ru}` }, sectorNotes: { en: `${FIN_NOTE.en}. Empty for banks and insurers`, ru: `${FIN_NOTE.ru}. У банков и страховых пусто` },
    short: { en: 'Business price over operating cash earnings', ru: 'Цена бизнеса к операционной прибыли до амортизации' },
    guide: {
      en: 'EV/EBITDA compares the price of the whole business, debt included, with its earnings before interest, taxes, depreciation and amortization. It is neutral to capital structure, so it compares companies with different debt better than P/E. Below 10 is usually cheap, above 20 expensive. Since the quarterly SEC layer (plan 1.5) both parts are the updater\'s own: EBITDA is operating income plus depreciation and amortization of the trailing twelve months, EV is the market cap plus debt, minority interest and preferred stock minus cash and short-term investments of the last quarter (before, the value was Yahoo\'s enterpriseToEbitda). A company that has tagged no debt line for 3 years (Arista, Monolithic Power) counts debt 0, so a debt-free company has a value; a REIT without operating income still has none',
      ru: 'EV/EBITDA сравнивает цену всего бизнеса вместе с долгом с прибылью до процентов, налогов и амортизации. Метрика не зависит от структуры капитала и поэтому лучше P/E сравнивает компании с разным долгом. Ниже 10 обычно дёшево, выше 20 - дорого. С квартальным слоем SEC (план 1.5) обе части считает сам апдейтер: EBITDA - операционная прибыль плюс амортизация за последние двенадцать месяцев, EV - капитализация плюс долг, доля меньшинства и привилегированные акции минус кэш и краткосрочные вложения последнего квартала (раньше бралось enterpriseToEbitda из Yahoo). Компания, которая 3 года не размечает ни одной строки долга (Arista, Monolithic Power), считается без долга (долг 0), поэтому у неё есть значение; у REIT без операционной прибыли его по-прежнему нет',
    },
  }),
  def({
    id: 'fcfToEbitda', name: { en: 'FCF / EBITDA', ru: 'FCF / EBITDA' }, formula: '(operating cash flow - capex) / (operating income + D&A) × 100, both TTM (SEC 10-K and 10-Q)',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 60 }, nullWhen: { en: 'EBITDA is not positive or a value is missing', ru: 'EBITDA не положительна или нет одного из значений' }, sectorNotes: { en: `${FIN_NOTE.en}. Empty for banks and insurers`, ru: `${FIN_NOTE.ru}. У банков и страховых пусто` },
    short: { en: 'Share of EBITDA that turns into free cash', ru: 'Какая доля EBITDA превращается в свободные деньги' },
    guide: {
      en: 'Cash conversion: how much of EBITDA is left as free cash flow after interest, taxes, working capital and capital spending. Above 60% is a cash machine, below 30% means heavy investment or high interest. A negative value means the company burns cash despite positive EBITDA. Both are the updater\'s own TTM values from the SEC filings since the quarterly layer (plan 1.5); before, both came from Yahoo',
      ru: 'Конверсия в деньги: сколько EBITDA остаётся свободным денежным потоком после процентов, налогов, оборотного капитала и капзатрат. Выше 60% - денежная машина, ниже 30% - большие инвестиции или высокие проценты. Отрицательное значение означает, что компания сжигает деньги при положительной EBITDA. С квартальным слоем (план 1.5) оба значения - собственные TTM апдейтера по отчётности SEC; раньше оба брались из Yahoo',
    },
  }),
  def({
    id: 'pb', name: { en: 'P/B', ru: 'P/B' }, formula: 'price / book value per share (Yahoo priceToBook); foreign issuers: market cap / SEC equity in USD',
    unit: 'ratio', basis: 'snapshot', source: 'yahoo-summary', direction: 'lower-is-better', thresholds: { good: 1.5, bad: 5 }, nullWhen: { en: 'book value is not positive or ' + MULTIPLE_NULL.en, ru: 'балансовый капитал не положителен или ' + MULTIPLE_NULL.ru },
    sectorNotes: { en: 'Central for banks and insurers; weak for asset-light companies whose value is in brands and software', ru: 'Главный мультипликатор для банков и страховых; слабый для компаний, чья ценность в брендах и софте, а не в активах' },
    short: { en: 'Price over book equity', ru: 'Цена к балансовому капиталу' },
    guide: {
      en: 'P/B divides the price by the book value of equity per share. Below 1 the market values the company below its net assets, which is a value signal for banks and insurers and often a warning elsewhere. Buybacks shrink book value, so asset-light companies can show very high or empty P/B',
      ru: 'P/B делит цену на балансовую стоимость капитала на акцию. Ниже 1 рынок оценивает компанию дешевле её чистых активов: для банков и страховых это сигнал недооценки, для остальных часто предупреждение. Выкупы уменьшают капитал, поэтому у компаний без тяжёлых активов P/B бывает очень высоким или пустым',
    },
  }),
];

// ---------------------------------------------------------------------------
// dividends

/** ETF note of the six dividend history keys (etf-dividend-growth-plan 1.2): the brand feeds publish them from the shared dividends block */
const ETF_DIVIDENDS: Text = {
  en: 'ETFs: the same calculation from the Yahoo dividend events of the brand updaters (shared dividends block); the listing year of a fund is never a base year and a cut needs a drop of more than 20%; an ETF row is empty until its brand feed publishes the keys',
  ru: 'ETF: тот же расчёт по дивидендным событиям Yahoo в брендовых апдейтерах (общий блок dividends); год начала торгов фонда никогда не бывает базовым, а сокращением считается падение больше чем на 20%; у строки ETF значение пустое, пока фид бренда не публикует эти ключи',
};
/** A dividend history key for both types: formula and guide end with the ETF note, so each article stands on its own */
const dividendBoth = (spec: Omit<Spec, 'appliesTo'>): MetricDef => def({
  ...spec, appliesTo: BOTH, formula: `${spec.formula}; ${ETF_DIVIDENDS.en}`,
  guide: { en: `${spec.guide.en}\n\n${ETF_DIVIDENDS.en}`, ru: `${spec.guide.ru}\n\n${ETF_DIVIDENDS.ru}` },
});

const DIVIDENDS: MetricDef[] = [
  def({
    id: 'dividendYield', name: { en: 'Dividend yield', ru: 'Дивидендная доходность' }, formula: 'stocks: dividendRate (the last N regular payments, one-off specials out) / last close × 100; ETFs: the issuer\'s headline yield (definition in dividendYieldBasis)',
    unit: 'percent', basis: 'ttm', source: 'yahoo-chart', direction: 'higher-is-better', appliesTo: BOTH, thresholds: { good: 2 },
    nullWhen: { en: 'there is no price (stocks) or the issuer publishes no yield (ETFs); a stock without payments in 12 months honestly shows 0', ru: 'нет цены (акции) или эмитент не публикует доходность (ETF); акция без выплат за 12 месяцев честно показывает 0' },
    short: { en: 'Yearly cash payout as a percent of the price', ru: 'Годовые выплаты в процентах от цены' },
    guide: {
      en: 'For a stock: dividendRate (the last 4 quarterly or 12 monthly regular payments, one-off specials left out, a large payment of every year in, a cut at its new level) divided by the last close, from the Yahoo chart; 0 means no payment in a year. For an ETF: the issuer\'s headline yield, whose definition (trailing 12 months, distribution rate, indicated) is in dividendYieldBasis. 2-4% is typical for stable payers; a yield far above the sector often means the market expects a cut',
      ru: 'У акции: dividendRate (последние 4 квартальные или 12 ежемесячных регулярных выплат, без разовых спецдивидендов, но с крупной выплатой, которая бывает каждый год, сокращение - по новому уровню), делённый на последнее закрытие, по графику Yahoo; 0 - выплат за год не было. У ETF: основная доходность эмитента, её определение (за 12 месяцев, ставка распределения, расчётная) записано в dividendYieldBasis. Для стабильных плательщиков типично 2-4%; доходность намного выше сектора часто значит, что рынок ждёт сокращения выплат',
    },
  }),
  dividendBoth({
    id: 'dividendRate', name: { en: 'Dividend per share (12M)', ru: 'Дивиденд на акцию (12 мес.)' }, formula: 'sum of the last N regular payments (N 52, 12, 4, 2, 1 by payFrequency) while the newest is within 1.5 periods of the last close, else of the regular payments in the 12 calendar months; specials (above 3x the median of the 8 regular payments before) left out unless as large a year earlier too, a cut at its new level (Yahoo chart)',
    unit: 'usd', basis: 'ttm', source: 'yahoo-chart', direction: 'neutral', nullWhen: { en: 'no payment in the last 12 months', ru: 'выплат за последние 12 месяцев не было' },
    short: { en: 'Dollars paid per share over the last year', ru: 'Сколько долларов выплачено на акцию за год' },
    guide: {
      en: 'The yearly dividend per share from the last regular payments: 4 for a quarterly payer, 12 for a monthly one, counted back from the newest payment, so a fifth payment that falls just inside 365 days no longer inflates it. A special dividend (more than 3 times the usual payment) is left out, unless one as large was paid about a year earlier: a payment of every year counts in full, and stays up to 31 days past its anniversary until the new one is in the data. And a cut counts at its new level; for a payer of two or four a year only when its payments were steady before, or when the last two are both below every payment of the three years before: one small payment of an uneven payer is no cut. Irregular and young payers use the 12 calendar months. Split adjusted, in the price currency; the numerator of the dividend yield',
      ru: 'Годовой дивиденд на акцию по последним регулярным выплатам: 4 у квартального плательщика, 12 у ежемесячного, считая назад от последней выплаты, поэтому пятая выплата, попавшая в 365 дней, больше его не раздувает. Специальный дивиденд (больше 3 обычных выплат) не учитывается, если примерно год назад не было такого же крупного: ежегодная выплата считается целиком и держится до 31 дня после годовщины, пока новой нет в данных. Сокращение считается по новому уровню, а у полугодовых и квартальных плательщиков - только если раньше выплаты шли ровно или две последние ниже каждой за три года до них: одна маленькая выплата при неровных выплатах не сокращение. Нерегулярные и молодые плательщики берут 12 календарных месяцев. С поправкой на сплиты, в валюте цены; числитель дивидендной доходности',
    },
  }),
  def({
    id: 'oneOffDividends12M', appliesTo: ['stock'], name: { en: 'One-off dividends (12M)', ru: 'Разовые дивиденды (12 мес.)' }, formula: 'sum of the one-off payments with an ex-date in the last 12 months: specials (above 3x the median of the 8 regular payments before, not paid every year; in place of a regular payment only the part above the usual one) and, with fewer than 3 regular payments before, a payment of 10% of the price or more that is not yearly',
    unit: 'usd', basis: 'ttm', source: 'yahoo-chart', direction: 'neutral',
    nullWhen: { en: 'no one-off payment in the last 12 months', ru: 'разовых выплат за последние 12 месяцев не было' },
    short: { en: 'Extra dollars per share paid once, not part of the yield', ru: 'Доллары на акцию, выплаченные один раз сверх обычного, в доходность не входят' },
    guide: {
      en: 'A company sometimes pays a lot once: it sold a business, or it is closing and gives the money back. Costco pays about $1.47 a quarter and paid $30 once: the yield counts the quarterly payments, the $30 is shown here. Such money rarely comes again and the price usually falls by the same amount on that day. A large payment made every year is not one-off and stays in the yield. Yahoo does not say which payment is special, so the size and the dates decide. The Dividends tab of a stock marks these payments among its latest ones',
      ru: 'Иногда компания один раз платит много: продала бизнес или закрывается и отдаёт деньги. Costco платит около $1.47 в квартал и один раз выплатила $30: доходность считает квартальные выплаты, а $30 показаны здесь. Такие деньги редко приходят снова, а цена в этот день обычно падает на ту же сумму. Крупная выплата, которая бывает каждый год, не разовая и остаётся в доходности. Yahoo не говорит, какая выплата специальная, поэтому решают размер и даты. Вкладка «Дивиденды» акции помечает такие выплаты среди последних',
    },
  }),
  ...([[1, '', '1 year', '1 год', 'the last complete calendar year over the year before'], [3, '3y', '3 years', '3 года', 'CAGR of the last complete calendar year over 3 years earlier'], [5, '5y', '5 years', '5 лет', 'CAGR of the last complete calendar year over 5 years earlier']] as Array<[number, string, string, string, string]>).map(([n, suffix, en, ru, formula]) => dividendBoth({
    id: `dividendGrowth${suffix}`, name: { en: `Dividend growth ${en}`, ru: `Рост дивиденда за ${ru}` }, formula: `${formula}, sums of split-adjusted dividends per share by calendar year (Yahoo chart)`,
    unit: 'percent', basis: 'calendar-year', source: 'yahoo-chart', direction: 'higher-is-better', thresholds: n === 5 ? { good: 5 } : undefined,
    nullWhen: { en: 'the base year has no dividend or the history is too short, or the base year is the fund\'s listing year', ru: 'в базовом году не было дивиденда или история слишком короткая, либо базовый год - год начала торгов фонда' },
    short: { en: n === 1 ? 'Change of the yearly dividend versus the previous year' : `Average yearly dividend growth over ${en}`, ru: n === 1 ? 'Изменение годового дивиденда к прошлому году' : `Средний годовой рост дивиденда за ${ru}` },
    guide: {
      en: `Dividend per share summed by calendar year from the Yahoo chart, split adjusted; the current year is partial, so the last complete year is compared ${n === 1 ? 'with the year before' : `with ${n} years earlier as a compound annual rate`}. Dividend growers raise payouts 5-10% a year; growth above earnings growth cannot last. A special dividend or a payment moved between years can fake a jump or a cut, so confirm in the Dividends tab`,
      ru: `Дивиденд на акцию, суммированный по календарным годам из графика Yahoo, с поправкой на сплиты; текущий год неполный, поэтому последний полный год сравнивается ${n === 1 ? 'с предыдущим' : `с годом ${n} года назад как среднегодовой темп`}. Компании с растущим дивидендом поднимают выплаты на 5-10% в год; рост быстрее прибыли долго не продержится. Спецдивиденд или выплата, сдвинутая между годами, может дать ложный скачок или ложное сокращение, поэтому проверяют вкладку Dividends`.replace('с годом 3 года назад', 'с годом три года назад').replace('с годом 5 года назад', 'с годом пять лет назад'),
    },
  })),
  def({
    id: 'payoutRatio', name: { en: 'Payout ratio', ru: 'Доля прибыли на дивиденды' }, formula: 'dividends paid / net income × 100, latest fiscal year (SEC 10-K)',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 60, bad: 90 },
    nullWhen: { en: 'net income is zero or negative, or no dividends are reported', ru: 'чистая прибыль нулевая или отрицательная либо дивиденды не отражены' },
    sectorNotes: { en: 'REITs and MLPs pay out most of their cash by design and look over 100% on net income; ffoPayoutApprox (payout of the approximate FFO) replaces it for REITs, which are read on P/FFO and the FFO payout', ru: 'REIT и MLP по устройству раздают почти все деньги и на чистой прибыли выглядят выше 100%; для REIT его заменяет ffoPayoutApprox (payout от приблизительного FFO), а саму компанию читают по P/FFO и доле FFO на дивиденды' },
    short: { en: 'Share of profit paid as dividends', ru: 'Какая доля прибыли уходит на дивиденды' },
    guide: {
      en: 'Dividends paid divided by net income of the latest fiscal year from the 10-K cash flow statement. Below 60% leaves room to grow the dividend, above 90% means the dividend depends on profits not falling. A loss leaves it empty rather than negative; then look at the FCF payout',
      ru: 'Выплаченные дивиденды, делённые на чистую прибыль последнего финансового года по отчёту о движении денег из 10-K. Ниже 60% - есть запас для роста дивиденда, выше 90% - дивиденд держится, только пока прибыль не падает. При убытке метрика пуста, а не отрицательна; тогда смотрят FCF payout',
    },
  }),
  def({
    id: 'fcfPayout', name: { en: 'FCF payout', ru: 'Доля FCF на дивиденды' }, formula: 'dividends paid / free cash flow × 100, latest fiscal year (SEC 10-K)',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 70, bad: 100 },
    nullWhen: { en: 'free cash flow is zero or negative, or no dividends are reported', ru: 'свободный денежный поток нулевой или отрицательный либо дивиденды не отражены' },
    sectorNotes: { en: 'REITs: see payoutRatio', ru: 'REIT: см. payoutRatio' },
    short: { en: 'Share of free cash flow paid as dividends', ru: 'Какая доля свободного денежного потока уходит на дивиденды' },
    guide: {
      en: 'Dividends paid divided by free cash flow (operating cash flow minus capital expenditures) of the latest fiscal year. Dividends are paid in cash, so this is the stricter coverage test: below 70% is comfortable, above 100% means the dividend is funded with debt or savings. Presets treat an empty value (FCF not positive) as a failure, not as a skip',
      ru: 'Выплаченные дивиденды, делённые на свободный денежный поток (операционный поток минус капзатраты) последнего финансового года. Дивиденды платят деньгами, поэтому это более строгая проверка покрытия: ниже 70% - комфортно, выше 100% - дивиденд платится из долга или накоплений. Пресеты считают пустое значение (FCF не положителен) непрохождением, а не пропуском',
    },
  }),
];

// ---------------------------------------------------------------------------
// balance sheet and returns on capital (SEC 10-K, latest fiscal year end)

const BALANCE: MetricDef[] = [
  def({
    id: 'currentRatio', name: { en: 'Current ratio', ru: 'Текущая ликвидность' }, formula: 'current assets / current liabilities, latest fiscal year end',
    unit: 'ratio', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: { good: 1.5, bad: 1 }, nullWhen: { en: 'the balance sheet is not classified (banks, insurers) or a value is missing', ru: 'баланс не разделён на текущие и долгосрочные статьи (банки, страховые) или нет значения' }, sectorNotes: FIN_NOTE,
    short: { en: 'Short-term assets per dollar of short-term debts', ru: 'Оборотные активы на доллар краткосрочных обязательств' },
    guide: {
      en: 'Current assets divided by current liabilities at the latest fiscal year end (10-K). Above 1.5 is comfortable, below 1 means the company relies on new cash to pay bills due within a year. Retailers and restaurants with fast-turning inventory run safely below 1',
      ru: 'Оборотные активы, делённые на краткосрочные обязательства на конец последнего финансового года (10-K). Выше 1,5 - комфортно, ниже 1 - чтобы платить по счетам на ближайший год, нужны новые деньги. Ритейл и рестораны с быстрым оборотом запасов безопасно живут ниже 1',
    },
  }),
  def({
    id: 'quickRatio', name: { en: 'Quick ratio', ru: 'Быстрая ликвидность' }, formula: '(cash and short-term investments + receivables) / current liabilities, latest fiscal year end',
    unit: 'ratio', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: { good: 1, bad: 0.5 }, nullWhen: { en: 'no cash or current liabilities are reported (banks, insurers)', ru: 'кэш или краткосрочные обязательства не отражены (банки, страховые)' }, sectorNotes: FIN_NOTE,
    short: { en: 'Cash-like assets per dollar of short-term debts', ru: 'Почти денежные активы на доллар краткосрочных обязательств' },
    guide: {
      en: 'Cash, short-term investments and receivables divided by current liabilities, without inventory. Above 1 the company can pay its short-term obligations without selling stock or borrowing; for unprofitable growers presets ask 1.5 or more because they burn cash. Not applicable to ETFs, so ETF rows skip conditions on it',
      ru: 'Кэш, краткосрочные вложения и дебиторка, делённые на краткосрочные обязательства, без запасов. Выше 1 компания покроет обязательства на год, не продавая запасы и не занимая; для растущих компаний без прибыли пресеты требуют от 1,5, потому что они сжигают деньги. К ETF не относится, поэтому у строк ETF условия на неё пропускаются',
    },
  }),
  def({
    id: 'debtToEquity', name: { en: 'Debt to equity', ru: 'Долг к капиталу' }, formula: 'total debt (short + long term, without operating leases) / shareholders\' equity, latest fiscal year end',
    unit: 'ratio', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 1, bad: 2 },
    nullWhen: { en: 'equity is zero or negative (often after large buybacks) or a value is missing', ru: 'капитал нулевой или отрицательный (часто после больших выкупов) или нет значения' },
    sectorNotes: { en: 'Utilities, REITs and banks run with structurally higher leverage', ru: 'Коммунальные компании, REIT и банки структурно живут с большим долгом' },
    short: { en: 'Debt per dollar of equity', ru: 'Долг на доллар собственного капитала' },
    guide: {
      en: 'Total debt divided by shareholders\' equity at the latest fiscal year end (10-K). Below 1 is conservative, above 2 is high and is the high-debt preset\'s trigger. Buybacks can push equity negative, which leaves the value empty: read netDebtToEbitda for such companies',
      ru: 'Весь долг, делённый на собственный капитал на конец последнего финансового года (10-K). Ниже 1 - консервативно, выше 2 - много, это порог пресета «Высокий долг». Выкупы могут сделать капитал отрицательным, тогда значение пустое: для таких компаний смотрят netDebtToEbitda',
    },
  }),
  def({
    id: 'netDebtToEbitda', name: { en: 'Net debt / EBITDA', ru: 'Чистый долг / EBITDA' }, formula: '(debt - cash - short-term investments - long-term investments) / (operating income + D&A); balance of the last quarter, EBITDA TTM',
    unit: 'ratio', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 2.5, bad: 3 },
    nullWhen: { en: 'EBITDA is zero or negative or a value is missing; a company without any debt line in the last 3 years counts debt 0', ru: 'EBITDA нулевая или отрицательная либо нет значения; у компании без строк долга за последние 3 года долг считается равным 0' }, sectorNotes: FIN_NOTE,
    short: { en: 'Years of EBITDA needed to repay net debt', ru: 'За сколько лет EBITDA погасит чистый долг' },
    guide: {
      en: 'Debt minus cash and investments of the last quarter, divided by the EBITDA of the trailing twelve months (operating income plus depreciation and amortization from the 10-K and 10-Q; it used the latest fiscal year before the quarterly layer). Empty for banks and insurers. A company that has tagged no debt line for 3 years counts debt 0. A negative value means more cash than debt. Below 2.5 is safe, above 3 is high for most industries. It reads better than debt to equity when buybacks have wiped out equity',
      ru: 'Долг минус кэш и вложения на последний квартал, делённый на EBITDA за последние двенадцать месяцев (операционная прибыль плюс амортизация из 10-K и 10-Q; до квартального слоя бралась EBITDA последнего финансового года). У банков и страховых пусто. Компания, 3 года не размечающая строк долга, считается без долга (0). Отрицательное значение - денег больше, чем долга. Ниже 2,5 - безопасно, выше 3 - много для большинства отраслей. Метрика понятнее долга к капиталу, когда выкупы обнулили капитал',
    },
  }),
  def({
    id: 'roic', name: { en: 'ROIC', ru: 'ROIC' }, formula: 'operating income × (1 - effective tax rate) / average invested capital (debt + equity - cash) of the last two fiscal year ends × 100',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: { good: 15, bad: 8 },
    nullWhen: { en: 'invested capital is zero or negative or a value is missing; a tax rate outside 0-50% is replaced by 21%', ru: 'инвестированный капитал нулевой или отрицательный либо нет значения; ставка налога вне 0-50% заменяется на 21%' },
    sectorNotes: { en: 'Not meaningful for banks and insurers, whose debt is raw material: use roe, roa and pTbv for them', ru: 'Не имеет смысла для банков и страховых, у которых долг - сырьё бизнеса: для них есть roe, roa и pTbv' },
    short: { en: 'After-tax operating return on the capital the business uses', ru: 'Операционная доходность после налога на капитал бизнеса' },
    guide: {
      en: 'Return on invested capital: operating income after tax divided by the average of debt plus equity minus cash over the last two fiscal year ends. It shows how well management turns capital into profit, regardless of how it is financed. Above 15% points to a moat, below 8% is under the usual cost of capital, so growth then destroys value',
      ru: 'Доходность инвестированного капитала: операционная прибыль после налога, делённая на среднее за два последних года значение долга плюс капитала минус кэш. Показывает, насколько хорошо менеджмент превращает капитал в прибыль, независимо от способа финансирования. Выше 15% говорит о конкурентном преимуществе, ниже 8% - меньше обычной стоимости капитала, и тогда рост разрушает стоимость',
    },
  }),
];

// ---------------------------------------------------------------------------
// growth (SEC 10-K annual rows, Yahoo fundamentals-timeseries fills gaps)

type GrowthBase = { key: string; en: string; ru: string; direction: Direction; read: Text };
/** Revenue, assets and debt are words, EPS, FCF, EBITDA and CapEx stay as written inside a sentence */
const inSentence = (b: GrowthBase): string => (['Revenue', 'Assets', 'Debt'].indexOf(b.en) >= 0 ? b.en.toLowerCase() : b.en);
const GROWTH_BASES: GrowthBase[] = [
  { key: 'revenue', en: 'Revenue', ru: 'выручки', direction: 'higher-is-better', read: { en: 'Sustained double-digit growth marks a grower; 3-5% is a mature business keeping pace with inflation', ru: 'Устойчивый двузначный рост - признак растущей компании; 3-5% - зрелый бизнес на уровне инфляции' } },
  { key: 'eps', en: 'EPS', ru: 'EPS', direction: 'higher-is-better', read: { en: 'EPS is diluted earnings per share, restated for stock splits from the SEC layer (a year filed before a split is divided by the split ratio); it can grow faster than net income thanks to buybacks', ru: 'EPS - разводнённая прибыль на акцию, пересчитанная на сплиты по слою SEC (год, поданный до сплита, делится на коэффициент сплита); она может расти быстрее чистой прибыли за счёт выкупов' } },
  { key: 'fcf', en: 'FCF', ru: 'FCF', direction: 'higher-is-better', read: { en: 'FCF is operating cash flow minus capital expenditures; it swings with investment cycles, so prefer the 3 and 5-year rates', ru: 'FCF - операционный денежный поток минус капзатраты; он скачет вместе с циклом инвестиций, поэтому надёжнее темпы за 3 и 5 лет' } },
  { key: 'ebitda', en: 'EBITDA', ru: 'EBITDA', direction: 'higher-is-better', read: { en: 'EBITDA here is operating income plus depreciation and amortization from the filings', ru: 'EBITDA здесь - операционная прибыль плюс амортизация по отчётности' } },
  { key: 'capex', en: 'CapEx', ru: 'капзатрат', direction: 'neutral', read: { en: 'Rising capital expenditures mean investment in future capacity, which lowers FCF today; compare with revenue growth', ru: 'Рост капзатрат - вложения в будущие мощности, которые сегодня снижают FCF; сравнивают с ростом выручки' } },
  { key: 'assets', en: 'Assets', ru: 'активов', direction: 'neutral', read: { en: 'Total assets grow with acquisitions and retained profits; assets growing much faster than revenue lower capital efficiency', ru: 'Активы растут от поглощений и нераспределённой прибыли; активы, растущие намного быстрее выручки, снижают эффективность капитала' } },
  { key: 'debt', en: 'Debt', ru: 'долга', direction: 'lower-is-better', read: { en: 'Debt is short plus long-term borrowings without operating leases; debt growing faster than EBITDA raises the leverage', ru: 'Долг - краткосрочные и долгосрочные займы без операционной аренды; долг, растущий быстрее EBITDA, повышает нагрузку' } },
];

const GROWTH: MetricDef[] = GROWTH_BASES.flatMap((b) => ([1, 3, 5] as const).map((n) => {
  const suffix = n === 1 ? '' : `${n}y`;
  const ruYears = n === 1 ? '1 год' : n === 3 ? '3 года' : '5 лет';
  const formula = n === 1 ? `(${b.key} FY0 - ${b.key} FY-1) / |${b.key} FY-1| × 100` : `((${b.key} FY0 / ${b.key} FY-${n})^(1/${n}) - 1) × 100`;
  return def({
    id: `${b.key}Growth${suffix}`, name: { en: `${b.en} growth ${n}Y`, ru: `Рост ${b.ru} за ${ruYears}` }, formula,
    unit: 'percent', basis: 'fy', source: 'sec', direction: b.direction,
    nullWhen: n === 1
      ? { en: 'the previous value is missing or zero, or the two fiscal years are not about a year apart', ru: 'нет прошлого значения или оно равно нулю либо два финансовых года не идут подряд' }
      : { en: `an endpoint is missing, zero or negative (a CAGR needs two positive endpoints) or the fiscal years are not ${n} years apart`, ru: `нет одной из крайних точек или она не положительна (CAGR требует двух положительных точек) либо года не отстоят на ${ruYears}` },
    short: n === 1
      ? { en: `${b.en} change over the latest fiscal year`, ru: `Изменение ${b.ru} за последний финансовый год` }
      : { en: `Average yearly ${inSentence(b)} growth over ${n} fiscal years (CAGR)`, ru: `Среднегодовой рост ${b.ru} за ${ruYears} (CAGR)` },
    guide: {
      en: n === 1
        ? `Change of ${inSentence(b)} in the latest fiscal year of the 10-K relative to the absolute previous value, so a move from a loss to a profit reads as positive. ${b.read.en}. One year is noisy: confirm with the 3 and 5-year rates`
        : `Compound annual growth over ${n} fiscal years from the 10-K annual rows: both endpoints must be positive and exactly ${n} years apart. ${b.read.en}. Fundamentals describe the latest fiscal year, not the trailing twelve months`,
      ru: n === 1
        ? `Изменение ${b.ru} за последний финансовый год по 10-K относительно модуля прошлого значения, поэтому переход от убытка к прибыли читается как рост. ${b.read.ru}. Один год шумный: подтверждают темпами за 3 и 5 лет`
        : `Среднегодовой темп за ${ruYears} по годовым строкам 10-K: обе крайние точки должны быть положительными и отстоять ровно на ${ruYears}. ${b.read.ru}. Фундаментал описывает последний финансовый год, а не последние двенадцать месяцев`,
    },
  });
}));

// ---------------------------------------------------------------------------
// margins and their changes

type MarginBase = { key: string; en: string; ru: string; num: string; numRu: string; read: Text; good?: number };
const MARGIN_BASES: MarginBase[] = [
  { key: 'netMargin', en: 'Net margin', ru: 'Чистая маржа', num: 'net income', numRu: 'чистая прибыль', good: 10, read: { en: 'Above 10% is healthy for most industries; one-off gains and write-downs move it, so check the operating picture too', ru: 'Выше 10% - хорошо для большинства отраслей; разовые доходы и списания двигают её, поэтому смотрят и на операционную картину' } },
  { key: 'grossMargin', en: 'Gross margin', ru: 'Валовая маржа', num: 'gross profit', numRu: 'валовая прибыль', good: 40, read: { en: 'Above 50% suggests pricing power (software, brands); below 20% is a volume business (retail, distribution)', ru: 'Выше 50% говорит о ценовой власти (софт, бренды); ниже 20% - бизнес на объёме (ритейл, дистрибуция)' } },
  { key: 'ebitdaMargin', en: 'EBITDA margin', ru: 'Маржа EBITDA', num: 'EBITDA (operating income + D&A)', numRu: 'EBITDA (операционная прибыль плюс амортизация)', good: 20, read: { en: 'It shows operating profitability before depreciation; capital-heavy industries have high EBITDA margins but much lower FCF margins', ru: 'Показывает операционную рентабельность до амортизации; у капиталоёмких отраслей маржа EBITDA высокая, а маржа FCF намного ниже' } },
  { key: 'fcfMargin', en: 'FCF margin', ru: 'Маржа FCF', num: 'free cash flow (CFO - capex)', numRu: 'свободный денежный поток (CFO минус капзатраты)', good: 10, read: { en: 'Above 10% is good and above 20% marks a cash machine; negative values are normal for companies in a build-out phase', ru: 'Выше 10% - хорошо, выше 20% - денежная машина; отрицательные значения нормальны для компаний в фазе стройки' } },
];

const MARGINS: MetricDef[] = MARGIN_BASES.flatMap((b) => [
  def({
    id: b.key, name: { en: b.en, ru: b.ru }, formula: `${b.num} / revenue × 100, latest fiscal year`,
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: b.good === undefined ? undefined : { good: b.good },
    nullWhen: { en: 'revenue or the numerator is missing or revenue is zero', ru: 'нет выручки или числителя либо выручка равна нулю' }, sectorNotes: b.key === 'grossMargin' || b.key === 'ebitdaMargin' ? FIN_NOTE : undefined,
    short: { en: `${b.num.charAt(0).toUpperCase()}${b.num.slice(1)} as a percent of revenue`, ru: `${b.numRu.charAt(0).toUpperCase()}${b.numRu.slice(1)} в процентах от выручки` },
    guide: {
      en: `${b.num.charAt(0).toUpperCase()}${b.num.slice(1)} divided by revenue of the latest fiscal year (10-K). ${b.read.en}. Compare within a sector and watch the trend in the Delta columns`,
      ru: `${b.numRu.charAt(0).toUpperCase()}${b.numRu.slice(1)}, делённая на выручку последнего финансового года (10-K). ${b.read.ru}. Сравнивают внутри сектора и следят за трендом в колонках изменения`,
    },
  }),
  ...([1, 3] as const).map((n) => def({
    id: `${b.key}Delta${n === 1 ? '' : '3y'}`, name: { en: `${b.en} change ${n}Y`, ru: `${b.ru}: изменение за ${n === 1 ? '1 год' : '3 года'}` },
    formula: `${b.key} FY0 - ${b.key} FY-${n}, percentage points`, unit: 'pp', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: `a margin is missing or the fiscal years are not ${n === 1 ? 'one year' : 'three years'} apart`, ru: `нет одной из маржей или года не отстоят на ${n === 1 ? '1 год' : '3 года'}` },
    short: { en: `Margin change in percentage points versus ${n === 1 ? 'the previous fiscal year' : 'three fiscal years earlier'}`, ru: `Изменение маржи в процентных пунктах к ${n === 1 ? 'прошлому финансовому году' : 'году три года назад'}` },
    guide: {
      en: `The ${b.en.replace(/^(Net|Gross)/, (w) => w.toLowerCase())} of the latest fiscal year minus the one ${n === 1 ? 'a year' : 'three years'} earlier, in percentage points. A rising margin with rising revenue is operating leverage; a falling margin with rising revenue is a red flag (growth bought with price cuts or costs). ${n === 3 ? 'Three years smooth out one-off items' : 'One year can be distorted by one-off items'}`,
      ru: `${b.ru} последнего финансового года минус маржа ${n === 1 ? 'годом' : 'тремя годами'} ранее, в процентных пунктах. Растущая маржа при растущей выручке - операционный рычаг; падающая маржа при растущей выручке - красный флаг (рост куплен скидками или затратами). ${n === 3 ? 'Три года сглаживают разовые статьи' : 'Один год может исказить разовая статья'}`,
    },
  })),
]);

// ---------------------------------------------------------------------------
// price performance windows (Yahoo chart, unadjusted closes)

const PERF_WINDOWS: Array<[string, string, string, string, string]> = [
  ['perf1d', '1D', '1 день', 'the close 1 trading day earlier', 'закрытием 1 торговый день назад'],
  ['perf3d', '3D', '3 дня', 'the close 3 trading days earlier', 'закрытием 3 торговых дня назад'],
  ['perf1w', '1W', '1 неделя', 'the close 5 daily candles earlier', 'закрытием 5 дневных свечей назад'],
  ['perfWtd', 'WTD', 'с начала недели', 'the last close before the current calendar week (Monday to Sunday)', 'последним закрытием до текущей календарной недели (понедельник - воскресенье)'],
  ['perf2w', '2W', '2 недели', 'the close 10 daily candles earlier', 'закрытием 10 дневных свечей назад'],
  ['perf20d', '20D', '20 дней', 'the close 20 trading days earlier', 'закрытием 20 торговых дней назад'],
  ['perf1m', '1M', '1 месяц', 'the candle closest to the same day one month earlier', 'свечой, ближайшей к тому же дню месяц назад'],
  ['perfMtd', 'MTD', 'с начала месяца', 'the last close before the current calendar month', 'последним закрытием до текущего месяца'],
  ['perf40d', '40D', '40 дней', 'the close 40 trading days earlier', 'закрытием 40 торговых дней назад'],
  ['perf60d', '60D', '60 дней', 'the close 60 trading days earlier', 'закрытием 60 торговых дней назад'],
  ['perf1q', '1Q', '1 квартал', 'the candle closest to the same day three months earlier', 'свечой, ближайшей к тому же дню три месяца назад'],
  ['perfQtd', 'QTD', 'с начала квартала', 'the last close before the current calendar quarter', 'последним закрытием до текущего квартала'],
  ['perf4m', '4M', '4 месяца', 'the last close on or before the same date four months earlier', 'последним закрытием на ту же дату четыре месяца назад или раньше'],
  ['perf6m', '6M', '6 месяцев', 'the last close on or before the same date six months earlier', 'последним закрытием на ту же дату шесть месяцев назад или раньше'],
  ['perf52w', '52W', '52 недели', 'the last close on or before the date 52 weeks earlier', 'последним закрытием на дату 52 недели назад или раньше'],
  ['perfYtd', 'YTD', 'с начала года', 'the last close of the previous calendar year', 'последним закрытием прошлого календарного года'],
  ['perf1y', '1Y', '1 год', 'the last close on or before the same date a year earlier', 'последним закрытием на ту же дату год назад или раньше'],
  ['perf3y', '3Y', '3 года', 'the last close on or before the same date three years earlier', 'последним закрытием на ту же дату три года назад или раньше'],
  ['perf5y', '5Y', '5 лет', 'the last close on or before the same date five years earlier', 'последним закрытием на ту же дату пять лет назад или раньше'],
  ['perf10y', '10Y', '10 лет', 'the last close on or before the same date ten years earlier', 'последним закрытием на ту же дату десять лет назад или раньше'],
];

const PERFORMANCE: MetricDef[] = PERF_WINDOWS.map(([id, en, ru, anchorEn, anchorRu]) => def({
  id, name: { en: id === 'perf1y' ? 'Price return 1Y' : `Performance ${en}`, ru: id === 'perf1y' ? 'Ценовая доходность за год' : `Изменение цены за ${ru}`.replace('за с начала', 'с начала') },
  formula: `last close / ${anchorEn} - 1, × 100, unadjusted closes${id === 'perf1y' ? '; price only: the 1-year return of the presets and scores is the total return tr1y' : ''}`, unit: 'percent', basis: 'price', source: 'yahoo-chart', direction: 'higher-is-better',
  appliesTo: ['perf1y', 'perf3y', 'perf5y', 'perf10y'].indexOf(id) >= 0 ? BOTH : STOCK, // ETFs publish 1Y to 10Y from the benchmark block (benchmark plan 4.4)
  nullWhen: { en: 'the price history does not reach back to the anchor date', ru: 'история цен не доходит до опорной даты' },
  short: { en: `Price change ${({ WTD: 'week to date', MTD: 'month to date', QTD: 'quarter to date', YTD: 'year to date' } as Record<string, string>)[en] ?? `over ${en}`}, without dividends`, ru: `Изменение цены за ${ru} без дивидендов`.replace('за с начала', 'с начала') },
  guide: {
    en: `Cumulative price change from ${anchorEn} to the last close, on unadjusted closes up to performanceAsOf, so dividends are not included (total return is in the tr columns). ${['perf1d', 'perf3d', 'perf1w', 'perf2w', 'perf20d', 'perf40d', 'perf60d'].indexOf(id) >= 0 ? 'Short windows count daily candles and depend on the date of the last candle: a stock whose performanceAsOf lags measures a different window' : 'Calendar windows anchor on dates, so stocks with the same performanceAsOf are compared on the same period'}. ${['perf1y', 'perf3y', 'perf5y', 'perf10y'].indexOf(id) >= 0 ? 'ETFs publish the same price return from the shared benchmark block of the brand updaters (split-adjusted Yahoo closes from the same calendar date, empty until the brand feed carries the key); the 1-year return of the presets stays the total return tr1y. ' : ''}Momentum readers look for strength over 6-12 months, buy-low investors for pullbacks`,
    ru: `Накопленное изменение цены между ${anchorRu} и последним закрытием, по закрытиям без поправок до даты performanceAsOf, поэтому дивиденды не учтены (полная доходность - в колонках tr). ${['perf1d', 'perf3d', 'perf1w', 'perf2w', 'perf20d', 'perf40d', 'perf60d'].indexOf(id) >= 0 ? 'Короткие окна считают дневные свечи и зависят от даты последней свечи: бумага с отстающим performanceAsOf меряет другое окно' : 'Календарные окна привязаны к датам, поэтому бумаги с одинаковым performanceAsOf сравниваются на одном периоде'}. ${['perf1y', 'perf3y', 'perf5y', 'perf10y'].indexOf(id) >= 0 ? 'ETF публикуют ту же ценовую доходность из общего блока benchmark брендовых апдейтеров (закрытия Yahoo с поправкой на сплиты от той же календарной даты, пусто, пока фид бренда не содержит ключ); доходность за год в пресетах остаётся полной доходностью tr1y. ' : ''}Кто следует за импульсом, ищет силу за 6-12 месяцев, кто добирает ниже - откаты`,
  },
}));

// ---------------------------------------------------------------------------
// total returns (stocks: adjusted closes; ETFs: issuer NAV total return or Yahoo, see returnsBasis)

const TR_SPECS: Array<[string, string, string, string, string, boolean]> = [
  ['ytd', 'Total return YTD', 'Полная доходность с начала года', 'since the last close of the previous year', 'с последнего закрытия прошлого года', false],
  ['tr1y', 'Total return 1Y', 'Полная доходность за 1 год', 'over one year', 'за один год', false],
  ['tr3y', 'Total return 3Y', 'Полная доходность за 3 года', 'over three years, cumulative', 'за три года, накопленная', false],
  ['tr5y', 'Total return 5Y', 'Полная доходность за 5 лет', 'over five years, cumulative', 'за пять лет, накопленная', false],
  ['tr10y', 'Total return 10Y', 'Полная доходность за 10 лет', 'over ten years, cumulative', 'за десять лет, накопленная', false],
  ['cagr3y', 'CAGR 3Y', 'Среднегодовая доходность за 3 года', 'over three years, annualized', 'за три года в годовом выражении', true],
  ['cagr5y', 'CAGR 5Y', 'Среднегодовая доходность за 5 лет', 'over five years, annualized', 'за пять лет в годовом выражении', true],
  ['cagr10y', 'CAGR 10Y', 'Среднегодовая доходность за 10 лет', 'over ten years, annualized', 'за десять лет в годовом выражении', true],
  ['siAnn', 'Since inception, annualized', 'С запуска, в годовом выражении', 'since listing or fund inception, annualized', 'с начала торгов или запуска фонда в годовом выражении', true],
];

const TOTAL_RETURN: MetricDef[] = TR_SPECS.map(([id, en, ru, spanEn, spanRu, annual]) => def({
  id, name: { en, ru }, formula: annual ? '(end / start)^(1/years) - 1, × 100, dividend and split-adjusted' : 'end / start - 1, × 100, dividend and split-adjusted',
  unit: 'percent', basis: 'price', source: 'yahoo-chart', direction: 'higher-is-better', appliesTo: BOTH,
  nullWhen: { en: 'the history (or the fund) is younger than the horizon' + (id === 'siAnn' ? ' of one year' : '') + ', or a stock\'s adjusted close at either end is 0 or below', ru: 'история (или фонд) моложе горизонта' + (id === 'siAnn' ? ' в один год' : '') + ', или скорректированное закрытие акции на одном из концов 0 или ниже' },
  short: { en: `Return with dividends reinvested ${spanEn}`, ru: `Доходность с реинвестированием дивидендов ${spanRu}` },
  guide: {
    en: `Total return ${spanEn}: price change plus reinvested dividends. ${id === 'tr1y' ? 'This is the 1-year return of the screener (Up over 1 year), for stocks and ETFs alike; perf1y is the separate price-only return. ' : ''}Stocks use dividend and split-adjusted closes of the Yahoo chart; ETFs carry the issuer's official NAV total return where the brand publishes it, else a figure derived from Yahoo, and returnsBasis says which. ${annual ? 'The annualized rate compares horizons of different length; 7-10% a year is the long-run equity average' : 'A cumulative figure: divide by the years only roughly, the CAGR columns do it exactly'}`,
    ru: `Полная доходность ${spanRu}: изменение цены плюс реинвестированные дивиденды. ${id === 'tr1y' ? 'Это доходность за год в скринере («Рост за год»), одинаково для акций и ETF; perf1y - отдельная доходность только по цене. ' : ''}У акций - по закрытиям графика Yahoo с поправкой на дивиденды и сплиты; у ETF - официальная доходность по NAV от эмитента, если бренд её публикует, иначе расчёт по Yahoo, и returnsBasis говорит, что именно. ${annual ? 'Годовой темп позволяет сравнивать горизонты разной длины; 7-10% в год - долгосрочное среднее для акций' : 'Это накопленная величина: делить её на число лет можно лишь грубо, точно это делают колонки CAGR'}`,
  },
}));

// ---------------------------------------------------------------------------
// provenance and ETF issuer fields

const META: MetricDef[] = [
  def({
    id: 'returnsBasis', name: { en: 'Returns basis', ru: 'Основа доходностей' }, formula: 'text written by the updater', unit: 'text', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: BOTH,
    short: { en: 'How the returns of the row were computed', ru: 'Как посчитаны доходности строки' },
    guide: {
      en: 'Mandatory text next to every set of returns: for stocks the Yahoo chart method (unadjusted closes for performance, adjusted closes for total return), for ETFs the issuer source such as the official NAV total return file or a Yahoo derivation. Returns from different bases are not strictly comparable',
      ru: 'Обязательный текст рядом с каждым набором доходностей: у акций - метод по графику Yahoo (закрытия без поправок для изменения цены, с поправками для полной доходности), у ETF - источник эмитента, например официальный файл доходности по NAV или расчёт по Yahoo. Доходности на разной основе строго не сравнимы',
    },
  }),
  def({
    id: 'performanceAsOf', name: { en: 'Returns as of', ru: 'Доходности на дату' }, formula: 'ISO date of the last price the returns use', unit: 'date', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: BOTH,
    nullWhen: { en: 'no returns are published', ru: 'доходности не опубликованы' },
    short: { en: 'Date the returns are measured to', ru: 'Дата, на которую посчитаны доходности' },
    guide: {
      en: 'The date of the last price the returns are measured to, not the date of the update run. Issuer ETF returns are often month-end, stock returns daily, so compare rows with the same date or use Hide stale',
      ru: 'Дата последней цены, до которой посчитаны доходности, а не дата прогона. Доходности ETF от эмитентов часто на конец месяца, у акций - дневные, поэтому сравнивают строки с одной датой или включают Hide stale',
    },
  }),
  def({
    id: 'ytdAsOf', name: { en: 'YTD as of', ru: 'YTD на дату' }, formula: 'ISO date of the issuer\'s YTD figure', unit: 'date', basis: 'meta', source: 'issuer', direction: 'neutral', appliesTo: ETF,
    short: { en: 'Date of the YTD return when it differs from the other returns', ru: 'Дата доходности YTD, если она отличается от остальных' },
    guide: {
      en: 'Some issuers publish the year-to-date return daily while the longer returns are month-end. This date belongs to the ytd value; the other horizons use performanceAsOf',
      ru: 'Некоторые эмитенты публикуют доходность с начала года ежедневно, а длинные доходности - на конец месяца. Эта дата относится к значению ytd, остальные горизонты - к performanceAsOf',
    },
  }),
  def({
    id: 'distributionYield', name: { en: 'Distribution rate', ru: 'Ставка распределения' }, formula: 'latest distribution × payments per year / price or NAV × 100 (issuer)', unit: 'percent', basis: 'issuer', source: 'issuer', direction: 'higher-is-better', appliesTo: ETF,
    nullWhen: { en: 'the issuer publishes no distribution rate', ru: 'эмитент не публикует ставку распределения' },
    short: { en: 'Latest payout annualized, as a percent of the price', ru: 'Последняя выплата в годовом выражении в процентах от цены' },
    guide: {
      en: 'The issuer\'s distribution rate: the latest distribution multiplied by the number of payments per year, divided by the price or NAV. It reacts fast to a change in payouts but overstates the yield of option-income and covered-call funds whose distributions include return of capital. Compare it with the 12-month yield and the SEC yield',
      ru: 'Ставка распределения эмитента: последняя выплата, умноженная на число выплат в год и делённая на цену или NAV. Быстро реагирует на изменение выплат, но завышает доходность опционных фондов и covered-call, где в выплатах есть возврат капитала. Её сравнивают с доходностью за 12 месяцев и SEC yield',
    },
  }),
  def({
    id: 'yield12M', name: { en: '12-month yield', ru: 'Доходность за 12 месяцев' }, formula: 'distributions of the last 12 months / price or NAV × 100 (issuer)', unit: 'percent', basis: 'ttm', source: 'issuer', direction: 'higher-is-better', appliesTo: ETF,
    nullWhen: { en: 'the issuer publishes no 12-month yield', ru: 'эмитент не публикует доходность за 12 месяцев' },
    short: { en: 'Payouts of the last year as a percent of the price', ru: 'Выплаты за последний год в процентах от цены' },
    guide: {
      en: 'The sum of the fund\'s distributions over the last 12 months divided by the price or NAV, as published by the issuer. It reflects what holders really received, including capital gains and special payouts, so a one-off year-end distribution can inflate it',
      ru: 'Сумма выплат фонда за последние 12 месяцев, делённая на цену или NAV, по данным эмитента. Показывает, что держатели реально получили, включая прирост капитала и спецвыплаты, поэтому разовая выплата в конце года может её раздуть',
    },
  }),
  def({
    id: 'secYield', name: { en: 'SEC 30-day yield', ru: 'SEC-доходность за 30 дней' }, formula: 'net investment income of the last 30 days per share / max offering price, annualized (SEC standard, issuer)', unit: 'percent', basis: 'issuer', source: 'issuer', direction: 'higher-is-better', appliesTo: ETF,
    nullWhen: { en: 'the issuer publishes no SEC yield for the fund', ru: 'эмитент не публикует SEC-доходность фонда' },
    short: { en: 'Standardized yield after fees, comparable across funds', ru: 'Стандартизированная доходность после комиссий, сравнимая между фондами' },
    guide: {
      en: 'The SEC 30-day yield is the standardized measure the SEC requires: the net investment income of the last 30 days after expenses, annualized. It excludes capital gains and return of capital, so it is the fairest yield to compare bond and dividend funds. It is net of fee waivers; secYieldUnsubsidized shows the yield without them',
      ru: 'SEC-доходность за 30 дней - стандартная мера, которую требует SEC: чистый инвестиционный доход за последние 30 дней после расходов в годовом выражении. Она не включает прирост капитала и возврат капитала, поэтому честнее всего сравнивает облигационные и дивидендные фонды. Учитывает скидки по комиссиям; secYieldUnsubsidized показывает доходность без них',
    },
  }),
  def({
    id: 'secYieldUnsubsidized', name: { en: 'SEC yield, unsubsidized', ru: 'SEC-доходность без субсидий' }, formula: 'SEC 30-day yield without fee waivers and reimbursements (issuer)', unit: 'percent', basis: 'issuer', source: 'issuer', direction: 'higher-is-better', appliesTo: ETF,
    nullWhen: { en: 'the issuer does not publish it', ru: 'эмитент её не публикует' },
    short: { en: 'SEC yield the fund would have without fee waivers', ru: 'SEC-доходность, которая была бы без скидок по комиссиям' },
    guide: {
      en: 'The SEC 30-day yield computed as if the manager did not waive part of the fees. A gap to the subsidized yield shows how much of the income depends on a waiver that can end; equal values mean no waiver',
      ru: 'SEC-доходность за 30 дней, посчитанная так, будто управляющий не снижал часть комиссий. Разница с субсидированной доходностью показывает, сколько дохода держится на скидке, которая может закончиться; равные значения - скидки нет',
    },
  }),
  def({
    id: 'indicatedDividendYield', name: { en: 'Indicated yield', ru: 'Расчётная доходность' }, formula: 'latest distribution × payments per year / NAV or price × 100 (computed by the brand updater)', unit: 'percent', basis: 'issuer', source: 'computed', direction: 'higher-is-better', appliesTo: ETF,
    nullWhen: { en: 'no recent distribution or no known payment frequency', ru: 'нет недавней выплаты или неизвестна частота выплат' },
    short: { en: 'Latest payout annualized by the updater', ru: 'Последняя выплата в годовом выражении, расчёт апдейтера' },
    guide: {
      en: 'Computed by the brand updater when the issuer publishes no yield: the latest official distribution times the payments per year, divided by the NAV or price. It follows the latest payout, so a fund with irregular payouts can look much higher or lower than its 12-month yield',
      ru: 'Считается апдейтером бренда, когда эмитент не публикует доходность: последняя официальная выплата, умноженная на число выплат в год и делённая на NAV или цену. Следует за последней выплатой, поэтому у фонда с нерегулярными выплатами может сильно отличаться от доходности за 12 месяцев',
    },
  }),
  def({
    id: 'dividendYieldBasis', name: { en: 'Yield definition', ru: 'Определение доходности' }, formula: 'code: official-trailing-12m, official-distribution-rate, official-other, computed-trailing-12m or indicated', unit: 'category', basis: 'meta', source: 'issuer', direction: 'neutral', appliesTo: ETF,
    nullWhen: { en: 'the dividend yield is empty', ru: 'дивидендная доходность пуста' },
    short: { en: 'Which definition the ETF dividend yield uses', ru: 'Какое определение у дивидендной доходности ETF' },
    guide: {
      en: 'A code that names the definition behind dividendYield of an ETF: an official trailing 12-month yield, an official distribution rate, another official yield, a 12-month yield computed by the updater, or an indicated yield. Compare yields of funds with the same code; a distribution rate usually reads higher than a trailing yield',
      ru: 'Код определения, по которому посчитана dividendYield у ETF: официальная доходность за 12 месяцев, официальная ставка распределения, другая официальная доходность, доходность за 12 месяцев, посчитанная апдейтером, или расчётная доходность. Сравнивают доходности фондов с одинаковым кодом; ставка распределения обычно выше доходности за 12 месяцев',
    },
  }),
  def({
    id: 'dividendYieldBasisText', name: { en: 'Yield definition (text)', ru: 'Определение доходности (текст)' }, formula: 'text written by the brand updater', unit: 'text', basis: 'meta', source: 'issuer', direction: 'neutral', appliesTo: ETF,
    short: { en: 'Plain-language source of the ETF dividend yield', ru: 'Источник доходности ETF простыми словами' },
    guide: {
      en: 'A sentence from the brand updater saying where the ETF dividend yield comes from, for example the official 12-month yield of the fund page, an indicated yield computed from the latest distribution, or why no yield is published (a data limitation, not a zero yield)',
      ru: 'Фраза апдейтера бренда о том, откуда взята доходность ETF: например, официальная доходность за 12 месяцев со страницы фонда, расчётная доходность по последней выплате или почему доходности нет (ограничение данных, а не нулевая доходность)',
    },
  }),
  def({
    id: 'dividendYieldSource', name: { en: 'Yield source', ru: 'Источник доходности' }, formula: 'text written by the brand updater', unit: 'text', basis: 'meta', source: 'issuer', direction: 'neutral', appliesTo: ETF,
    short: { en: 'Where the ETF dividend yield was read', ru: 'Откуда прочитана доходность ETF' },
    guide: {
      en: 'Names the page, file or computation the ETF dividend yield was taken from, so a surprising value can be traced back to the issuer. Empty in brands that describe the source in dividendYieldBasisText instead',
      ru: 'Называет страницу, файл или расчёт, откуда взята доходность ETF, чтобы неожиданное значение можно было проверить у эмитента. Пусто в брендах, которые описывают источник в dividendYieldBasisText',
    },
  }),
  def({
    id: 'dividendYieldComputed', name: { en: 'Yield computed', ru: 'Доходность рассчитана' }, formula: 'true when the updater computed the yield because the issuer published none', unit: 'flag', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: ETF,
    short: { en: 'The ETF yield is the updater\'s estimate, not the issuer\'s figure', ru: 'Доходность ETF - оценка апдейтера, а не цифра эмитента' },
    guide: {
      en: 'True when the issuer publishes no yield for the fund and the updater annualized the latest official distribution instead. Treat such yields as estimates: they move with every payout',
      ru: 'True, когда эмитент не публикует доходность фонда и апдейтер вместо неё перевёл последнюю официальную выплату в годовое выражение. Такие доходности - оценка: они меняются с каждой выплатой',
    },
  }),
  def({
    id: 'secYieldKind', name: { en: 'SEC yield kind', ru: 'Вид SEC-доходности' }, formula: 'text written by the brand updater', unit: 'text', basis: 'meta', source: 'issuer', direction: 'neutral', appliesTo: ETF,
    short: { en: 'Which SEC yield was published or why it is missing', ru: 'Какая SEC-доходность опубликована или почему её нет' },
    guide: {
      en: 'Describes the SEC yield of the row: the official 30-day yield of the fund page, or a note that the issuer does not publish one for this fund. An empty SEC yield with such a note is a data limitation, not a zero yield',
      ru: 'Описывает SEC-доходность строки: официальная доходность за 30 дней со страницы фонда или пометка, что эмитент её для этого фонда не публикует. Пустая SEC-доходность с такой пометкой - ограничение данных, а не нулевая доходность',
    },
  }),
  def({
    id: 'range52wClose', name: { en: '52-week range close', ru: 'Закрытие для годового диапазона' }, formula: 'last close of the published history used for range52w', unit: 'usd', basis: 'price', source: 'computed', direction: 'neutral', appliesTo: ETF,
    nullWhen: { en: 'fewer than two closes are published', ru: 'опубликовано меньше двух закрытий' },
    short: { en: 'The close the ETF range position is measured at', ru: 'Закрытие, по которому считается положение ETF в диапазоне' },
    guide: {
      en: 'The last close of the fund\'s published history that range52w positions between the 52-week low and high. It can differ from the row\'s headline close, which may come from another source or date',
      ru: 'Последнее закрытие опубликованной истории фонда, которое range52w располагает между минимумом и максимумом за 52 недели. Оно может отличаться от основной цены строки, взятой из другого источника или на другую дату',
    },
  }),
  def({
    id: 'range52wAsOf', name: { en: '52-week range as of', ru: 'Годовой диапазон на дату' }, formula: 'date of range52wClose', unit: 'date', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: ETF,
    short: { en: 'Date of the close used for the ETF range position', ru: 'Дата закрытия для положения ETF в диапазоне' },
    guide: {
      en: 'The date of range52wClose. Funds whose history is updated monthly show an older date here; their range position describes that day, not today',
      ru: 'Дата range52wClose. У фондов с ежемесячно обновляемой историей здесь более старая дата, и положение в диапазоне описывает тот день, а не сегодняшний',
    },
  }),
  def({
    id: 'range52wSince', name: { en: 'Range since launch', ru: 'Диапазон с запуска' }, formula: 'first published close when the history is shorter than 52 weeks, else empty', unit: 'date', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: ETF,
    short: { en: 'Start of a shorter-than-a-year range for young funds', ru: 'Начало диапазона короче года у молодых фондов' },
    guide: {
      en: 'For a fund younger than 52 weeks the range uses its whole history, and this date marks where it starts. An empty value means a full one-year window. A short window makes the range position less meaningful',
      ru: 'У фонда моложе 52 недель диапазон берётся по всей его истории, и эта дата показывает её начало. Пустое значение - полное годовое окно. Короткое окно делает положение в диапазоне менее показательным',
    },
  }),
  def({
    id: 'range52wBasis', name: { en: 'Range price column', ru: 'Ценовая колонка диапазона' }, formula: 'name of the history column used: Close, Market Price or NAV', unit: 'category', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: ETF,
    short: { en: 'Which price series the ETF range uses', ru: 'По какому ценовому ряду считается диапазон ETF' },
    guide: {
      en: 'Names the column of the fund\'s history the 52-week range is computed from: the market close, the market price or the NAV. NAV and market price differ by the premium or discount, which matters for thinly traded funds',
      ru: 'Называет колонку истории фонда, по которой считается годовой диапазон: рыночное закрытие, рыночная цена или NAV. NAV и рыночная цена различаются на премию или дисконт, что важно для малоликвидных фондов',
    },
  }),
];

/** Issuer display texts that travel next to a number in the ETF feeds: same meaning, kept to show the issuer's own formatting */
const TEXT_COMPANIONS = ['dividendYield', 'distributionYield', 'yield12M', 'secYield', 'secYieldUnsubsidized', 'indicatedDividendYield', 'ytd', 'tr1y', 'tr3y', 'tr5y', 'tr10y', 'cagr3y', 'cagr5y', 'cagr10y', 'siAnn'];

// ---------------------------------------------------------------------------
// price and swing metrics (plan 1.5 "Цена и свинги", scripts/metrics/swing.ts): stocks from the full daily Yahoo chart now,
// ETFs from the same block in the 29 brand updaters later (plan 1.6); until then an ETF row has them empty

const SWING_BASIS: Text = {
  en: 'Daily closes of the Yahoo chart, split adjusted but not dividend adjusted (the close field, not adjclose), over the whole series the updater downloads (HISTORY_RANGE, max by default: from the listing)',
  ru: 'Дневные закрытия графика Yahoo с поправкой на сплиты, но без поправки на дивиденды (поле close, не adjclose), по всему ряду, который загружает апдейтер (HISTORY_RANGE, по умолчанию max: с начала торгов)',
};
const ETF_LATER: Text = {
  en: 'ETFs get the same values from the shared block of the brand updaters (plan 1.6); until a brand publishes them the ETF row is empty',
  ru: 'ETF получат те же значения из общего блока брендовых апдейтеров (план 1.6); пока бренд их не публикует, у строки ETF значение пустое',
};
/** Every swing guide ends with the price basis and the ETF note, so each article stands on its own */
const swing = (spec: Omit<Spec, 'basis' | 'source' | 'appliesTo'>): MetricDef => def({
  ...spec, basis: 'price', source: 'yahoo-chart', appliesTo: BOTH,
  guide: { en: `${spec.guide.en}\n\nPrices: ${SWING_BASIS.en}. ${ETF_LATER.en}`, ru: `${spec.guide.ru}\n\nЦены: ${SWING_BASIS.ru}. ${ETF_LATER.ru}` },
});

const SWINGS: MetricDef[] = [
  swing({
    id: 'pctFrom52wHigh', name: { en: 'Distance from 52-week high', ru: 'Отклонение от максимума за 52 недели' }, formula: '(price / week52High - 1) × 100',
    unit: 'percent', direction: 'neutral', thresholds: { good: -20 },
    nullWhen: { en: 'no price or no 52-week high', ru: 'нет цены или максимума за 52 недели' },
    short: { en: 'How far below its 52-week high the price is', ru: 'Насколько цена ниже максимума за 52 недели' },
    guide: {
      en: 'The last price relative to the 52-week high in percent: 0 at the high, -20 means 20% below it. The high is the highest daily close of 52 weeks, so a record close gives exactly 0. A drawdown of 20% or more from the yearly high is the classic bear-market mark for a single stock; read it with range52w, which also knows the low',
      ru: 'Последняя цена относительно максимума за 52 недели в процентах: 0 - на максимуме, -20 - на 20% ниже. Максимум - самое высокое дневное закрытие за 52 недели, поэтому рекордное закрытие даёт ровно 0. Просадка от 20% от годового максимума - классическая отметка медвежьего рынка для отдельной бумаги; её читают вместе с range52w, который знает и минимум',
    },
  }),
  swing({
    id: 'athPrice', name: { en: 'All-time high close', ru: 'Исторический максимум закрытия' }, formula: 'max(daily close) over the whole downloaded history, split adjusted, not dividend adjusted',
    unit: 'usd', direction: 'neutral',
    nullWhen: { en: 'no price history', ru: 'нет истории цен' },
    short: { en: 'Highest daily close ever, split adjusted', ru: 'Самое высокое дневное закрытие за всю историю с поправкой на сплиты' },
    guide: {
      en: 'The highest daily close of the whole price history, adjusted for splits but not for dividends, so it is comparable with today\'s price. Intraday spikes are not counted: a close is what holders could actually sell at. athDate is its date and athBasis says which history it covers (daily closes since the first date of the series). A run with a shorter HISTORY_RANGE sees only that window, and athBasis then shows the later start',
      ru: 'Самое высокое дневное закрытие за всю историю цен с поправкой на сплиты, но не на дивиденды, поэтому оно сравнимо с сегодняшней ценой. Внутридневные выбросы не учитываются: закрытие - это цена, по которой держатель действительно мог продать. athDate - его дата, athBasis - какую историю он покрывает (дневные закрытия с первой даты ряда). Прогон с коротким HISTORY_RANGE видит только это окно, и athBasis тогда показывает более позднее начало',
    },
  }),
  swing({
    id: 'athDate', name: { en: 'All-time high date', ru: 'Дата исторического максимума' }, formula: 'date of athPrice (the earliest one on a tie)',
    unit: 'date', direction: 'neutral',
    nullWhen: { en: 'no price history', ru: 'нет истории цен' },
    short: { en: 'When the record close happened', ru: 'Когда было рекордное закрытие' },
    guide: {
      en: 'The trading day of the all-time high close, the earliest one when the record was matched later. A recent date means the stock is near its highs in a trend; a date many years back with a deep pctFromAth means a long recovery is still ahead, as with the 2000 tech peak',
      ru: 'Торговый день исторического максимума закрытия, самый ранний, если рекорд потом повторялся. Недавняя дата - бумага у максимумов в тренде; дата много лет назад вместе с глубоким pctFromAth - впереди долгое восстановление, как после пика техкомпаний 2000 года',
    },
  }),
  swing({
    id: 'athBasis', name: { en: 'All-time high basis', ru: 'Основа исторического максимума' }, formula: '"daily closes since <first date of the series>"',
    unit: 'text', direction: 'neutral',
    nullWhen: { en: 'no price history', ru: 'нет истории цен' },
    short: { en: 'Which history the all-time high covers', ru: 'Какую историю покрывает исторический максимум' },
    guide: {
      en: 'Says how deep the history behind athPrice is: daily closes since the first date of the Yahoo series. With the default HISTORY_RANGE of max that is the listing date (or the first date Yahoo has), so the value is a true all-time high; a shorter range makes it the high of that window only, and this text makes that visible',
      ru: 'Говорит, насколько глубока история за athPrice: дневные закрытия с первой даты ряда Yahoo. При HISTORY_RANGE по умолчанию (max) это дата начала торгов (или первая дата, которая есть у Yahoo), и значение - настоящий исторический максимум; более короткий диапазон делает его максимумом только этого окна, и этот текст это показывает',
    },
  }),
  swing({
    id: 'pctFromAth', name: { en: 'Distance from all-time high', ru: 'Отклонение от исторического максимума' }, formula: '(price / athPrice - 1) × 100',
    unit: 'percent', direction: 'neutral', thresholds: { good: -30 },
    nullWhen: { en: 'no price history', ru: 'нет истории цен' },
    short: { en: 'How far below its record close the price is', ru: 'Насколько цена ниже рекордного закрытия' },
    guide: {
      en: 'The last price relative to the highest close ever, split adjusted but not dividend adjusted, in percent: 0 at a record, -30 means 30% below it. Buy-low investors look for deep drawdowns in healthy businesses, and the all-time high is a natural exit target for the swing preset. A small positive value is possible when the live price is above the last record close',
      ru: 'Последняя цена относительно самого высокого закрытия за всю историю с поправкой на сплиты, но не на дивиденды, в процентах: 0 - на рекорде, -30 - на 30% ниже. Кто добирает ниже, ищет глубокие просадки у здоровых компаний, а исторический максимум - естественная цель продажи для пресета свингов. Небольшое положительное значение возможно, когда текущая цена выше последнего рекордного закрытия',
    },
  }),
  swing({
    id: 'volatility1y', name: { en: 'Volatility 1Y', ru: 'Волатильность за год' }, formula: 'sample stdev of the last 252 daily log returns ln(close[t] / close[t-1]) × √252 × 100',
    unit: 'percent', direction: 'neutral', thresholds: { good: 45 },
    nullWhen: { en: 'fewer than 253 daily closes (252 returns) or no price movement at all', ru: 'меньше 253 дневных закрытий (252 доходностей) или цена совсем не двигалась' },
    short: { en: 'Annualized size of daily price swings', ru: 'Размер дневных колебаний цены в годовом выражении' },
    guide: {
      en: 'The sample standard deviation of the last 252 daily log returns, annualized with √252, in percent. Broad index funds sit near 15%, large stable stocks at 20-30%, swing candidates at 45% and more. Higher volatility means wider swings to trade, and wider losses if the thesis is wrong. Dividends are not in the closes, so an ex-dividend day counts as a small drop',
      ru: 'Выборочное стандартное отклонение последних 252 дневных логарифмических доходностей, приведённое к году через √252, в процентах. Широкие индексные фонды - около 15%, крупные стабильные акции - 20-30%, кандидаты для свинга - от 45%. Чем выше волатильность, тем шире размах для торговли и тем больше потери, если тезис неверен. Дивиденды в закрытиях не учтены, поэтому день отсечки считается небольшим падением',
    },
  }),
  swing({
    id: 'sigmaFromMean60d', name: { en: 'Sigma from 60-day mean', ru: 'Отклонение от 60-дневной средней в σ' }, formula: '(price - mean of the last 60 closes) / sample stdev of those 60 closes',
    unit: 'ratio', direction: 'neutral',
    nullWhen: { en: 'fewer than 60 daily closes or 60 equal closes', ru: 'меньше 60 дневных закрытий или 60 одинаковых закрытий' },
    short: { en: 'How stretched the price is versus its 60-day average', ru: 'Насколько цена отклонилась от средней за 60 дней' },
    guide: {
      en: 'The distance of the last price from the average of the last 60 daily closes, in sample standard deviations of those closes. Around -2 the price is stretched to the downside, a buy zone for swing trading; around +2 it is stretched up, a zone to take profits. The average lives only inside this metric, there is no separate moving-average column',
      ru: 'Расстояние последней цены от средней последних 60 дневных закрытий в выборочных стандартных отклонениях этих закрытий. Около -2 цена растянута вниз, зона покупки для свинга; около +2 - растянута вверх, зона фиксации прибыли. Средняя живёт только внутри этой метрики, отдельной колонки скользящей средней нет',
    },
  }),
  swing({
    id: 'high60d', name: { en: '60-day high', ru: 'Максимум за 60 дней' }, formula: 'max of the last 60 daily closes',
    unit: 'usd', direction: 'neutral',
    nullWhen: { en: 'fewer than 60 daily closes', ru: 'меньше 60 дневных закрытий' },
    short: { en: 'Top of the latest swing: highest of 60 closes', ru: 'Верх последнего свинга: максимум 60 закрытий' },
    guide: {
      en: 'The highest of the last 60 daily closes, about three months of trading: the upper edge of the latest swing. A swing trader who bought near low60d sets a first profit target near this level; a close above it is a breakout of the range',
      ru: 'Самое высокое из последних 60 дневных закрытий, примерно три месяца торгов: верхняя граница последнего свинга. Свинг-трейдер, купивший у low60d, ставит первую цель фиксации прибыли около этого уровня; закрытие выше - выход из диапазона вверх',
    },
  }),
  swing({
    id: 'low60d', name: { en: '60-day low', ru: 'Минимум за 60 дней' }, formula: 'min of the last 60 daily closes',
    unit: 'usd', direction: 'neutral',
    nullWhen: { en: 'fewer than 60 daily closes', ru: 'меньше 60 дневных закрытий' },
    short: { en: 'Bottom of the latest swing: lowest of 60 closes', ru: 'Низ последнего свинга: минимум 60 закрытий' },
    guide: {
      en: 'The lowest of the last 60 daily closes: the lower edge of the latest swing. Buying close to it keeps the distance to a stop just below it short; a close under it breaks the range down and usually ends the swing idea',
      ru: 'Самое низкое из последних 60 дневных закрытий: нижняя граница последнего свинга. Покупка рядом с ним держит расстояние до стопа чуть ниже короткой; закрытие под ним ломает диапазон вниз и обычно отменяет идею свинга',
    },
  }),
];

// ---------------------------------------------------------------------------
// SEC quarters and TTM (plan 1.2, 1.5, 1.7; scripts/sec/companyfacts.ts and scripts/metrics/fundamentals.ts). TTM = last fiscal
// year + current year-to-date - the same year-to-date a year earlier (the fiscal year itself when the latest filing is a 10-K);
// balance lines at the TTM date are the last quarter. ttmAsOf on the row is the end of that quarter

const TTM_NOTE: Text = {
  en: 'TTM is the last fiscal year plus the current year-to-date minus the same year-to-date a year earlier, from the 10-K and 10-Q facts of SEC EDGAR; balance sheet lines are those of the last quarter, whose end is ttmAsOf. A foreign issuer without quarterly XBRL (most 20-F filers) uses its last fiscal year (ttmIsAnnual), in its reporting currency. Empty when the quarters of a 10-K filer stopped more than 200 days before the last close',
  ru: 'TTM - последний финансовый год плюс текущий период с начала года минус тот же период годом раньше, по фактам 10-K и 10-Q из SEC EDGAR; строки баланса берутся на последний квартал, его дата - ttmAsOf. Иностранный эмитент без квартального XBRL (большинство подающих 20-F) берёт последний финансовый год (ttmIsAnnual) в валюте своей отчётности. Пусто, когда кварталы компании с отчётами 10-K закончились больше чем за 200 дней до последней цены',
};
const FIN_EMPTY: Text = {
  en: 'Empty for banks and insurers (Yahoo industry Banks or Insurance), plan 1.7: their EBITDA, current ratio and free cash flow carry no meaning',
  ru: 'Пусто у банков и страховых (отрасль Yahoo Banks или Insurance), план 1.7: EBITDA, текущая ликвидность и свободный денежный поток у них не имеют смысла',
};
const ttm = (spec: Spec): MetricDef => def({ ...spec, guide: { en: `${spec.guide.en}. ${TTM_NOTE.en}`, ru: `${spec.guide.ru}. ${TTM_NOTE.ru}` } });

const SEC_DERIVED: MetricDef[] = [
  ttm({
    id: 'operatingMargin', name: { en: 'Operating margin', ru: 'Операционная маржа' }, formula: 'operating income / revenue × 100, TTM (SEC 10-K and 10-Q)',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 15 },
    nullWhen: { en: 'revenue is zero or negative or operating income is not tagged (banks report none)', ru: 'выручка нулевая или отрицательная либо операционная прибыль не размечена (у банков её нет)' },
    short: { en: 'Operating income as a percent of revenue', ru: 'Операционная прибыль в процентах от выручки' },
    guide: {
      en: 'Operating income of the trailing twelve months divided by revenue of the same months. It shows what the core business earns before interest and taxes, so it is cleaner than the net margin, which one-off gains and write-downs move. Above 15% is strong for most industries; watch its trend in operatingMarginSlope3y',
      ru: 'Операционная прибыль за последние двенадцать месяцев, делённая на выручку за те же месяцы. Показывает, сколько зарабатывает основной бизнес до процентов и налогов, поэтому чище чистой маржи, которую двигают разовые доходы и списания. Выше 15% - сильно для большинства отраслей; тренд смотрят в operatingMarginSlope3y',
    },
  }),
  def({
    id: 'marginNote', name: { en: 'Margin note', ru: 'Пометка к маржам' }, formula: '"revenue below profit" when a net, gross, EBITDA or operating margin is above 100% or TTM net income is above TTM revenue; "FCF above revenue" when the FCF margin is above 100% or TTM FCF is above TTM revenue; both joined with "; "; else empty',
    unit: 'text', basis: 'ttm', source: 'sec', direction: 'neutral',
    short: { en: 'Why the margins are empty: impossible values above 100%', ru: 'Почему маржи пустые: невозможные значения выше 100%' },
    guide: {
      en: 'A margin above 100% is impossible, so the updater does not publish one (owner 2026-11-15). "revenue below profit": the tagged revenue is only a part of the real one (FUTU tagged 1.36B of revenue next to 1.45B of net income, an operating margin of 133%), so every ratio over revenue is empty: the net, gross, EBITDA, FCF and operating margins, their changes and 3-year trends, capex to revenue. "FCF above revenue": the operating cash flow carries money that is not earned (client funds of a broker, sales of investments of a closed-end fund or a BDC), so the FCF margin and the cash conversion ratios cfoToNi and fcfToNi are empty. Amounts, growth rates and multiples stay; a real high margin of 90% stays too',
      ru: 'Маржа выше 100% невозможна, поэтому апдейтер её не публикует (владелец, 2026-11-15). «revenue below profit»: размеченная выручка - только часть настоящей (у FUTU выручка 1,36 млрд при чистой прибыли 1,45 млрд, операционная маржа 133%), поэтому пусты все отношения к выручке: чистая, валовая, EBITDA, FCF и операционная маржа, их изменения и тренды за 3 года, капзатраты к выручке. «FCF above revenue»: операционный поток несёт не заработанные деньги (средства клиентов брокера, продажи вложений закрытого фонда или BDC), поэтому пусты маржа FCF и конверсия в деньги cfoToNi и fcfToNi. Суммы, темпы роста и мультипликаторы остаются; настоящая высокая маржа 90% тоже остаётся',
    },
  }),
  def({
    id: 'grossMarginSlope3y', name: { en: 'Gross margin trend 3Y', ru: 'Тренд валовой маржи за 3 года' }, formula: 'least-squares slope of the gross margins of the latest 4 fiscal years (FY-3 to FY0), percentage points per year',
    unit: 'pp', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: { good: 0 },
    nullWhen: { en: 'one of the 4 fiscal years is missing, not a year apart, or has no positive revenue or gross profit', ru: 'нет одного из 4 финансовых лет, года не идут подряд или в году нет положительной выручки или валовой прибыли' },
    short: { en: 'Yearly change of the gross margin trend', ru: 'Годовое изменение тренда валовой маржи' },
    guide: {
      en: 'The slope of a straight line fitted through the gross margins of the latest four fiscal years (10-K), in percentage points per year. A rising gross margin means pricing power or a better product mix; a falling one with rising revenue means growth is bought with price cuts. Unlike the two-point grossMarginDelta3y it is not thrown off by one odd year',
      ru: 'Наклон прямой, проведённой через валовые маржи последних четырёх финансовых лет (10-K), в процентных пунктах за год. Растущая валовая маржа - ценовая власть или лучший состав продаж; падающая при растущей выручке - рост куплен скидками. В отличие от разницы двух точек grossMarginDelta3y одна странная годовая точка его не сбивает',
    },
  }),
  def({
    id: 'operatingMarginSlope3y', name: { en: 'Operating margin trend 3Y', ru: 'Тренд операционной маржи за 3 года' }, formula: 'least-squares slope of the operating margins of the latest 4 fiscal years (FY-3 to FY0), percentage points per year',
    unit: 'pp', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: { good: 0 },
    nullWhen: { en: 'one of the 4 fiscal years is missing, not a year apart, or has no positive revenue or operating income line', ru: 'нет одного из 4 финансовых лет, года не идут подряд или в году нет положительной выручки или строки операционной прибыли' },
    short: { en: 'Yearly change of the operating margin trend', ru: 'Годовое изменение тренда операционной маржи' },
    guide: {
      en: 'The slope of a straight line fitted through the operating margins of the latest four fiscal years (10-K), in percentage points per year. A positive slope means the business gets more profitable as it grows (operating leverage); unlike a two-point delta it is not thrown off by one odd year. The undervalued preset asks for a slope above 0',
      ru: 'Наклон прямой, проведённой через операционные маржи последних четырёх финансовых лет (10-K), в процентных пунктах за год. Положительный наклон - бизнес становится рентабельнее по мере роста (операционный рычаг); в отличие от разницы двух точек одна странная годовая точка его не сбивает. Пресет «Недооценённые» требует наклон выше 0',
    },
  }),
  ttm({
    id: 'cfoToNi', name: { en: 'Cash conversion (CFO / NI)', ru: 'Конверсия в деньги (CFO / NI)' }, formula: 'operating cash flow / net income, TTM', unit: 'ratio', basis: 'ttm', source: 'sec', direction: 'neutral', thresholds: { good: 1 },
    nullWhen: { en: 'net income is zero or negative or a value is missing', ru: 'чистая прибыль нулевая или отрицательная либо нет значения' },
    short: { en: 'Operating cash per dollar of reported profit', ru: 'Операционные деньги на доллар отчётной прибыли' },
    guide: {
      en: 'Operating cash flow divided by net income, both over the trailing twelve months. Between 0.8 and 1.5 earnings are backed by cash. Persistently below 0.8 means profits sit in receivables or inventory, the main red flag of the plan ("net income grows, cash flow does not"); far above 1.5 usually means large non-cash charges',
      ru: 'Операционный денежный поток, делённый на чистую прибыль, оба за последние двенадцать месяцев. От 0,8 до 1,5 прибыль подкреплена деньгами. Устойчиво ниже 0,8 - прибыль оседает в дебиторке или запасах, это главный красный флаг плана («прибыль растёт, денежный поток нет»); намного выше 1,5 - обычно большие неденежные списания',
    },
  }),
  ttm({
    id: 'fcfToNi', name: { en: 'FCF to net income', ru: 'FCF к чистой прибыли' }, formula: '(operating cash flow - capex) / net income, TTM', unit: 'ratio', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 0.8 },
    nullWhen: { en: 'net income is zero or negative or a value is missing', ru: 'чистая прибыль нулевая или отрицательная либо нет значения' }, sectorNotes: FIN_EMPTY,
    short: { en: 'Free cash per dollar of reported profit', ru: 'Свободные деньги на доллар отчётной прибыли' },
    guide: {
      en: 'Free cash flow (operating cash flow minus capital expenditures) divided by net income over the trailing twelve months. It is the stricter cash conversion: around 1 or above means the profit is available to owners; far below 1 means a capital-hungry phase or profits that do not turn into cash',
      ru: 'Свободный денежный поток (операционный поток минус капзатраты), делённый на чистую прибыль за последние двенадцать месяцев. Это более строгая конверсия: около 1 и выше - прибыль доступна владельцам; намного ниже 1 - фаза больших вложений или прибыль, которая не превращается в деньги',
    },
  }),
  ttm({
    id: 'interestCoverage', name: { en: 'Interest coverage', ru: 'Покрытие процентов' }, formula: 'EBIT / interest expense, TTM; EBIT = operating income, else pretax income + interest expense; without an interest expense tag: EBIT of the latest fiscal year / interest paid of that year (interestCoverageNote "interest paid")',
    unit: 'ratio', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 5, bad: 1.5 },
    nullWhen: { en: 'interest expense is zero, negative or not tagged; with zero debt interestCoverageNote says "no debt"', ru: 'процентные расходы нулевые, отрицательные или не размечены; при нулевом долге interestCoverageNote говорит «no debt»' }, sectorNotes: FIN_EMPTY,
    short: { en: 'How many times operating profit covers interest', ru: 'Во сколько раз операционная прибыль покрывает проценты' },
    guide: {
      en: 'Operating income (EBIT) of the trailing twelve months divided by the interest expense of the same months. Above 5 the debt is easily serviced, below 1.5 a weak year can make interest unpayable, a negative value means an operating loss. Not every filer tags interest expense: then the value comes from the cash paid for interest of the latest fiscal year against that year\'s EBIT (the note says "interest paid"), empty when that is not tagged either, and a company with zero debt gets the note "no debt" instead of a number',
      ru: 'Операционная прибыль (EBIT) за последние двенадцать месяцев, делённая на процентные расходы за те же месяцы. Выше 5 - долг обслуживается легко, ниже 1,5 - слабый год может сделать проценты неподъёмными, отрицательное значение - операционный убыток. Не все эмитенты размечают процентные расходы: тогда значение берётся из денег, уплаченных по процентам за последний финансовый год, к EBIT того года (пометка «interest paid»), а если нет и их - пусто; компания с нулевым долгом получает пометку «no debt» вместо числа',
    },
  }),
  def({
    id: 'interestCoverageNote', name: { en: 'Interest coverage note', ru: 'Пометка к покрытию процентов' }, formula: '"no debt" when the debt at the TTM date is 0 and there is no interest expense, else empty',
    unit: 'text', basis: 'ttm', source: 'sec', direction: 'neutral', sectorNotes: FIN_EMPTY,
    short: { en: 'Why interest coverage is empty: no debt', ru: 'Почему покрытие процентов пустое: нет долга' },
    guide: {
      en: 'Explains an empty interestCoverage: "no debt" means the balance sheet of the last quarter shows zero debt and no interest is paid, which is the best possible coverage rather than missing data. An empty note next to an empty coverage means the interest expense is simply not tagged',
      ru: 'Объясняет пустое interestCoverage: «no debt» означает, что в балансе последнего квартала долг нулевой и проценты не платятся, это лучшее возможное покрытие, а не нехватка данных. Пустая пометка рядом с пустым покрытием значит, что процентные расходы просто не размечены',
    },
  }),
  ttm({
    id: 'cashRunwayMonths', name: { en: 'Cash runway', ru: 'Запас кэша' }, formula: '(cash + short-term investments) / (-FCF TTM / 12), months; only when FCF TTM < 0',
    unit: 'count', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 24, bad: 12 },
    nullWhen: { en: 'free cash flow is zero or positive (the company does not burn cash) or a value is missing', ru: 'свободный денежный поток нулевой или положительный (компания не сжигает деньги) или нет значения' }, sectorNotes: FIN_EMPTY,
    short: { en: 'Months the cash lasts at the current burn', ru: 'На сколько месяцев хватит денег при текущем расходе' },
    guide: {
      en: 'For a company that burns cash: cash and short-term investments of the last quarter divided by the monthly burn, where the burn is the negative free cash flow of the trailing twelve months divided by 12. Below 12 months the company will likely raise money soon (dilution or debt), which is the stop factor of the growing archetype; above 24 it has time. Empty for companies with positive free cash flow',
      ru: 'Для компании, которая сжигает деньги: кэш и краткосрочные вложения последнего квартала, делённые на месячный расход, где расход - отрицательный свободный денежный поток за двенадцать месяцев, делённый на 12. Меньше 12 месяцев - компания скоро будет привлекать деньги (размытие или долг), это стоп-фактор архетипа растущих; больше 24 - время есть. Пусто у компаний с положительным свободным потоком',
    },
  }),
  ttm({
    id: 'altmanZ', name: { en: 'Altman Z-score', ru: 'Altman Z-score' }, formula: 'classic: 1.2·X1 + 1.4·X2 + 3.3·X3 + 0.6·market cap / liabilities + 1.0·revenue / assets; Z\'\': 6.56·X1 + 3.26·X2 + 6.72·X3 + 1.05·equity / liabilities; X1 = working capital / assets, X2 = retained earnings / assets, X3 = EBIT TTM / assets',
    unit: 'ratio', basis: 'ttm', source: 'computed', direction: 'higher-is-better', thresholds: { good: 2.99, bad: 1.81 },
    nullWhen: { en: 'a bank, insurer or REIT, or a line is missing (current assets, current liabilities, retained earnings, liabilities, operating income); assets or liabilities not positive', ru: 'банк, страховая или REIT либо нет строки (оборотные активы, краткосрочные обязательства, нераспределённая прибыль, обязательства, операционная прибыль); активы или обязательства не положительны' },
    sectorNotes: { en: 'The classic formula is for manufacturers (Yahoo sectors Industrials, Basic Materials, Consumer Cyclical, Consumer Defensive, Energy, Technology, Healthcare): distress below 1.81, safe above 2.99. Other sectors get Z\'\': distress below 1.1, safe above 2.6. altmanVariant says which one', ru: 'Классическая формула - для производственных компаний (сектора Yahoo Industrials, Basic Materials, Consumer Cyclical, Consumer Defensive, Energy, Technology, Healthcare): дистресс ниже 1,81, безопасно выше 2,99. Остальные сектора получают Z\'\': дистресс ниже 1,1, безопасно выше 2,6. Вариант записан в altmanVariant' },
    short: { en: 'Bankruptcy risk score from the balance sheet and profits', ru: 'Оценка риска банкротства по балансу и прибыли' },
    guide: {
      en: 'Edward Altman\'s bankruptcy predictor combines liquidity (working capital to assets), accumulated profits (retained earnings to assets), operating profitability (EBIT to assets), the cushion of equity over liabilities and, in the classic version, asset turnover. Balance lines are those of the last quarter, EBIT and revenue are TTM. Manufacturers get the classic score (distress below 1.81, safe above 2.99), other sectors the Z\'\' score without the sales term (distress below 1.1, safe above 2.6). Large buybacks shrink retained earnings and can pull a healthy company down, so read it together with interest coverage',
      ru: 'Предиктор банкротства Эдварда Альтмана объединяет ликвидность (оборотный капитал к активам), накопленную прибыль (нераспределённая прибыль к активам), операционную рентабельность (EBIT к активам), запас капитала над обязательствами и, в классическом варианте, оборачиваемость активов. Строки баланса - на последний квартал, EBIT и выручка - TTM. Производственные компании получают классическую оценку (дистресс ниже 1,81, безопасно выше 2,99), остальные - Z\'\' без слагаемого продаж (дистресс ниже 1,1, безопасно выше 2,6). Большие выкупы уменьшают нераспределённую прибыль и могут занизить оценку здоровой компании, поэтому её читают вместе с покрытием процентов',
    },
  }),
  def({
    id: 'altmanVariant', name: { en: 'Altman Z variant', ru: 'Вариант Altman Z' }, formula: '"classic" for the manufacturing sectors, "z2" (Z\'\') for the others; empty when altmanZ is empty',
    unit: 'category', basis: 'meta', source: 'computed', direction: 'neutral',
    short: { en: 'Which Altman formula and thresholds apply', ru: 'Какая формула Альтмана и какие пороги применены' },
    guide: {
      en: 'The variant behind altmanZ: "classic" (manufacturers, uses market cap and sales, distress below 1.81, safe above 2.99) or "z2" (Z\'\' for non-manufacturers, uses book equity and no sales term, distress below 1.1, safe above 2.6). The two scales differ, so compare scores only within one variant',
      ru: 'Вариант формулы altmanZ: «classic» (производственные компании, капитализация и продажи, дистресс ниже 1,81, безопасно выше 2,99) или «z2» (Z\'\' для непроизводственных, балансовый капитал и без продаж, дистресс ниже 1,1, безопасно выше 2,6). Шкалы разные, поэтому оценки сравнивают только внутри одного варианта',
    },
  }),
  def({
    id: 'piotroskiF', name: { en: 'Piotroski F-score', ru: 'Piotroski F-score' }, formula: 'one point each, latest fiscal year vs the one before: NI / assets > 0, CFO > 0, NI / assets up, CFO > NI, long-term debt / assets down (or none), current ratio up, diluted weighted shares not up, gross margin up, revenue / assets up',
    unit: 'count', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: { good: 7, bad: 3 },
    nullWhen: { en: 'any of the 9 tests cannot be computed (a missing line in either year, banks and insurers)', ru: 'хотя бы один из 9 пунктов не считается (нет строки в одном из лет, банки и страховые)' }, sectorNotes: FIN_EMPTY,
    short: { en: 'Nine yes-or-no tests of improving financial health, 0 to 9', ru: 'Девять проверок улучшения финансового здоровья, от 0 до 9' },
    guide: {
      en: 'Joseph Piotroski\'s score gives a point for each of nine tests on the latest two fiscal years (10-K): profitable (return on assets above 0), cash generating (CFO above 0), more profitable than a year ago, cash flow above net income, less long-term debt relative to assets (or none in both years), better current ratio, no dilution (diluted weighted shares not higher), higher gross margin and higher asset turnover. Return on assets uses year-end assets. 7 to 9 is a strong, improving business, 0 to 3 a weak one. The score is empty rather than partial when any test cannot be computed',
      ru: 'Оценка Джозефа Пиотроски даёт балл за каждую из девяти проверок на двух последних финансовых годах (10-K): прибыльность (доходность активов выше 0), денежный поток (CFO выше 0), рентабельность выше прошлогодней, денежный поток выше чистой прибыли, долгосрочный долг к активам снизился (или его нет в обоих годах), текущая ликвидность выросла, нет размытия (средневзвешенное разводнённое число акций не выросло), валовая маржа выросла, оборачиваемость активов выросла. Доходность активов считается на активы конца года. 7-9 - сильный улучшающийся бизнес, 0-3 - слабый. Если хотя бы одна проверка не считается, оценка пустая, а не частичная',
    },
  }),
  def({
    id: 'niVolatility5y', name: { en: 'Net income volatility 5Y', ru: 'Волатильность чистой прибыли за 5 лет' }, formula: 'sample standard deviation of the 5 yearly net income growth rates of the latest 6 fiscal years, percentage points',
    unit: 'pp', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 25 },
    nullWhen: { en: 'fewer than 6 consecutive fiscal years or a base year with net income of zero or less', ru: 'меньше 6 финансовых лет подряд или базовый год с чистой прибылью не больше нуля' },
    short: { en: 'How uneven profit growth has been', ru: 'Насколько неровно росла прибыль' },
    guide: {
      en: 'The standard deviation of the yearly growth rates of net income over five years, in percentage points; it needs six consecutive fiscal years (10-K) whose base years are profitable. Low values mark predictable earnings, the trait of stable compounders. The starting threshold of the undervalued preset is 25 and will be tuned after the first real runs',
      ru: 'Стандартное отклонение годовых темпов роста чистой прибыли за пять лет в процентных пунктах; нужно шесть финансовых лет подряд (10-K) с прибыльными базовыми годами. Низкие значения - предсказуемая прибыль, черта стабильных компаний. Стартовый порог пресета «Недооценённые» - 25, он будет подстроен после первых реальных прогонов',
    },
  }),
  def({
    id: 'fcfVolatility5y', name: { en: 'FCF volatility 5Y', ru: 'Волатильность FCF за 5 лет' }, formula: 'sample standard deviation of the 5 yearly FCF (CFO - capex) growth rates of the latest 6 fiscal years, percentage points',
    unit: 'pp', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 30 },
    nullWhen: { en: 'fewer than 6 consecutive fiscal years or a base year with FCF of zero or less', ru: 'меньше 6 финансовых лет подряд или базовый год с FCF не больше нуля' }, sectorNotes: FIN_EMPTY,
    short: { en: 'How uneven free cash flow growth has been', ru: 'Насколько неровно рос свободный денежный поток' },
    guide: {
      en: 'The standard deviation of the yearly growth rates of free cash flow over five years, in percentage points, from six consecutive fiscal years (10-K) with positive base years. FCF is naturally lumpier than earnings because capital spending comes in waves, so its threshold is looser. Very high values mean the cash flow cannot be extrapolated',
      ru: 'Стандартное отклонение годовых темпов роста свободного денежного потока за пять лет в процентных пунктах, по шести финансовым годам подряд (10-K) с положительными базовыми годами. FCF от природы неровнее прибыли, потому что капзатраты идут волнами, поэтому порог мягче. Очень высокие значения означают, что денежный поток нельзя экстраполировать',
    },
  }),
  ttm({
    id: 'capexToCfo', name: { en: 'CapEx to operating cash flow', ru: 'Капзатраты к операционному потоку' }, formula: 'capital expenditures / operating cash flow × 100, TTM',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 30, bad: 80 },
    sectorNotes: { en: 'Regulated utilities and pipelines spend over 100% of their operating cash by design: the regulator pays a return on that capex. See the Guide section Sectors: what to use and what to ignore', ru: 'Регулируемые коммунальные компании и трубопроводы тратят больше 100% операционного потока по своей природе: регулятор платит доходность на эти вложения. См. раздел Guide «Отрасли: что смотреть и что не смотреть»' },
    nullWhen: { en: 'operating cash flow is zero or negative or capex is not tagged', ru: 'операционный поток нулевой или отрицательный либо капзатраты не размечены' },
    short: { en: 'Share of operating cash reinvested in fixed assets', ru: 'Доля операционных денег, вложенная в основные средства' },
    guide: {
      en: 'Capital expenditures divided by operating cash flow over the trailing twelve months. Below 30% leaves most of the cash for owners; above 80% the business consumes its own cash to grow or to stand still. Compare with the 3-year change of capex intensity to tell a build-out from a structural need',
      ru: 'Капзатраты, делённые на операционный денежный поток за последние двенадцать месяцев. Ниже 30% - большая часть денег остаётся владельцам; выше 80% - бизнес съедает собственные деньги, чтобы расти или просто стоять на месте. Сравнивают с изменением доли капзатрат за 3 года, чтобы отличить стройку от структурной потребности',
    },
  }),
  ttm({
    id: 'capexToRevenue', name: { en: 'CapEx intensity', ru: 'Капиталоёмкость' }, formula: 'capital expenditures / revenue × 100, TTM',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'lower-is-better',
    nullWhen: { en: 'revenue is zero or negative or capex is not tagged', ru: 'выручка нулевая или отрицательная либо капзатраты не размечены' },
    short: { en: 'Capital spending as a percent of revenue', ru: 'Капзатраты в процентах от выручки' },
    guide: {
      en: 'Capital expenditures divided by revenue over the trailing twelve months. Software and services spend a few percent, utilities, telecom and chipmakers 15-30% and more. It sets how much of the operating margin can become free cash flow, so compare it within an industry',
      ru: 'Капзатраты, делённые на выручку за последние двенадцать месяцев. Софт и услуги тратят несколько процентов, коммунальные компании, связь и производители чипов - 15-30% и больше. Она определяет, какая часть операционной маржи может стать свободным денежным потоком, поэтому её сравнивают внутри отрасли',
    },
  }),
  def({
    id: 'capexToRevenueDelta3y', name: { en: 'CapEx intensity change 3Y', ru: 'Изменение доли капзатрат за 3 года' }, formula: 'capex / revenue × 100 of the latest fiscal year - the same of the fiscal year 3 years earlier, percentage points', unit: 'pp', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 0 },
    nullWhen: { en: 'revenue (positive) or capex is missing for an endpoint, or the fiscal years are not 3 years apart', ru: 'нет выручки (положительной) или капзатрат в одной из крайних точек либо года не отстоят на 3 года' },
    short: { en: 'Change of capital spending as a share of revenue', ru: 'Изменение капзатрат как доли выручки' },
    guide: {
      en: 'Capital expenditures as a share of revenue in the latest fiscal year (10-K) minus the same share three fiscal years earlier, in percentage points. Zero or below means growth does not need ever more investment, which is what the cash-flow machines preset wants. A rising share can be a deliberate build-out; read it together with revenue growth',
      ru: 'Доля капзатрат в выручке последнего финансового года (10-K) минус та же доля три финансовых года назад, в процентных пунктах. Ноль и ниже - росту не нужно всё больше вложений, именно этого ждёт пресет «Кэшфлоу-машины». Растущая доля может быть сознательной стройкой; её читают вместе с ростом выручки',
    },
  }),
  ...([3, 5] as const).map((n) => def({
    id: `niGrowth${n}y`, name: { en: `Net income growth ${n}Y`, ru: `Рост чистой прибыли за ${n === 3 ? '3 года' : '5 лет'}` }, formula: `((net income FY0 / net income FY-${n})^(1/${n}) - 1) × 100 (SEC 10-K)`,
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: n === 5 ? { good: 8 } : undefined,
    nullWhen: { en: `an endpoint is missing, zero or negative (a CAGR needs two positive endpoints) or the fiscal years are not ${n} years apart`, ru: `нет одной из крайних точек или она не положительна (CAGR требует двух положительных точек) либо года не отстоят на ${n === 3 ? '3 года' : '5 лет'}` },
    short: { en: `Average yearly net income growth over ${n} fiscal years (CAGR)`, ru: `Среднегодовой рост чистой прибыли за ${n === 3 ? '3 года' : '5 лет'} (CAGR)` },
    guide: {
      en: `Compound annual growth of net income over ${n} fiscal years from the 10-K: both endpoints must be positive and exactly ${n} years apart. Compare it with epsGrowth${n}y: EPS growing much faster than net income means buybacks, not a better business, do the work`,
      ru: `Среднегодовой темп роста чистой прибыли за ${n === 3 ? 'три года' : 'пять лет'} по 10-K: обе крайние точки должны быть положительными и отстоять ровно на ${n === 3 ? '3 года' : '5 лет'}. Сравнивают с epsGrowth${n}y: если EPS растёт намного быстрее чистой прибыли, работу делают выкупы, а не улучшение бизнеса`,
    },
  })),
  ttm({
    id: 'revenueTtm', name: { en: 'Revenue (TTM)', ru: 'Выручка (TTM)' }, formula: 'revenue of the trailing twelve months, SEC layer in USD (a foreign issuer: its USD view at the period average rates)',
    unit: 'usd', basis: 'ttm', source: 'sec', direction: 'neutral',
    nullWhen: { en: 'no SEC layer (the Yahoo fallback, a failed or stale 20-F) or revenue is not tagged', ru: 'нет слоя SEC (запасной вариант Yahoo, неудачный или устаревший 20-F) или выручка не размечена' },
    short: { en: 'Sales of the last twelve months in USD', ru: 'Продажи за последние двенадцать месяцев в USD' },
    guide: {
      en: 'The revenue of the trailing twelve months as an amount in US dollars, from the same SEC layer as the margins and EV/EBITDA. It sizes the business by sales rather than by market value, which helps when comparing peers: the peers table on the ticker page reads it directly (before, it derived revenue as market cap / P/S). Banks tag revenue net of interest expense or not, so compare them with care',
      ru: 'Выручка за последние двенадцать месяцев суммой в долларах США, из того же слоя SEC, что маржи и EV/EBITDA. Она показывает размер бизнеса по продажам, а не по рыночной стоимости, и помогает сравнивать пиров: таблица пиров на странице тикера берёт её напрямую (раньше выручка выводилась как капитализация / P/S). Банки размечают выручку то за вычетом процентных расходов, то без, поэтому их сравнивают осторожно',
    },
  }),
  ttm({
    id: 'netIncomeTtm', name: { en: 'Net income (TTM)', ru: 'Чистая прибыль (TTM)' }, formula: 'net income of the trailing twelve months, SEC layer in USD (a foreign issuer: its USD view at the period average rates)',
    unit: 'usd', basis: 'ttm', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'no SEC layer or net income is not tagged; a loss is a negative amount, not empty', ru: 'нет слоя SEC или чистая прибыль не размечена; убыток - отрицательная сумма, а не пусто' },
    short: { en: 'Profit of the last twelve months in USD', ru: 'Прибыль за последние двенадцать месяцев в USD' },
    guide: {
      en: 'Net income of the trailing twelve months in US dollars, from the SEC quarters (last fiscal year + year-to-date - the same year-to-date a year earlier). The peers table shows it next to market cap, so a loss stays visible as a negative number. It includes one-off and non-operating gains (Alphabet\'s TTM held about $130B of investment gains), which a margin over a fiscal year can hide; compare it with operating income and free cash flow',
      ru: 'Чистая прибыль за последние двенадцать месяцев в долларах США, из кварталов SEC (последний финансовый год + период с начала года - тот же период годом раньше). Таблица пиров показывает её рядом с капитализацией, поэтому убыток виден как отрицательное число. В неё входят разовые и неоперационные доходы (в TTM Alphabet было около $130 млрд доходов от вложений), которые маржа за финансовый год может скрыть; сравнивайте её с операционной прибылью и свободным потоком',
    },
  }),
  ttm({
    id: 'fcfTtm', name: { en: 'Free cash flow (TTM)', ru: 'Свободный денежный поток (TTM)' }, formula: 'operating cash flow - capital expenditures of the trailing twelve months, SEC layer in USD',
    unit: 'usd', basis: 'ttm', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'no SEC layer, operating cash flow or capex is not tagged, or a bank or insurer (plan 1.7)', ru: 'нет слоя SEC, операционный поток или capex не размечены, либо это банк или страховая (план 1.7)' },
    sectorNotes: { en: FIN_EMPTY.en, ru: FIN_EMPTY.ru },
    short: { en: 'Cash left after investment, last twelve months, USD', ru: 'Деньги после инвестиций за последние двенадцать месяцев, USD' },
    guide: {
      en: 'Operating cash flow minus capital expenditures over the trailing twelve months, in US dollars. It is the cash the business could return to owners without shrinking, the base of the FCF flow of the DCF and of P/FCF. The peers table reads it directly instead of revenue × FCF margin of a fiscal year. A company in a heavy build-out can show a negative amount while its profits grow',
      ru: 'Операционный денежный поток минус капитальные затраты за последние двенадцать месяцев в долларах США. Это деньги, которые бизнес может вернуть владельцам, не сокращаясь, - основа потока FCF в DCF и P/FCF. Таблица пиров берёт его напрямую вместо выручки × маржа FCF финансового года. Компания в фазе большой стройки может показать отрицательную сумму при растущей прибыли',
    },
  }),
  ttm({
    id: 'ffoApprox', name: { en: 'Approximate FFO', ru: 'Приблизительный FFO' }, formula: 'REITs only: net income + depreciation and amortization - gains on sale of property + real estate impairment, TTM (a missing gain or impairment line counts 0)',
    unit: 'usd', basis: 'ttm', source: 'sec', direction: 'higher-is-better', appliesTo: STOCK,
    nullWhen: { en: 'not a REIT (Yahoo industry starting with REIT) or net income or D&A is missing', ru: 'не REIT (отрасль Yahoo не начинается с REIT) или нет чистой прибыли либо амортизации' },
    sectorNotes: { en: 'Real FFO (NAREIT) and AFFO are non-GAAP numbers the REIT publishes in its press release; they are not tagged in XBRL, so this approximation can differ from them', ru: 'Настоящий FFO (по NAREIT) и AFFO - показатели вне GAAP из пресс-релиза REIT; в XBRL они не размечены, поэтому приближение может от них отличаться' },
    short: { en: 'REIT earnings with property depreciation added back', ru: 'Прибыль REIT с возвращённой амортизацией недвижимости' },
    guide: {
      en: 'Funds from operations, approximated from the filings: net income plus depreciation and amortization minus gains on the sale of property plus real estate impairment charges, over the trailing twelve months (an impairment is a non-cash write-down, so it is added back like depreciation). Property depreciation is a large non-cash charge for a REIT, so net income understates what it earns. The D&A line of the cash flow statement stands in for real estate depreciation (the Schedule III figure is annual only), so the value is approximate; it is not the AFFO REITs report, which also subtracts maintenance capex',
      ru: 'Средства от операций, приближённо по отчётности: чистая прибыль плюс амортизация минус прибыль от продажи объектов плюс списания стоимости недвижимости, за последние двенадцать месяцев (списание - неденежный расход, поэтому его возвращают, как и амортизацию). Амортизация недвижимости - большой неденежный расход REIT, поэтому чистая прибыль занижает его заработок. Вместо амортизации недвижимости берётся строка амортизации из отчёта о движении денег (цифра Schedule III есть только за год), поэтому значение приблизительное; это не AFFO из отчётов REIT, где вычитаются ещё и поддерживающие капзатраты',
    },
  }),
  ttm({
    id: 'ffoPayoutApprox', name: { en: 'Approximate FFO payout', ru: 'Доля приблизительного FFO на дивиденды' }, formula: 'REITs only: dividends paid / ffoApprox × 100, TTM',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 80, bad: 100 },
    nullWhen: { en: 'not a REIT, approximate FFO zero or negative, or no dividends are tagged', ru: 'не REIT, приблизительный FFO нулевой или отрицательный либо дивиденды не размечены' },
    sectorNotes: { en: 'Replaces payoutRatio and fcfPayout for REITs in conditions and scores (plan 1.7)', ru: 'Для REIT заменяет payoutRatio и fcfPayout в условиях и оценках (план 1.7)' },
    short: { en: 'Share of approximate FFO paid as dividends', ru: 'Какая доля приблизительного FFO уходит на дивиденды' },
    guide: {
      en: 'Dividends paid over the trailing twelve months divided by the approximate FFO of the same months. REITs must distribute most of their taxable income, so a payout on net income looks over 100% even when the dividend is safe; on FFO below 80% is comfortable and above 100% means the dividend is not covered by operations',
      ru: 'Дивиденды, выплаченные за последние двенадцать месяцев, делённые на приблизительный FFO за те же месяцы. REIT обязаны раздавать большую часть налогооблагаемого дохода, поэтому payout от чистой прибыли выглядит выше 100%, даже когда дивиденд надёжен; от FFO ниже 80% - комфортно, выше 100% - дивиденд не покрыт операциями',
    },
  }),
  def({
    id: 'ffoGrowth3y', name: { en: 'Approximate FFO growth 3Y', ru: 'Рост приблизительного FFO за 3 года' }, formula: 'REITs only: CAGR of the fiscal-year approximate FFO (net income + D&A - gains on sale of property + real estate impairment) over 3 years, %',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'not a REIT, fewer than 4 fiscal years, or FFO zero or negative at either end', ru: 'не REIT, меньше 4 финансовых лет или FFO нулевой либо отрицательный на одном из концов' },
    sectorNotes: { en: 'The archetype rules read it for REITs instead of revenue growth: acquisitions lift a REIT\'s revenue faster than its earnings', ru: 'Правила архетипа берут его у REIT вместо роста выручки: покупки объектов поднимают выручку REIT быстрее, чем его заработок' },
    short: { en: 'Yearly growth of REIT earnings with depreciation added back', ru: 'Годовой рост заработка REIT с возвращённой амортизацией' },
    guide: {
      en: 'Compound annual growth of the approximate FFO between the fiscal year three years back and the latest one, from the annual filings. A REIT grows its revenue by buying properties with new shares and debt, so revenue growth overstates how fast the business grows for its owners; FFO growth is closer to it. The archetype rules use it: a REIT is growth only when this value reaches the growth threshold, otherwise stable',
      ru: 'Среднегодовой рост приблизительного FFO между финансовым годом три года назад и последним, по годовым отчётам. REIT растит выручку покупкой объектов на новые акции и долг, поэтому рост выручки завышает рост бизнеса для владельцев; рост FFO ближе к нему. Его читают правила архетипа: REIT растущий, только когда это значение достигает порога роста, иначе стабильный',
    },
  }),
];

// ---------------------------------------------------------------------------
// own valuation (valuation data audit 2026-12-05, PR 2): yields and share-based compensation from the SEC layer, computed by the
// updater (scripts/metrics/valuation.ts)

const SBC_NULL: Text = {
  en: 'the company does not tag share-based compensation (cash flow line ShareBasedCompensation, else AllocatedShareBasedCompensationExpense; IFRS: AdjustmentsForSharebasedPayments), or the market cap or free cash flow input is missing; banks and insurers have no value',
  ru: 'компания не размечает компенсацию акциями (строка денежного потока ShareBasedCompensation, иначе AllocatedShareBasedCompensationExpense; IFRS: AdjustmentsForSharebasedPayments) либо нет капитализации или свободного денежного потока; у банков и страховых значения нет',
};
const OWN_NOTE: Text = {
  en: 'Banks and insurers have no free cash flow in a meaningful sense, so the value is empty for them. A TTM that is a stale fiscal year of an issuer without quarterly XBRL is empty too',
  ru: 'У банков и страховых свободный денежный поток не имеет смысла, поэтому значение пусто. Пусто и тогда, когда TTM - устаревший финансовый год эмитента без квартального XBRL',
};

const OWN_VALUATION: MetricDef[] = [
  def({
    id: 'fcfYield', name: { en: 'FCF yield', ru: 'Доходность FCF' }, formula: '(operating cash flow - capex) / market cap × 100, TTM (SEC 10-K and 10-Q)',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 5 },
    nullWhen: { en: 'operating cash flow, capex or market cap is missing, or the market cap is not positive', ru: 'нет операционного денежного потока, капзатрат или капитализации либо капитализация не положительна' }, sectorNotes: OWN_NOTE,
    short: { en: 'Free cash flow as a share of the company price', ru: 'Свободный денежный поток как доля цены компании' },
    guide: {
      en: 'FCF yield is the free cash flow of the last twelve months (operating cash flow minus capex, from the SEC filings) divided by the market cap: the cash the business makes per dollar you pay for the whole company. It is the inverse of P/FCF. Above 5% is a cash-rich price, below 2% asks for strong growth. It still treats pay in shares as free: compare it with the yield after share-based compensation',
      ru: 'Доходность FCF - свободный денежный поток за последние двенадцать месяцев (операционный поток минус капзатраты, по отчётности SEC), делённый на капитализацию: сколько денег бизнес зарабатывает на доллар, который ты платишь за всю компанию. Это величина, обратная P/FCF. Выше 5% - цена с запасом денег, ниже 2% - нужен сильный рост. Она всё ещё считает оплату акциями бесплатной: сравни её с доходностью после компенсации акциями',
    },
  }),
  def({
    id: 'sbcToFcf', name: { en: 'SBC / FCF', ru: 'SBC / FCF' }, formula: 'share-based compensation / (operating cash flow - capex) × 100, TTM (SEC)',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 10, bad: 20 },
    nullWhen: { en: `${SBC_NULL.en}; free cash flow is not positive`, ru: `${SBC_NULL.ru}; свободный денежный поток не положителен` }, sectorNotes: OWN_NOTE,
    short: { en: 'How much of free cash flow is paid out in shares', ru: 'Какая доля свободного денежного потока выплачена акциями' },
    guide: {
      en: 'Share-based compensation is real pay that does not leave the bank account: the company pays staff in new shares, so owners are diluted instead of cash being spent. This ratio sets that pay against free cash flow. Among industrial companies with an SBC tag the median is about 12%, above 20% is heavy, and a few (Amazon, Snowflake) pay more in shares than they earn in free cash',
      ru: 'Компенсация акциями - настоящая оплата труда, которая не уходит со счёта: компания платит сотрудникам новыми акциями, и вместо расхода денег разводняются владельцы. Показатель сравнивает эту оплату со свободным денежным потоком. У промышленных компаний с тегом SBC медиана около 12%, выше 20% - много, а некоторые (Amazon, Snowflake) платят акциями больше, чем зарабатывают свободных денег',
    },
  }),
  def({
    id: 'sbcToRevenue', name: { en: 'SBC / revenue', ru: 'SBC / выручка' }, formula: 'share-based compensation / revenue × 100, TTM (SEC)',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 3, bad: 10 },
    nullWhen: { en: `${SBC_NULL.en}; revenue is not positive`, ru: `${SBC_NULL.ru}; выручка не положительна` }, sectorNotes: OWN_NOTE,
    short: { en: 'Pay in shares as a share of sales', ru: 'Оплата акциями как доля продаж' },
    guide: {
      en: 'Share-based compensation over revenue shows how much of each sales dollar is paid to staff in stock. Mature companies sit near 1% to 3%, software and young growth companies often 10% to 25%. Unlike the ratio to free cash flow it still works when free cash flow is small or negative',
      ru: 'Компенсация акциями к выручке показывает, какая часть каждого доллара продаж выплачена сотрудникам акциями. У зрелых компаний около 1-3%, у софтверных и молодых растущих часто 10-25%. В отличие от доли в свободном денежном потоке, показатель работает и тогда, когда свободный поток мал или отрицателен',
    },
  }),
  def({
    id: 'fcfAfterSbcYield', name: { en: 'FCF yield after SBC', ru: 'Доходность FCF после SBC' }, formula: '(operating cash flow - capex - share-based compensation) / market cap × 100, TTM (SEC)',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 4 }, nullWhen: SBC_NULL, sectorNotes: OWN_NOTE,
    short: { en: 'Free cash yield once pay in shares is counted as a cost', ru: 'Доходность свободных денег, если оплату акциями считать расходом' },
    guide: {
      en: 'The same yield as FCF yield, but share-based compensation is subtracted from the free cash flow, as if the company paid its staff in cash and then sold new shares. It is the honest yield for companies that pay heavily in stock. There is no fallback to the plain FCF yield: without an SBC tag the cell stays empty so a missing tag is never read as zero pay',
      ru: 'Та же доходность, что и доходность FCF, но компенсация акциями вычтена из свободного денежного потока, будто компания платила сотрудникам деньгами и потом продавала новые акции. Это честная доходность для компаний, которые много платят акциями. Запасного значения нет: без тега SBC ячейка пуста, чтобы отсутствие тега не читалось как нулевая оплата',
    },
  }),
  def({
    id: 'netBuybackYield', name: { en: 'Net buyback yield', ru: 'Чистая доходность выкупов' }, formula: '(buybacks + tax withheld on vested shares - stock issued) / market cap × 100, TTM (SEC); a missing part counts 0',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 2 },
    nullWhen: { en: 'neither buybacks nor stock issuance is tagged, or the market cap is missing; banks and insurers have no value', ru: 'не размечены ни выкупы, ни выпуск акций, либо нет капитализации; у банков и страховых значения нет' },
    short: { en: 'Cash spent on buying back shares minus cash raised by issuing them', ru: 'Деньги на выкуп акций минус деньги от их выпуска' },
    guide: {
      en: 'Buybacks (PaymentsForRepurchaseOfCommonStock) plus the tax a company pays in cash on staff shares that vest, minus the cash it takes in from issuing stock and option exercises, over the market cap. Positive means the share count is being cut; negative means the company funds itself by selling shares. A buyback that only offsets share-based compensation shows up here as a small value next to a large SBC / FCF',
      ru: 'Выкуп акций (PaymentsForRepurchaseOfCommonStock) плюс налог, который компания платит деньгами за вышедшие из ограничения акции сотрудников, минус деньги от выпуска акций и исполнения опционов, к капитализации. Плюс - число акций сокращается, минус - компания финансируется продажей акций. Выкуп, который лишь гасит компенсацию акциями, виден здесь малым значением рядом с большим SBC / FCF',
    },
  }),
  def({
    id: 'shareholderYield', name: { en: 'Shareholder yield', ru: 'Доходность акционеру' }, formula: '(dividends paid + buybacks + tax withheld on vested shares - stock issued) / market cap × 100, TTM (SEC); a missing part counts 0',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 4 },
    nullWhen: { en: 'none of dividends paid, buybacks and stock issuance is tagged, or the market cap is missing; banks and insurers have no value', ru: 'не размечены ни дивиденды, ни выкупы, ни выпуск акций, либо нет капитализации; у банков и страховых значения нет' },
    short: { en: 'Dividends plus net buybacks over the company price', ru: 'Дивиденды плюс чистые выкупы к цене компании' },
    guide: {
      en: 'All the cash returned to owners in the last twelve months: dividends paid plus the net buyback amount (see Net buyback yield), over the market cap. It is broader than the dividend yield for companies that return cash by buybacks. A negative value means the company raised more from share sales than it paid out. REITs often show a small or negative value because they issue stock to buy property',
      ru: 'Все деньги, возвращённые владельцам за последние двенадцать месяцев: выплаченные дивиденды плюс чистый выкуп (см. чистую доходность выкупов) к капитализации. Шире дивидендной доходности для компаний, которые возвращают деньги выкупами. Отрицательное значение - компания привлекла продажей акций больше, чем выплатила. У REIT оно часто малое или отрицательное, потому что они выпускают акции для покупки недвижимости',
    },
  }),
  def({
    id: 'buybackToSbc', name: { en: 'Buyback / SBC', ru: 'Выкуп / SBC' }, formula: '(buybacks + tax withheld on vested shares) / share-based compensation, TTM (SEC)',
    unit: 'ratio', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 1.5, bad: 1 },
    nullWhen: { en: 'share-based compensation is missing or not positive, or buybacks are not tagged; banks and insurers have no value', ru: 'компенсация акциями не размечена или не положительна, либо не размечены выкупы; у банков и страховых значения нет' },
    short: { en: 'Does the buyback do more than offset pay in shares', ru: 'Больше ли выкуп, чем просто гашение оплаты акциями' },
    guide: {
      en: 'Cash spent on buybacks and on tax for vested shares, divided by the share-based compensation of the same period. Below 1 the buyback does not even offset the new shares given to staff, so the share count still grows (23 of 142 buyback companies in the audit). Well above 1 means the company really shrinks the count',
      ru: 'Деньги на выкуп и на налог за вышедшие из ограничения акции, делённые на компенсацию акциями за тот же период. Ниже 1 выкуп не покрывает даже новые акции, выданные сотрудникам, и число акций продолжает расти (23 из 142 компаний с выкупами в аудите). Заметно выше 1 - компания действительно сокращает число акций',
    },
  }),
  def({
    id: 'acquisitionsToCfo3y', name: { en: 'Acquisitions / CFO 3Y', ru: 'Покупки компаний / CFO за 3 года' }, formula: 'sum of acquisitions (PaymentsToAcquireBusinessesNetOfCashAcquired) over the 3 latest fiscal years / sum of operating cash flow over the same years × 100; a year without the tag counts 0',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'neutral',
    nullWhen: { en: 'the acquisitions tag is missing in all 3 years, or the 3-year operating cash flow is not positive; banks and insurers have no value', ru: 'тег покупок компаний отсутствует во все 3 года либо операционный поток за 3 года не положителен; у банков и страховых значения нет' },
    short: { en: 'How much of operating cash went into buying companies', ru: 'Какая доля операционных денег ушла на покупку компаний' },
    guide: {
      en: 'Free cash flow subtracts capex but not acquisitions, so a serial acquirer looks cheaper than the cash its growth really cost. This ratio sums the cash paid for businesses over three fiscal years and sets it against the operating cash flow of the same years. Above 30% means growth is partly bought; a value near 0 means organic growth. It is a flag for reading FCF, not a good or bad score',
      ru: 'Свободный денежный поток вычитает капзатраты, но не покупки компаний, поэтому серийный покупатель выглядит дешевле, чем реально стоил его рост. Показатель суммирует деньги, уплаченные за бизнесы за три финансовых года, и сравнивает с операционным потоком тех же лет. Выше 30% - рост частично куплен, около 0 - органический рост. Это пометка для чтения FCF, а не оценка хорошо или плохо',
    },
  }),
  def({
    id: 'impliedGrowth', name: { en: 'Implied growth (reverse DCF)', ru: 'Заложенный рост (обратный DCF)' }, formula: 'growth g1 of years 1-5 (years 6-10 at g1 / 2) that makes the FCF after SBC flow worth the market cap: base = TTM (operating cash flow - capex - SBC), net debt = debt + finance leases + minority interest + preferred - cash - short-term investments, WACC 9.5%, terminal growth 3%; bisection on -30..60',
    unit: 'percent', basis: 'ttm', source: 'computed', direction: 'lower-is-better', thresholds: { good: 8, bad: 20 },
    nullWhen: { en: 'free cash flow after share-based compensation is not positive, debt or cash is not tagged, the price asks for growth outside -30% to 60% a year, the company is a bank, an insurer or a REIT, or the TTM is a stale fiscal year', ru: 'свободный денежный поток после компенсации акциями не положителен, не размечены долг или кэш, цена требует роста вне диапазона от -30% до 60% в год, компания - банк, страховая или REIT, либо TTM - устаревший финансовый год' },
    sectorNotes: { en: 'Banks, insurers and REITs have no free cash flow DCF, so the value is empty for them', ru: 'У банков, страховых и REIT нет DCF по свободному денежному потоку, поэтому значение пусто' },
    short: { en: 'Yearly growth the current price already assumes', ru: 'Годовой рост, который уже заложен в нынешнюю цену' },
    guide: {
      en: 'The DCF run backwards. Instead of typing a forecast and reading a value, this takes today\'s market cap and finds the yearly growth of free cash flow after share-based compensation, for five years and then half of it for five more, that a buyer needs to earn the 9.5% discount rate with 3% terminal growth. A low number means the price asks for little, a high one means the price needs the company to grow fast. It is one number comparable across stocks without anyone guessing a forecast. The forward DCF on the ticker page stays the place for your own assumptions',
      ru: 'DCF, прогнанный в обратную сторону. Вместо ввода прогноза и чтения стоимости здесь берётся сегодняшняя капитализация и находится годовой рост свободного денежного потока после компенсации акциями на пять лет, затем вдвое меньший ещё на пять, при котором покупатель получает ставку дисконтирования 9,5% при терминальном росте 3%. Низкое число - цена просит немного, высокое - цене нужен быстрый рост компании. Это одно число, сопоставимое между акциями, без чьих-либо догадок о прогнозе. Прямой DCF на странице тикера остаётся местом для твоих собственных предположений',
    },
  }),
  def({
    id: 'impliedGrowthGap', name: { en: 'Implied growth minus real growth', ru: 'Заложенный рост минус реальный' }, formula: 'impliedGrowth - revenueGrowth3y, percentage points',
    unit: 'pp', basis: 'ttm', source: 'computed', direction: 'lower-is-better', thresholds: { good: 0, bad: 10 },
    nullWhen: { en: 'impliedGrowth or the 3-year revenue growth (CAGR of the fiscal years) is empty', ru: 'пусто заложенный рост или рост выручки за 3 года (CAGR финансовых лет)' },
    sectorNotes: { en: 'Empty for banks, insurers and REITs like impliedGrowth', ru: 'Пусто для банков, страховых и REIT, как и заложенный рост' },
    short: { en: 'How much more growth the price asks for than the company has shown', ru: 'Сколько роста цена просит сверх того, что компания показала' },
    guide: {
      en: 'The growth the price implies minus the revenue growth the company actually delivered over the last three fiscal years, in percentage points. Zero or below means the price asks for no more than the company has shown, a large positive number means it must speed up to justify the price. Revenue growth is a plain yardstick, not a promise: a company can grow free cash flow faster than sales. This metric is published first and only offered to the scores after a month of watching it',
      ru: 'Рост, который подразумевает цена, минус рост выручки, который компания реально показала за последние три финансовых года, в процентных пунктах. Ноль или меньше - цена просит не больше, чем компания показала, большое положительное число - ей нужно ускориться, чтобы оправдать цену. Рост выручки - простая линейка, а не обещание: свободный денежный поток может расти быстрее продаж. Показатель сначала только публикуется и попадёт в оценки лишь после месяца наблюдения',
    },
  }),
  def({
    id: 'leaseAdjNetDebtToEbitdar', name: { en: 'Lease-adjusted net debt / EBITDAR', ru: 'Чистый долг с арендой / EBITDAR' }, formula: '(debt + operating lease liabilities + finance lease liabilities - cash - short-term investments) / (operating income + D&A + operating lease cost), latest fiscal year (SEC)',
    unit: 'ratio', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 2, bad: 4 },
    nullWhen: { en: 'debt, cash or EBITDAR is missing, or EBITDAR is not positive; a lease field that is not tagged counts 0; banks and insurers have no value', ru: 'нет долга, кэша или EBITDAR либо EBITDAR не положителен; неразмеченная строка аренды считается нулём; у банков и страховых значения нет' },
    sectorNotes: { en: 'Matters for retail, telecom, health care and cloud companies, where leases are a large claim next to debt; the plain net debt to EBITDA leaves them out', ru: 'Важно для розницы, телекома, здравоохранения и облачных компаний, где аренда - крупное обязательство рядом с долгом; обычный чистый долг к EBITDA её не учитывает' },
    short: { en: 'Net debt with leases over earnings before rent', ru: 'Чистый долг с арендой к прибыли до аренды' },
    guide: {
      en: 'Net debt to EBITDA with the lease liabilities counted as debt (operating and finance leases) and the operating lease cost added back to the earnings, so a company that rents its stores is compared fairly with one that owns them. Microsoft, for example, carries finance lease liabilities as large as its bonds; the plain ratio does not see them. Below 2 is light, above 4 heavy. Uses the latest fiscal year',
      ru: 'Чистый долг к EBITDA, где обязательства по аренде (операционной и финансовой) считаются долгом, а расходы на операционную аренду возвращены в прибыль, чтобы компанию, арендующую магазины, честно сравнивать с той, что владеет ими. У Microsoft, например, обязательства по финансовой аренде не меньше облигаций, а обычный показатель их не видит. Ниже 2 - легко, выше 4 - тяжело. Берётся последний финансовый год',
    },
  }),
  def({
    id: 'leasesToDebt', name: { en: 'Leases / debt', ru: 'Аренда / долг' }, formula: '(operating lease liabilities + finance lease liabilities) / debt × 100, latest fiscal year (SEC)',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'neutral',
    nullWhen: { en: 'no lease field is tagged, or debt is missing or zero', ru: 'не размечена ни одна строка аренды либо долга нет или он равен нулю' },
    sectorNotes: FIN_NOTE,
    short: { en: 'How large the lease claims are next to the bonds and loans', ru: 'Насколько аренда велика рядом с облигациями и займами' },
    guide: {
      en: 'Operating and finance lease liabilities as a percentage of the debt line. Above 100% means the leases are a bigger claim than the borrowing the balance sheet shows as debt (Microsoft 160% in the audit snapshot). It explains why the lease-adjusted leverage differs from the plain one. A finance lease already inside the debt tag is not counted twice',
      ru: 'Обязательства по операционной и финансовой аренде в процентах от строки долга. Выше 100% аренда - более крупное обязательство, чем заём, который баланс показывает как долг (Microsoft 160% на снимке аудита). Это объясняет, почему долговая нагрузка с арендой отличается от обычной. Финансовая аренда, уже входящая в тег долга, не считается дважды',
    },
  }),
  def({
    id: 'taxRate3y', name: { en: 'Tax rate 3Y', ru: 'Налоговая ставка за 3 года' }, formula: 'sum of income tax of the 3 latest fiscal years / sum of pretax income × 100, kept within 0-50 (SEC)',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'neutral',
    nullWhen: { en: 'income tax or pretax income is missing in one of the 3 years, or the pretax sum is not positive', ru: 'нет налога или прибыли до налога хотя бы в одном из 3 лет либо сумма прибыли до налога не положительна' },
    short: { en: 'Effective tax rate smoothed over three years', ru: 'Эффективная налоговая ставка, сглаженная за три года' },
    guide: {
      en: 'Income tax divided by pretax income, summed over the three latest fiscal years and kept between 0% and 50%. A single year swings with one-off tax items (Apple 15.6% in FY2025 after 24.1% in FY2024, 18.2% over three years), so this steadier rate is the one used by ROIC (3Y tax)',
      ru: 'Налог на прибыль, делённый на прибыль до налога, суммарно за три последних финансовых года и ограниченный диапазоном от 0% до 50%. Один год качается из-за разовых налоговых статей (Apple 15,6% в FY2025 после 24,1% в FY2024, за три года 18,2%), поэтому эта более ровная ставка используется в ROIC (налог 3 года)',
    },
  }),
  def({
    id: 'roic3yTax', name: { en: 'ROIC (3Y tax, with leases)', ru: 'ROIC (налог 3 года, с арендой)' }, formula: 'operating income × (1 - taxRate3y) / average invested capital of the last two fiscal year ends × 100; capital = debt + finance leases + equity + minority interest - cash - short-term investments',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: { good: 15, bad: 8 },
    nullWhen: { en: 'taxRate3y is empty, invested capital is zero or negative, or debt, equity or cash is missing', ru: 'пусто taxRate3y, инвестированный капитал нулевой или отрицательный либо нет долга, капитала или кэша' },
    sectorNotes: { en: 'Not meaningful for banks and insurers, like ROIC', ru: 'Не имеет смысла для банков и страховых, как и ROIC' },
    short: { en: 'ROIC with a steadier tax rate and a fuller capital base', ru: 'ROIC с более ровной ставкой налога и полной базой капитала' },
    guide: {
      en: 'The same return on invested capital as ROIC, with two changes: the tax rate is the three-year rate instead of one year, and the capital also counts finance leases and minority interest. It is published next to ROIC for a month; ROIC itself, which the Quality score reads, does not change until the owner decides whether this one replaces it',
      ru: 'Та же доходность инвестированного капитала, что и ROIC, с двумя изменениями: налоговая ставка - трёхлетняя вместо годовой, а в капитал входят ещё финансовая аренда и доля меньшинства. Публикуется рядом с ROIC на месяц; сам ROIC, который читает оценка Качества, не меняется, пока владелец не решит, заменит ли его этот показатель',
    },
  }),
];

// ---------------------------------------------------------------------------
// estimates and own history (plan 1.4 and 1.5): Yahoo quoteSummary earningsTrend, the two PEGs (owner decision В7) and the
// percentiles of the company's own 5-year monthly series, computed by the updater (scripts/metrics/estimates.ts, history.ts)

const OWN_HISTORY: Text = {
  en: 'The monthly series takes the month-end closes of the last 5 years (split adjusted), the diluted weighted shares and the TTM of 4 consecutive SEC quarters known at each month end (a quarter counts from 60 days after its end, so no value uses numbers that were not yet filed); a month with a loss or negative cash flow has no value, and at least 48 of the 60 months must have one',
  ru: 'Месячный ряд берёт закрытия на конец месяца за последние 5 лет (с поправкой на сплиты), средневзвешенное разводнённое число акций и TTM из 4 подряд кварталов SEC, известных на конец каждого месяца (квартал учитывается через 60 дней после окончания, поэтому значения не используют ещё не поданную отчётность); месяц с убытком или отрицательным денежным потоком значения не имеет, и значение должно быть хотя бы у 48 из 60 месяцев',
};

const OWN_HISTORY_10Y: Text = {
  en: 'The monthly series takes the month-end closes of the last 10 years (split adjusted), the diluted weighted shares and the 12-month sum of 4 consecutive SEC quarters known at each month end (a quarter counts from 60 days after its end, so no value uses numbers that were not yet filed); a month with a loss or negative cash flow has no value, and at least 96 months must have one. The feed keeps 40 quarters, so the series reaches back a little over 9 years today',
  ru: 'Месячный ряд берёт закрытия на конец месяца за последние 10 лет (с поправкой на сплиты), средневзвешенное разводнённое число акций и сумму за 12 месяцев из 4 подряд кварталов SEC, известных на конец каждого месяца (квартал учитывается через 60 дней после окончания, поэтому значения не используют ещё не поданную отчётность); месяц с убытком или отрицательным денежным потоком значения не имеет, и значение должно быть хотя бы у 96 месяцев. В фиде хранится 40 кварталов, поэтому сегодня ряд уходит назад чуть больше чем на 9 лет',
};
const ownHistory10y = (kind: 'pe' | 'pFcf', label: string, over: Text, noValue: Text): MetricDef[] => [
  def({
    id: `${kind}Own`, name: { en: `${label} on SEC 12 months`, ru: `${label} по 12 месяцам SEC` }, formula: `last price × diluted weighted shares of the latest known quarter or fiscal year / ${over.en}`, unit: 'ratio', basis: 'ttm', source: 'computed', direction: 'lower-is-better',
    nullWhen: { en: `no SEC layer in USD, a foreign filer (20-F, 40-F), no share count, or ${noValue.en}`, ru: `нет слоя SEC в долларах, иностранный эмитент (20-F, 40-F), нет числа акций или ${noValue.ru}` },
    short: { en: `Today's ${label} on the same basis as its own monthly history`, ru: `Сегодняшний ${label} на той же базе, что и его месячная история` },
    guide: {
      en: `Today's ${label} computed from the last price, the diluted weighted share count and the 12-month sum of the SEC quarters, exactly as each month of the company's own history is computed. It can differ from the ${kind} column, which comes from the market data provider or the market cap. The own-history criteria compare this value with 25: at or below 25 the multiple is not expensive and the history rule does not apply`,
      ru: `Сегодняшний ${label}, посчитанный из последней цены, средневзвешенного разводнённого числа акций и суммы кварталов SEC за 12 месяцев - так же, как считается каждый месяц собственной истории компании. Может отличаться от колонки ${kind}, которая берётся у поставщика рыночных данных или из капитализации. Критерии своей истории сравнивают это значение с 25: при 25 и ниже мультипликатор не дорогой и правило истории не применяется`,
    },
  }),
  def({
    id: `${kind}Pct10y`, name: { en: `${label} percentile in 10 years`, ru: `Перцентиль ${label} за 10 лет` }, formula: `share of the monthly ${label} values of the last 10 years below today's × 100`, unit: 'percent', basis: 'history', source: 'computed', direction: 'lower-is-better',
    nullWhen: { en: `less than 10 years of prices, fewer than 96 monthly values, or ${noValue.en}`, ru: `меньше 10 лет цен, меньше 96 месячных значений или ${noValue.ru}` },
    short: { en: `Where today's ${label} sits in its own 10-year history`, ru: `Где текущий ${label} в собственной истории за 10 лет` },
    guide: {
      en: `The percentile of today's ${label} within the company's own monthly series of ten years: 0 is the cheapest month of the window, 100 the most expensive. ${OWN_HISTORY_10Y.en}`,
      ru: `Перцентиль сегодняшнего ${label} в собственном месячном ряду компании за десять лет: 0 - самый дешёвый месяц окна, 100 - самый дорогой. ${OWN_HISTORY_10Y.ru}`,
    },
  }),
  def({
    id: `${kind}VsMedian10y`, name: { en: `${label} to own 10-year median`, ru: `${label} к своей медиане за 10 лет` }, formula: `today's ${label} / median of the monthly ${label} values of the last 10 years`, unit: 'ratio', basis: 'history', source: 'computed', direction: 'lower-is-better',
    nullWhen: { en: `less than 10 years of prices, fewer than 96 monthly values, or ${noValue.en}`, ru: `меньше 10 лет цен, меньше 96 месячных значений или ${noValue.ru}` },
    short: { en: `Above 1 when today's ${label} is higher than the company's usual one`, ru: `Выше 1, когда сегодняшний ${label} выше обычного для компании` },
    guide: {
      en: `Today's ${label} divided by the median of the company's own monthly values of ten years. 1 means today equals the usual level, 1.3 means 30% above it. The own-history rule rejects a stock whose value is 1.3 or more while the percentile is 80 or more. ${OWN_HISTORY_10Y.en}`,
      ru: `Сегодняшний ${label}, делённый на медиану собственных месячных значений компании за десять лет. 1 - сегодня как обычно, 1,3 - на 30% выше обычного. Правило своей истории отклоняет бумагу, у которой значение 1,3 и больше при перцентиле 80 и больше. ${OWN_HISTORY_10Y.ru}`,
    },
  }),
  def({
    id: `${kind}ExpensiveShare10y`, name: { en: `Months with ${label} above 25 in 10 years`, ru: `Месяцы с ${label} выше 25 за 10 лет` }, formula: `share of the monthly ${label} values of the last 10 years above 25 × 100`, unit: 'percent', basis: 'history', source: 'computed', direction: 'neutral',
    nullWhen: { en: `less than 10 years of prices, fewer than 96 monthly values, or ${noValue.en}`, ru: `меньше 10 лет цен, меньше 96 месячных значений или ${noValue.ru}` },
    short: { en: `How often the company's own ${label} was above 25`, ru: `Как часто собственный ${label} компании был выше 25` },
    guide: {
      en: `The share of the months of the last ten years in which the company's own ${label} was above 25. A value of 75 or more together with today's multiple within 1.15 of the own median is the case "always expensive", which the own-history rule accepts. It is a fact about the past, not a judgement, so it has no better direction. ${OWN_HISTORY_10Y.en}`,
      ru: `Доля месяцев последних десяти лет, в которых собственный ${label} компании был выше 25. Значение 75 и больше вместе с сегодняшним мультипликатором не выше 1,15 своей медианы - это случай «всегда дорогая», который правило своей истории допускает. Это факт о прошлом, а не оценка, поэтому лучшего направления у него нет. ${OWN_HISTORY_10Y.ru}`,
    },
  }),
  def({
    id: `${kind}Trend10y`, name: { en: `${label} trend in 10 years`, ru: `Тренд ${label} за 10 лет` }, formula: `(exp(least squares slope of ln(monthly ${label}) over the years of the last 10 years) - 1) × 100, % a year`, unit: 'percent', basis: 'history', source: 'computed', direction: 'neutral',
    nullWhen: { en: `less than 10 years of prices, fewer than 96 monthly values, or ${noValue.en}`, ru: `меньше 10 лет цен, меньше 96 месячных значений или ${noValue.ru}` },
    short: { en: `How fast the company's own ${label} rose or fell, % a year`, ru: `Как быстро собственный ${label} компании рос или падал, % в год` },
    guide: {
      en: `The yearly change of the company's own monthly ${label} over ten years, from a straight line fitted to the logarithm of the values. Negative means the multiple was falling. The own-history rule accepts an expensive stock when this is -3 or lower, the percentile is 50 or lower and the 5-year growth per share is 10% a year or more: the price grew slower than the business. ${OWN_HISTORY_10Y.en}`,
      ru: `Годовое изменение собственного месячного ${label} компании за десять лет по прямой, проведённой через логарифмы значений. Отрицательное - мультипликатор падал. Правило своей истории допускает дорогую бумагу, когда здесь -3 и ниже, перцентиль 50 и ниже, а рост на акцию за 5 лет 10% в год и больше: цена росла медленнее бизнеса. ${OWN_HISTORY_10Y.ru}`,
    },
  }),
];

const PLANNED: MetricDef[] = [
  def({
    id: 'peg', name: { en: 'PEG ratio', ru: 'PEG' }, formula: 'forwardPe / expected yearly EPS growth in %: the 5-year consensus (earningsTrend +5y), else the next fiscal year growth (+1y); the source in pegGrowthSource', unit: 'ratio', basis: 'forward', source: 'computed', direction: 'lower-is-better', thresholds: { good: 1 },
    nullWhen: { en: 'forward P/E is empty (a loss, no estimate) or expected growth is zero or less in both sources', ru: 'форвардный P/E пуст (убыток, нет прогноза) или ожидаемый рост в обоих источниках не больше нуля' },
    short: { en: 'Forward P/E per point of expected growth', ru: 'Форвардный P/E на процент ожидаемого роста' },
    guide: {
      en: 'PEG divides the forward P/E by the expected yearly EPS growth in percent: the analysts\' 5-year consensus from Yahoo earningsTrend, or the growth of the next fiscal year when the 5-year figure is missing, which is often the case; pegGrowthSource says which one was used and the tooltip shows it. Around 1 or below means the growth is not overpriced, above 2 is expensive. One year of growth is noisier than five, and forecasts are optimistic on average, so pegHist on historical growth is the cross-check',
      ru: 'PEG делит форвардный P/E на ожидаемый годовой рост EPS в процентах: консенсус аналитиков на 5 лет из Yahoo earningsTrend, а если его нет (так бывает часто) - рост следующего финансового года; pegGrowthSource говорит, какой источник взят, подсказка его показывает. Около 1 и ниже - рост не переоценён, выше 2 - дорого. Рост одного года шумнее пятилетнего, а прогнозы в среднем оптимистичны, поэтому для проверки служит pegHist на историческом росте',
    },
  }),
  def({
    id: 'pegGrowthSource', name: { en: 'PEG growth source', ru: 'Источник роста для PEG' }, formula: '"5y" (earningsTrend +5y consensus) or "next-year" (growth of the next fiscal year, +1y); empty without a growth estimate or forward P/E', unit: 'category', basis: 'meta', source: 'computed', direction: 'neutral',
    short: { en: 'Which growth estimate the PEG divides by', ru: 'На какой прогноз роста делится PEG' },
    guide: {
      en: 'Names the growth behind peg: "5y" is the analysts\' consensus for yearly EPS growth over five years, "next-year" the expected EPS growth of the next fiscal year, used when Yahoo has no 5-year figure. A next-year PEG swings with one year of recovery or decline, so compare PEGs of the same source',
      ru: 'Называет рост, на который делится peg: «5y» - консенсус аналитиков по годовому росту EPS на пять лет, «next-year» - ожидаемый рост EPS следующего финансового года, он берётся, когда у Yahoo нет пятилетней цифры. PEG на росте одного года скачет вместе с восстановлением или спадом этого года, поэтому сравнивают PEG одного источника',
    },
  }),
  def({
    id: 'pegHist', name: { en: 'Historical PEG', ru: 'Исторический PEG' }, formula: 'pe / CAGR of diluted EPS over the latest 3 fiscal years in % (SEC 10-K, split restated; else epsGrowth3y)', unit: 'ratio', basis: 'fy', source: 'computed', direction: 'lower-is-better', thresholds: { good: 1 },
    nullWhen: { en: 'P/E is empty (a loss) or the 3-year EPS CAGR is not positive or cannot be computed', ru: 'P/E пуст (убыток) или CAGR EPS за 3 года не положителен либо не считается' },
    short: { en: 'TTM P/E per point of past EPS growth', ru: 'P/E TTM на процент прошлого роста EPS' },
    guide: {
      en: 'The trailing P/E divided by the compound yearly growth of diluted EPS over the latest three fiscal years from the 10-K (share counts restated for splits). It needs no forecast, so it checks the forward PEG: a low forward PEG with a high historical one means the market expects growth the company has not shown yet',
      ru: 'P/E TTM, делённый на среднегодовой рост разводнённой EPS за три последних финансовых года по 10-K (с поправкой на сплиты). Он не зависит от прогнозов и поэтому проверяет форвардный PEG: низкий форвардный PEG при высоком историческом значит, что рынок ждёт роста, которого компания ещё не показывала',
    },
  }),
  def({
    id: 'forwardToTtmPe', name: { en: 'Forward to TTM P/E', ru: 'Форвардный P/E к P/E TTM' }, formula: 'forwardPe / pe', unit: 'ratio', basis: 'forward', source: 'computed', direction: 'lower-is-better', thresholds: { good: 1 },
    nullWhen: { en: 'either P/E is empty', ru: 'один из P/E пуст' },
    short: { en: 'Below 1 when earnings are expected to grow', ru: 'Ниже 1, когда ждут роста прибыли' },
    guide: {
      en: 'The forward P/E divided by the trailing P/E, both from the Yahoo snapshot. Below 1 the market expects higher earnings next year, above 1 lower ones. It turns the comparison of two metrics into one metric, which is how the screener expresses "forward P/E below TTM P/E"',
      ru: 'Форвардный P/E, делённый на P/E TTM, оба из снимка Yahoo. Ниже 1 - рынок ждёт роста прибыли в следующем году, выше 1 - снижения. Метрика превращает сравнение двух метрик в одну, так скринер выражает условие «форвардный P/E ниже P/E TTM»',
    },
  }),
  def({
    id: 'epsGrowthNextYearEst', name: { en: 'Expected EPS growth next year', ru: 'Ожидаемый рост EPS в следующем году' }, formula: 'Yahoo earningsTrend +1y growth × 100: consensus EPS of the next fiscal year over the current one', unit: 'percent', basis: 'forward', source: 'yahoo-summary', direction: 'higher-is-better',
    nullWhen: { en: 'no analyst estimates', ru: 'нет прогнозов аналитиков' },
    short: { en: 'Consensus EPS growth of the next fiscal year', ru: 'Консенсус роста EPS следующего финансового года' },
    guide: {
      en: 'How much analysts expect EPS to grow in the next fiscal year compared with the current one, from Yahoo earningsTrend. It is the fallback growth of peg. After a bad year it can be very high (recovery), so read it next to the 3 and 5-year history of EPS growth',
      ru: 'На сколько аналитики ждут роста EPS в следующем финансовом году по сравнению с текущим, из Yahoo earningsTrend. Это запасной рост для peg. После плохого года он бывает очень высоким (восстановление), поэтому его читают рядом с историей роста EPS за 3 и 5 лет',
    },
  }),
  def({
    id: 'epsGrowth5yEst', name: { en: 'Expected EPS growth 5Y', ru: 'Ожидаемый рост EPS за 5 лет' }, formula: 'Yahoo earningsTrend +5y growth × 100: consensus yearly EPS growth over five years', unit: 'percent', basis: 'forward', source: 'yahoo-summary', direction: 'higher-is-better',
    nullWhen: { en: 'Yahoo has no 5-year estimate (frequent)', ru: 'у Yahoo нет пятилетнего прогноза (бывает часто)' },
    short: { en: 'Consensus yearly EPS growth over five years', ru: 'Консенсус годового роста EPS на пять лет' },
    guide: {
      en: 'The analysts\' consensus for the yearly EPS growth over the next five years, from Yahoo earningsTrend. It is the preferred growth of peg, but Yahoo often leaves it empty; then peg uses the next-year growth and pegGrowthSource says so. Long-term forecasts are optimistic on average',
      ru: 'Консенсус аналитиков по годовому росту EPS на пять лет вперёд, из Yahoo earningsTrend. Это основной рост для peg, но Yahoo часто его не даёт; тогда peg берёт рост следующего года и pegGrowthSource это показывает. Долгосрочные прогнозы в среднем оптимистичны',
    },
  }),
  def({
    id: 'epsRevision30d', name: { en: 'EPS estimate revision 30D', ru: 'Пересмотр прогноза EPS за 30 дней' }, formula: '(current-year consensus EPS now / the same 30 days ago - 1) × 100 (Yahoo earningsTrend 0y epsTrend)', unit: 'percent', basis: 'forward', source: 'yahoo-summary', direction: 'higher-is-better',
    nullWhen: { en: 'no estimate, or the estimate now or 30 days ago is zero or negative', ru: 'нет прогноза или прогноз сейчас или 30 дней назад не положителен' },
    short: { en: 'How analysts moved this year\'s EPS estimate in a month', ru: 'Как аналитики сдвинули прогноз EPS этого года за месяц' },
    guide: {
      en: 'The change of the consensus EPS estimate for the current fiscal year against its value 30 days ago, in percent. Rising estimates tend to lift the price, falling ones lower the entry score (plan stage 5). The 7, 60 and 90-day values are kept in meta.json market.estimates',
      ru: 'Изменение консенсус-прогноза EPS на текущий финансовый год относительно значения 30 дней назад, в процентах. Растущие прогнозы обычно тянут цену вверх, падающие снижают оценку «Точка входа» (этап 5 плана). Значения 7, 60 и 90 дней назад хранятся в meta.json market.estimates',
    },
  }),
  def({
    id: 'pePct5y', name: { en: 'P/E percentile in 5 years', ru: 'Перцентиль P/E за 5 лет' }, formula: 'share of the monthly P/E values of the last 5 years below today\'s × 100; P/E = close × diluted weighted shares / TTM net income', unit: 'percent', basis: 'history', source: 'computed', direction: 'lower-is-better', thresholds: { good: 50 },
    nullWhen: { en: 'less than 5 years of prices, fewer than 48 monthly values, or a loss today', ru: 'меньше 5 лет цен, меньше 48 месячных значений или убыток сейчас' },
    short: { en: 'Where today\'s P/E sits in its own 5-year history', ru: 'Где текущий P/E в собственной истории за 5 лет' },
    guide: {
      en: `The percentile of the current P/E within the company's own monthly P/E series of the last five years, computed by the updater: 0 is the cheapest in five years, 100 the most expensive. Below 50 means cheaper than usual for this company, whatever its sector. Presets read it with scope history. ${OWN_HISTORY.en}`,
      ru: `Перцентиль текущего P/E в собственном месячном ряду P/E компании за пять лет, считается апдейтером: 0 - дешевле всего за пять лет, 100 - дороже всего. Ниже 50 - дешевле обычного для этой компании, независимо от сектора. Пресеты читают его со scope history. ${OWN_HISTORY.ru}`,
    },
  }),
  def({
    id: 'pFcfPct5y', name: { en: 'P/FCF percentile in 5 years', ru: 'Перцентиль P/FCF за 5 лет' }, formula: 'share of the monthly P/FCF values of the last 5 years below today\'s × 100; P/FCF = close × diluted weighted shares / TTM (CFO - capex)', unit: 'percent', basis: 'history', source: 'computed', direction: 'lower-is-better', thresholds: { good: 50 },
    nullWhen: { en: 'less than 5 years of prices, fewer than 48 monthly values, FCF not positive today; banks and insurers', ru: 'меньше 5 лет цен, меньше 48 месячных значений, FCF сейчас не положителен; банки и страховые' },
    short: { en: 'Where today\'s P/FCF sits in its own 5-year history', ru: 'Где текущий P/FCF в собственной истории за 5 лет' },
    guide: {
      en: `Like pePct5y, but for price to free cash flow: the percentile of today's P/FCF within the company's own monthly series of five years. It helps with companies whose earnings are distorted by non-cash charges. Low values mean the cash flow is cheap by the company's own standards. ${OWN_HISTORY.en}`,
      ru: `Как pePct5y, но для цены к свободному денежному потоку: перцентиль текущего P/FCF в собственном месячном ряду компании за пять лет. Помогает там, где прибыль искажена неденежными списаниями. Низкие значения - денежный поток дёшев по меркам самой компании. ${OWN_HISTORY.ru}`,
    },
  }),
  def({
    id: 'yieldVsAvg5y', name: { en: 'Yield vs 5-year average', ru: 'Доходность к средней за 5 лет' }, formula: 'dividendYield / mean of the month-end trailing-12-month dividend yields of the last 5 years, one-off payments left out of both', unit: 'ratio', basis: 'history', source: 'computed', direction: 'higher-is-better',
    nullWhen: { en: 'no dividend now, less than 5 years of prices or fewer than 48 monthly values', ru: 'нет дивиденда сейчас, меньше 5 лет цен или меньше 48 месячных значений' },
    short: { en: 'Above 1 when the yield is higher than usual', ru: 'Выше 1, когда доходность выше обычной' },
    guide: {
      en: 'The current dividend yield divided by the average of the month-end yields of the last five years (dividends of the 12 months before each month end over that month-end close, one-off payments left out, Yahoo chart), computed by the updater. Above 1 the stock pays more than usual for its price, a classic buy signal for stable dividend payers; check that the dividend itself is safe, since a yield spike can precede a cut',
      ru: 'Текущая дивидендная доходность, делённая на среднюю месячную доходность за пять лет (дивиденды за 12 месяцев до конца каждого месяца к закрытию на конец этого месяца, без разовых выплат, график Yahoo), считается апдейтером. Выше 1 - бумага платит больше обычного относительно цены, классический сигнал покупки для стабильных плательщиков; при этом проверяют надёжность дивиденда, потому что всплеск доходности может предшествовать сокращению',
    },
  }),
  ...ownHistory10y('pe', 'P/E', { en: '12-month net income', ru: 'чистая прибыль за 12 месяцев' }, { en: 'a loss today', ru: 'убыток сейчас' }),
  ...ownHistory10y('pFcf', 'P/FCF', { en: '12-month (CFO - capex)', ru: '(CFO - капзатраты) за 12 месяцев' }, { en: 'FCF not positive today', ru: 'FCF сейчас не положителен' }),
  def({
    id: 'evEbit', name: { en: 'EV/EBIT', ru: 'EV/EBIT' }, formula: '(last price × diluted weighted shares + debt + minority interest + preferred stock - cash - short-term investments) / 12-month operating income', unit: 'ratio', basis: 'ttm', source: 'computed', direction: 'lower-is-better',
    nullWhen: { en: 'no SEC layer in USD, a foreign filer (20-F, 40-F), no share count, debt or cash, or operating income not positive', ru: 'нет слоя SEC в долларах, иностранный эмитент (20-F, 40-F), нет числа акций, долга или денег либо операционная прибыль не положительна' },
    short: { en: 'Enterprise value per dollar of operating income', ru: 'Стоимость предприятия за доллар операционной прибыли' },
    guide: {
      en: 'Enterprise value divided by the operating income of the last 12 months of SEC quarters. Unlike P/E it counts the debt and ignores the tax rate and interest, so companies with different balance sheets compare fairly. The balance sheet lines are those of the latest known quarter',
      ru: 'Стоимость предприятия, делённая на операционную прибыль за последние 12 месяцев по кварталам SEC. В отличие от P/E учитывает долг и не зависит от ставки налога и процентов, поэтому компании с разным балансом сравниваются честно. Строки баланса берутся из последнего известного квартала',
    },
  }),
  def({
    id: 'evSales', name: { en: 'EV/Sales', ru: 'EV/Sales' }, formula: '(last price × diluted weighted shares + debt + minority interest + preferred stock - cash - short-term investments) / 12-month revenue', unit: 'ratio', basis: 'ttm', source: 'computed', direction: 'lower-is-better',
    nullWhen: { en: 'no SEC layer in USD, a foreign filer (20-F, 40-F), no share count, debt or cash, or revenue not positive', ru: 'нет слоя SEC в долларах, иностранный эмитент (20-F, 40-F), нет числа акций, долга или денег либо выручка не положительна' },
    short: { en: 'Enterprise value per dollar of revenue', ru: 'Стоимость предприятия за доллар выручки' },
    guide: {
      en: 'Enterprise value divided by the revenue of the last 12 months of SEC quarters. It works when there is no profit yet and, unlike P/S, counts the debt. Compare it within an industry: margins decide how much of a dollar of sales becomes profit',
      ru: 'Стоимость предприятия, делённая на выручку за последние 12 месяцев по кварталам SEC. Работает, когда прибыли ещё нет, и в отличие от P/S учитывает долг. Сравнивают внутри отрасли: маржа решает, какая часть доллара выручки становится прибылью',
    },
  }),
  def({
    id: 'capexToCfo5y', name: { en: 'CapEx to operating cash flow 5Y', ru: 'Капзатраты к операционному потоку за 5 лет' }, formula: 'sum of capital expenditures of the last 5 fiscal years / sum of their operating cash flow × 100', unit: 'percent', basis: 'fy', source: 'sec', direction: 'lower-is-better',
    nullWhen: { en: 'a year of the five lacks capex or operating cash flow, the fiscal years are not consecutive, or the cash flow sum is not positive', ru: 'в одном из пяти лет нет капзатрат или операционного потока, года идут не подряд либо сумма потока не положительна' },
    short: { en: 'Share of five years of operating cash that went into fixed assets', ru: 'Доля операционных денег за пять лет, ушедшая в основные средства' },
    guide: {
      en: 'Capital expenditures of the last five fiscal years (10-K) divided by the operating cash flow of the same years. One year swings with a single project, five years show what the business needs to keep going. Up to 25% is capital light: most of the operating cash is free',
      ru: 'Капзатраты последних пяти финансовых лет (10-K), делённые на операционный поток тех же лет. Один год скачет из-за одного проекта, пять лет показывают, сколько бизнесу нужно, чтобы работать дальше. До 25% - лёгкий по капиталу бизнес: большая часть операционных денег свободна',
    },
  }),
  def({
    id: 'capexToRevenue5y', name: { en: 'CapEx intensity 5Y', ru: 'Капиталоёмкость за 5 лет' }, formula: 'sum of capital expenditures of the last 5 fiscal years / sum of their revenue × 100', unit: 'percent', basis: 'fy', source: 'sec', direction: 'lower-is-better',
    nullWhen: { en: 'a year of the five lacks capex or revenue, the fiscal years are not consecutive, or the revenue sum is not positive', ru: 'в одном из пяти лет нет капзатрат или выручки, года идут не подряд либо сумма выручки не положительна' },
    short: { en: 'Capital spending of five years as a percent of their revenue', ru: 'Капзатраты пяти лет в процентах от их выручки' },
    guide: {
      en: 'Capital expenditures of the last five fiscal years (10-K) divided by the revenue of the same years. Software and services spend a few percent, utilities, telecom and chipmakers 15% and more, so compare it within an industry',
      ru: 'Капзатраты последних пяти финансовых лет (10-K), делённые на выручку тех же лет. Софт и услуги тратят несколько процентов, коммунальные компании, связь и производители чипов - 15% и больше, поэтому её сравнивают внутри отрасли',
    },
  }),
  def({
    id: 'revenueWorstYear10y', name: { en: 'Worst revenue year in 10Y', ru: 'Худший год выручки за 10 лет' }, formula: 'minimum of the 10 yearly revenue changes of the last 11 fiscal years, %', unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'fewer than 11 consecutive fiscal years with revenue', ru: 'меньше 11 финансовых лет подряд с выручкой' },
    short: { en: 'The weakest yearly revenue change of the last ten fiscal years', ru: 'Самое слабое годовое изменение выручки за десять финансовых лет' },
    guide: {
      en: 'The lowest of the ten yearly revenue changes of the last eleven fiscal years (10-K). Zero or above means revenue grew every single year; -10% or lower means the business felt a downturn. The window holds fiscal 2020 and 2022 for most companies, it does not hold 2008-09. A change of revenue tags between filings can look like a fall, so check a very low value on the ticker page',
      ru: 'Наименьшее из десяти годовых изменений выручки за последние одиннадцать финансовых лет (10-K). Ноль и выше - выручка росла каждый год; -10% и ниже - бизнес почувствовал спад. В окно у большинства компаний попадают финансовые 2020 и 2022 годы, 2008-09 в него не попадают. Смена тега выручки между отчётами может выглядеть как падение, поэтому очень низкое значение проверяют на странице тикера',
    },
  }),
  def({
    id: 'revenueDownYears10y', name: { en: 'Revenue down years in 10Y', ru: 'Лет падения выручки за 10 лет' }, formula: 'count of the last 10 fiscal years whose revenue was below the year before', unit: 'count', basis: 'fy', source: 'sec', direction: 'lower-is-better',
    nullWhen: { en: 'fewer than 11 consecutive fiscal years with revenue', ru: 'меньше 11 финансовых лет подряд с выручкой' },
    short: { en: 'In how many of ten fiscal years revenue fell', ru: 'В скольких из десяти финансовых лет выручка падала' },
    guide: {
      en: 'How many of the last ten fiscal years (10-K) had lower revenue than the year before. 0 is a business that grew through every year of the window, 3 and more is a cyclical or shrinking one',
      ru: 'В скольких из последних десяти финансовых лет (10-K) выручка была ниже, чем годом раньше. 0 - бизнес рос каждый год окна, 3 и больше - цикличный или сжимающийся',
    },
  }),
  def({
    id: 'ebitWorstYear10y', name: { en: 'Worst operating income year in 10Y', ru: 'Худший год операционной прибыли за 10 лет' }, formula: 'minimum of the 10 yearly operating income changes of the last 11 fiscal years, %; a year after a loss counts as -100', unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'fewer than 11 consecutive fiscal years with operating income', ru: 'меньше 11 финансовых лет подряд с операционной прибылью' },
    short: { en: 'The weakest yearly operating income change of the last ten fiscal years', ru: 'Самое слабое годовое изменение операционной прибыли за десять финансовых лет' },
    guide: {
      en: 'The lowest of the ten yearly changes of operating income over the last eleven fiscal years (10-K). Profit falls harder than revenue in a downturn, so this shows the operating leverage of the bad year. A year whose base year was a loss counts as -100',
      ru: 'Наименьшее из десяти годовых изменений операционной прибыли за последние одиннадцать финансовых лет (10-K). В спад прибыль падает сильнее выручки, поэтому здесь виден операционный рычаг плохого года. Год, перед которым был убыток, считается как -100',
    },
  }),
  def({
    id: 'opMarginDelta5y', name: { en: 'Operating margin change 5Y', ru: 'Изменение операционной маржи за 5 лет' }, formula: 'operating income / revenue × 100 of the latest fiscal year - the same of the fiscal year 5 years earlier, percentage points', unit: 'pp', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'fewer than 6 consecutive fiscal years, or revenue (positive) or operating income missing at an endpoint', ru: 'меньше 6 финансовых лет подряд либо нет выручки (положительной) или операционной прибыли в одной из крайних точек' },
    short: { en: 'How many points of operating margin were gained or lost in five years', ru: 'Сколько пунктов операционной маржи прибавилось или потерялось за пять лет' },
    guide: {
      en: 'The operating margin of the latest fiscal year (10-K) minus the margin five fiscal years earlier, in percentage points. Positive means each dollar of sales leaves more operating profit than five years ago. Read it with the incremental margin, which shows the margin of the added sales alone',
      ru: 'Операционная маржа последнего финансового года (10-K) минус маржа пять финансовых лет назад, в процентных пунктах. Плюс - каждый доллар выручки оставляет больше операционной прибыли, чем пять лет назад. Читают вместе с приростной маржой, которая показывает маржу одной только добавленной выручки',
    },
  }),
  def({
    id: 'opMarginDelta10y', name: { en: 'Operating margin change 10Y', ru: 'Изменение операционной маржи за 10 лет' }, formula: 'operating income / revenue × 100 of the latest fiscal year - the same of the fiscal year 10 years earlier, percentage points', unit: 'pp', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'fewer than 11 consecutive fiscal years, or revenue (positive) or operating income missing at an endpoint', ru: 'меньше 11 финансовых лет подряд либо нет выручки (положительной) или операционной прибыли в одной из крайних точек' },
    short: { en: 'How many points of operating margin were gained or lost in ten years', ru: 'Сколько пунктов операционной маржи прибавилось или потерялось за десять лет' },
    guide: {
      en: 'The operating margin of the latest fiscal year (10-K) minus the margin ten fiscal years earlier, in percentage points. A long window removes the noise of one cycle: a business with pricing power or scale keeps or widens its margin over a decade',
      ru: 'Операционная маржа последнего финансового года (10-K) минус маржа десять финансовых лет назад, в процентных пунктах. Длинное окно убирает шум одного цикла: бизнес с ценовой властью или масштабом удерживает или расширяет маржу за десятилетие',
    },
  }),
  def({
    id: 'incrementalEbitMargin5y', name: { en: 'Incremental operating margin 5Y', ru: 'Приростная операционная маржа за 5 лет' }, formula: '(operating income FY0 - operating income FY-5) / (revenue FY0 - revenue FY-5) × 100', unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'fewer than 6 consecutive fiscal years, a missing endpoint, or revenue did not grow over the five years', ru: 'меньше 6 финансовых лет подряд, нет одной из крайних точек либо выручка за пять лет не выросла' },
    short: { en: 'Operating profit earned on each dollar of sales added in five years', ru: 'Операционная прибыль с каждого доллара выручки, добавленного за пять лет' },
    guide: {
      en: 'The change of operating income over five fiscal years divided by the change of revenue over the same years. It is the margin of the added sales alone: above the current operating margin means growth is more profitable than the existing business, so the margin keeps widening',
      ru: 'Изменение операционной прибыли за пять финансовых лет, делённое на изменение выручки за те же годы. Это маржа одной только добавленной выручки: выше текущей операционной маржи - рост прибыльнее существующего бизнеса, значит маржа продолжает расширяться',
    },
  }),
  def({
    id: 'grossMarginStdev10y', name: { en: 'Gross margin spread 10Y', ru: 'Разброс валовой маржи за 10 лет' }, formula: 'sample standard deviation of gross profit / revenue × 100 over the last 10 fiscal years, percentage points', unit: 'pp', basis: 'fy', source: 'sec', direction: 'lower-is-better',
    nullWhen: { en: 'fewer than 10 consecutive fiscal years with revenue (positive) and gross profit', ru: 'меньше 10 финансовых лет подряд с выручкой (положительной) и валовой прибылью' },
    short: { en: 'How much the gross margin moved over ten fiscal years', ru: 'Насколько валовая маржа гуляла за десять финансовых лет' },
    guide: {
      en: 'The standard deviation of the yearly gross margin over the last ten fiscal years (10-K), in percentage points. Up to 3 points is a stable margin: the company passes its costs on to customers. It is one of the five franchise checks',
      ru: 'Стандартное отклонение годовой валовой маржи за последние десять финансовых лет (10-K), в процентных пунктах. До 3 пунктов - устойчивая маржа: компания перекладывает свои затраты на покупателей. Это одна из пяти проверок франшизы',
    },
  }),
  def({
    id: 'opMarginStdev10y', name: { en: 'Operating margin spread 10Y', ru: 'Разброс операционной маржи за 10 лет' }, formula: 'sample standard deviation of operating income / revenue × 100 over the last 10 fiscal years, percentage points', unit: 'pp', basis: 'fy', source: 'sec', direction: 'lower-is-better',
    nullWhen: { en: 'fewer than 10 consecutive fiscal years with revenue (positive) and operating income', ru: 'меньше 10 финансовых лет подряд с выручкой (положительной) и операционной прибылью' },
    short: { en: 'How much the operating margin moved over ten fiscal years', ru: 'Насколько операционная маржа гуляла за десять финансовых лет' },
    guide: {
      en: 'The standard deviation of the yearly operating margin over the last ten fiscal years (10-K), in percentage points. It stands in for the gross margin spread where a company reports no gross profit; there the franchise check allows up to 5 points',
      ru: 'Стандартное отклонение годовой операционной маржи за последние десять финансовых лет (10-K), в процентных пунктах. Заменяет разброс валовой маржи там, где компания не показывает валовую прибыль; там проверка франшизы допускает до 5 пунктов',
    },
  }),
  def({
    id: 'roce', name: { en: 'ROCE', ru: 'ROCE' }, formula: 'operating income / (total assets - current liabilities) × 100, latest fiscal year', unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'operating income, assets or current liabilities missing, or assets minus current liabilities not positive', ru: 'нет операционной прибыли, активов или краткосрочных обязательств либо активы минус краткосрочные обязательства не положительны' },
    short: { en: 'Operating profit on the long-term capital at work', ru: 'Операционная прибыль на работающий долгосрочный капитал' },
    guide: {
      en: 'Return on capital employed: the operating income of the latest fiscal year (10-K) divided by total assets minus current liabilities at its end. Unlike ROIC it is before tax and counts cash as capital, so it is harder to flatter with buybacks or a cash pile. 25% and more is an excellent business, under 8% a weak one',
      ru: 'Доходность задействованного капитала: операционная прибыль последнего финансового года (10-K), делённая на активы минус краткосрочные обязательства на его конец. В отличие от ROIC считается до налога и включает деньги в капитал, поэтому её труднее приукрасить выкупом акций или запасом денег. 25% и больше - отличный бизнес, меньше 8% - слабый',
    },
  }),
  def({
    id: 'roicMin10y', name: { en: 'Lowest ROIC in 10Y', ru: 'Худший ROIC за 10 лет' }, formula: 'minimum over the last 10 fiscal years of operating income × (1 - tax rate) / (debt + equity - cash) × 100, each by its year end', unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'fewer than 10 consecutive fiscal years, or a year without operating income, equity or positive invested capital', ru: 'меньше 10 финансовых лет подряд либо год без операционной прибыли, капитала или с неположительным вложенным капиталом' },
    short: { en: 'The weakest yearly return on invested capital of ten fiscal years', ru: 'Самая слабая годовая доходность вложенного капитала за десять финансовых лет' },
    guide: {
      en: 'The lowest yearly ROIC of the last ten fiscal years (10-K), each year by its own year-end capital. 12% or more in the worst year means the business earned well above its cost of capital even then. It is one of the five franchise checks. A tax rate outside 0 to 50% is replaced by 21%',
      ru: 'Самый низкий годовой ROIC за последние десять финансовых лет (10-K), каждый год по своему капиталу на конец года. 12% и больше в худший год - бизнес даже тогда зарабатывал заметно больше стоимости капитала. Это одна из пяти проверок франшизы. Ставка налога вне диапазона от 0 до 50% заменяется на 21%',
    },
  }),
  def({
    id: 'revenueGrowth10y', name: { en: 'Revenue growth 10Y', ru: 'Рост выручки за 10 лет' }, formula: '((revenue FY0 / revenue FY-10)^(1/10) - 1) × 100', unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'fewer than 11 fiscal years, the endpoints not 10 years apart, or revenue not positive at an endpoint', ru: 'меньше 11 финансовых лет, крайние точки не отстоят на 10 лет либо выручка в одной из них не положительна' },
    short: { en: 'Yearly revenue growth over ten fiscal years', ru: 'Годовой рост выручки за десять финансовых лет' },
    guide: {
      en: 'The compound yearly growth of revenue between the latest fiscal year (10-K) and the fiscal year ten years earlier. Read it with the 5-year growth: a higher 5-year number means growth sped up, a lower one that it slowed',
      ru: 'Среднегодовой рост выручки между последним финансовым годом (10-K) и финансовым годом десять лет назад. Читают вместе с ростом за 5 лет: если за 5 лет выше - рост ускорился, если ниже - замедлился',
    },
  }),
  def({
    id: 'franchiseChecks10y', name: { en: 'Franchise checks passed (10Y)', ru: 'Пройдено проверок франшизы (10 лет)' }, formula: 'count of: roicMin10y >= 12; capexToCfo5y <= 25; grossMarginStdev10y <= 3 (without gross margin: opMarginStdev10y <= 5); sharesChange5y <= 0; no debt or netDebtToEbitda (else lease adjusted) <= 2', unit: 'count', basis: 'fy', source: 'computed', direction: 'higher-is-better',
    nullWhen: { en: 'fewer than 4 of the 5 checks have data', ru: 'данные есть меньше чем для 4 из 5 проверок' },
    short: { en: 'How many of five measurable signs of a durable business hold, 0 to 5', ru: 'Сколько из пяти измеримых признаков устойчивого бизнеса выполнено, от 0 до 5' },
    guide: {
      en: 'Five conditions that can be checked from the filings: the weakest yearly ROIC of ten years is 12% or more; capex took 25% or less of the operating cash of five years; the gross margin moved 3 points or less over ten years; the share count is not higher than five years ago; net debt is at most 2 years of EBITDA or there is no debt. The count says nothing about management or brand; it is not a rating and names no investor',
      ru: 'Пять условий, которые проверяются по отчётности: самый слабый годовой ROIC за десять лет 12% и больше; капзатраты забрали 25% операционных денег за пять лет или меньше; валовая маржа гуляла за десять лет на 3 пункта или меньше; число акций не больше, чем пять лет назад; чистый долг не больше 2 лет EBITDA либо долга нет. Счёт ничего не говорит о менеджменте или бренде; это не рейтинг и никакого инвестора не называет',
    },
  }),
];

// ---------------------------------------------------------------------------
// foreign issuers (plan 1.1 and 1.3; scripts/update-data.ts, scripts/sec/fx.ts): Yahoo country, the ADR flag, an annual-only TTM

const FOREIGN: MetricDef[] = [
  def({
    id: 'isAdr', name: { en: 'ADR', ru: 'ADR' }, formula: 'the issuer is outside the United States (Yahoo assetProfile.country) and its latest annual SEC report is a 20-F',
    unit: 'flag', basis: 'meta', source: 'computed', direction: 'neutral',
    nullWhen: { en: 'Yahoo has no country for the company', ru: 'у Yahoo нет страны компании' },
    short: { en: 'Foreign company listed in the US through a 20-F', ru: 'Иностранная компания с листингом в США через 20-F' },
    guide: {
      en: 'True for a company from outside the United States that files the annual 20-F with the SEC: an ADR such as TSM or TM, or a similar US listing of foreign shares (the New York registry shares of ASML). Neither SEC nor Yahoo marks an ADR as such, so the flag is built from the Yahoo country and the SEC form; Canadian issuers on the 40-F and foreign companies filing a 10-K are false. For these rows multiples come from market cap over the SEC amounts converted to USD (P/E = market cap / net income), not from price over EPS: EPS in a 20-F is per ordinary share while the price is per ADR, and the ADR ratio is not in the SEC data',
      ru: 'True для компании не из США, которая подаёт в SEC годовой отчёт 20-F: ADR, например TSM или TM, или похожий листинг иностранных акций в США (нью-йоркские регистрационные акции ASML). Ни SEC, ни Yahoo не помечают ADR явно, поэтому флаг строится из страны по Yahoo и формы отчёта SEC; канадские эмитенты с 40-F и иностранные компании с 10-K дают false. У таких строк мультипликаторы считаются через капитализацию и суммы SEC в USD (P/E = капитализация / чистая прибыль), а не через цену и EPS: EPS в 20-F дан на обыкновенную акцию, цена - на ADR, а коэффициента ADR в данных SEC нет',
    },
  }),
  def({
    id: 'country', name: { en: 'Country', ru: 'Страна' }, formula: 'Yahoo quoteSummary assetProfile.country of the issuer',
    unit: 'category', basis: 'meta', source: 'yahoo-summary', direction: 'neutral',
    nullWhen: { en: 'Yahoo has no profile for the company', ru: 'у Yahoo нет профиля компании' },
    short: { en: 'Country of the issuer by Yahoo', ru: 'Страна эмитента по Yahoo' },
    guide: {
      en: 'The country of the company\'s address in the Yahoo profile: United States, Taiwan, Denmark, Netherlands. Use it with the in operator to keep or drop foreign issuers, or with the sector scope to compare a company with its home market peers. It is the issuer\'s country, not the exchange: every stock in the feed trades in the US',
      ru: 'Страна адреса компании в профиле Yahoo: United States, Taiwan, Denmark, Netherlands. С оператором in она оставляет или убирает иностранных эмитентов, вместе со scope sector помогает сравнивать компанию с бумагами её рынка. Это страна эмитента, а не биржи: все бумаги фида торгуются в США',
    },
  }),
  def({
    id: 'ttmIsAnnual', name: { en: 'TTM is the fiscal year', ru: 'TTM - финансовый год' }, formula: 'true when the issuer files no quarterly XBRL and TTM equals the last fiscal year',
    unit: 'flag', basis: 'ttm', source: 'sec', direction: 'neutral',
    nullWhen: { en: 'no SEC layer (the Yahoo fallback or a stale 20-F)', ru: 'нет слоя SEC (запасной вариант Yahoo или устаревший 20-F)' },
    short: { en: 'TTM values are the last annual report', ru: 'Значения TTM - последний годовой отчёт' },
    guide: {
      en: 'Most foreign issuers publish interim results in 6-K reports without XBRL, so the SEC has only their annual 20-F or 40-F facts. Their TTM is then the last fiscal year and can be up to 15 months old; ttmAsOf shows the year end. Compare such rows with US companies with care: a fast grower looks more expensive on a year-old TTM. Once that fiscal year ended more than 12 months before the last close, P/E, P/S, P/FCF, P/B and EV/EBITDA stay empty; a foreign layer older than 15 months is not used at all, the row keeps the Yahoo fallback',
      ru: 'Большинство иностранных эмитентов публикуют промежуточные результаты в отчётах 6-K без XBRL, поэтому в SEC есть только факты их годовых 20-F или 40-F. Тогда TTM - последний финансовый год, ему может быть до 15 месяцев, дату конца года показывает ttmAsOf. Такие строки сравнивают с американскими осторожно: быстрорастущая компания на годовом TTM выглядит дороже. Когда этот финансовый год закончился больше 12 месяцев назад, P/E, P/S, P/FCF, P/B и EV/EBITDA пусты; иностранный слой старше 15 месяцев не используется, строка остаётся на данных Yahoo',
    },
  }),
  def({
    id: 'businessType', name: { en: 'Business type', ru: 'Тип бизнеса' }, formula: 'from the Yahoo industry: REIT - ... -> reit, Utilities - Regulated ... or Diversified -> utility, Banks - ... -> bank, Insurance - ... -> insurer, Oil & Gas Midstream -> midstream, else regular (set by the screener row adapter)',
    unit: 'category', basis: 'meta', source: 'computed', direction: 'neutral',
    short: { en: 'REIT, regulated utility, bank, insurer, midstream or a regular company', ru: 'REIT, регулируемая коммунальная, банк, страховщик, мидстрим или обычная компания' },
    guide: {
      en: 'Some businesses look bad on the generic metrics by design: a REIT pays out 90% and grows with new shares, a regulated utility spends more than its operating cash on capex, a bank lives on debt. For such a type a condition on a metric that does not apply (P/E of a REIT, free cash flow of a utility, debt of a bank) is skipped instead of failed, and its table cell is grey with the reason in the tooltip. BDCs are not told apart yet (no SIC code in the feed). See the Guide section Sectors: what to use and what to ignore',
      ru: 'Некоторые бизнесы плохо выглядят на общих метриках по своей природе: REIT раздаёт 90% и растёт на новые акции, регулируемая коммунальная компания тратит на капзатраты больше операционного потока, банк живёт на долг. Для такого типа условие на неприменимую метрику (P/E у REIT, свободный поток у коммунальной, долг у банка) пропускается, а не проваливается, и ячейка в таблице серая, причина в подсказке. BDC пока не выделяются (в фиде нет кода SIC). См. раздел Guide «Отрасли: что смотреть и что не смотреть»',
    },
  }),
  def({
    id: 'dilutionOkStrict', name: { en: 'No dilution: strict', ru: 'Без размывания: строго' }, formula: 'true when the share count did not grow (change 0 or below)',
    unit: 'flag', basis: 'fy', source: 'computed', direction: 'neutral',
    nullWhen: { en: 'sharesChange5y and sharesChange3y are both empty', ru: 'sharesChange5y и sharesChange3y оба пусты' },
    short: { en: 'No dilution: strict: the share count change is acceptable', ru: 'Без размывания: строго: изменение числа акций допустимо' },
    guide: {
      en: 'true when the share count did not grow (change 0 or below). The share count change is sharesChange5y, else sharesChange3y; per-share growth is epsGrowth or dividendGrowth of the same horizon. The No dilution refinement picks one of the three flags. See the Guide section Sectors: what to use and what to ignore',
      ru: 'true, когда число акций не выросло (изменение 0 или ниже). Изменение числа акций - sharesChange5y, иначе sharesChange3y; рост на акцию - epsGrowth или dividendGrowth того же горизонта. Уточнение «Без размывания» выбирает один из трёх флагов. См. раздел Guide «Отрасли: что смотреть и что не смотреть»',
    },
  }),
  def({
    id: 'dilutionOkPerShare', name: { en: 'No dilution: per share', ru: 'Без размывания: на акцию' }, formula: 'true when the share count did not grow, or EPS or dividend per share grew faster than it',
    unit: 'flag', basis: 'fy', source: 'computed', direction: 'neutral',
    nullWhen: { en: 'sharesChange5y and sharesChange3y are both empty', ru: 'sharesChange5y и sharesChange3y оба пусты' },
    short: { en: 'No dilution: per share: the share count change is acceptable', ru: 'Без размывания: на акцию: изменение числа акций допустимо' },
    guide: {
      en: 'true when the share count did not grow, or EPS or dividend per share grew faster than it. The share count change is sharesChange5y, else sharesChange3y; per-share growth is epsGrowth or dividendGrowth of the same horizon. The No dilution refinement picks one of the three flags. See the Guide section Sectors: what to use and what to ignore',
      ru: 'true, когда число акций не выросло или EPS либо дивиденд на акцию росли быстрее него. Изменение числа акций - sharesChange5y, иначе sharesChange3y; рост на акцию - epsGrowth или dividendGrowth того же горизонта. Уточнение «Без размывания» выбирает один из трёх флагов. См. раздел Guide «Отрасли: что смотреть и что не смотреть»',
    },
  }),
  def({
    id: 'dilutionOkSector', name: { en: 'No dilution: by sector', ru: 'Без размывания: по отрасли' }, formula: 'true when the share count grew at most 1% a year, or at most the limit of the business type (BDC 5, REIT 4, regulated utility 3, midstream 2) while EPS or dividend per share grew faster',
    unit: 'flag', basis: 'fy', source: 'computed', direction: 'neutral',
    nullWhen: { en: 'sharesChange5y and sharesChange3y are both empty', ru: 'sharesChange5y и sharesChange3y оба пусты' },
    short: { en: 'No dilution: by sector: the share count change is acceptable', ru: 'Без размывания: по отрасли: изменение числа акций допустимо' },
    guide: {
      en: 'true when the share count grew at most 1% a year, or at most the limit of the business type (BDC 5, REIT 4, regulated utility 3, midstream 2) while EPS or dividend per share grew faster. The share count change is sharesChange5y, else sharesChange3y; per-share growth is epsGrowth or dividendGrowth of the same horizon. The No dilution refinement picks one of the three flags. See the Guide section Sectors: what to use and what to ignore',
      ru: 'true, когда число акций росло не больше 1% в год или не больше предела типа бизнеса (BDC 5, REIT 4, регулируемая коммунальная 3, мидстрим 2), а EPS или дивиденд на акцию росли быстрее. Изменение числа акций - sharesChange5y, иначе sharesChange3y; рост на акцию - epsGrowth или dividendGrowth того же горизонта. Уточнение «Без размывания» выбирает один из трёх флагов. См. раздел Guide «Отрасли: что смотреть и что не смотреть»',
    },
  }),
  def({
    id: 'isReit', name: { en: 'REIT', ru: 'REIT' }, formula: 'the Yahoo industry starts with REIT (set by the screener row adapter)',
    unit: 'flag', basis: 'meta', source: 'feed', direction: 'neutral',
    short: { en: 'Real estate investment trust by its Yahoo industry', ru: 'Инвестиционный фонд недвижимости по отрасли Yahoo' },
    guide: {
      en: 'True when the Yahoo industry of the company starts with REIT (REIT - Retail, REIT - Industrial and the like), the same test the updater uses for the approximate FFO. The archetype rules use it to judge a REIT by FFO growth instead of revenue growth, and conditions can keep or drop REITs with it',
      ru: 'True, когда отрасль компании по Yahoo начинается с REIT (REIT - Retail, REIT - Industrial и подобные), та же проверка, что у апдейтера для приблизительного FFO. Правила архетипа по нему оценивают REIT по росту FFO вместо роста выручки, условия могут оставить или убрать REIT',
    },
  }),
];

// ---------------------------------------------------------------------------
// row fields of the screener (not inside `metrics`): categories, the owner's watchlist flag and the common size

const FIELDS: MetricDef[] = [
  def({
    id: 'ticker', name: { en: 'Ticker', ru: 'Тикер' }, formula: 'exchange symbol (BRK-B style)', unit: 'category', basis: 'meta', source: 'feed', direction: 'neutral', appliesTo: BOTH,
    short: { en: 'Exchange symbol of the security', ru: 'Биржевой тикер бумаги' },
    guide: {
      en: 'The exchange symbol, with a hyphen for share classes (BRK-B). Conditions use the in operator with an explicit list, which is how the gold preset names gold ETFs that have no industry',
      ru: 'Биржевой тикер, класс акций пишется через дефис (BRK-B). Условия используют оператор in с явным списком, так пресет «Золото» перечисляет золотые ETF, у которых нет отрасли',
    },
  }),
  def({
    id: 'type', name: { en: 'Security type', ru: 'Тип бумаги' }, formula: 'stock or etf', unit: 'category', basis: 'meta', source: 'feed', direction: 'neutral', appliesTo: BOTH,
    short: { en: 'Stock or ETF', ru: 'Акция или ETF' },
    guide: {
      en: 'Stock for a row of the Stocks feed, etf for a fund of the 29 brand feeds. Stocks and ETFs live in one table; fundamental metrics of ETFs are empty, and a preset lists the types it applies to',
      ru: 'stock - строка фида Stocks, etf - фонд из фидов 29 брендов. Акции и ETF живут в одной таблице; фундаментальные метрики у ETF пусты, а пресет перечисляет, к каким типам он применяется',
    },
  }),
  def({
    id: 'sector', name: { en: 'Sector', ru: 'Сектор' }, formula: 'Yahoo assetProfile.sector; ETFs: the fund category of the brand feed', unit: 'category', basis: 'meta', source: 'yahoo-summary', direction: 'neutral', appliesTo: BOTH,
    nullWhen: { en: 'Yahoo has no profile, or the ETF brand publishes no category', ru: 'у Yahoo нет профиля или бренд ETF не публикует категорию' },
    short: { en: 'Yahoo sector of the company, fund category of an ETF', ru: 'Сектор компании по Yahoo, категория фонда у ETF' },
    guide: {
      en: 'The Yahoo sector, such as Technology or Utilities. The sector scope compares a metric with the companies of the same sector as a percentile; a sector with fewer than five companies that have the metric makes such a condition behave as missing. For an ETF the sector is its fund category from the brand feed (Equity, Fixed Income and so on): ETFs are compared only with ETFs of the same category',
      ru: 'Сектор по Yahoo, например Technology или Utilities. Scope sector сравнивает метрику с компаниями того же сектора через перцентиль; если в секторе меньше пяти компаний с этой метрикой, условие ведёт себя как пустое. У ETF сектор - категория фонда из брендового фида (Equity, Fixed Income и т. д.): ETF сравниваются только с ETF той же категории',
    },
  }),
  def({
    id: 'industry', name: { en: 'Industry', ru: 'Отрасль' }, formula: 'Yahoo assetProfile.industry', unit: 'category', basis: 'meta', source: 'yahoo-summary', direction: 'neutral', appliesTo: BOTH,
    nullWhen: { en: 'Yahoo has no profile (also every ETF for now)', ru: 'у Yahoo нет профиля (пока и у всех ETF)' },
    short: { en: 'Yahoo industry of the company', ru: 'Отрасль компании по Yahoo' },
    guide: {
      en: 'The Yahoo industry, narrower than the sector: Gold, Banks - Regional, REIT - Industrial. The gold preset selects miners with industry in [Gold, Other Precious Metals & Mining]; the industry scope ranks a metric within the industry',
      ru: 'Отрасль по Yahoo, уже сектора: Gold, Banks - Regional, REIT - Industrial. Пресет «Золото» отбирает добытчиков по отрасли из списка [Gold, Other Precious Metals & Mining]; scope industry ранжирует метрику внутри отрасли',
    },
  }),
  def({
    id: 'isMine', name: { en: 'Mine', ru: 'Мои' }, formula: 'the ticker is on the owner\'s list scripts/All.txt', unit: 'flag', basis: 'meta', source: 'user', direction: 'neutral', appliesTo: BOTH,
    short: { en: 'On the owner\'s own list', ru: 'В собственном списке владельца' },
    guide: {
      en: 'True for tickers of the owner\'s list (scripts/All.txt), stocks and ETFs alike. The Mine preset is simply isMine = true; combine it with other presets through expressions to screen only your own holdings',
      ru: 'True для тикеров из списка владельца (scripts/All.txt), и у акций, и у ETF. Пресет «Мои» - это просто isMine = true; через выражения его сочетают с другими пресетами, чтобы отбирать только среди своих бумаг',
    },
  }),
  def({
    id: 'size', name: { en: 'Size', ru: 'Размер' }, formula: 'stocks: marketCap; ETFs: aumValue (assets under management)', unit: 'usd', basis: 'snapshot', source: 'computed', direction: 'neutral', appliesTo: BOTH,
    nullWhen: { en: 'no market cap or no AUM', ru: 'нет капитализации или AUM' },
    short: { en: 'Market cap of a stock or assets of a fund, in USD', ru: 'Капитализация акции или активы фонда в USD' },
    guide: {
      en: 'One size column for stocks and ETFs: market capitalization for a stock, assets under management for a fund. It lets one condition such as size of $2B or more filter both types; tiny funds risk closing and trade with wide spreads',
      ru: 'Одна колонка размера для акций и ETF: капитализация у акции, активы под управлением у фонда. Так одно условие, например размер от $2 млрд, фильтрует оба типа; маленькие фонды рискуют закрыться и торгуются с широким спредом',
    },
  }),
];

// ---------------------------------------------------------------------------
// stage 5 inputs computed by the updater (scripts/metrics/dividends.ts, scripts/metrics/fundamentals.ts) and the outputs of the
// scoring core (src/core/scoring): scores, archetype, status, Why and flags are computed in the page from the feed and
// src/core/scoring/config.json, they are not feed keys; presets can still filter on them

const SCORING_NOTE: Text = {
  en: 'Computed in the page by src/core/scoring from the feed and the thresholds of src/core/scoring/config.json (see the guide sections Five scores, Archetypes and statuses, Thresholds); not stored in the feed',
  ru: 'Считается на странице модулем src/core/scoring по фиду и порогам из src/core/scoring/config.json (см. разделы руководства «Пять оценок», «Архетипы и статусы», «Пороги»); в фиде не хранится',
};
const scoring = (spec: Spec): MetricDef => def({ ...spec, guide: { en: `${spec.guide.en}. ${SCORING_NOTE.en}`, ru: `${spec.guide.ru}. ${SCORING_NOTE.ru}` } });
const SCORE_SPECS: Array<[string, string, string, AssetType[], string, string, string, string]> = [
  ['scoreCheap', 'Cheap', 'Дёшево', STOCK, 'peg, pegHist, forwardToTtmPe, pePct5y, pFcfPct5y, forwardPe (sector and peers), pe (sector)',
    'how cheap the stock is against its sector, its peers and its own history: both PEGs, forward P/E against TTM, the 5-year P/E and P/FCF percentiles, the forward P/E itself and the TTM P/E in the sector. It needs a quarter of the weight (its own minWeightShare 0.25), so a foreign filer with a P/E and one more valuation metric gets a score',
    'Насколько бумага дешева относительно сектора, пиров и своей истории: оба PEG, форвардный P/E к TTM, перцентили P/E и P/FCF за 5 лет, сам форвардный P/E и P/E TTM в секторе. Ей нужна четверть веса (свой minWeightShare 0.25), поэтому иностранный эмитент с P/E и ещё одной метрикой оценки получает оценку',
    'Valuation against sector, peers and own history'],
  ['scoreQuality', 'Quality', 'Качественно', STOCK, 'roic, grossMarginSlope3y, operatingMarginSlope3y, cfoToNi, fcfToNi',
    'how good the business is: return on invested capital, the 3-year trends of the gross and operating margins and how much of the profit turns into cash. A stock whose margins would be above 100% has those inputs empty (marginNote), so impossible numbers never lift it',
    'Насколько хорош бизнес: доходность вложенного капитала, тренды валовой и операционной маржи за 3 года и какая доля прибыли превращается в деньги. У бумаги, чьи маржи вышли бы выше 100%, эти входы пусты (marginNote), поэтому невозможные числа её не поднимают',
    'Returns on capital, margin trends, cash conversion'],
  ['scoreSafety', 'Safety', 'Безопасно', STOCK, 'debtToEquity, netDebtToEbitda, interestCoverage, altmanZ, piotroskiF, niVolatility5y, fcfVolatility5y',
    'how safe the balance sheet and the earnings are: debt to equity, net debt to EBITDA, interest coverage, Altman Z, Piotroski F and the stability of net income and free cash flow',
    'Насколько надёжны баланс и прибыль: долг к капиталу, чистый долг к EBITDA, покрытие процентов, Altman Z, Piotroski F и стабильность чистой прибыли и свободного потока',
    'Debt, coverage, distress scores, stable earnings'],
  ['scoreDividend', 'Dividend', 'Дивиденд', ['stock', 'etf'], 'dividendStreak, dividendCut10y, dividendGrowth5y, dividendYield, fcfPayout (REIT: ffoPayoutApprox)',
    'how reliable the dividend is, for payers only (dividend yield above 0): the streak of yearly increases, no cut in 10 years, 5-year growth, the yield and the share of free cash flow paid out (approximate FFO for REITs). ETFs: streak, cut, 5-year growth and yield from their brand feeds (no payout ratio)',
    'Насколько надёжен дивиденд, только для плательщиков (доходность больше 0): стрик лет с повышением, отсутствие сокращений за 10 лет, рост за 5 лет, доходность и доля свободного потока на выплаты (у REIT - приблизительного FFO). У ETF - стрик, сокращения, рост за 5 лет и доходность из фидов брендов (без доли выплат)',
    'Streak, no cuts, growth and payout of payers'],
  ['scoreEntry', 'Entry point', 'Точка входа', ['stock', 'etf'], 'pctFrom52wHigh, pctFromAth, range52w, sigmaFromMean60d (lower is better here); × 0.75 when epsRevision30d < 0',
    'how good the moment to buy is: the drop from the 52-week high and from the all-time high, the position in the 52-week range and the distance from the 60-day mean in sigma, all read as lower is better. A stock whose current-year EPS estimate fell in 30 days gets the score multiplied by the factor of the config. ETFs: the same without the EPS adjustment',
    'Насколько удачен момент покупки: просадка от 52-недельного и исторического максимума, положение в годовом диапазоне и отклонение от 60-дневной средней в σ, везде «ниже - лучше». Если прогноз EPS на текущий год за 30 дней снизился, оценка умножается на множитель из конфига. У ETF - то же без поправки на прогнозы',
    'Drawdown, range position and sigma: is now a good entry'],
];
const SCORES: MetricDef[] = SCORE_SPECS.map(([id, en, ru, appliesTo, formula, guideEn, guideRu, shortEn]) => scoring({
  id, name: { en: `${en} score`, ru: `Оценка «${ru}»` }, formula: `0-100: weighted mean of the sector percentiles of ${formula}; empty below half of the weight`,
  unit: 'count', basis: 'snapshot', source: 'computed', direction: 'higher-is-better', appliesTo, thresholds: { good: 70, bad: 40 },
  nullWhen: { en: 'less than half of the weight of its metrics has a value, or the score does not apply to the row (ETFs: only Dividend and Entry point; Dividend: payers only)', ru: 'значения есть меньше чем у половины веса метрик или оценка не относится к строке (у ETF только «Дивиденд» и «Точка входа»; «Дивиденд» - только у плательщиков)' },
  short: { en: shortEn, ru: guideRu.split(':')[0] },
  guide: {
    en: `Score from 0 to 100, ${guideEn}. Each metric becomes its percentile inside the sector (a sector with fewer than 20 rows compares with the whole market, ETFs with all ETFs), turned so that 100 is the best, and the score is the weighted mean of the metrics that have a value. The weights depend on the archetype`,
    ru: `Оценка от 0 до 100. ${guideRu}. Каждая метрика переводится в перцентиль внутри сектора (сектор меньше 20 бумаг сравнивается со всем рынком, ETF - со всеми ETF) так, что 100 - лучшее значение, и оценка - взвешенное среднее метрик, у которых есть значение. Веса зависят от архетипа`,
  },
}));

const SCORE_OUTPUTS: MetricDef[] = [
  ...SCORES,
  scoring({
    id: 'statusScore', name: { en: 'Total score', ru: 'Итоговая оценка' }, formula: 'weighted mean of the five scores with the score weights of the archetype; compared with the buy and reject thresholds of the archetype',
    unit: 'count', basis: 'snapshot', source: 'computed', direction: 'higher-is-better', appliesTo: BOTH,
    nullWhen: { en: 'less than half of the weight of the scores that apply to the row has a value (a heavy empty score counted as 0 does not count as a value)', ru: 'значения есть меньше чем у половины веса оценок, относящихся к строке (тяжёлая пустая оценка, посчитанная как 0, значением не считается)' },
    short: { en: 'Weighted sum of the five scores behind the status', ru: 'Взвешенная сумма пяти оценок, по которой ставится статус' },
    guide: {
      en: 'The five scores combined with the score weights of the row\'s archetype: a stable stock leans on Safety and Cheap, a growing one on Quality, a volatile one on Entry point. An empty score with 15% of the archetype weight or more (buyRequiresScores) counts as 0, so missing data never lifts the total (owner 2026-11-15: FUTU had no Cheap score and a total of 80 from the rest); a lighter empty score, the Dividend score of a non-payer and an empty Safety score of a Financial Services stock are left out and the weights of the rest are scaled up. The total needs at least half of the weight with data. The status compares this number with the thresholds of the archetype. Hover the cell for the sum: each score times its weight, a heavy empty score as no data × weight = 0, a lighter one as no data with the scaling of the other weights',
      ru: 'Пять оценок, сложенные с весами архетипа строки: у стабильной бумаги главный вес у «Безопасно» и «Дёшево», у растущей - у «Качественно», у волатильной - у «Точки входа». Пустая оценка с весом архетипа от 15% (buyRequiresScores) считается как 0, поэтому нехватка данных никогда не поднимает итог (владелец, 2026-11-15: у FUTU не было оценки «Дёшево», а итог 80 собрался из остальных); более лёгкая пустая оценка, «Дивиденд» бумаги без выплат и пустая «Безопасно» у бумаги сектора Financial Services не участвуют, веса остальных растягиваются. Итогу нужны данные хотя бы у половины веса. Статус сравнивает это число с порогами архетипа. Подсказка ячейки показывает сумму: каждая оценка на свой вес, тяжёлая пустая - как «нет данных × вес = 0», более лёгкая - как «нет данных» с растяжением остальных весов',
    },
  }),
  scoring({
    id: 'archetype', name: { en: 'Archetype', ru: 'Архетип' }, formula: 'first matching rule of the archetypeRules list in the config (preset conditions), else defaultArchetype: stable, growth or volatile',
    unit: 'category', basis: 'snapshot', source: 'computed', direction: 'neutral', appliesTo: BOTH,
    short: { en: 'Stable, growth or volatile: decides weights and stop factors', ru: 'Стабильная, растущая или волатильная: задаёт веса и стоп-факторы' },
    guide: {
      en: 'Every row gets one of three archetypes by an ordered list of rules in preset format, the first matching rule wins: volatile (volatility1y at least 45%), a REIT growth by approximate FFO growth of 15% a year or stable otherwise, growth (revenue growing 15% a year over 3 years, or 25% in the last year while free cash flow is negative), stable (pays a dividend or volatility below 30%); without a match the default archetype. ETFs only meet the price rules. The archetype picks the metric weights, the score weights, the status thresholds and the stop factors',
      ru: 'Каждая строка получает один из трёх архетипов по упорядоченному списку правил в формате пресета, побеждает первое совпавшее: волатильная (volatility1y от 45%), REIT растущий по росту приблизительного FFO от 15% в год, иначе стабильный, растущая (выручка растёт на 15% в год за 3 года или на 25% за последний год при отрицательном свободном потоке), стабильная (платит дивиденд или волатильность ниже 30%); без совпадения - архетип по умолчанию. ETF попадают только под ценовые правила. Архетип выбирает веса метрик, веса оценок, пороги статуса и стоп-факторы',
    },
  }),
  scoring({
    id: 'status', name: { en: 'Status', ru: 'Статус' }, formula: 'rejected when a stop factor of the archetype fires, else buy when statusScore >= buy threshold, rejected when below the reject threshold, otherwise watch; a buy becomes watch when a buy cap holds (market cap below $2B) or a score of buyRequiresScores weight is empty',
    unit: 'category', basis: 'snapshot', source: 'computed', direction: 'neutral', appliesTo: BOTH,
    nullWhen: { en: 'statusScore is empty and no stop factor fired', ru: 'итоговая оценка пуста и стоп-фактор не сработал' },
    short: { en: 'Buy zone, Watch or Rejected', ru: 'Зона покупки, Наблюдать или Отклонено' },
    guide: {
      en: 'Buy zone, Watch or Rejected (values buy, watch, rejected for presets). A stop factor of the archetype rejects the row whatever the scores say: Altman Z in the distress zone or negative free cash flow three years in a row for stable stocks, less than 12 months of cash for growing ones, Altman distress for volatile ones. Otherwise the status score decides against the thresholds of the archetype. A stock with a market cap below $2B is at most Watch, however high its score (buy cap small-cap in the config), and so is a row whose score of 15% weight or more is empty (buyRequiresScores in the config: no data for the Cheap score). The Why column says which rule decided',
      ru: 'Зона покупки, Наблюдать или Отклонено (в пресетах - значения buy, watch, rejected). Стоп-фактор архетипа отклоняет строку при любых оценках: Altman Z в зоне дистресса или отрицательный свободный поток три года подряд у стабильных, кэша меньше чем на 12 месяцев у растущих, дистресс по Altman у волатильных. Иначе решает итоговая оценка против порогов архетипа. Бумага с капитализацией меньше $2 млрд получает не выше «Наблюдать», какой бы высокой ни была оценка (ограничение small-cap в конфиге), как и строка, у которой пуста оценка с весом от 15% (buyRequiresScores в конфиге: нет данных для оценки дешевизны). Колонка «Почему» говорит, какое правило сработало',
    },
  }),
  scoring({
    id: 'why', name: { en: 'Why', ru: 'Почему' }, formula: 'archetype, the stop factor or the status rule, then the notes of the config whose condition holds, in the current language',
    unit: 'text', basis: 'snapshot', source: 'computed', direction: 'neutral', appliesTo: BOTH,
    short: { en: 'Short reasons behind the status', ru: 'Короткие причины статуса' },
    guide: {
      en: 'Short reasons in the current language, for example "Stable; score 72 >= 65; streak 12 years; -28% from 52W high" or "Growth; stop: cash runway 7 months < 12". The first item is the archetype, then the stop factor or the status rule, then the notes of the config whose condition holds (FCF payout above 70, a long streak, a deep drop from the high)',
      ru: 'Короткие причины на текущем языке, например «Стабильная; оценка 72 >= 65; стрик 12 лет; -28% от 52-нед. максимума» или «Растущая; стоп: запас кэша 7 мес. < 12». Сначала архетип, затем стоп-фактор или правило статуса, затем заметки конфига, условие которых выполнено (FCF payout выше 70, длинный стрик, глубокая просадка от максимума)',
    },
  }),
  scoring({
    id: 'flags', name: { en: 'Flags', ru: 'Флаги' }, formula: 'ids of the flags of the config whose rule holds, in config order',
    unit: 'text', basis: 'snapshot', source: 'computed', direction: 'neutral',
    short: { en: 'Red flags in the reports', ru: 'Красные флаги в отчётности' },
    guide: {
      en: 'Warnings read from the reports, each a rule in preset format with thresholds in the config: net income grows while operating cash flow does not (the main red flag), the operating margin falls while revenue grows, debt to equity above 2, EPS grows notably faster than net income (buybacks), free cash flow far below net income (a capex phase), a large year-over-year change of a balance line. A flag is a reason to read the reports, not a verdict; it does not change the status',
      ru: 'Предупреждения из отчётности, каждое - правило в формате пресета с порогами в конфиге: чистая прибыль растёт, а операционный поток нет (главный красный флаг), операционная маржа падает при растущей выручке, долг к капиталу выше 2, EPS растёт заметно быстрее чистой прибыли (выкуп), свободный поток намного ниже прибыли (фаза capex), крупное изменение строки баланса год к году. Флаг - повод прочитать отчёт, а не приговор; на статус он не влияет',
    },
  }),
  scoring({
    id: 'flagCount', name: { en: 'Number of flags', ru: 'Число флагов' }, formula: 'number of flags that fire',
    unit: 'count', basis: 'snapshot', source: 'computed', direction: 'lower-is-better',
    short: { en: 'How many red flags fire', ru: 'Сколько красных флагов сработало' },
    guide: {
      en: 'The number of flags of the config that fire for the stock, 0 when none does. A preset condition such as flagCount = 0 keeps only clean reports; sort by it to see the stocks that need a closer look first',
      ru: 'Число сработавших флагов конфига, 0 если нет ни одного. Условие пресета flagCount = 0 оставляет только чистую отчётность; сортировка по нему показывает бумаги, которые надо проверить первыми',
    },
  }),
];

const SCORE_INPUTS: MetricDef[] = [
  dividendBoth({
    id: 'dividendStreak', name: { en: 'Dividend increase streak', ru: 'Стрик повышений дивиденда' }, formula: 'complete calendar years in a row whose dividend per share is above the base year (the year before, or the one before a special dividend), counted back from the last complete year (market.annualDps, up to 30 complete years)',
    unit: 'count', basis: 'calendar-year', source: 'yahoo-chart', direction: 'higher-is-better', thresholds: { good: 10 },
    nullWhen: { en: 'no dividend in the last complete calendar year', ru: 'нет дивиденда в последнем полном календарном году' },
    short: { en: 'Years in a row with a higher dividend', ru: 'Лет подряд с повышением дивиденда' },
    guide: {
      en: 'How many complete calendar years in a row the dividend per share (split adjusted, sum of the ex-dates of the year) went up. A flat year ends the streak. A special dividend does not count: a year more than 1.2 times above both neighbours is skipped as the base. The feed keeps 30 complete calendar years, so the streak tops out at 29 even for a company raising for 60 years. 10 and more is a dividend grower',
      ru: 'Сколько полных календарных лет подряд дивиденд на акцию (с поправкой на сплиты, сумма экс-дат года) повышался. Год без изменений обрывает стрик. Спецдивиденд не считается: год, который больше обоих соседей в 1,2 раза, пропускается как база. Фид хранит 30 полных календарных лет, поэтому стрик не больше 29 даже у компании, повышающей выплату 60 лет. От 10 лет - устойчивый растущий плательщик',
    },
  }),
  dividendBoth({
    id: 'dividendCut10y', name: { en: 'Dividend cut in 10 years', ru: 'Сокращение дивиденда за 10 лет' }, formula: 'true when a complete calendar year of the last 10 paid more than 10% less than its base year and the next year did not come back; a stopped dividend is a cut',
    unit: 'flag', basis: 'calendar-year', source: 'yahoo-chart', direction: 'neutral',
    nullWhen: { en: 'no dividend in the last 11 complete calendar years', ru: 'нет дивидендов за последние 11 полных календарных лет' },
    short: { en: 'Did the company cut its dividend in 10 years', ru: 'Сокращала ли компания дивиденд за 10 лет' },
    guide: {
      en: 'True when the dividend per share of a calendar year fell more than 10% below its base year (the year before, or the one before a special dividend) and the next year did not return to the base, so a December payment moved into January is not a cut. A suspension is a cut. The last complete year has no next year yet and can show a shifted payment as a cut; check recentDividends then. Drops under 10% (rounding, currency of ADRs) are ignored',
      ru: 'Истина, если дивиденд на акцию календарного года упал больше чем на 10% ниже базового года (предыдущего или года перед спецдивидендом), а следующий год не вернулся к базе, поэтому платёж, сдвинутый с декабря на январь, - не сокращение. Приостановка - сокращение. У последнего полного года следующего ещё нет, и сдвинутый платёж может выглядеть сокращением; тогда смотрите recentDividends. Падения меньше 10% (округление, валюта ADR) не учитываются',
    },
  }),
  def({
    id: 'dividendCut5y', appliesTo: ['stock'], name: { en: 'Dividend cut in 5 years', ru: 'Сокращение дивиденда за 5 лет' }, formula: 'dividendCutYearsAgo <= 5; false only when dividendYearsKnown >= 5',
    unit: 'flag', basis: 'calendar-year', source: 'yahoo-chart', direction: 'neutral',
    nullWhen: { en: 'no cut was found, but the dividend history is shorter than the 5 years to judge, or nothing was paid lately', ru: 'сокращение не найдено, но история дивидендов короче 5 лет, которые надо проверить, или в последнее время выплат не было' },
    short: { en: 'Did the company cut its dividend in 5 years', ru: 'Сокращала ли компания дивиденд за 5 лет' },
    guide: {
      en: 'The same cut rule as the 10 year flag (a year more than 10% below its base year that did not come back the next year, or a stopped dividend), over the last 5 complete calendar years. A company that has paid for 3 years without a cut has no data here, not "no cut": 5 years cannot be judged yet. The buy criterion, the stop and Balanced compounder read it',
      ru: 'То же правило сокращения, что у флага за 10 лет (год больше чем на 10% ниже базового, и следующий не вернулся, либо выплаты прекратились), но за последние 5 полных календарных лет. У компании, которая платит 3 года без сокращений, здесь «нет данных», а не «не сокращала»: 5 лет проверить ещё нельзя. По нему работают критерий покупки, стоп и «Сбалансированный компаундер»',
    },
  }),
  def({
    id: 'dividendCutYearsAgo', appliesTo: ['stock'], name: { en: 'Years since the last dividend cut', ru: 'Лет с последнего сокращения дивиденда' }, formula: 'last complete calendar year - year of the latest cut + 1',
    unit: 'count', basis: 'calendar-year', source: 'yahoo-chart', direction: 'higher-is-better',
    nullWhen: { en: 'no cut in the known dividend history (up to 30 years)', ru: 'в известной истории дивидендов (до 30 лет) сокращений нет' },
    short: { en: 'How many complete years back the latest cut is', ru: 'Сколько полных лет назад было последнее сокращение' },
    guide: {
      en: '1 means the last complete calendar year paid less than its base year, 5 means the cut was five complete years back. Together with the years of known history it answers any window you choose in Settings, for example a dividend cut in 7 years',
      ru: '1 - последний полный календарный год заплатил меньше базового, 5 - сокращение было пять полных лет назад. Вместе с числом известных лет отвечает на любое окно из настроек, например сокращение за 7 лет',
    },
  }),
  def({
    id: 'dividendYearsKnown', appliesTo: ['stock'], name: { en: 'Years of dividend history', ru: 'Лет истории дивидендов' }, formula: 'last complete calendar year - first year with a dividend, up to 29',
    unit: 'count', basis: 'calendar-year', source: 'yahoo-chart', direction: 'neutral',
    nullWhen: { en: 'no dividend in the last two complete calendar years', ru: 'нет дивидендов за последние два полных календарных года' },
    short: { en: 'How many years of dividends can be compared with the year before', ru: 'Сколько лет дивидендов можно сравнить с предыдущим годом' },
    guide: {
      en: 'The number of complete calendar years that have an earlier year to compare with. When it is shorter than the window of the dividend cut and no cut was found, the answer is "no data"',
      ru: 'Число полных календарных лет, у которых есть предыдущий год для сравнения. Если оно меньше окна сокращения дивиденда и сокращений не найдено, ответ - «нет данных»',
    },
  }),
  def({
    id: 'dividendIrregular', name: { en: 'Irregular dividend', ru: 'Нерегулярный дивиденд' }, formula: 'true when, among the current calendar year and the 5 complete years before it, a year without any payment lies between two years with payments (market.annualDps)',
    unit: 'flag', basis: 'calendar-year', source: 'yahoo-chart', direction: 'neutral',
    nullWhen: { en: 'no dividend in the current calendar year and the 5 before it', ru: 'нет дивидендов в текущем календарном году и 5 годах до него' },
    short: { en: 'Special or one-off payments with a gap year between them', ru: 'Разовые или специальные выплаты с пустым годом между ними' },
    guide: {
      en: 'True when the payments are irregular: in the window of the current calendar year and the 5 complete years before it there is a year without any payment between two years with payments (FUTU paid $2.00 in December 2024, nothing in 2025 and $2.60 in April 2026). Such a dividend yield is not a promise of the next payment. A regular payer, also one paying once a year, is false; a dividend that stopped or just started is false too (a stop shows in dividendCut10y). The flag Irregular dividend of the scoring config reads it; the refinement "and Pays a dividend" keeps these stocks',
      ru: 'Истина, если выплаты нерегулярные: в окне из текущего календарного года и 5 полных лет до него есть год без выплат между двумя годами с выплатами (FUTU заплатил $2,00 в декабре 2024, ничего в 2025 и $2,60 в апреле 2026). Такая дивидендная доходность не обещает следующей выплаты. Регулярный плательщик, в том числе раз в год, - ложь; прекращённый или только начатый дивиденд - тоже ложь (прекращение видно в dividendCut10y). Его читает флаг «Нерегулярный дивиденд» конфига оценок; уточнение «и Платят дивиденд» такие бумаги оставляет',
    },
  }),
  def({
    id: 'fcfNegativeYears', name: { en: 'Negative FCF years in a row', ru: 'Лет подряд с отрицательным FCF' }, formula: 'fiscal years in a row, counted back from the latest, with operating cash flow - capex < 0 (SEC 10-K)',
    unit: 'count', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 0, bad: 3 }, sectorNotes: FIN_EMPTY,
    nullWhen: { en: 'the latest fiscal year has no operating cash flow or capex', ru: 'у последнего финансового года нет операционного потока или капзатрат' },
    short: { en: 'Fiscal years in a row of cash burn', ru: 'Финансовых лет подряд со сжиганием денег' },
    guide: {
      en: 'How many fiscal years in a row, back from the latest 10-K, free cash flow (operating cash flow minus capital expenditures) was negative; 0 when the latest year is positive. Three or more is the stop factor of the stable archetype: a mature company that burns cash for three years lives on debt or new shares',
      ru: 'Сколько финансовых лет подряд, считая от последнего 10-K, свободный поток (операционный поток минус капзатраты) был отрицательным; 0, если последний год положительный. Три и больше - стоп-фактор стабильного архетипа: зрелая компания, сжигающая деньги три года, живёт на долг или новые акции',
    },
  }),
  def({
    id: 'cfoGrowth3y', name: { en: 'Operating cash flow growth 3Y CAGR', ru: 'Рост операционного потока, CAGR 3 года' }, formula: 'CAGR of operating cash flow from the fiscal year 3 years before the latest (SEC 10-K)',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'an endpoint is not positive or missing', ru: 'одна из точек не положительна или отсутствует' },
    short: { en: 'Yearly growth of operating cash flow over 3 years', ru: 'Годовой рост операционного потока за 3 года' },
    guide: {
      en: 'Compound yearly growth of the operating cash flow over the latest 3 fiscal years. Read next to niGrowth3y: profit that grows while the cash it brings does not is the main red flag of the reports (receivables or inventories swelling, aggressive revenue recognition)',
      ru: 'Среднегодовой рост операционного денежного потока за последние 3 финансовых года. Читается рядом с niGrowth3y: прибыль растёт, а деньги от неё нет - главный красный флаг отчётности (растут дебиторка или запасы, агрессивное признание выручки)',
    },
  }),
  def({
    id: 'epsNiGrowthGap3y', name: { en: 'EPS over net income growth 3Y', ru: 'Опережение EPS над прибылью за 3 года' }, formula: 'CAGR of diluted EPS over 3 fiscal years - niGrowth3y, percentage points (SEC 10-K, split restated)',
    unit: 'pp', basis: 'fy', source: 'sec', direction: 'neutral',
    sectorNotes: { en: 'A negative gap is dilution: normal in moderation for REITs, BDCs and regulated utilities (they fund growth with new shares), a warning for regular companies. See the Guide section Sectors: what to use and what to ignore', ru: 'Отрицательный разрыв - это размытие: в меру нормально для REIT, BDC и регулируемых коммунальных компаний (они финансируют рост новыми акциями), тревожно для обычных компаний. См. раздел Guide «Отрасли: что смотреть и что не смотреть»' },
    nullWhen: { en: 'one of the two CAGRs is empty (an endpoint not positive)', ru: 'один из двух CAGR пуст (точка не положительна)' },
    short: { en: 'How much faster EPS grows than net income', ru: 'Насколько EPS растёт быстрее чистой прибыли' },
    guide: {
      en: 'Yearly EPS growth minus yearly net income growth over 3 fiscal years. A positive gap means the share count fell: buybacks lift EPS without the business growing as fast. A few points are normal for a buyback programme; a large gap means the EPS story is mostly buybacks, often paid with debt',
      ru: 'Годовой рост EPS минус годовой рост чистой прибыли за 3 финансовых года. Положительный разрыв значит, что акций стало меньше: выкуп поднимает EPS без такого же роста бизнеса. Несколько пунктов - норма для программы выкупа; большой разрыв значит, что рост EPS держится на выкупе, часто в долг',
    },
  }),
  def({
    id: 'sharesChange3y', name: { en: 'Share count change 3Y', ru: 'Изменение числа акций за 3 лет' }, formula: 'CAGR of diluted weighted shares over 3 fiscal years, % (SEC 10-K, split restated; a year more than 25% off net income / diluted EPS takes that implied count)',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 0, bad: 3 },
    sectorNotes: { en: 'REITs, BDCs and regulated utilities issue shares by design (REITs 2-5% a year, utilities 1-3%); judge them by per-share growth. See the Guide section Sectors: what to use and what to ignore', ru: 'REIT, BDC и регулируемые коммунальные компании выпускают акции по своей природе (REIT 2-5% в год, коммунальные 1-3%); оценивайте их по росту на акцию. См. раздел Guide «Отрасли: что смотреть и что не смотреть»' },
    nullWhen: { en: 'a fiscal year of the 3 is missing, or the count moves more than 2x in one year without net income and EPS to confirm it', ru: 'нет одного из 3 финансовых лет или число акций меняется больше чем в 2 раза за год, а прибыль и EPS этого не подтверждают' },
    short: { en: 'Yearly change of the share count: above 0 dilution, below 0 buybacks', ru: 'Годовое изменение числа акций: выше 0 - размытие, ниже 0 - выкуп' },
    guide: {
      en: 'How fast the number of shares changed a year over 3 fiscal years. Above 0 the company issued more shares than it bought back (stock pay, capital raises, stock-paid deals): your slice of the company shrinks by that much a year. Below 0 it bought shares back and every remaining share owns more. For a regular company 0 or below is good and above 1-2% a year is a warning; REITs, BDCs and regulated utilities fund growth with new shares, so judge them by whether EPS and dividend per share grow faster than the share count',
      ru: 'Насколько быстро менялось число акций в год за 3 финансовых лет. Выше 0 - компания выпустила больше акций, чем выкупила (выплаты сотрудникам акциями, допэмиссии, сделки за акции): ваша доля в компании каждый год уменьшается на столько. Ниже 0 - компания выкупала акции, и каждая оставшаяся акция владеет большей частью. Для обычной компании хорошо 0 и ниже, выше 1-2% в год - тревожный знак; REIT, BDC и регулируемые коммунальные компании финансируют рост новыми акциями, поэтому оценивайте их по тому, растут ли EPS и дивиденд на акцию быстрее числа акций',
    },
  }),
  def({
    id: 'sharesChange5y', name: { en: 'Share count change 5Y', ru: 'Изменение числа акций за 5 лет' }, formula: 'CAGR of diluted weighted shares over 5 fiscal years, % (SEC 10-K, split restated; a year more than 25% off net income / diluted EPS takes that implied count)',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'lower-is-better', thresholds: { good: 0, bad: 3 },
    sectorNotes: { en: 'REITs, BDCs and regulated utilities issue shares by design (REITs 2-5% a year, utilities 1-3%); judge them by per-share growth. See the Guide section Sectors: what to use and what to ignore', ru: 'REIT, BDC и регулируемые коммунальные компании выпускают акции по своей природе (REIT 2-5% в год, коммунальные 1-3%); оценивайте их по росту на акцию. См. раздел Guide «Отрасли: что смотреть и что не смотреть»' },
    nullWhen: { en: 'a fiscal year of the 5 is missing, or the count moves more than 2x in one year without net income and EPS to confirm it', ru: 'нет одного из 5 финансовых лет или число акций меняется больше чем в 2 раза за год, а прибыль и EPS этого не подтверждают' },
    short: { en: 'Yearly change of the share count: above 0 dilution, below 0 buybacks', ru: 'Годовое изменение числа акций: выше 0 - размытие, ниже 0 - выкуп' },
    guide: {
      en: 'How fast the number of shares changed a year over 5 fiscal years. Above 0 the company issued more shares than it bought back (stock pay, capital raises, stock-paid deals): your slice of the company shrinks by that much a year. Below 0 it bought shares back and every remaining share owns more. For a regular company 0 or below is good and above 1-2% a year is a warning; REITs, BDCs and regulated utilities fund growth with new shares, so judge them by whether EPS and dividend per share grow faster than the share count',
      ru: 'Насколько быстро менялось число акций в год за 5 финансовых лет. Выше 0 - компания выпустила больше акций, чем выкупила (выплаты сотрудникам акциями, допэмиссии, сделки за акции): ваша доля в компании каждый год уменьшается на столько. Ниже 0 - компания выкупала акции, и каждая оставшаяся акция владеет большей частью. Для обычной компании хорошо 0 и ниже, выше 1-2% в год - тревожный знак; REIT, BDC и регулируемые коммунальные компании финансируют рост новыми акциями, поэтому оценивайте их по тому, растут ли EPS и дивиденд на акцию быстрее числа акций',
    },
  }),
  def({
    id: 'roe', name: { en: 'ROE', ru: 'ROE' }, formula: 'TTM net income / shareholders\' equity at the TTM balance date × 100 (SEC)',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 12, bad: 8 },
    nullWhen: { en: 'equity is zero or negative or a value is missing', ru: 'капитал нулевой или отрицательный либо нет значения' },
    sectorNotes: { en: 'The main return measure of banks and insurers (above 10-12% is good); a company with buybacks paid by debt shows a high ROE on a thin equity, so check debtToEquity next to it', ru: 'Главная мера доходности банков и страховых (выше 10-12% - хорошо); у компании, выкупающей акции в долг, ROE высокий на тонком капитале, поэтому смотрите рядом debtToEquity' },
    short: { en: 'Profit on the owners\' capital', ru: 'Прибыль на капитал владельцев' },
    guide: {
      en: 'Return on equity: how much net profit a year the company earns on each dollar of the owners\' capital. For banks and insurers it is the key quality measure (an average bank earns 10-12%, a strong one 15% and more) and decides what price to book is fair. Elsewhere a very high ROE can come from a small equity after buybacks or losses',
      ru: 'Доходность капитала: сколько чистой прибыли в год компания зарабатывает на каждый доллар капитала владельцев. Для банков и страховых это главная мера качества (средний банк зарабатывает 10-12%, сильный 15% и больше), от неё зависит, какая цена к капиталу оправдана. У остальных очень высокий ROE бывает из-за маленького капитала после выкупов или убытков',
    },
  }),
  def({
    id: 'roa', name: { en: 'ROA', ru: 'ROA' }, formula: 'TTM net income / total assets at the TTM balance date × 100 (SEC)',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'higher-is-better', thresholds: { good: 1.2, bad: 0.7 },
    nullWhen: { en: 'total assets are missing', ru: 'нет суммы активов' },
    sectorNotes: { en: 'Thresholds are set for banks (above 1% is good, an average bank earns 1-1.2%); asset-light companies show 10% and more, compare them within their sector', ru: 'Пороги заданы для банков (выше 1% - хорошо, средний банк зарабатывает 1-1,2%); у компаний без тяжёлых активов 10% и больше, сравнивайте их внутри отрасли' },
    short: { en: 'Profit on all assets', ru: 'Прибыль на все активы' },
    guide: {
      en: 'Return on assets: net profit a year on each dollar of everything the company holds, whoever funded it. A bank holds mostly loans paid for with deposits, so its ROA is small: 1% is good, below 0.7% is weak. ROE divided by ROA shows the leverage (a bank with ROE 12% and ROA 1% runs 12 times its equity)',
      ru: 'Доходность активов: чистая прибыль в год на каждый доллар всего, чем владеет компания, кто бы это ни финансировал. Банк держит в основном кредиты, оплаченные вкладами, поэтому его ROA мал: 1% - хорошо, ниже 0,7% - слабо. ROE, делённый на ROA, показывает плечо (банк с ROE 12% и ROA 1% работает на капитале, увеличенном в 12 раз)',
    },
  }),
  def({
    id: 'rotce', name: { en: 'ROTCE', ru: 'ROTCE' }, formula: 'net income to common (else net income) of the latest fiscal year / average tangible common equity of the two latest fiscal year ends × 100; tangible common equity = equity - preferred stock - goodwill - other intangibles (SEC)',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'higher-is-better', thresholds: { good: 15, bad: 8 },
    nullWhen: { en: 'not a bank, no net income, or the tangible common equity of a year end is not positive; with only one year end the single value is used', ru: 'не банк, нет чистой прибыли либо материальный обыкновенный капитал на конец года не положителен; при одном годе берётся он один' },
    sectorNotes: { en: 'Banks only. Banks are judged on tangible capital: ROE is flattered or depressed by goodwill from old deals, ROTCE is not', ru: 'Только банки. Банки оценивают по материальному капиталу: ROE искажает goodwill старых сделок, ROTCE - нет' },
    short: { en: 'Bank profit on the capital that really absorbs losses', ru: 'Прибыль банка на капитал, который реально покрывает убытки' },
    guide: {
      en: 'Return on average tangible common equity: the profit that belongs to common shareholders over the equity left after removing preferred stock, goodwill and other intangibles, averaged over two year ends. It is the number bank managements and analysts quote, since goodwill does not absorb losses. Above 15% is strong, below 8% is weak. JPMorgan, for example, earns about 20% on tangible common equity. Uses fiscal years',
      ru: 'Доходность среднего материального обыкновенного капитала: прибыль, принадлежащая держателям обыкновенных акций, к капиталу без привилегированных акций, goodwill и прочих нематериальных активов, в среднем за два конца года. Именно это число называют руководство банков и аналитики, ведь goodwill убытки не покрывает. Выше 15% - сильно, ниже 8% - слабо. JPMorgan, например, зарабатывает около 20% на материальном обыкновенном капитале. Берутся финансовые годы',
    },
  }),
  def({
    id: 'efficiencyRatio', name: { en: 'Efficiency ratio', ru: 'Коэффициент эффективности' }, formula: 'noninterest expense / revenue × 100, TTM (else the latest fiscal year), SEC',
    unit: 'percent', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 55, bad: 70 },
    nullWhen: { en: 'not a bank, noninterest expense is not tagged, or revenue is not positive', ru: 'не банк, не размечены непроцентные расходы либо выручка не положительна' },
    sectorNotes: { en: 'Banks only. Revenue here is the filer\'s total revenue line (net interest income plus noninterest income)', ru: 'Только банки. Выручка здесь - итоговая строка выручки эмитента (чистый процентный доход плюс непроцентный)' },
    short: { en: 'How many cents of cost a bank spends to earn a dollar', ru: 'Сколько центов расходов банк тратит на доллар дохода' },
    guide: {
      en: 'Noninterest expense (salaries, branches, technology) as a percentage of revenue. Lower is better: 50-55% is lean for a large bank, above 70% means costs eat most of what the bank earns. Compare banks of the same size only, a small branch bank runs higher than a trading and card giant',
      ru: 'Непроцентные расходы (зарплаты, отделения, технологии) в процентах от выручки. Чем ниже, тем лучше: 50-55% - экономно для крупного банка, выше 70% - расходы съедают почти всё, что банк зарабатывает. Сравнивать стоит банки одного размера: небольшой банк с отделениями тратит больше, чем гигант торговли и карт',
    },
  }),
  def({
    id: 'pbExAoci', name: { en: 'P/B excluding AOCI', ru: 'P/B без AOCI' }, formula: 'market cap / (equity - accumulated other comprehensive income), TTM balance (else the latest fiscal year end), SEC',
    unit: 'ratio', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 1.2, bad: 2.5 },
    nullWhen: { en: 'not an insurer, AOCI is not tagged, or the equity without AOCI is not positive', ru: 'не страховая, не размечен AOCI либо капитал без AOCI не положителен' },
    sectorNotes: { en: 'Insurers only. Unrealised bond losses sit in AOCI and swing book value with interest rates; the ratio removes that swing', ru: 'Только страховые. Нереализованные потери по облигациям лежат в AOCI и раскачивают балансовую стоимость вместе со ставками; показатель убирает эту качку' },
    short: { en: 'Price over book value without the bond mark-to-market swing', ru: 'Цена к балансовой стоимости без переоценки облигаций' },
    guide: {
      en: 'Price to book where book value excludes accumulated other comprehensive income. An insurer holds a large bond portfolio and marks it to market inside AOCI, so after a rate rise the plain book value drops and P/B looks high although the earning power is intact. Taking AOCI out shows the price against the capital the insurer earns on. Negative AOCI raises the denominator, so this ratio is below the plain P/B in such years',
      ru: 'Цена к балансовой стоимости, где из капитала убран накопленный прочий совокупный доход. Страховая держит крупный портфель облигаций и переоценивает его по рынку внутри AOCI, поэтому после роста ставок обычная балансовая стоимость падает и P/B выглядит высоким, хотя доходность капитала цела. Без AOCI видна цена относительно капитала, на котором страховая зарабатывает. Отрицательный AOCI увеличивает знаменатель, поэтому в такие годы показатель ниже обычного P/B',
    },
  }),
  def({
    id: 'pFfo', name: { en: 'P/FFO', ru: 'P/FFO' }, formula: 'market cap / approximate FFO (ffoApprox: net income + D&A - gains on sale of property + real estate impairment, TTM), SEC',
    unit: 'ratio', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 14, bad: 22 },
    nullWhen: { en: 'not a REIT, the approximate FFO is missing or not positive, or the market cap is missing', ru: 'не REIT, нет приблизительного FFO либо он не положителен, либо нет капитализации' },
    sectorNotes: { en: 'REITs only: the P/E equivalent of the sector. The FFO is approximate (see ffoApprox), so it can differ from the REIT\'s own NAREIT figure', ru: 'Только REIT: аналог P/E для сектора. FFO приблизительный (см. ffoApprox), поэтому может отличаться от собственной цифры REIT по NAREIT' },
    short: { en: 'Price over funds from operations, the REIT version of P/E', ru: 'Цена к средствам от операций, версия P/E для REIT' },
    guide: {
      en: 'Market cap divided by the approximate funds from operations of the last twelve months. A REIT depreciates property that often keeps its value, so P/E on net income overstates the price; P/FFO adds the depreciation back. Roughly 12-16 is common for a steady REIT, above 22 is expensive. Realty Income, for example, trades near 14.5 on this measure. Read it next to the FFO payout',
      ru: 'Капитализация, делённая на приблизительные средства от операций за последние двенадцать месяцев. REIT амортизирует недвижимость, которая часто не дешевеет, поэтому P/E по чистой прибыли завышает цену; P/FFO возвращает амортизацию. Для устойчивого REIT обычно 12-16, выше 22 - дорого. Realty Income, например, торгуется около 14,5 по этому показателю. Читать рядом с долей FFO на дивиденды',
    },
  }),
  def({
    id: 'pTbv', name: { en: 'P/TBV', ru: 'P/TBV' }, formula: 'market cap / tangible book value; tangible book = equity - preferred stock - goodwill - other intangibles at the TTM balance date (goodwill and intangibles of the last fiscal year when the quarter does not tag them), SEC, USD',
    unit: 'ratio', basis: 'ttm', source: 'sec', direction: 'lower-is-better', thresholds: { good: 1.2, bad: 2.5 },
    nullWhen: { en: 'tangible book value is zero or negative (goodwill larger than equity) or the market cap is missing', ru: 'материальный капитал нулевой или отрицательный (goodwill больше капитала) либо нет капитализации' },
    sectorNotes: { en: 'Made for banks and insurers: goodwill from acquisitions cannot absorb losses, so investors price banks on tangible book (1-1.5 for an average bank, more is fair with ROE above 15%)', ru: 'Создан для банков и страховых: goodwill от покупок не покрывает убытки, поэтому банки оценивают по материальному капиталу (1-1,5 для среднего банка, выше оправдано при ROE больше 15%)' },
    short: { en: 'Price over tangible book', ru: 'Цена к материальному капиталу' },
    guide: {
      en: 'Price to tangible book value: the market value over the equity left after removing preferred stock, goodwill and other intangibles. For a bank this is what is left to absorb losses, so P/TBV near 1 is cheap, 1-1.5 is the average bank and above 2 needs a high ROE to justify it. Asset managers and software companies carry so much goodwill that the value is often empty',
      ru: 'Цена к материальному капиталу: рыночная стоимость, делённая на капитал без привилегированных акций, goodwill и прочих нематериальных активов. У банка это то, что покрывает убытки, поэтому P/TBV около 1 - дёшево, 1-1,5 - средний банк, выше 2 нужно подтверждать высоким ROE. У управляющих компаний и разработчиков софта goodwill так велик, что значение часто пустое',
    },
  }),
  def({
    id: 'navPerShare', name: { en: 'NAV per share', ru: 'NAV на акцию' }, formula: 'net asset value per share as the filer tags it at the TTM balance date (SEC NetAssetValuePerShare), USD filers only',
    unit: 'usd', basis: 'ttm', source: 'sec', direction: 'higher-is-better',
    nullWhen: { en: 'the filer does not tag NAV per share (only business development companies do) or reports in another currency', ru: 'компания не отмечает NAV на акцию (это делают только BDC) или отчитывается в другой валюте' },
    sectorNotes: { en: 'BDCs only: its presence makes the Business type BDC. A NAV per share that falls over the years means bad loans or shares sold below NAV', ru: 'Только BDC: по наличию этого значения тип бизнеса становится BDC. NAV на акцию, падающий год за годом, значит плохие кредиты или продажу акций ниже NAV' },
    short: { en: 'Net assets per share of a BDC', ru: 'Чистые активы на акцию у BDC' },
    guide: {
      en: 'Net asset value per share: the loans and stakes of a business development company at fair value minus its debt, per share. It is the book value of a BDC and the anchor of its price: a good BDC keeps it flat or rising while paying a high dividend',
      ru: 'Чистая стоимость активов на акцию: кредиты и доли BDC по справедливой стоимости минус долг, на одну акцию. Это балансовая стоимость BDC и ориентир для её цены: хорошая BDC держит её ровной или растущей, выплачивая высокий дивиденд',
    },
  }),
  def({
    id: 'pNav', name: { en: 'P/NAV', ru: 'P/NAV' }, formula: 'last close / navPerShare',
    unit: 'ratio', basis: 'price', source: 'computed', direction: 'lower-is-better', thresholds: { good: 1, bad: 1.3 },
    nullWhen: { en: 'navPerShare or the price is missing', ru: 'нет navPerShare или цены' },
    sectorNotes: { en: 'BDCs: below 1 the market doubts the loan book or the dividend, 1-1.2 is normal for a solid BDC, the best ones (MAIN) trade far above', ru: 'BDC: ниже 1 рынок сомневается в кредитах или дивиденде, 1-1,2 - норма для надёжной BDC, лучшие (MAIN) торгуются намного выше' },
    short: { en: 'Price over NAV of a BDC', ru: 'Цена к NAV у BDC' },
    guide: {
      en: 'Price over net asset value per share. A BDC above 1 can sell new shares above NAV, which adds value for the owners; below 1 every new share sold destroys it. A deep discount is a value signal only when NAV per share and the dividend coverage hold up',
      ru: 'Цена к чистой стоимости активов на акцию. BDC выше 1 может продавать новые акции дороже NAV, и это добавляет стоимость владельцам; ниже 1 каждая новая проданная акция её уничтожает. Глубокий дисконт - сигнал недооценки, только если NAV на акцию и покрытие дивиденда держатся',
    },
  }),
  def({
    id: 'balanceYoyMaxChange', name: { en: 'Largest balance line change YoY', ru: 'Крупнейшее изменение строки баланса за год' }, formula: 'largest by absolute value of (line FY0 / line FY-1 - 1) × 100 over cash, receivables, current assets, assets, current liabilities, liabilities, debt, equity; a line counts when FY-1 is at least 10% of FY-1 assets',
    unit: 'percent', basis: 'fy', source: 'sec', direction: 'neutral',
    nullWhen: { en: 'fewer than two fiscal years or no material line', ru: 'меньше двух финансовых лет или нет существенной строки' },
    short: { en: 'Biggest jump of a balance line in a year', ru: 'Самый большой скачок строки баланса за год' },
    guide: {
      en: 'The balance sheet line that moved the most between the last two fiscal year ends, in percent, with its name in balanceYoyMaxLine. Small lines (under 10% of the assets of the year before) are ignored, so a cash pile going from 1% to 3% of assets does not count. A large jump comes from an acquisition, a big loan, a write-off or a buyback in debt: read the 10-K before trusting the other metrics',
      ru: 'Строка баланса, которая сильнее всего изменилась между двумя последними концами финансового года, в процентах, её имя - в balanceYoyMaxLine. Мелкие строки (меньше 10% активов предыдущего года) не учитываются, поэтому рост кэша с 1% до 3% активов не считается. Крупный скачок дают поглощение, большой кредит, списание или выкуп в долг: прочитайте 10-K, прежде чем доверять остальным метрикам',
    },
  }),
  def({
    id: 'balanceYoyMaxLine', name: { en: 'Line of the largest balance change', ru: 'Строка крупнейшего изменения баланса' }, formula: 'name of the line behind balanceYoyMaxChange: cash, receivables, currentAssets, assets, currentLiabilities, liabilities, debt or equity',
    unit: 'category', basis: 'fy', source: 'sec', direction: 'neutral',
    nullWhen: { en: 'balanceYoyMaxChange is empty', ru: 'balanceYoyMaxChange пуст' },
    short: { en: 'Which balance line moved the most', ru: 'Какая строка баланса изменилась сильнее всего' },
    guide: {
      en: 'The SEC field name of the balance line with the largest year-over-year change: cash, receivables, currentAssets, assets, currentLiabilities, liabilities, debt or equity. The flag text of a large balance change shows it, for example "debt +100% YoY"',
      ru: 'Имя поля SEC строки баланса с самым большим изменением за год: cash, receivables, currentAssets, assets, currentLiabilities, liabilities, debt или equity. Текст флага крупного изменения баланса показывает его, например «debt +100% за год»',
    },
  }),
];

// ---------------------------------------------------------------------------
// benchmark metrics of the ETF brand feeds (benchmark plan 3.1, shared block benchmark.block.ts of the 29 updaters), the two
// payment-frequency keys of the dividends block (plan 3.2, stocks and ETFs) and the ETF row adapter fields (plan 5, 6)

const BENCH_BASIS: Text = {
  en: 'Daily closes of the Yahoo chart: close (split adjusted) for price metrics, adjclose (dividend and split adjusted) for total-return metrics; computed by the shared benchmark block of the brand updaters over the dates the fund and the benchmark share; empty until the brand feed publishes the keys',
  ru: 'Дневные закрытия графика Yahoo: close (с поправкой на сплиты) для ценовых метрик, adjclose (с поправкой на дивиденды и сплиты) для метрик полной доходности; считает общий блок benchmark брендовых апдейтеров по датам, общим у фонда и бенчмарка; пусто, пока фид бренда не публикует ключи',
};
const BENCH_NULL: Text = {
  en: 'the fund is younger than the horizon, its chart has a gap of more than 7 days at the horizon start, or the brand feed does not publish the key yet',
  ru: 'фонд моложе горизонта, в его графике разрыв больше 7 дней в начале горизонта или фид бренда ещё не публикует ключ',
};
/** An ETF feed metric of the benchmark block: the guide ends with the price basis, so each article stands on its own */
const bench = (spec: Omit<Spec, 'basis' | 'source' | 'appliesTo'>): MetricDef => def({
  ...spec, basis: 'price', source: 'yahoo-chart', appliesTo: ETF, nullWhen: spec.nullWhen ?? BENCH_NULL,
  guide: { en: `${spec.guide.en}\n\nPrices: ${BENCH_BASIS.en}`, ru: `${spec.guide.ru}\n\nЦены: ${BENCH_BASIS.ru}` },
});
const HORIZONS: Array<[string, string, string, number]> = [['1y', '1Y', 'за 1 год', 1], ['3y', '3Y', 'за 3 года', 3], ['5y', '5Y', 'за 5 лет', 5], ['10y', '10Y', 'за 10 лет', 10]];
const BENCHES: Array<[string, string, string]> = [['Spy', 'SPY', 'S&P 500'], ['Qqq', 'QQQ', 'Nasdaq-100']];

const BENCHMARK_METRICS: MetricDef[] = [
  bench({
    id: 'perfSi', name: { en: 'Price return since listing', ru: 'Изменение цены с начала торгов' }, formula: '(close[last] / close[first bar] - 1) × 100, split-adjusted closes, dividends not included',
    unit: 'percent', direction: 'higher-is-better', nullWhen: { en: 'fewer than 253 bars (under a year of trading) or no benchmark block in the feed yet', ru: 'меньше 253 баров (меньше года торгов) или блока benchmark в фиде ещё нет' },
    short: { en: 'Price change over the whole life of the fund, without dividends', ru: 'Изменение цены за всю жизнь фонда без дивидендов' },
    guide: {
      en: 'How much the price changed from the first trading day of the fund to the last close, without the dividends. For an income fund it is the erosion test: a fund that paid out more than it earned shows a falling price even when the total return looks fine. The High income chip reads it on its Since listing horizon',
      ru: 'Насколько изменилась цена с первого дня торгов фонда до последнего закрытия, без дивидендов. Для доходного фонда это проверка на проедание: фонд, который выплачивает больше, чем зарабатывает, показывает падающую цену, даже если полная доходность выглядит хорошо. Чип «Высокий доход без проедания» читает её на горизонте «С начала торгов»',
    },
  }),
  ...HORIZONS.map(([h, en, ru]) => bench({
    id: `maxDrawdown${h}`, name: { en: `Max drawdown ${en}`, ru: `Макс. просадка ${ru}` }, formula: `lowest adj[i] / max(adj[start..i]) - 1 over the last ${en}, × 100 (0 or negative)`,
    unit: 'percent', direction: 'higher-is-better',
    short: { en: `Deepest fall from a running peak over ${en}, dividends included`, ru: `Самое глубокое падение от текущего пика ${ru} с учётом дивидендов` },
    guide: {
      en: `The deepest fall from a running peak inside the last ${en}, on dividend-adjusted closes, so a distribution is not counted as a fall. 0 means the fund never fell below a previous high; -35 means it lost 35% at the worst point. Closer to 0 is better; compare it with SPY and QQQ through the benchmark scope`,
      ru: `Самое глубокое падение от текущего пика ${ru}, по закрытиям с поправкой на дивиденды, поэтому выплата не считается падением. 0 - фонд ни разу не опускался ниже прошлого максимума; -35 - в худший момент он терял 35%. Чем ближе к 0, тем лучше; сравнивать с SPY и QQQ удобно через scope benchmark`,
    },
  })),
  ...BENCHES.flatMap(([b, t, index]) => [
    ...HORIZONS.map(([h, en, ru, years]) => bench({
      id: `vs${b}${h}`, name: { en: `vs ${t} ${en}, % a year`, ru: `К ${t} ${ru}, % в год` }, formula: years === 1 ? `1-year total return of the fund minus that of ${t}, same dates, adjusted closes` : `(adj[end] / adj[start])^(1/${years}) - 1 of the fund minus the same of ${t}, × 100, on the dates both have`,
      unit: 'pp', direction: 'higher-is-better',
      short: { en: `Total return ahead of ${t} over ${en}, percentage points a year`, ru: `Насколько полная доходность выше ${t} ${ru}, пункты в год` },
      guide: {
        en: `The fund's total-return CAGR minus ${t}'s (${index}) over the same ${en} window, from the same daily adjusted closes, so the issuer's month-end dates do not mix in. Above 0 the fund beat ${t} with dividends reinvested; an exact index tracker sits near minus its fee difference. The Beats the benchmark chip needs more than 0.25 a year`,
        ru: `Среднегодовая полная доходность фонда минус такая же у ${t} (${index}) за то же окно ${ru}, по одним и тем же дневным скорректированным закрытиям, поэтому даты отчётов эмитентов не смешиваются. Выше 0 - фонд обогнал ${t} с реинвестированием дивидендов; точный индексный фонд стоит около минус разницы комиссий. Чип «Обгоняет бенчмарк» требует больше 0,25 в год`,
      },
    })),
    bench({
      id: `beta1y${b}`, name: { en: `Beta to ${t} 1Y`, ru: `Бета к ${t} за 1 год` }, formula: `cov(fund, ${t}) / var(${t}) of daily log returns of adjclose, last 252 common returns`,
      unit: 'ratio', direction: 'neutral',
      short: { en: `How strongly the fund moves with ${t}`, ru: `Насколько сильно фонд ходит вместе с ${t}` },
      guide: {
        en: `The slope of the fund's daily returns on ${t}'s over the last year: 1 moves like ${t}, 0.5 half as much, 2 twice as much, below 0 against it. A low beta with a decent return is what a steady-income investor wants; leveraged funds show 2 or 3`,
        ru: `Наклон дневных доходностей фонда к доходностям ${t} за последний год: 1 - ходит как ${t}, 0,5 - вдвое слабее, 2 - вдвое сильнее, ниже 0 - против него. Низкая бета при приличной доходности - то, что ищет инвестор за стабильным доходом; у фондов с плечом 2 или 3`,
      },
    }),
    bench({
      id: `corr1y${b}`, name: { en: `Correlation to ${t} 1Y`, ru: `Корреляция с ${t} за 1 год` }, formula: `Pearson correlation of daily log returns of adjclose with ${t}, last 252 common returns`,
      unit: 'ratio', direction: 'neutral',
      short: { en: `How closely the daily moves follow ${t}, -1 to 1`, ru: `Насколько дневные движения повторяют ${t}, от -1 до 1` },
      guide: {
        en: `The correlation of the fund's daily returns with ${t}'s over the last year: 1 moves in lockstep, 0 independently. A fund at 0.9 or more behaves like the index whatever its name says (Moves like ${t}); the Rotation chip looks for 0.6 or less, money that moves on its own`,
        ru: `Корреляция дневных доходностей фонда с ${t} за последний год: 1 - движутся синхронно, 0 - независимо. Фонд от 0,9 ведёт себя как индекс, что бы ни было в названии («Ходит как ${t}»); чип «Ротация» ищет 0,6 и ниже - деньги, которые ходят сами по себе`,
      },
    }),
    bench({
      id: `upCapture3y${b}`, name: { en: `Upside capture vs ${t} 3Y`, ru: `Участие в росте ${t}, 3 года` }, formula: `geometric mean fund return / geometric mean ${t} return over the up months of ${t} in the last 36 complete months, × 100`,
      unit: 'percent', direction: 'higher-is-better',
      short: { en: `Share of ${t}'s rising months the fund caught`, ru: `Какую долю растущих месяцев ${t} фонд взял` },
      guide: {
        en: `Monthly total returns over the last 36 complete months; on the months ${t} rose the fund caught this percent of the gain: 100 matches it, 80 caught four fifths, 120 more than all. Read it with the downside capture: a good fund takes more of the rises than of the falls`,
        ru: `Месячные полные доходности за последние 36 полных месяцев; в месяцы роста ${t} фонд взял этот процент роста: 100 - столько же, 80 - четыре пятых, 120 - больше. Читается вместе с участием в падениях: хороший фонд берёт больше роста, чем падения`,
      },
    }),
    bench({
      id: `downCapture3y${b}`, name: { en: `Downside capture vs ${t} 3Y`, ru: `Участие в падениях ${t}, 3 года` }, formula: `geometric mean fund return / geometric mean ${t} return over the down months of ${t} in the last 36 complete months, × 100`,
      unit: 'percent', direction: 'lower-is-better',
      short: { en: `Share of ${t}'s falling months the fund took`, ru: `Какую долю падающих месяцев ${t} фонд взял` },
      guide: {
        en: `Monthly total returns over the last 36 complete months; on the months ${t} fell the fund lost this percent of the fall: 100 falls as much, 50 half as much, below 0 rose while ${t} fell. Lower is better; Steady income needs 90 or less, Rotation 60 or less`,
        ru: `Месячные полные доходности за последние 36 полных месяцев; в месяцы падения ${t} фонд потерял этот процент падения: 100 - столько же, 50 - вдвое меньше, ниже 0 - рос, пока ${t} падал. Чем ниже, тем лучше; «Стабильный доход» требует не больше 90, «Ротация» - не больше 60`,
      },
    }),
    bench({
      id: `relStrength3m${b}`, name: { en: `3M vs ${t}`, ru: `3 месяца к ${t}` }, formula: `(close[end] / close[end - 63] - 1) × 100 of the fund minus the same of ${t}, common dates`,
      unit: 'pp', direction: 'neutral',
      short: { en: `Price change over 3 months ahead of ${t}, percentage points`, ru: `Изменение цены за 3 месяца относительно ${t}, пункты` },
      guide: {
        en: `The fund's price change over the last 63 trading days minus ${t}'s: -8 means it is 8 points behind ${t} over three months. The Rotation chip looks for funds lagging by 5 or more while ${t} is near its high, the place money rotates into`,
        ru: `Изменение цены фонда за последние 63 торговых дня минус такое же у ${t}: -8 - отстаёт от ${t} на 8 пунктов за три месяца. Чип «Ротация» ищет фонды, отстающие на 5 и больше, пока ${t} у максимума, - туда обычно перетекают деньги`,
      },
    }),
    bench({
      id: `stressReturn${b}`, name: { en: `Return in ${t}'s last drawdown`, ru: `Доходность в последней просадке ${t}` }, formula: `adj[trough] / adj[peak] - 1, × 100, of the fund over ${t}'s latest fall of 10% or more in 5 years (dates in stressBasis${b})`,
      unit: 'percent', direction: 'higher-is-better', nullWhen: { en: `no fall of 10% or more of ${t} in 5 years, or the fund is younger than the episode`, ru: `у ${t} не было падения на 10% и больше за 5 лет или фонд моложе эпизода` },
      short: { en: `How the fund did while ${t} fell the last time`, ru: `Как фонд прошёл последнее падение ${t}` },
      guide: {
        en: `The fund's total return from ${t}'s peak to its trough in the latest fall of 10% or more of the last five years (stressBasis${b} names the dates). Compare it with ${t}'s own fall through the benchmark scope: 5 points or more better means the fund held up in a real sell-off`,
        ru: `Полная доходность фонда от пика ${t} до его дна в последнем падении на 10% и больше за пять лет (даты в stressBasis${b}). Сравнивайте с падением самого ${t} через scope benchmark: на 5 пунктов и больше лучше - фонд устоял в настоящей распродаже`,
      },
    }),
    bench({
      id: `stressBasis${b}`, name: { en: `${t} drawdown used`, ru: `Использованная просадка ${t}` }, formula: `text: ticker, ${t}'s own fall rounded to a whole percent, peak date, trough date`,
      unit: 'text', direction: 'neutral', nullWhen: { en: `stressReturn${b} is empty`, ru: `stressReturn${b} пусто` },
      short: { en: `Which ${t} fall stressReturn${b} measures`, ru: `Какое падение ${t} измеряет stressReturn${b}` },
      guide: {
        en: `The episode behind stressReturn${b}, for example SPY -19% 2025-02-19 to 2025-04-08: the benchmark's own fall and its peak and trough dates. Every fund of a run uses the same episode, so the values are comparable`,
        ru: `Эпизод, по которому посчитан stressReturn${b}, например SPY -19% 2025-02-19 to 2025-04-08: падение самого бенчмарка и даты пика и дна. Все фонды прогона используют один эпизод, поэтому значения сравнимы`,
      },
    }),
  ]),
  bench({
    id: 'benchmarkAsOf', name: { en: 'Benchmark metrics as of', ru: 'Метрики к бенчмарку на дату' }, formula: 'last date the fund and SPY share, else the one with QQQ, else the fund\'s last bar',
    unit: 'date', direction: 'neutral', nullWhen: { en: 'the brand feed does not publish the benchmark keys yet', ru: 'фид бренда ещё не публикует ключи бенчмарка' },
    short: { en: 'Date the benchmark comparison ends', ru: 'Дата, на которой заканчивается сравнение с бенчмарком' },
    guide: {
      en: 'The last trading day the price, drawdown and benchmark metrics of the row use. All brands are refreshed in one local run, so this is normally the same day for every fund; an older date means the fund\'s chart was stale or its brand was refreshed earlier',
      ru: 'Последний торговый день, по который посчитаны ценовые метрики, просадки и сравнение с бенчмарком. Все бренды обновляются одним локальным прогоном, поэтому обычно дата у всех фондов одна; более ранняя дата - график фонда устарел или бренд обновлялся раньше',
    },
  }),
  def({
    id: 'paymentsPerYear', name: { en: 'Payments in 12 months', ru: 'Выплат за 12 месяцев' }, formula: 'number of regular payments summed in dividendRate (one-off specials left out), Yahoo chart',
    unit: 'count', basis: 'ttm', source: 'yahoo-chart', direction: 'neutral', appliesTo: BOTH,
    nullWhen: { en: 'no payment in the last 12 months', ru: 'выплат за последние 12 месяцев не было' },
    short: { en: 'How many dividends were paid in the last year', ru: 'Сколько дивидендов выплачено за последний год' },
    guide: {
      en: 'The number of regular payments summed in dividendRate: 4 for a quarterly payer, 12 for a monthly one, 52 or so for a weekly option-income fund. A supplemental payment adds one (a one-off special does not), which is why payFrequency counts months instead. Stocks from the Stocks updater (scripts/metrics/dividends.ts), ETFs from the shared dividends block of the brand updaters',
      ru: 'Число регулярных выплат, сложенных в dividendRate: 4 у квартального плательщика, 12 у ежемесячного, около 52 у еженедельного опционного фонда. Дополнительная выплата прибавляет одну (разовая специальная - нет), поэтому payFrequency считает месяцы. Акции - из апдейтера Stocks (scripts/metrics/dividends.ts), ETF - из общего блока dividends брендовых апдейтеров',
    },
  }),
  def({
    id: 'payFrequency', name: { en: 'Payment frequency', ru: 'Частота выплат' }, formula: 'weekly (40+ events), monthly (11+ months or the last 4 payments in 4 consecutive months), quarterly (3-5 months, 6 events or fewer), semiannual (2), annual (1), else irregular; by calendar months of the 12-month window',
    unit: 'category', basis: 'ttm', source: 'yahoo-chart', direction: 'neutral', appliesTo: BOTH,
    nullWhen: { en: 'no payment in 12 months, or under a year of history unless the last four payments are monthly', ru: 'выплат за 12 месяцев не было или история короче года, если только последние четыре выплаты не ежемесячные' },
    short: { en: 'Weekly, monthly, quarterly, semiannual, annual or irregular', ru: 'Еженедельно, ежемесячно, ежеквартально, раз в полгода, раз в год или нерегулярно' },
    guide: {
      en: 'How often the security pays, from the Yahoo dividend events: counting calendar months keeps a monthly payer with supplemental payments monthly (MAIN: 16 events in 12 months) and a December special does not break quarterly. The refinement and Monthly payments filters on monthly; the brand\'s own frequency text is only a cross-check',
      ru: 'Как часто бумага платит, по дивидендным событиям Yahoo: подсчёт календарных месяцев оставляет ежемесячного плательщика с доплатами ежемесячным (MAIN: 16 событий за 12 месяцев), а декабрьский спецдивиденд не ломает квартальную частоту. Уточнение «и Ежемесячные выплаты» фильтрует по monthly; текст частоты от бренда - только сверка',
    },
  }),
  def({
    id: 'expenseRatio', name: { en: 'Expense ratio (net)', ru: 'Расходы фонда (нетто)' }, formula: 'terValue of the brand feed: the net expense ratio after waivers, percent a year',
    unit: 'percent', basis: 'issuer', source: 'issuer', direction: 'lower-is-better', appliesTo: ETF,
    nullWhen: { en: 'the brand publishes no expense ratio for the fund', ru: 'бренд не публикует расходы фонда' },
    short: { en: 'Yearly cost of holding the fund after fee waivers', ru: 'Годовая стоимость владения фондом после скидок на комиссию' },
    guide: {
      en: 'The net expense ratio the issuer publishes (terValue), in percent a year, after fee waivers; the gross one is expenseRatioGross. 0.03-0.10 is typical for index funds, 0.35-0.75 for active, thematic and option-income funds. The refinement and Costs up to filters on it; Best in sector ranks it inside the sector',
      ru: 'Чистые расходы фонда, которые публикует эмитент (terValue), в процентах в год, после скидок на комиссию; валовые - в expenseRatioGross. 0,03-0,10 типично для индексных фондов, 0,35-0,75 - для активных, тематических и опционных. Уточнение «и Расходы до» фильтрует по ним; «Лучшие в секторе» ранжирует их внутри сектора',
    },
  }),
  def({
    id: 'expenseRatioGross', name: { en: 'Expense ratio (gross)', ru: 'Расходы фонда (брутто)' }, formula: 'terGrossValue of the brand feed: the expense ratio before waivers, percent a year',
    unit: 'percent', basis: 'issuer', source: 'issuer', direction: 'lower-is-better', appliesTo: ETF,
    nullWhen: { en: 'the brand publishes only one expense ratio (then it is the net one)', ru: 'бренд публикует только одни расходы (тогда это нетто)' },
    short: { en: 'Yearly cost before fee waivers', ru: 'Годовая стоимость до скидок на комиссию' },
    guide: {
      en: 'The gross expense ratio before fee waivers, as the issuer publishes it (terGrossValue). A gross well above the net means a waiver the issuer can end, usually with a date in the prospectus; most index funds publish one number, which is then the net one',
      ru: 'Валовые расходы до скидок на комиссию, как их публикует эмитент (terGrossValue). Брутто заметно выше нетто означает скидку, которую эмитент может отменить, обычно с датой в проспекте; большинство индексных фондов публикуют одно число, и тогда это нетто',
    },
  }),
  def({
    id: 'indexFamily', name: { en: 'Index family', ru: 'Семейство индекса' }, formula: 'sp500 or nasdaq100 from the fund name or a ticker list (src/core/screener/etf-classes.json), else empty',
    unit: 'category', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: ETF,
    nullWhen: { en: 'the name does not name the S&P 500, S&P 100, Select Sector or Nasdaq-100 and the ticker is not on the lists', ru: 'в названии нет S&P 500, S&P 100, Select Sector или Nasdaq-100, и тикера нет в списках' },
    short: { en: 'Built on the S&P 500 or the Nasdaq-100', ru: 'Построен на S&P 500 или Nasdaq-100' },
    guide: {
      en: 'Which index the fund is built on, from its name and a short ticker list in etf-classes.json (funds like IVV or JEPI whose name does not carry the index). A wrong class is fixed in that file, no feed change. For funds the names miss, the refinement and Index family also offers Moves like SPY and Moves like QQQ by correlation and beta',
      ru: 'На каком индексе построен фонд - по названию и короткому списку тикеров в etf-classes.json (фонды вроде IVV или JEPI, у которых индекса нет в названии). Неверный класс правится в этом файле, без изменения фидов. Для фондов, которых названия не находят, уточнение «и Семейство индекса» предлагает «Ходит как SPY» и «Ходит как QQQ» по корреляции и бете',
    },
  }),
  def({
    id: 'indexVariant', name: { en: 'Index variant', ru: 'Вариант индекса' }, formula: 'first match on the name: geared, hedged, income, equal-weight, sector, dividend, factor, screened, else core; only with indexFamily',
    unit: 'category', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: ETF,
    nullWhen: { en: 'indexFamily is empty', ru: 'indexFamily пусто' },
    short: { en: 'Core tracker, sector, factor, income, hedged or geared', ru: 'Индексный трекер, сектор, фактор, доход, хедж или плечо' },
    guide: {
      en: 'What the fund does with its index: core tracks it (SPY, IVV, QQQ), equal-weight, sector (XLK), factor (momentum, quality, low volatility), dividend, income (covered calls), screened (ESG), hedged (buffers, collars) or geared (leveraged and inverse). The S&P 500 and Nasdaq-100 options of Index family leave out hedged and geared funds',
      ru: 'Что фонд делает со своим индексом: core - отслеживает его (SPY, IVV, QQQ), equal-weight - равные веса, sector - сектор (XLK), factor - фактор (моментум, качество, низкая волатильность), dividend - дивиденды, income - доход (покрытые коллы), screened - фильтр (ESG), hedged - защита (буферы, коллары), geared - плечо и инверсия. Варианты S&P 500 и Nasdaq-100 уточнения «Семейство индекса» не берут hedged и geared',
    },
  }),
  def({
    id: 'isGeared', name: { en: 'Leveraged or inverse', ru: 'С плечом или инверсный' }, formula: 'the fund name says Ultra, UltraPro, UltraShort, Inverse, Leveraged, Boosted, 2x or 3x, or starts with Short (not Short-Term, Short Duration, Short Maturity, Ultra-Short bond funds)',
    unit: 'flag', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: ETF,
    short: { en: 'Daily leveraged or inverse fund', ru: 'Фонд с дневным плечом или обратный' },
    guide: {
      en: 'True for daily leveraged and inverse funds (SSO, SH, TQQQ, SQQQ), from the name. They reset exposure every day, so their long-run returns and drawdowns are not comparable with a normal fund, and they distort every ranking; every new chip excludes them. Ultra-short bond funds (JPST, ICSH, VUSB) are not geared',
      ru: 'True для фондов с дневным плечом и обратных (SSO, SH, TQQQ, SQQQ), по названию. Они каждый день пересчитывают экспозицию, поэтому их долгосрочная доходность и просадки несравнимы с обычным фондом и искажают любой рейтинг; все новые чипы их исключают. Ультракороткие облигационные фонды (JPST, ICSH, VUSB) к ним не относятся',
    },
  }),
  def({
    id: 'qualifiedDividendPct', name: { en: 'Qualified dividends', ru: 'Квалифицированные дивиденды' }, formula: 'qualified dividends (Box 1b) / ordinary dividends (Box 1a) × 100 of the last tax year from the issuer\'s tax document (src/core/screener/qdi.json), else the estimate of the fund class',
    unit: 'percent', basis: 'calendar-year', source: 'issuer', direction: 'higher-is-better', appliesTo: ETF,
    nullWhen: { en: 'no official value and the class is never estimated (option income, multi-asset)', ru: 'официального значения нет, а класс никогда не оценивается (опционный доход, смешанные фонды)' },
    short: { en: 'Share of the dividends taxed at the lower qualified rate', ru: 'Доля дивидендов, облагаемая по льготной ставке qualified' },
    guide: {
      en: 'The share of the ordinary dividends that the issuer reported as qualified dividend income for the last tax year (US tax: taxed like long-term capital gains). Official values come from the yearly tax supplements of eight issuers; other funds get a class estimate (US equity 95, international 60, REIT 5, bonds 0) shown by qualifiedDividendBasis. The denominator is ordinary dividends, not return of capital',
      ru: 'Доля обычных дивидендов, которую эмитент указал как квалифицированный дивидендный доход за последний налоговый год (налог США: облагается как долгосрочный прирост капитала). Официальные значения - из годовых налоговых документов восьми эмитентов; остальные фонды получают оценку класса (акции США 95, международные 60, REIT 5, облигации 0), её показывает qualifiedDividendBasis. Знаменатель - обычные дивиденды, не возврат капитала',
    },
  }),
  def({
    id: 'qualifiedDividendYear', name: { en: 'Qualified dividends tax year', ru: 'Налоговый год квалифицированных дивидендов' }, formula: 'the tax year of qualifiedDividendPct (qdi.json year)',
    unit: 'count', basis: 'calendar-year', source: 'issuer', direction: 'neutral', appliesTo: ETF,
    nullWhen: { en: 'qualifiedDividendPct is empty', ru: 'qualifiedDividendPct пусто' },
    short: { en: 'Which tax year the qualified share describes', ru: 'К какому налоговому году относится доля qualified' },
    guide: {
      en: 'The tax year of qualifiedDividendPct. Issuers publish the supplements from January to March for the previous year, so the value is up to a year old; a fund that changed its strategy since then can differ now',
      ru: 'Налоговый год значения qualifiedDividendPct. Эмитенты публикуют документы с января по март за прошлый год, поэтому значению до года; фонд, сменивший стратегию с тех пор, сейчас может отличаться',
    },
  }),
  def({
    id: 'qualifiedDividendBasis', name: { en: 'Qualified dividends basis', ru: 'Основа квалифицированных дивидендов' }, formula: 'official (the issuer\'s year-end tax document) or estimated (the class rule of qdi.json)',
    unit: 'category', basis: 'meta', source: 'computed', direction: 'neutral', appliesTo: ETF,
    nullWhen: { en: 'qualifiedDividendPct is empty', ru: 'qualifiedDividendPct пусто' },
    short: { en: 'Official tax document or an estimate by fund class', ru: 'Официальный налоговый документ или оценка по классу фонда' },
    guide: {
      en: 'official: the percent comes from the issuer\'s year-end tax document. estimated: the issuer\'s document was not readable, so the fund class sets a typical value (US equity 95, international 60, preferred 60, REIT, BDC and MLP 5, bonds, commodities and geared funds 0); option-income and multi-asset funds are never estimated',
      ru: 'official: процент взят из годового налогового документа эмитента. estimated: документ эмитента прочитать не удалось, поэтому типичное значение задаёт класс фонда (акции США 95, международные 60, привилегированные 60, REIT, BDC и MLP 5, облигации, сырьё и фонды с плечом 0); опционные и смешанные фонды никогда не оцениваются',
    },
  }),
];

// ---------------------------------------------------------------------------
// buy criteria (plan buy-scorecards-f7ee2b56, src/core/scoring/buy-criteria.ts): an integer per criterion, group sums, derived values,
// tags, the rank and the number of hard stops. Computed by the row adapter (stockRow) from the feed metrics, never stored in index.json

const BUY_NOTE: Text = {
  en: 'Computed by the row adapter from the feed metrics with src/core/scoring/buy-criteria.ts and published next to scores.json as criteria.json; a criterion is an integer from -3 (worst) to +3 (best), 0 is so-so; empty = no data or not applicable to the business type',
  ru: 'Считается адаптером строк по метрикам фида модулем src/core/scoring/buy-criteria.ts и публикуется рядом со scores.json как criteria.json; критерий - целое от -3 (худшее) до +3 (лучшее), 0 - так себе; пусто = нет данных или не применимо к типу бизнеса',
};
const buy = (spec: Spec): MetricDef => def({ ...spec, guide: { en: `${spec.guide.en}. ${BUY_NOTE.en}`, ru: `${spec.guide.ru}. ${BUY_NOTE.ru}` } });
const BUY_CRITERIA: MetricDef[] = STOCK_DEFS.map((d) => buy({
  id: d.id, icon: d.icon, name: { en: `Buy: ${d.name.en}`, ru: `Покупка: ${d.name.ru}` },
  formula: `integer -3..+3 from ${d.reads.join(', ')}${d.levels ? `; levels ${d.levels}` : ''}`,
  unit: 'count', basis: 'snapshot', source: 'computed', direction: 'higher-is-better', thresholds: { good: 1, bad: -1 },
  nullWhen: { en: 'no data, or the criterion does not apply to the business type of the row', ru: 'нет данных или критерий не применим к типу бизнеса строки' },
  short: d.tip,
  guide: {
    en: `${d.tip.en}. Group: ${BUY_GROUP_TITLES[d.group].en}. ${d.substitute ? 'A substitute for a figure the data does not have. ' : ''}Levels: ${criterionLevels(d.id).en}`,
    ru: `${d.tip.ru}. Группа: ${BUY_GROUP_TITLES[d.group].ru}. ${d.substitute ? 'Замена показателя, которого нет в данных. ' : ''}Уровни: ${criterionLevels(d.id).ru}`,
  },
}));
const BUY_SUMS: MetricDef[] = STOCK_GROUPS.map((g) => buy({
  id: `${g}Sum`, name: { en: `Buy: ${BUY_GROUP_TITLES[g].en} sum`, ru: `Покупка: сумма «${BUY_GROUP_TITLES[g].ru}»` }, formula: `sum of the integers of the ${g} criteria that have a value`,
  unit: 'count', basis: 'snapshot', source: 'computed', direction: 'higher-is-better',
  nullWhen: { en: 'no criterion of the group has a value', ru: 'ни у одного критерия группы нет значения' },
  short: { en: `Sum of the ${BUY_GROUP_TITLES[g].en.toLowerCase()} criteria`, ru: `Сумма критериев «${BUY_GROUP_TITLES[g].ru}»` },
  guide: {
    en: `The sum of the criterion integers of the group ${BUY_GROUP_TITLES[g].en}; criteria without data are left out, so the page shows the number judged next to it. The word next to a sum is its average per judged criterion: great from 1.5, good from 0.5, so-so above -0.5, weak above -1.5, bad from -1.5 down`,
    ru: `Сумма целых оценок критериев группы «${BUY_GROUP_TITLES[g].ru}»; критерии без данных не входят, поэтому рядом показано число оценённых. Слово рядом с суммой - это среднее на один оценённый критерий: отлично от 1,5, хорошо от 0,5, так себе выше -0,5, слабо выше -1,5, плохо от -1,5 и ниже`,
  },
}));
const BUY_STOP_LIST = Object.keys(STOP_TITLES).filter((id) => id !== 'stopK1' && id !== 'stopNavErosion').map((id) => STOP_TITLES[id].en).join(', ');
const BUY_OTHER: MetricDef[] = [
  buy({
    id: 'payoutForType', name: { en: 'Buy: payout for the business type', ru: 'Покупка: выплата по типу бизнеса' }, formula: 'REIT: ffoPayoutApprox; regular and midstream: fcfPayout; bank, insurer, utility, BDC: payoutRatio',
    unit: 'percent', basis: 'fy', source: 'computed', direction: 'lower-is-better', nullWhen: { en: 'the payout of the type is empty', ru: 'выплата своего типа пуста' },
    short: { en: 'The payout that fits the business type', ru: 'Выплата, подходящая типу бизнеса' },
    guide: { en: 'Share of the cash flow (FFO for a REIT, net income for banks, insurers, utilities and BDCs, free cash flow otherwise) paid out as dividends, so every type is judged by the figure that fits it', ru: 'Доля потока (FFO у REIT, прибыль у банков, страховых, коммунальных и BDC, свободный поток у остальных), выплаченная дивидендами: каждый тип судится по своему показателю' },
  }),
  buy({
    id: 'fcfPerShareGrowth5y', name: { en: 'Buy: FCF per share growth 5Y', ru: 'Покупка: рост FCF на акцию 5Y' }, formula: '((1 + fcfGrowth5y / 100) / (1 + sharesChange5y / 100) - 1) × 100',
    unit: 'percent', basis: 'history', source: 'computed', direction: 'higher-is-better', nullWhen: { en: 'fcfGrowth5y or sharesChange5y is empty', ru: 'fcfGrowth5y или sharesChange5y пусто' },
    short: { en: 'Yearly growth of free cash flow per share over 5 years', ru: 'Годовой рост свободного потока на акцию за 5 лет' },
    guide: { en: 'The yearly growth of free cash flow per share: the growth of total free cash flow corrected for the change of the share count', ru: 'Годовой рост свободного потока на акцию: рост общего свободного потока с поправкой на изменение числа акций' },
  }),
  buy({
    id: 'divVsFcfGap5y', name: { en: 'Buy: dividend growth minus FCF per share growth', ru: 'Покупка: рост дивиденда минус рост FCF на акцию' }, formula: 'dividendGrowth5y - fcfPerShareGrowth5y, regular and midstream only',
    unit: 'pp', basis: 'history', source: 'computed', direction: 'lower-is-better', nullWhen: { en: 'a REIT, bank, insurer, utility or BDC, or an input is empty', ru: 'REIT, банк, страховая, коммунальная или BDC, либо вход пуст' },
    short: { en: 'How much faster the dividend per share grows than free cash flow per share', ru: 'На сколько дивиденд на акцию растёт быстрее свободного потока на акцию' },
    guide: { en: 'Points per year by which the dividend per share growth exceeds the free cash flow per share growth over 5 years. Above 5 with most of the cash flow already paid out is the stop Dividend outpaces FCF', ru: 'Пункты в год, на которые рост дивиденда на акцию обгоняет рост свободного потока на акцию за 5 лет. Выше 5 при выплате большей части потока - это стоп «Дивиденд растёт быстрее FCF»' },
  }),
  buy({
    id: 'chowder5y', name: { en: 'Buy: Chowder number 5Y', ru: 'Покупка: число Chowder 5Y' }, formula: 'dividendYield + dividendGrowth5y',
    unit: 'pp', basis: 'history', source: 'computed', direction: 'higher-is-better', nullWhen: { en: 'no yield or no 5-year dividend growth', ru: 'нет доходности или роста дивиденда за 5 лет' },
    short: { en: 'Dividend yield plus 5-year dividend growth', ru: 'Дивидендная доходность плюс рост дивиденда за 5 лет' },
    guide: { en: 'The Chowder number: yield plus the 5-year dividend growth rate. 12 or more is the usual bar, 8 for utilities and telecom', ru: 'Число Chowder: доходность плюс рост дивиденда за 5 лет. Обычная планка - 12 и больше, 8 для коммунальных и телекома' },
  }),
  buy({
    id: 'chowderMargin5y', name: { en: 'Buy: Chowder margin 5Y', ru: 'Покупка: запас Chowder 5Y' }, formula: 'chowder5y - hurdle (12; 8 for Utilities and Telecom Services)',
    unit: 'pp', basis: 'history', source: 'computed', direction: 'higher-is-better', nullWhen: { en: 'the Chowder number is empty', ru: 'число Chowder пусто' },
    short: { en: 'How far the Chowder number is above its hurdle', ru: 'Насколько число Chowder выше своей планки' },
    guide: { en: 'The Chowder number minus its hurdle: 12 points, 8 for utilities and telecom. Zero or more passes', ru: 'Число Chowder минус планка: 12 пунктов, 8 для коммунальных и телекома. Ноль и выше - проходит' },
  }),
  buy({
    id: 'yieldTrap1Y5Y', name: { en: 'Buy: yield trap (1Y price, 5Y yield)', ru: 'Покупка: ловушка доходности (цена 1 год, доходность 5 лет)' }, formula: 'dividendYield >= 6 and (perf1y <= -20 or yieldVsAvg5y >= 1.3)',
    unit: 'flag', basis: 'snapshot', source: 'computed', direction: 'neutral', short: { en: 'High yield that comes from a falling price', ru: 'Высокая доходность из-за упавшей цены' },
    guide: { en: 'True when the yield is 6% or more and either the price fell 20% over a year or the yield is 1.3 times its own 5-year average: the yield is high because the price fell, a classic dividend trap. It is also a hard stop', ru: 'True, когда доходность от 6% и цена упала на 20% за год либо доходность в 1,3 раза выше своей средней за 5 лет: доходность высока из-за упавшей цены, классическая ловушка. Это также жёсткий стоп' },
  }),
  buy({
    id: 'balancedCompounder5Y', name: { en: 'Buy: balanced compounder 5 years', ru: 'Покупка: сбалансированный компаундер 5 лет' }, formula: 'dividendYield 1.8..3, fcfVolatility5y <= 35, cNoCut5Y = 1, cDivCover >= 0',
    unit: 'flag', basis: 'snapshot', source: 'computed', direction: 'neutral', short: { en: 'Moderate yield, steady cash flow, covered dividend', ru: 'Умеренная доходность, ровный поток, покрытый дивиденд' },
    guide: { en: 'True for a payer with a yield of 1.8 to 3%, a steady free cash flow (volatility 35 or less), a dividend covered by cash flow and no dividend cut in 5 years. A shorter dividend history does not pass. Every number is a default you can change in Settings, block Balanced compounder', ru: 'True для плательщика с доходностью от 1,8 до 3%, ровным свободным потоком (волатильность до 35), с дивидендом, покрытым потоком, и без снижения дивиденда за 5 лет. Более короткая история дивидендов не проходит. Каждое число - значение по умолчанию, его можно сменить в настройках, блок «Сбалансированный компаундер»' },
  }),
  buy({
    id: 'capitalAccelerator10Y', name: { en: 'Buy: capital accelerator 10Y', ru: 'Покупка: ускоритель капитала 10 лет' }, formula: 'dividendYield 0.7..1.25, dividendGrowth5y >= 10, no cut in 10 years',
    unit: 'flag', basis: 'snapshot', source: 'computed', direction: 'neutral', short: { en: 'Low yield with fast dividend growth', ru: 'Низкая доходность и быстрый рост дивиденда' },
    guide: { en: 'True for a payer with a yield of 0.7 to 1.25%, dividend growth of 10% a year or more over 5 years and no cut in 10 years', ru: 'True для плательщика с доходностью от 0,7 до 1,25%, ростом дивиденда от 10% в год за 5 лет и без снижения за 10 лет' },
  }),
  buy({
    id: 'moatProxy3Y', name: { en: 'Buy: moat proxy 3Y', ru: 'Покупка: прокси рва 3 года' }, formula: 'grossMargin >= 50 and roic >= 15 and grossMarginSlope3y >= -0.3',
    unit: 'flag', basis: 'snapshot', source: 'computed', direction: 'neutral', short: { en: 'High margins and returns that are not eroding (a proxy)', ru: 'Высокие маржа и отдача, которые не размываются (прокси)' },
    guide: { en: 'A proxy, not a market structure fact: gross margin of 50% or more, ROIC of 15% or more and a gross margin that is not falling. It is shown next to the owner-tagged moat and never scored', ru: 'Прокси, а не факт о структуре рынка: валовая маржа от 50%, ROIC от 15% и валовая маржа не падает. Показывается рядом с рвом по меткам владельца и не оценивается' },
  }),
  buy({
    id: 'buyRank', name: { en: 'Buy: rank', ru: 'Покупка: ранг' }, formula: 'sum of the seven group sums, each times its weight from Settings (1 by default); an empty group counts 0',
    unit: 'count', basis: 'snapshot', source: 'computed', direction: 'higher-is-better', short: { en: 'Sum of all group sums, for sorting only', ru: 'Сумма всех сумм групп, только для сортировки' },
    guide: { en: 'The sum of the seven group sums (valuation, entry, quality, growth, dividends, safety, moat), each times its weight from Settings (1 by default). The owner decided against an overall total score: no preset, filter or stop uses it. Ties are broken by the 52-week range, lowest first. A stopped ticker is never in the worth-buying list whatever its rank', ru: 'Сумма семи сумм групп (оценка, вход, качество, рост, дивиденды, надёжность, ров), каждая умножена на свой вес из настроек (по умолчанию 1). Владелец решил обойтись без общей оценки: ни один пресет, фильтр и стоп её не используют. Равные разводятся по годовому диапазону, ниже - раньше. Тикер со стопом не попадает в список «стоит покупать», каков бы ни был ранг' },
  }),
  buy({
    id: 'redFlagCount', name: { en: 'Buy: red flag count', ru: 'Покупка: число красных флагов' }, formula: 'number of criteria with an integer of -1 or lower; not applicable and no data are not counted',
    unit: 'count', basis: 'snapshot', source: 'computed', direction: 'lower-is-better', short: { en: 'How many criteria are weak or bad (0 = no red flag)', ru: 'Сколько критериев слабые или плохие (0 - красных флагов нет)' },
    guide: { en: 'The number of criteria of the row with an integer of -1 or lower. A filter equal to 0 keeps only rows without a red flag; a criterion with no data or not applicable to the business type is not counted. No preset uses it', ru: 'Число критериев строки с целой оценкой -1 и ниже. Фильтр «равно 0» оставляет только строки без красных флагов; критерий без данных или неприменимый к типу бизнеса не считается. Ни один пресет её не использует' },
  }),
  buy({
    id: 'redFlags', name: { en: 'Buy: red flags', ru: 'Покупка: красные флаги' }, formula: 'every criterion with an integer of -1 or lower, worst first, as "name -3, name -2"',
    unit: 'text', basis: 'snapshot', source: 'computed', direction: 'neutral', nullWhen: { en: 'no criterion is -1 or lower', ru: 'нет критерия с -1 и ниже' },
    short: { en: 'The weak and bad criteria of the row, worst first', ru: 'Слабые и плохие критерии строки, худшие первыми' },
    guide: { en: 'All criteria of the row with an integer of -1 or lower, the worst first, for example P/E -3, PEG -2. Search it as text; the page shows the names in the chosen language', ru: 'Все критерии строки с целой оценкой -1 и ниже, худшие первыми, например P/E -3, PEG -2. По ней можно искать как по тексту; страница показывает названия на выбранном языке' },
  }),
  buy({
    id: 'buyStops', name: { en: 'Buy: active stops', ru: 'Покупка: активные стопы' }, formula: `number of hard stops that fire: ${BUY_STOP_LIST}`,
    unit: 'count', basis: 'snapshot', source: 'computed', direction: 'lower-is-better', short: { en: 'How many hard stops fire (0 = none)', ru: 'Сколько жёстких стопов сработало (0 - ни одного)' },
    guide: { en: 'The number of hard stops that fire for the row. A stop overrides any sum: a stopped ticker is shown red with the reason and is not worth buying. A missing input never fires a stop', ru: 'Число сработавших жёстких стопов строки. Стоп важнее любой суммы: тикер со стопом показан красным с причиной и не годится для покупки. Нет данных - стоп не срабатывает' },
  }),
];
/**
 * The nine compounder criteria (plan compounder-tools S-C3): judged by the data repo compounders-scores with this repo's
 * buy-criteria.ts (COMPOUNDER_DEFS) and published in its part `levels`; the page merges them into the screener rows
 * (src/core/screener/compounders.ts), the presets compounder-quality and compounder-buyable read cOwnHistory10Y
 */
const COMPOUNDERS_NOTE: Text = {
  en: 'Published by the data repo compounders-scores (https://daggerok.github.io/compounders-scores/api/index.json), computed there from this feed with the pinned code of this repo; the page merges it into every row once that site answers, until then the column is empty and a preset condition on it is unavailable',
  ru: 'Публикует репозиторий данных compounders-scores (https://daggerok.github.io/compounders-scores/api/index.json), считается там по этому фиду закреплённым кодом этого репозитория; страница подмешивает значение в каждую строку, как только сайт ответит, до этого колонка пуста, а условие пресета на ней недоступно',
};
const BUY_COMPOUNDER: MetricDef[] = COMPOUNDER_DEFS.map((d) => {
  const own = d.id.indexOf('cOwnHistory') === 0;
  return def({
    id: d.id, icon: d.icon, name: { en: `Buy: ${d.name.en}`, ru: `Покупка: ${d.name.ru}` }, formula: `integer -3..+3 from ${d.reads.join(', ')}${d.levels ? `; levels ${d.levels}` : ''}`,
    unit: 'count', basis: 'snapshot', source: 'computed', direction: 'higher-is-better', thresholds: { good: 1, bad: -1 },
    nullWhen: own
      ? { en: 'no history of the multiple, or P/E and P/FCF do not apply to the business type', ru: 'нет истории мультипликатора или P/E и P/FCF не применимы к типу бизнеса' }
      : { en: 'no data, or the criterion does not apply to the business type of the row', ru: 'нет данных или критерий не применим к типу бизнеса строки' },
    short: d.tip,
    guide: {
      en: `${d.tip.en}. Group: ${BUY_GROUP_TITLES[d.group].en}. Levels: ${criterionLevels(d.id).en}. ${COMPOUNDERS_NOTE.en}`,
      ru: `${d.tip.ru}. Группа: ${BUY_GROUP_TITLES[d.group].ru}. Уровни: ${criterionLevels(d.id).ru}. ${COMPOUNDERS_NOTE.ru}`,
    },
  });
});
const BUY: MetricDef[] = [...BUY_CRITERIA, ...BUY_SUMS, ...BUY_OTHER, ...BUY_COMPOUNDER];

/** The 26 compounder values come from the data repo compounders-scores, not from the feed: their guide says so */
const fromCompounders = (m: MetricDef): MetricDef => (COMPOUNDER_VALUE_FIELDS.indexOf(m.id) < 0 ? m : { ...m, guide: { en: `${m.guide.en}. ${COMPOUNDERS_NOTE.en}`, ru: `${m.guide.ru}. ${COMPOUNDERS_NOTE.ru}` } });
const BASE: MetricDef[] = [...MARKET, ...VALUATION, ...DIVIDENDS, ...BALANCE, ...GROWTH, ...MARGINS, ...PERFORMANCE, ...TOTAL_RETURN, ...META, ...SWINGS, ...BENCHMARK_METRICS, ...SEC_DERIVED, ...OWN_VALUATION, ...FOREIGN, ...PLANNED, ...SCORE_INPUTS, ...FIELDS, ...SCORE_OUTPUTS, ...BUY].map(fromCompounders);

const textCompanion = (base: MetricDef): MetricDef => def({
  id: `${base.id}Text`, name: { en: `${base.name.en} (text)`, ru: `${base.name.ru} (текст)` }, formula: `issuer display text of ${base.id}`,
  unit: 'text', basis: 'meta', source: 'issuer', direction: 'neutral', appliesTo: ETF,
  short: { en: `${base.name.en} as the issuer writes it`, ru: `${base.name.ru} в написании эмитента` },
  guide: {
    en: `The display text of ${base.id} exactly as the issuer publishes it, for example 4.25% or N/A. The screener filters on the number ${base.id}; the text keeps the issuer's formatting and notes. ${base.short.en}`,
    ru: `Текст значения ${base.id} ровно так, как его публикует эмитент, например 4.25% или N/A. Скринер фильтрует по числу ${base.id}, а текст сохраняет оформление и пометки эмитента. ${base.short.ru}`,
  },
});

export const METRICS: MetricDef[] = BASE.concat(TEXT_COMPANIONS.map((id) => {
  const base = BASE.filter((m) => m.id === id)[0];
  if (!base) throw new Error(`text companion without a base metric: ${id}`);
  return textCompanion(base);
}));
