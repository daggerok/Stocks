import type { ParsedChart } from './update-data';
import { rateAt, type FxSeries } from './sec/fx';

/**
 * Since 2025 Yahoo's chart carries no new dividends for a group of Japanese, Korean and other ADRs (TM, SONY, MUFG: the last one is
 * of 2025-03-31), so their yield read 0. The chart of the home share still has them. One ADR stands for a number of home shares;
 * that number is measured from the two price series, not typed in, and matched the older dividends of all 18 pairs (2026-12-24)
 */
export const HOME_LISTING: Record<string, { symbol: string; currency: string }> = {
  SMFG: { symbol: '8316.T', currency: 'JPY' }, MFG: { symbol: '8411.T', currency: 'JPY' }, MUFG: { symbol: '8306.T', currency: 'JPY' },
  TAK: { symbol: '4502.T', currency: 'JPY' }, TM: { symbol: '7203.T', currency: 'JPY' }, HMC: { symbol: '7267.T', currency: 'JPY' },
  IX: { symbol: '8591.T', currency: 'JPY' }, NMR: { symbol: '8604.T', currency: 'JPY' }, SONY: { symbol: '6758.T', currency: 'JPY' },
  KB: { symbol: '105560.KS', currency: 'KRW' }, SKM: { symbol: '017670.KS', currency: 'KRW' }, SHG: { symbol: '055550.KS', currency: 'KRW' },
  KEP: { symbol: '015760.KS', currency: 'KRW' }, PKX: { symbol: '005490.KS', currency: 'KRW' }, KT: { symbol: '030200.KS', currency: 'KRW' },
  WF: { symbol: '316140.KS', currency: 'KRW' }, HDB: { symbol: 'HDFCBANK.NS', currency: 'INR' }, NOK: { symbol: 'NOKIA.HE', currency: 'EUR' },
};

const RATIO_DAYS = 120; // common trading days the ratio is the median of
const MIN_COMMON_DAYS = 20;
const MAX_SPREAD = 1.25; // highest over lowest daily ratio; more means another share or a split one side has not adjusted yet
const SAME_DIVIDEND_DAYS = 45; // the two ex-dates of one dividend are at most this far apart (HDB in 2025)

type Chart = Pick<ParsedChart, 'days' | 'dividends'>;
const dayOf = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/** Home shares per ADR over the last common days; null when the two series do not move together */
export function sharesPerAdr(adr: Chart['days'], home: Chart['days'], fx: FxSeries): number | null {
  const closes = new Map(home.map((d) => [d.date, d.close]));
  const ratios = adr.filter((d) => closes.has(d.date)).slice(-RATIO_DAYS)
    .flatMap((d) => { const rate = rateAt(fx.points, d.date); return rate ? [d.close / (closes.get(d.date)! * rate)] : []; }).sort((a, b) => a - b);
  if (ratios.length < MIN_COMMON_DAYS || ratios[ratios.length - 1] / ratios[0] > MAX_SPREAD) return null;
  return ratios[Math.floor(ratios.length / 2)];
}

/** The ADR's dividends plus the home ones after its last, in USD per ADR; Yahoo's own ADR dividends always win */
export function withHomeDividends(adr: Chart, home: Chart, fx: FxSeries): Chart['dividends'] {
  const ratio = sharesPerAdr(adr.days, home.days, fx);
  if (ratio === null || !adr.days.length) return adr.dividends;
  const last = adr.dividends.length ? adr.dividends[adr.dividends.length - 1].date : adr.days[0].date;
  const until = adr.days[adr.days.length - 1].date;
  const added = home.dividends.filter((d) => d.date <= until && dayOf(d.date) - dayOf(last) > SAME_DIVIDEND_DAYS).flatMap((d) => {
    const rate = rateAt(fx.points, d.date);
    return rate ? [{ date: d.date, amount: Math.round(d.amount * rate * ratio * 1e4) / 1e4 }] : [];
  });
  return added.length ? adr.dividends.concat(added) : adr.dividends;
}
