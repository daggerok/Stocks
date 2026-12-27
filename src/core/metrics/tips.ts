/// <reference lib="esnext" />
/**
 * The tooltip of a column: a quick guide for a beginner, in EN and RU. Four short lines: the name, what it is, an example with a
 * number, how to read it. No formula here, that and the details are in the Guide. The meaning is the registry's `short`, the
 * example and the reading come from the tables below, the good and bad levels from the registry thresholds and, for the buy
 * criteria, from criterion-levels.ts. Pure: no DOM. A new metric without a line here fails tips.test.ts
 */
import { BUY_CRITERION_IDS, COMPOUNDER_CRITERION_IDS, CRITERION_LADDERS } from '../scoring/buy-criteria';
import { criterionLevels } from '../scoring/criterion-levels';
import { REGISTRY } from './index';
import type { MetricDef, Text } from './types';

export type ColumnTip = { name: Text; meaning: Text; example: Text; read: Text };
const T = (en: string, ru: string): Text => ({ en, ru });
type Line = [en: string, ru: string, readEn?: string, readRu?: string];

/** Column keys that show a registry metric under another key */
const METRIC_OF: Record<string, string> = { athDateTs: 'athDate' };

/** Columns that are not metrics: the name and the meaning too */
const PLAIN: Record<string, ColumnTip> = {
  '#': { name: T('Row number', 'Номер строки'), meaning: T('The place of the row in the table', 'Место строки в таблице'), example: T('1 is the first row after the sort', '1 - первая строка после сортировки'), read: T('Turn on Sticky # to keep the place in the whole list when filters hide rows', 'Включите Sticky #, чтобы видеть место во всём списке, когда фильтры прячут строки') },
  use: { name: T('Use', 'Выбор'), meaning: T('Puts the stock on your Watchlist', 'Добавляет акцию в ваш список наблюдения'), example: T('tick AAPL and it appears on the Watchlist tab', 'отметьте AAPL, и она появится на вкладке «Список»'), read: T('The box in the header ticks every shown row', 'Галочка в заголовке отмечает все показанные строки') },
  name: { name: T('Company', 'Компания'), meaning: T('The name of the company behind the ticker', 'Название компании за тикером'), example: T('AAPL is Apple Inc.', 'AAPL - это Apple Inc.'), read: T('Type a part of the name in the filter below to find it', 'Наберите часть названия в фильтре ниже, чтобы найти её') },
  exchange: { name: T('Exchange', 'Биржа'), meaning: T('Where the stock is traded', 'Где торгуется акция'), example: T('Nasdaq, NYSE or Cboe', 'Nasdaq, NYSE или Cboe'), read: T('It says nothing about quality, use it to narrow the list', 'О качестве не говорит, нужна, чтобы сузить список') },
  presets: { name: T('Presets', 'Пресеты'), meaning: T('Which ready screens the stock passes', 'Какие готовые отборы проходит акция'), example: T('two badges mean two screens like it', 'два бейджа - акция подходит двум отборам'), read: T('More badges, more reasons to look closer, not a signal to buy', 'Больше бейджей - больше причин посмотреть внимательнее, это не сигнал к покупке') },
  basisCls: { name: T('Source', 'Источник'), meaning: T('Where the company figures come from', 'Откуда взяты цифры компании'), example: T('SEC is the official report, SEC+Y has gaps filled from Yahoo, Yahoo is Yahoo only', 'SEC - официальный отчёт, SEC+Y - пробелы заполнены из Yahoo, Yahoo - только Yahoo'), read: T('SEC is the most reliable', 'SEC - самый надёжный') },
  fyTs: { name: T('FY As Of', 'Год отчёта'), meaning: T('The end of the last full fiscal year in the figures', 'Конец последнего полного финансового года в цифрах'), example: T('2025-12-31 means the yearly figures describe 2025', '2025-12-31 - годовые цифры описывают 2025 год'), read: T('More than 15 months ago means old figures', 'Больше 15 месяцев назад - цифры старые') },
  ttmTs: { name: T('TTM As Of', 'TTM на дату'), meaning: T('The end of the last quarter in the twelve-month figures', 'Конец последнего квартала в цифрах за двенадцать месяцев'), example: T('2026-09-30 means October 2025 to September 2026', '2026-09-30 - с октября 2025 по сентябрь 2026'), read: T('The later the date, the fresher the figures', 'Чем позже дата, тем свежее цифры') },
  perfTs: { name: T('Return As Of', 'Доходность на дату'), meaning: T('The day of the last price in the returns', 'День последней цены в доходностях'), example: T('Friday\'s date on a Sunday is normal', 'дата пятницы в воскресенье - это нормально'), read: T('An old date means the stock is not traded or its data is late', 'Старая дата - акция не торгуется или данные опаздывают') },
};

const YES_NO = (yesEn: string, yesRu: string): [string, string] => [`Yes means ${yesEn}`, `Yes значит: ${yesRu}`];

/** Example, and the reading where the direction of the metric does not say it */
const LINES: Record<string, Line> = {
  marketCap: ['$10B means all shares together cost 10 billion dollars', '$10B - все акции вместе стоят 10 миллиардов долларов', 'Below $2B is a small company with bigger swings, above $10B a large and calmer one', 'Меньше $2B - маленькая компания с большими колебаниями, больше $10B - крупная и спокойнее'],
  enterpriseValue: ['a company worth $10B with $3B of debt and $1B of cash costs $12B', 'компания за $10B с долгом $3B и деньгами $1B стоит $12B', 'Much above the market cap means a lot of debt', 'Намного выше капитализации - много долга'],
  price: ['$50 is what one share cost at the last close', '$50 - столько стоила одна акция на последнем закрытии', 'A low price is not a cheap stock, compare P/E instead', 'Низкая цена не значит дёшево, сравнивайте P/E'],
  week52High: ['$80 with a price of $60 means it was $20 higher this year', '$80 при цене $60 - за год она была на $20 выше', 'A price near it means the stock is at its yearly top', 'Цена рядом с ним - акция у годового максимума'],
  week52Low: ['$40 with a price of $60 means it was $20 lower this year', '$40 при цене $60 - за год она была на $20 ниже', 'A price near it means the stock is at its yearly bottom', 'Цена рядом с ним - акция у годового минимума'],
  range52w: ['20 means the price is close to the bottom of the year', '20 - цена близко ко дну года', 'Up to 25 is a low place to look for an entry, above 75 is near the top', 'До 25 - низко, можно искать вход, выше 75 - у вершины'],
  beta: ['1.5 means the market falls 10% and the stock about 15%', '1.5 - рынок падает на 10%, а акция примерно на 15%', 'Below 1 is calmer than the market, above 1 jumps more', 'Ниже 1 спокойнее рынка, выше 1 скачет сильнее'],
  sharesOutstanding: ['1,000,000,000 shares at $50 make a $50B company', '1 000 000 000 акций по $50 - это компания за $50B', 'The number itself is neither good nor bad, watch its change', 'Само число не хорошее и не плохое, смотрите на его изменение'],
  pe: ['15 means you pay $15 for $1 of yearly profit', '15 - вы платите $15 за $1 годовой прибыли'],
  forwardPe: ['15 means $15 for $1 of the profit expected next year', '15 - $15 за $1 прибыли, которую ждут в следующем году'],
  ps: ['3 means $3 for $1 of yearly sales', '3 - $3 за $1 годовой выручки'],
  forwardPs: ['3 means $3 for $1 of the sales expected next year', '3 - $3 за $1 выручки, которую ждут в следующем году'],
  pFcf: ['20 means $20 for $1 of cash left in a year', '20 - $20 за $1 денег, оставшихся за год'],
  evEbitda: ['10 means the whole business costs 10 years of its cash earnings', '10 - весь бизнес стоит 10 лет своей денежной прибыли'],
  fcfToEbitda: ['60 means 60 cents of each dollar earned become free cash', '60 - из каждого заработанного доллара 60 центов становятся свободными деньгами'],
  pb: ['2 means $2 for $1 of the company\'s own property', '2 - $2 за $1 собственного имущества компании'],
  dividendYield: ['3 means $3 a year on every $100 invested', '3 - $3 в год на каждые вложенные $100', 'Higher is more income, from 2% is good, but above 6% check why the price fell', 'Выше - больше дохода, от 2% хорошо, но выше 6% проверьте, почему упала цена'],
  dividendRate: ['$2 means 100 shares bring $200 a year', '$2 - 100 акций приносят $200 в год', 'Compare it with the price: that is the yield', 'Сравните с ценой: это и есть доходность'],
  oneOffDividends12M: ['$30 means one extra payment of $30 a share in the last year', '$30 - одна дополнительная выплата $30 на акцию за последний год', 'Do not count on it again: the yield leaves it out', 'Не рассчитывайте на неё снова: в доходность она не входит'],
  payoutRatio: ['40 means 40 cents of each dollar of profit go to shareholders', '40 - из каждого доллара прибыли 40 центов уходят акционерам'],
  fcfPayout: ['60 means 60 cents of each dollar of free cash go to dividends', '60 - из каждого доллара свободных денег 60 центов уходят на дивиденды'],
  currentRatio: ['1.5 means $1.50 at hand for every $1 to pay within a year', '1.5 - $1,50 под рукой на каждый $1 к оплате за год'],
  quickRatio: ['1 means $1 of quick money for every $1 to pay within a year', '1 - $1 быстрых денег на каждый $1 к оплате за год'],
  debtToEquity: ['0.5 means 50 cents of debt per dollar of own capital', '0.5 - 50 центов долга на доллар своего капитала'],
  netDebtToEbitda: ['2 means two years of earnings would repay the debt', '2 - долг можно вернуть за два года заработка'],
  roic: ['15 means $15 of profit a year on every $100 in the business', '15 - $15 прибыли в год на каждые $100 в бизнесе'],
  ytd: ['8 means $100 on January 1 are $108 now, dividends included', '8 - $100 на 1 января сейчас $108, с дивидендами'],
  siAnn: ['10 means about 10% a year since the first day of trading', '10 - около 10% в год с первого дня торгов'],
  returnsBasis: ['the text names Yahoo and says when dividends are counted', 'текст называет Yahoo и говорит, где учтены дивиденды', 'Compare returns only between rows with the same words', 'Сравнивайте доходности только у строк с одинаковыми словами'],
  pctFrom52wHigh: ['-20 means 20% below the top of the year', '-20 - на 20% ниже вершины года', '0 is at the top, -20 and lower is a deep fall: find out why', '0 - на вершине, -20 и ниже - глубокое падение: узнайте почему'],
  athPrice: ['$100 with a price of $70 leaves 43% up to the record', '$100 при цене $70 - до рекорда 43% роста', 'A natural goal for a recovery, not a promise', 'Естественная цель восстановления, но не обещание'],
  athDate: ['2021-11-19 means no new record since then', '2021-11-19 - с тех пор рекордов не было', 'A recent date is a strong stock, an old one a long recovery', 'Свежая дата - сильная акция, старая - долгое восстановление'],
  athBasis: ['daily closes since 1980-03-17 means the record was looked for since that day', 'daily closes since 1980-03-17 - рекорд искали с этого дня', 'The earlier the date, the more complete the record', 'Чем раньше дата, тем полнее рекорд'],
  pctFromAth: ['-30 means 30% below the best price ever', '-30 - на 30% ниже лучшей цены за всю историю', '0 is a record, -30 and lower is a deep fall: find out why', '0 - рекорд, -30 и ниже - глубокое падение: узнайте почему'],
  volatility1y: ['30 means the price usually stays within 30% up or down in a year', '30 - за год цена обычно остаётся в пределах 30% вверх или вниз', 'Below 25 is calm, from 45 the stock jumps a lot', 'Ниже 25 спокойно, от 45 акция сильно скачет'],
  sigmaFromMean60d: ['-2 means unusually far below its average of 60 days', '-2 - необычно далеко ниже своей средней за 60 дней', 'Near -2 is stretched down, near +2 stretched up, around 0 is normal', 'Около -2 сильно вниз, около +2 сильно вверх, около 0 обычно'],
  high60d: ['$55 with a price of $50 leaves 10% to the top of the swing', '$55 при цене $50 - до верха свинга 10%', 'A price near it is at the top of its latest swing', 'Цена рядом с ним - у верха последнего свинга'],
  low60d: ['$45 with a price of $50 leaves 10% to the bottom of the swing', '$45 при цене $50 - до низа свинга 10%', 'A price near it is at the bottom of its latest swing', 'Цена рядом с ним - у низа последнего свинга'],
  paymentsPerYear: ['4 means a payment every quarter', '4 - выплата каждый квартал', '12 is monthly, 4 quarterly, 1 yearly, 0 pays nothing', '12 - каждый месяц, 4 - каждый квартал, 1 - раз в год, 0 - не платит'],
  payFrequency: ['quarterly means money four times a year', 'quarterly - деньги четыре раза в год', 'More often is handier for income, it is not more money', 'Чаще удобнее для дохода, но денег от этого не больше'],
  marginNote: ['a text here explains why the margins of the row are dashes', 'текст здесь объясняет, почему маржи строки - прочерки', 'Empty is normal: the margins are fine', 'Пусто - это нормально: с маржами всё хорошо'],
  grossMarginSlope3y: ['-2 means 40% became about 34% in three years', '-2 - из 40% за три года стало около 34%'],
  operatingMarginSlope3y: ['2 means 20% became about 26% in three years', '2 - из 20% за три года стало около 26%'],
  cfoToNi: ['1.2 means $1.20 of real money for $1 of profit on paper', '1.2 - $1,20 живых денег на $1 прибыли на бумаге', 'From 1 the profit is backed by money, far below 1 be careful', 'От 1 прибыль подкреплена деньгами, намного ниже 1 - осторожно'],
  fcfToNi: ['0.8 means 80 cents of free cash for $1 of profit', '0.8 - 80 центов свободных денег на $1 прибыли'],
  interestCoverage: ['5 means profit could pay the interest five times', '5 - прибыли хватит на проценты пять раз'],
  interestCoverageNote: ['no debt means there is no interest to pay', 'no debt - платить проценты не за что', 'No debt is the best answer; interest paid means the coverage is counted from the cash paid last year', 'no debt - лучший ответ; interest paid - покрытие посчитано по деньгам, уплаченным за прошлый год'],
  cashRunwayMonths: ['18 means the money ends in a year and a half', '18 - денег хватит на полтора года'],
  altmanZ: ['3.5 is a safe company, 1.5 is close to trouble', '3.5 - надёжная компания, 1.5 - близко к беде'],
  altmanVariant: ['classic is for factories, z2 for services and the rest', 'classic - для заводов, z2 - для услуг и остальных', 'Compare Altman Z only within one variant: z2 is safe already from 2.6', 'Сравнивайте Altman Z только внутри одного варианта: для z2 надёжно уже от 2,6'],
  piotroskiF: ['8 means eight of nine health checks passed', '8 - пройдено восемь проверок здоровья из девяти'],
  niVolatility5y: ['10 is a smooth profit, 80 jumps from year to year', '10 - ровная прибыль, 80 - скачет от года к году'],
  fcfVolatility5y: ['20 is a smooth cash flow, 90 jumps from year to year', '20 - ровный поток денег, 90 - скачет от года к году'],
  capexToCfo: ['30 means 30 cents of each dollar earned go to equipment and buildings', '30 - из каждого заработанного доллара 30 центов уходят на оборудование и здания'],
  capexToCfo5y: ['20 means a fifth of five years of cash went to equipment and buildings', '20 - пятая часть денег за пять лет ушла на оборудование и здания'],
  capexToRevenue: ['5 means 5 cents of each dollar of sales', '5 - 5 центов с каждого доллара выручки'],
  capexToRevenue5y: ['5 means 5 cents of each dollar of five years of sales', '5 - 5 центов с каждого доллара выручки за пять лет'],
  capexToRevenueDelta3y: ['3 means it was 5% of sales and is 8% now', '3 - было 5% выручки, стало 8%'],
  revenueTtm: ['$4B means customers paid 4 billion in a year', '$4B - покупатели заплатили 4 миллиарда за год', 'It shows the size, growth is in the growth columns', 'Показывает размер, рост - в колонках роста'],
  netIncomeTtm: ['$400M on $4B of sales leaves 10 cents of each dollar', '$400M при выручке $4B - остаётся 10 центов с доллара', 'Above 0 the company earns, below 0 it loses money', 'Выше 0 компания зарабатывает, ниже 0 теряет деньги'],
  fcfTtm: ['$300M is free for dividends, buybacks or debt', '$300M свободны для дивидендов, выкупа или долга', 'Above 0 the business feeds itself, below 0 it needs money', 'Выше 0 бизнес кормит себя, ниже 0 ему нужны деньги'],
  ffoApprox: ['$500M is what the property brought in, before new purchases', '$500M принесла недвижимость до новых покупок', 'For REITs read it instead of profit, higher is better', 'У REIT смотрите её вместо прибыли, больше - лучше'],
  ffoPayoutApprox: ['75 means 75 cents of each dollar earned by the property are paid out', '75 - из каждого доллара от недвижимости выплачено 75 центов'],
  fcfYield: ['5 means $5 of free cash a year for every $100 of price', '5 - $5 свободных денег в год на каждые $100 цены'],
  sbcToFcf: ['10 means 10 cents of each free dollar go to staff in shares', '10 - из каждого свободного доллара 10 центов уходят сотрудникам акциями'],
  sbcToRevenue: ['3 means staff got shares worth 3 cents of each dollar of sales', '3 - сотрудники получили акций на 3 цента с доллара выручки'],
  fcfAfterSbcYield: ['4 means $4 a year for every $100 of price after paying staff in shares', '4 - $4 в год на каждые $100 цены после оплаты сотрудникам акциями'],
  netBuybackYield: ['2 means the company bought back about 2% of itself in a year', '2 - компания выкупила около 2% себя за год', 'Above 0 your part grows, from 2% is good, below 0 new shares dilute you', 'Выше 0 ваша доля растёт, от 2% хорошо, ниже 0 новые акции вас размывают'],
  shareholderYield: ['5 can be 3% of dividends plus 2% of buybacks', '5 - это, например, 3% дивидендов плюс 2% выкупа'],
  buybackToSbc: ['1 means the buyback only replaces shares given to staff', '1 - выкуп лишь заменяет акции, розданные сотрудникам'],
  acquisitionsToCfo3y: ['50 means half of the cash bought other companies', '50 - половина денег ушла на покупку компаний', 'A high number means growth is bought, not grown', 'Большое число - рост куплен, а не выращен'],
  impliedGrowth: ['12 means the price is fair only if cash grows 12% a year', '12 - цена честная, только если деньги растут на 12% в год', 'Compare it with real growth: a price that asks for more is risky', 'Сравните с настоящим ростом: цена, которая просит больше, рискованна'],
  impliedGrowthGap: ['5 means the price asks for 15% a year from a company growing 10%', '5 - цена просит 15% в год у компании, которая растёт на 10%'],
  leaseAdjNetDebtToEbitdar: ['3 means three years of earnings repay debt and leases', '3 - три года заработка вернут долг и аренду'],
  leasesToDebt: ['50 means rent claims are half as big as the loans', '50 - обязательства по аренде вдвое меньше займов', 'High is normal for shops and airlines, look at the debt with leases', 'Много - обычно для магазинов и авиалиний, смотрите долг с арендой'],
  taxRate3y: ['21 means 21 cents of each dollar of profit go to tax', '21 - с каждого доллара прибыли 21 цент уходит на налог', 'About 21% is usual in the US, far below it may not last', 'Около 21% обычно для США, намного ниже может не удержаться'],
  roic3yTax: ['15 means $15 of profit a year on every $100 in the business', '15 - $15 прибыли в год на каждые $100 в бизнесе'],
  isAdr: [...YES_NO('a foreign company with US listed shares', 'иностранная компания с акциями на бирже США'), 'Its reports come later and taxes on dividends can differ', 'Её отчёты выходят позже, а налог на дивиденды может отличаться'],
  country: ['United States or Taiwan', 'United States или Taiwan', 'Foreign companies carry currency and country risk', 'У иностранных компаний есть риск валюты и страны'],
  ttmIsAnnual: [...YES_NO('there are no quarters, so the last year is shown', 'кварталов нет, поэтому показан последний год'), 'With Yes the figures can be up to a year old', 'При Yes цифрам может быть до года'],
  businessType: ['a bank is not judged by its debt, a REIT not by its P/E', 'банк не судят по долгу, а REIT - по P/E', 'Compare companies of the same type', 'Сравнивайте компании одного типа'],
  dilutionOkStrict: [...YES_NO('the number of shares does not grow', 'число акций не растёт'), 'Yes is good: your part of the company does not shrink', 'Yes - хорошо: ваша доля в компании не уменьшается'],
  dilutionOkPerShare: [...YES_NO('new shares were issued, but profit per share still grew', 'акции выпускали, но прибыль на акцию всё равно росла'), 'Yes is good: the new shares paid off', 'Yes - хорошо: новые акции окупились'],
  dilutionOkSector: [...YES_NO('the number of shares changes as is normal for its business', 'число акций меняется так, как принято в отрасли'), 'Yes is good, REITs may issue more than others', 'Yes - хорошо, REIT могут выпускать больше других'],
  isReit: [...YES_NO('it owns property and must pay out most of its income', 'владеет недвижимостью и обязана выплачивать почти весь доход'), 'Read P/FFO and FFO payout for it, not P/E', 'Смотрите у неё P/FFO и выплату от FFO, а не P/E'],
  peg: ['1 means a P/E of 20 with 20% growth', '1 - это P/E 20 при росте 20%'],
  pegGrowthSource: ['it names the forecast used, for example five years or next year', 'называет взятый прогноз, например на пять лет или на следующий год', 'A five-year forecast is steadier than a one-year one', 'Прогноз на пять лет надёжнее прогноза на год'],
  pegHist: ['1 means a P/E of 15 after 15% growth a year', '1 - это P/E 15 после роста на 15% в год'],
  forwardToTtmPe: ['0.8 means profit is expected to grow by a quarter', '0.8 - ждут роста прибыли на четверть'],
  epsGrowthNextYearEst: ['12 means analysts expect $1.00 to become $1.12', '12 - аналитики ждут, что $1,00 станет $1,12'],
  epsGrowth5yEst: ['10 means analysts expect about 10% a year for five years', '10 - аналитики ждут около 10% в год пять лет'],
  epsRevision30d: ['-3 means analysts lowered their forecast by 3% in a month', '-3 - аналитики снизили прогноз на 3% за месяц'],
  pePct5y: ['20 means it was cheaper than now only 20% of the time', '20 - дешевле, чем сейчас, было только 20% времени'],
  pFcfPct5y: ['20 means it was cheaper than now only 20% of the time', '20 - дешевле, чем сейчас, было только 20% времени'],
  yieldVsAvg5y: ['1.2 means the yield is 20% above its usual one', '1.2 - доходность на 20% выше обычной', 'Above 1 the stock is often cheaper than usual, above 1.3 check for trouble', 'Выше 1 акция часто дешевле обычного, выше 1,3 проверьте, нет ли беды'],
  peOwn: ['22 today can be compared with the P/E of past months', '22 сегодня можно сравнить с P/E прошлых месяцев'],
  pePct10y: ['80 means it was cheaper than now 80% of the time', '80 - дешевле, чем сейчас, было 80% времени'],
  peVsMedian10y: ['1.3 means 30% more expensive than usual', '1.3 - на 30% дороже обычного'],
  peExpensiveShare10y: ['90 means the market almost always paid more than 25 for it', '90 - рынок почти всегда платил за неё больше 25', 'High means it is always expensive, so a P/E of 30 is usual for it', 'Много - она всегда дорогая, и P/E 30 для неё обычен'],
  peTrend10y: ['-4 means the P/E gets about 4% lower every year', '-4 - P/E каждый год примерно на 4% ниже', 'Below 0 the stock gets cheaper against its profit, above 0 dearer', 'Ниже 0 акция дешевеет к своей прибыли, выше 0 дорожает'],
  pFcfOwn: ['25 today can be compared with the P/FCF of past months', '25 сегодня можно сравнить с P/FCF прошлых месяцев'],
  pFcfPct10y: ['80 means it was cheaper than now 80% of the time', '80 - дешевле, чем сейчас, было 80% времени'],
  pFcfVsMedian10y: ['1.3 means 30% more expensive than usual', '1.3 - на 30% дороже обычного'],
  pFcfExpensiveShare10y: ['90 means the market almost always paid more than 25 for it', '90 - рынок почти всегда платил за неё больше 25', 'High means it is always expensive, so a P/FCF of 30 is usual for it', 'Много - она всегда дорогая, и P/FCF 30 для неё обычен'],
  pFcfTrend10y: ['-4 means the P/FCF gets about 4% lower every year', '-4 - P/FCF каждый год примерно на 4% ниже', 'Below 0 the stock gets cheaper against its cash, above 0 dearer', 'Ниже 0 акция дешевеет к своим деньгам, выше 0 дорожает'],
  evEbit: ['12 means the whole business costs 12 years of operating profit', '12 - весь бизнес стоит 12 лет операционной прибыли'],
  evSales: ['3 means the whole business costs 3 years of sales', '3 - весь бизнес стоит 3 года выручки'],
  revenueWorstYear10y: ['-8 means sales never fell more than 8% in a year', '-8 - выручка ни разу не падала больше чем на 8% за год'],
  revenueDownYears10y: ['2 means sales fell in two years of ten', '2 - выручка падала в двух годах из десяти'],
  ebitWorstYear10y: ['-15 means operating profit never fell more than 15% in a year', '-15 - операционная прибыль не падала больше чем на 15% за год'],
  opMarginDelta5y: ['4 means 16% became 20% in five years', '4 - из 16% за пять лет стало 20%'],
  opMarginDelta10y: ['-3 means 20% became 17% in ten years', '-3 - из 20% за десять лет стало 17%'],
  incrementalEbitMargin5y: ['30 means each new dollar of sales added 30 cents of profit', '30 - каждый новый доллар выручки добавил 30 центов прибыли'],
  grossMarginStdev10y: ['1 is a steady margin, 8 moves a lot from year to year', '1 - ровная маржа, 8 - сильно гуляет от года к году'],
  opMarginStdev10y: ['1 is a steady margin, 8 moves a lot from year to year', '1 - ровная маржа, 8 - сильно гуляет от года к году'],
  roce: ['18 means $18 a year on every $100 of long-term capital', '18 - $18 в год на каждые $100 долгосрочного капитала'],
  roicMin10y: ['9 means even the worst year brought $9 on every $100', '9 - даже худший год принёс $9 на каждые $100'],
  franchiseChecks10y: ['5 means all five signs of a lasting business hold', '5 - есть все пять признаков устойчивого бизнеса'],
  dividendStreak: ['10 means the dividend was raised ten years in a row', '10 - дивиденд повышали десять лет подряд'],
  dividendCut10y: [...YES_NO('the dividend became smaller at least once in 10 years', 'дивиденд хотя бы раз за 10 лет стал меньше'), 'No is what you want for steady income', 'Для ровного дохода нужно No'],
  dividendCut5y: [...YES_NO('the dividend became smaller at least once in 5 years', 'дивиденд хотя бы раз за 5 лет стал меньше'), 'No is what you want for steady income', 'Для ровного дохода нужно No'],
  dividendCutYearsAgo: ['7 means the last cut was seven years ago', '7 - последнее сокращение было семь лет назад', 'Longer ago is better, empty means no cut was found', 'Чем давнее, тем лучше, пусто - сокращений не нашли'],
  dividendYearsKnown: ['4 means a cut six years ago would not be seen', '4 - сокращение шесть лет назад не было бы видно', 'The more years, the more you can trust "no cut"', 'Чем больше лет, тем больше веры словам «не сокращали»'],
  dividendIrregular: [...YES_NO('the payments skip years, so the yield may not repeat', 'выплаты пропускают годы, и доходность может не повториться'), 'No is what you want for steady income', 'Для ровного дохода нужно No'],
  fcfNegativeYears: ['2 means the business burned cash two years in a row', '2 - бизнес два года подряд сжигал деньги', '0 is good, from 3 it lives on borrowed money', '0 - хорошо, от 3 он живёт на чужие деньги'],
  epsNiGrowthGap3y: ['3 means profit per share grew 3 points a year faster because of buybacks', '3 - прибыль на акцию росла на 3 пункта в год быстрее из-за выкупа', 'Above 0 buybacks help, below 0 new shares eat the growth', 'Выше 0 помогает выкуп, ниже 0 новые акции съедают рост'],
  sharesChange3y: ['-2 means about 2% fewer shares every year', '-2 - каждый год примерно на 2% меньше акций', '0 and lower is good, your part does not shrink; above 3 is strong dilution', '0 и ниже - хорошо, ваша доля не тает; выше 3 - сильное размытие'],
  sharesChange5y: ['-2 means about 2% fewer shares every year', '-2 - каждый год примерно на 2% меньше акций', '0 and lower is good, your part does not shrink; above 3 is strong dilution', '0 и ниже - хорошо, ваша доля не тает; выше 3 - сильное размытие'],
  roe: ['15 means $15 of profit on every $100 of the owners\' money', '15 - $15 прибыли на каждые $100 денег владельцев'],
  roa: ['1.2 means $1.20 of profit on every $100 of property and loans', '1.2 - $1,20 прибыли на каждые $100 имущества и кредитов', 'For banks from 1.2 is good and below 0.7 weak, other companies earn more', 'Для банков от 1,2 хорошо, ниже 0,7 слабо, у других компаний выше'],
  rotce: ['15 means a bank earns $15 on every $100 of its real capital', '15 - банк зарабатывает $15 на каждые $100 настоящего капитала'],
  efficiencyRatio: ['55 means a bank spends 55 cents to earn a dollar', '55 - банк тратит 55 центов, чтобы заработать доллар'],
  pbExAoci: ['1.2 means $1.20 for $1 of a bank\'s own capital', '1.2 - $1,20 за $1 собственного капитала банка'],
  pFfo: ['14 means $14 for $1 a year from the property', '14 - $14 за $1 в год от недвижимости'],
  pTbv: ['1.2 means $1.20 for $1 of property you can touch or sell', '1.2 - $1,20 за $1 имущества, которое можно продать'],
  navPerShare: ['$20 with a price of $18 means you buy $1 for 90 cents', '$20 при цене $18 - вы покупаете $1 за 90 центов', 'Compare it with the price and look if it holds over the years', 'Сравните с ценой и смотрите, держится ли она годами'],
  pNav: ['0.9 means $1 of assets costs 90 cents', '0.9 - $1 активов стоит 90 центов'],
  balanceYoyMaxChange: ['300 means one line of the balance grew four times in a year', '300 - одна строка баланса за год выросла в четыре раза', 'A big jump is a reason to open the report', 'Большой скачок - повод открыть отчёт'],
  balanceYoyMaxLine: ['debt means the debt changed more than any other line', 'debt - долг изменился сильнее всех других строк', 'Read it with the column of the biggest jump', 'Смотрите вместе с колонкой самого большого скачка'],
  ticker: ['AAPL is Apple, BRK-B is a class of Berkshire shares', 'AAPL - это Apple, BRK-B - класс акций Berkshire', 'Click it to open the page of the stock', 'Нажмите, чтобы открыть страницу акции'],
  type: ['Stock is one company', 'Stock - одна компания', 'Every row here is a stock', 'Здесь каждая строка - акция'],
  sector: ['Technology or Utilities', 'Technology или Utilities', 'Compare figures inside one sector', 'Сравнивайте показатели внутри одного сектора'],
  industry: ['Semiconductors inside Technology', 'Semiconductors внутри Technology', 'The fairest comparison is with the same industry', 'Честнее всего сравнивать с той же отраслью'],
  isMine: [...YES_NO('the stock is on the list of the page\'s owner', 'акция есть в списке владельца страницы'), 'It says nothing about quality', 'О качестве не говорит'],
  size: ['$10B is a large company', '$10B - крупная компания', 'Bigger is usually calmer', 'Крупнее - обычно спокойнее'],
  scoreCheap: ['80 means cheaper than most of its sector and its own past', '80 - дешевле большинства в секторе и своего прошлого'],
  scoreQuality: ['80 means a stronger business than most of its sector', '80 - бизнес сильнее большинства в секторе'],
  scoreSafety: ['30 means more debt or shakier profit than others', '30 - долга больше или прибыль шатче, чем у других'],
  scoreDividend: ['80 means a dividend that grows and is well covered', '80 - дивиденд растёт и хорошо покрыт'],
  scoreEntry: ['80 means the price has fallen far from its top', '80 - цена далеко ушла от своей вершины'],
  statusScore: ['72 for a stable stock is enough for the Buy zone', '72 для стабильной акции хватает на зону покупки', 'Higher is better: from 65 a stable or growth stock reaches the Buy zone, a volatile one from 70', 'Выше - лучше: от 65 стабильная или растущая акция попадает в зону покупки, волатильная от 70'],
  archetype: ['a utility is stable, a young software company growth', 'коммунальная компания стабильная, молодой софт - растущий', 'It decides what matters more: safety, quality or the price moment', 'Решает, что важнее: надёжность, качество или момент цены'],
  status: ['Buy zone means a high total score and nothing that forbids it', 'Зона покупки - высокая общая оценка и ничего, что её запрещает', 'A first filter for your own look, not advice', 'Первый отбор для вашей проверки, а не совет'],
  why: ['it names the rule that rejected the stock', 'называет правило, которое отклонило акцию', 'Read it first when the status surprises you', 'Читайте первым, если статус удивил'],
  flags: ['profit grows but cash does not', 'прибыль растёт, а деньги нет', 'Empty is good, every flag is a question to the report', 'Пусто - хорошо, каждый флаг - вопрос к отчёту'],
  flagCount: ['0 means no warnings, 3 means look closely', '0 - предупреждений нет, 3 - смотрите внимательно'],
  payoutForType: ['60 means 60 cents of each dollar the business brings are paid out', '60 - из каждого доллара бизнеса выплачено 60 центов', 'Lower is safer, above 100 the dividend costs more than comes in', 'Меньше - надёжнее, выше 100 дивиденд стоит больше, чем приходит'],
  fcfPerShareGrowth5y: ['10 means the free cash behind one share grows 10% a year', '10 - свободные деньги на одну акцию растут на 10% в год'],
  divVsFcfGap5y: ['5 means the dividend grows 9% a year and the cash only 4%', '5 - дивиденд растёт на 9% в год, а деньги только на 4%', '0 and lower is healthy, above 5 the dividend runs ahead of the money', '0 и ниже - здорово, выше 5 дивиденд убегает от денег'],
  chowder5y: ['13 is a yield of 3 plus growth of 10', '13 - это доходность 3 плюс рост 10', 'Higher is better, 12 is the usual bar, 8 for utilities and telecom', 'Выше - лучше, обычная планка 12, для коммунальных и телекома 8'],
  chowderMargin5y: ['1 means 13 against a bar of 12', '1 - это 13 при планке 12', '0 and higher passes the bar', '0 и выше - планка пройдена'],
  yieldTrap1Y5Y: [...YES_NO('the yield is high because the price fell', 'доходность высока, потому что цена упала'), 'Yes is a warning: the dividend may be cut', 'Yes - предупреждение: дивиденд могут урезать'],
  balancedCompounder5Y: [...YES_NO('a moderate dividend that the business can afford', 'умеренный дивиденд, который бизнесу по силам'), 'Yes is good for steady income', 'Yes - хорошо для ровного дохода'],
  capitalAccelerator10Y: [...YES_NO('a small dividend today that grows fast', 'сегодня дивиденд мал, но быстро растёт'), 'Yes suits a long wait, not income now', 'Yes подходит для долгого ожидания, а не для дохода сейчас'],
  moatProxy3Y: [...YES_NO('high profit that rivals do not eat away', 'высокая прибыль, которую не съедают конкуренты'), 'Yes is a hint of a strong business, not a proof', 'Yes - намёк на сильный бизнес, а не доказательство'],
  buyRank: ['25 stands above 10 in the list', '25 стоит в списке выше 10', 'Higher is better, use it to sort, not as a verdict', 'Выше - лучше, это для сортировки, а не приговор'],
  redFlagCount: ['0 means no weak spot among the criteria', '0 - среди критериев нет слабых мест'],
  redFlags: ['P/E -3 means a very expensive stock', 'P/E -3 - очень дорогая акция', 'The worst comes first, empty is good', 'Худшее стоит первым, пусто - хорошо'],
  buyStops: ['1 means one hard "do not buy" is on', '1 - сработало одно жёсткое «не покупать»', '0 is what you want, one stop outweighs any sum', 'Нужен 0, один стоп важнее любой суммы'],
};

const GROWN: Record<string, number> = { '3y': 3, '5y': 5, '10y': 10 };
const yearsRu = (n: number): string => (n === 3 ? '3 года' : `${n} лет`);

/** Metrics that come in families: growth, margins, price and total returns, group sums */
function familyLine(id: string): Line | null {
  let m = /^([a-zA-Z]+)Growth(3y|5y|10y)?$/.exec(id);
  if (m) {
    const n = GROWN[m[2]] ?? 1;
    const to = Math.round(100 * Math.pow(1.1, n));
    const base: [string, string] = n === 1 ? ['10 means $100 became $110 in a year', '10 - из $100 за год стало $110'] : [`10 means about 10% every year: $100 became $${to} in ${n} years`, `10 - около 10% каждый год: из $100 за ${yearsRu(n)} стало $${to}`];
    if (m[1] === 'capex') return [...base, 'Growing spending is good only when sales grow too', 'Рост затрат хорош, только если растёт и выручка'];
    if (m[1] === 'assets') return [...base, 'Growing property is good only when profit grows too', 'Рост имущества хорош, только если растёт и прибыль'];
    if (m[1] === 'debt') return [...base, 'Below 0 the debt gets smaller; debt that grows faster than profit is a risk', 'Ниже 0 долг уменьшается; долг, который растёт быстрее прибыли, - это риск'];
    return base;
  }
  m = /^[a-z]+MarginDelta(3y)?$/.exec(id);
  if (m) return m[1] ? ['3 means 20% became 23% in three years', '3 - из 20% за три года стало 23%'] : ['-2 means 20% became 18% in a year', '-2 - из 20% за год стало 18%'];
  if (/^[a-z]+Margin$/.test(id)) return ['20 means 20 cents stay of every dollar of sales', '20 - с каждого доллара выручки остаётся 20 центов'];
  if (/^perf\d*(d|w|m|q|y|Wtd|Mtd|Qtd|Ytd)?$/.test(id)) return ['-5 means $100 became $95, dividends not counted', '-5 - из $100 стало $95, без дивидендов'];
  if (/^tr\d+y$/.test(id)) return ['40 means $100 became $140, dividends reinvested', '40 - из $100 стало $140, дивиденды вложены обратно'];
  if (/^cagr\d+y$/.test(id)) return ['10 means about 10% every year, dividends reinvested', '10 - около 10% каждый год, дивиденды вложены обратно'];
  if (/Sum$/.test(id)) return ['6 from four criteria is strong, -5 is weak', '6 по четырём критериям - сильно, -5 - слабо', 'Above 0 more is good than bad, below 0 the other way round', 'Выше 0 хорошего больше, чем плохого, ниже 0 наоборот'];
  return null;
}

/** "Higher is better: from 15% is good, below 8% is weak" from the direction and the thresholds of the registry */
function directionLine(def: MetricDef): Text | null {
  const unit = def.unit === 'percent' ? '%' : '';
  const ru = (n: number): string => `${String(n).replace('.', ',')}${unit}`;
  const { good, bad } = def.thresholds ?? {};
  if (def.direction === 'higher-is-better') return T(
    `Higher is better${good !== undefined ? `: from ${good}${unit} is good` : ''}${bad !== undefined ? `, below ${bad}${unit} is weak` : ''}`,
    `Выше - лучше${good !== undefined ? `: от ${ru(good)} хорошо` : ''}${bad !== undefined ? `, ниже ${ru(bad)} слабо` : ''}`);
  if (def.direction === 'lower-is-better') return T(
    `Lower is better${good !== undefined ? `: up to ${good}${unit} is good` : ''}${bad !== undefined ? `, above ${bad}${unit} is a warning` : ''}`,
    `Ниже - лучше${good !== undefined ? `: до ${ru(good)} хорошо` : ''}${bad !== undefined ? `, выше ${ru(bad)} - предупреждение` : ''}`);
  return null;
}

const LONG_LEVELS = 170; // longer levels stay in the Guide, a tooltip is the quick one
/** A buy criterion: a real step of its ladder as the example, all its levels as the reading */
function criterionTip(def: MetricDef): ColumnTip {
  const ladder = CRITERION_LADDERS[def.id];
  const at = ladder ? ladder.bounds[1] : 0;
  const levels = criterionLevels(def.id);
  const short = (['en', 'ru'] as const).every((k) => levels[k].length <= LONG_LEVELS);
  const gives = ladder ? ladder.first - 1 : 0;
  const mark = gives > 0 ? `+${gives}` : String(gives);
  return {
    name: def.name, meaning: def.short,
    example: ladder ? T(`a value of ${at} gives ${mark}`, `значение ${at} даёт ${mark}`) : T('+2 is great, -2 is bad, a dash is no data', '+2 - отлично, -2 - плохо, прочерк - нет данных'),
    read: short ? T(`from +3 (best) to -3 (worst). ${levels.en}`, `от +3 (лучшее) до -3 (худшее). ${levels.ru}`)
      : T('from +3 (best) to -3 (worst), 0 is so-so. All levels are in the 📖 Guide', 'от +3 (лучшее) до -3 (худшее), 0 - так себе. Все уровни в 📖 Справке'),
  };
}

/** The tooltip parts of a column, null for a key nobody described (tips.test.ts keeps that list empty) */
export function columnTip(key: string): ColumnTip | null {
  if (PLAIN[key]) return PLAIN[key];
  const def = REGISTRY.byId[METRIC_OF[key] ?? key];
  if (!def) return null;
  if (BUY_CRITERION_IDS.indexOf(def.id) >= 0 || COMPOUNDER_CRITERION_IDS.indexOf(def.id) >= 0) return criterionTip(def);
  const line = LINES[def.id] ?? familyLine(def.id);
  if (!line) return null;
  const read = line[2] !== undefined && line[3] !== undefined ? T(line[2], line[3]) : directionLine(def);
  return read ? { name: def.name, meaning: def.short, example: T(line[0], line[1]), read } : null;
}

/**
 * The text of a tooltip: the head, an empty line, then its lines. The page draws the head bold; a tooltip without an empty line
 * has no head, so every plain `title` keeps working
 */
export const tipText = (head: string, lines: string[]): string => [head, '', ...lines.filter(Boolean)].join('\n');
