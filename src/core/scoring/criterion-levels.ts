/// <reference lib="esnext" />
/**
 * The levels of every buy criterion in words, for the Guide and the column tooltips: "+3 up to 10, ... -3 above 50". The numbers
 * come from the ladders of buy-criteria.ts; the criteria judged by code instead of one ladder are written out here and checked
 * against scoreStock in criterion-levels.test.ts. Pure: no DOM
 */
import { BUY_CONFIG, CRITERION_LADDERS, LADDERS, type Levels, type Text2 } from './buy-criteria';
import { EXPENSIVE_BOUNDS, OWN_HISTORY_DEFAULTS, OWN_HISTORY_WINDOW } from './own-history';

const T = (en: string, ru: string): Text2 => ({ en, ru });
const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** A ladder in words, best first */
export function levelsWords(l: Levels): Text2 {
  const last = l.bounds[l.bounds.length - 1];
  const line = (upTo: string, above: string) => l.bounds.map((b, i) => `${signed(l.first - i)} ${upTo} ${b}`).concat(`${signed(l.rest)} ${above} ${last}`).join(', ');
  return l.dir === 'low' ? T(line('up to', 'above'), line('до', 'выше')) : T(line('from', 'below'), line('от', 'ниже'));
}

const join = (parts: Array<[Text2 | null, Text2]>): Text2 => {
  const text = (k: 'en' | 'ru') => parts.map(([who, what]) => (who ? `${who[k]}: ${what[k]}` : what[k])).join('; ');
  return T(text('en'), text('ru'));
};
/** The ladder of most stocks, then the one of the slow, debt-heavy types */
const twoLadders = (most: Levels, heavy: Levels, who: Text2, extra: Array<[Text2 | null, Text2]> = []): Text2 =>
  join([[T('most stocks', 'большинство акций'), levelsWords(most)], [who, levelsWords(heavy)], ...extra]);
const HEAVY = T('REITs, regulated utilities and midstream', 'REIT, регулируемые коммунальные и мидстрим');

const r = OWN_HISTORY_DEFAULTS;
const own = (kinds: string): Text2 => T(
  `+2 ${kinds} up to ${EXPENSIVE_BOUNDS.pe}; +1 above it, but the multiple falls ${-r.deratingTrendMax}% a year or more, is in the lower ${r.deratingPctMax}% of its own months and the business grows ${r.growthMin}% a year or more; 0 above ${EXPENSIVE_BOUNDS.pe} in ${r.alwaysShareMin}% of its months or more and at most ${r.alwaysVsMedianMax} times its own median; -1 above it and none of these cases; -3 at ${r.rejectVsMedianMin} times its own median or more and higher than in ${r.rejectPctMin}% of its months or more. The months are the last ${OWN_HISTORY_WINDOW.years} years, at least ${OWN_HISTORY_WINDOW.minMonths} of them`,
  `+2 ${kinds} до ${EXPENSIVE_BOUNDS.pe}; +1 выше, но мультипликатор падает на ${-r.deratingTrendMax}% в год и больше, он в нижних ${r.deratingPctMax}% своих месяцев, а бизнес растёт от ${r.growthMin}% в год; 0 выше ${EXPENSIVE_BOUNDS.pe} в ${r.alwaysShareMin}% своих месяцев и больше и не дороже ${r.alwaysVsMedianMax} своей медианы; -1 выше и ни один из этих случаев; -3 от ${r.rejectVsMedianMin} своей медианы и дороже, чем в ${r.rejectPctMin}% своих месяцев и больше. Месяцы - последние ${OWN_HISTORY_WINDOW.years} лет, не меньше ${OWN_HISTORY_WINDOW.minMonths}`,
);
const marginCap = T('a fall of more than 3 points over 10 years allows -1 at most', 'падение больше 3 пунктов за 10 лет даёт не выше -1');

/** What one ladder does not say: criteria judged by their own rule, by business type or with a cap */
const SPECIAL: Record<string, Text2> = {
  cPe: join([[null, levelsWords(CRITERION_LADDERS.cPe as Levels)], [null, T('a loss gives -3', 'убыток даёт -3')]]),
  cPFcf: join([[null, levelsWords(CRITERION_LADDERS.cPFcf as Levels)], [null, T('no positive free cash flow gives -3', 'неположительный свободный поток даёт -3')]]),
  cRoic: join([[null, levelsWords(CRITERION_LADDERS.cRoic as Levels)], [null, T(`these are the levels of the bar ${BUY_CONFIG.roicHurdle}, they move with the ROIC bar in Settings`, `это уровни при планке ${BUY_CONFIG.roicHurdle}, они сдвигаются вместе с планкой ROIC в настройках`)]]),
  cRoe: join([[null, levelsWords(CRITERION_LADDERS.cRoe as Levels)], [null, T('with debt to equity above 2 it is +1 at most', 'при долге к капиталу выше 2 не больше +1')]]),
  cGrossMarginTrend5Y: join([[T('change in points', 'изменение в пунктах'), levelsWords(CRITERION_LADDERS.cGrossMarginTrend5Y as Levels)], [null, marginCap]]),
  cOperatingMarginTrend5Y: join([[T('change in points', 'изменение в пунктах'), levelsWords(CRITERION_LADDERS.cOperatingMarginTrend5Y as Levels)], [null, marginCap]]),
  cSteadyGrowth1Y3Y5Y: T('+2 all three from 3% a year, +1 none below 0, -1 one of them below 0, -2 two or three below 0', '+2 все три от 3% в год, +1 ни один не ниже 0, -1 один ниже 0, -2 два или три ниже 0'),
  cYield: T('+2 from 2% to 4%, +1 above 4% to 6% and from 1.25% to 2%, 0 from 0.7% to 1.25%, -1 below 0.7% and above 6% to 8%, -2 above 8%', '+2 от 2% до 4%, +1 выше 4% до 6% и от 1,25% до 2%, 0 от 0,7% до 1,25%, -1 ниже 0,7% и выше 6% до 8%, -2 выше 8%'),
  cNoCut5Y: T('+1 no cut, -2 a cut, which is also a stop', '+1 снижения не было, -2 снижение было, это ещё и стоп'),
  cDivCover: join([
    [T('payout from free cash flow, most stocks, %', 'выплата от свободного потока, большинство акций, %'), levelsWords(LADDERS.cover)],
    [T('REITs, payout from FFO, %', 'REIT, выплата от FFO, %'), levelsWords(LADDERS.coverReit)],
    [T('banks, insurers, regulated utilities and BDCs, payout from profit, %', 'банки, страховщики, регулируемые коммунальные и BDC, выплата от прибыли, %'), levelsWords(LADDERS.coverProfit)],
    [null, T('a dividend paid without positive free cash flow gives -3', 'дивиденд без положительного свободного потока даёт -3')],
  ]),
  cFcfTrend3Y5Y: T('+2 both from 5% a year, +1 none below 0, -1 one of them below 0, -2 both below 0', '+2 оба от 5% в год, +1 ни один не ниже 0, -1 один ниже 0, -2 оба ниже 0'),
  cDebtToEquity: twoLadders(LADDERS.debt, LADDERS.debtHeavy, HEAVY),
  cNetDebtToEbitda: twoLadders(LADDERS.netDebt, LADDERS.netDebtHeavy, T('REITs, regulated utilities, midstream and telecom', 'REIT, регулируемые коммунальные, мидстрим и телеком')),
  cInterestCoverage: twoLadders(LADDERS.interest, LADDERS.interestHeavy, HEAVY, [[null, T('no debt gives +3', 'без долга +3')]]),
  cCreditProxy: T('+2 profit covers interest 10 times or more and net debt is up to 1.5 EBITDA, +1 from 4 times and up to 3, 0 from 2.5 times and up to 4, -1 from 1.5 times, -2 below 1.5 times; when net debt is unknown: +1 from 10 times, 0 from 4, -1 from 2.5, -2 below 2.5', '+2 прибыль покрывает проценты от 10 раз, а чистый долг до 1,5 EBITDA, +1 от 4 раз и до 3, 0 от 2,5 раза и до 4, -1 от 1,5 раза, -2 ниже 1,5 раза; если чистый долг неизвестен: +1 от 10 раз, 0 от 4, -1 от 2,5, -2 ниже 2,5'),
  cCreditRating: T('none yet, the data has no ratings, so the column is empty', 'пока нет, в данных нет рейтингов, поэтому колонка пуста'),
  cMoat: T('+3 monopoly, +2 duopoly, +1 oligopoly, 0 none; a stock without a tag has no data', '+3 монополия, +2 дуополия, +1 олигополия, 0 нет рва; у акции без метки нет данных'),
  cOwnHistoryPe10Y: own('P/E'),
  cOwnHistoryPFcf10Y: own('P/FCF'),
  cOwnHistory10Y: own('P/E, P/FCF'),
};

/** The levels of a criterion in both languages; every id of STOCK_DEFS and COMPOUNDER_DEFS has them */
export function criterionLevels(id: string): Text2 {
  const ladder = CRITERION_LADDERS[id];
  const words = SPECIAL[id] ?? (ladder ? levelsWords(ladder) : null);
  if (!words) throw new Error(`buy criterion without levels: ${id}`);
  return words;
}
