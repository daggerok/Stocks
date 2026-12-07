/// <reference lib="esnext" />
/** Checks of `config.json`: every key has a reason, periods parse, bands are ordered. An empty list means the config is usable */
import { parsePeriod } from './dates';
import type { SectorsConfig } from './types';

export function validateSectorsConfig(config: SectorsConfig): string[] {
  const errors: string[] = [];
  const reasons = config.reasons ?? {};
  for (const key of Object.keys(config)) if (key !== 'reasons' && !reasons[key]) errors.push(`${key}: no reason`);
  for (const key of Object.keys(reasons)) if (!(key in config)) errors.push(`reasons.${key}: no such key`);
  for (const period of (config.lookbacks ?? []).concat(config.changePeriods ?? [])) if (!parsePeriod(period)) errors.push(`${period}: not a period (<n>M, <n>Q or <n>Y)`);
  if (!(config.cheapPct < config.expensivePct)) errors.push('cheapPct must be below expensivePct');
  if (!(config.earningsBadgePct[0] < config.earningsBadgePct[1])) errors.push('earningsBadgePct must be ordered');
  if (!(config.sharesRatioClamp[0] < 1 && config.sharesRatioClamp[1] > 1)) errors.push('sharesRatioClamp must contain 1');
  if (!(config.minCoverage > 0 && config.minCoverage <= 1)) errors.push('minCoverage must be in (0, 1]');
  if (!/^\d{4}-\d{2}$/.test(config.backfillQuarterFrom) || !/^\d{4}-\d{2}$/.test(config.backfillAnnualFrom) || config.backfillAnnualFrom > config.backfillQuarterFrom) errors.push('backfill months must be YYYY-MM, annual first');
  if (!/^\d{2}:\d{2}$/.test(config.weeklyFreezeTimeNy)) errors.push('weeklyFreezeTimeNy must be HH:mm');
  const ids: Record<string, true> = {};
  for (const def of (config.indexes ?? []).concat(config.sectors ?? [])) {
    if (ids[def.id]) errors.push(`${def.id}: duplicate group id`);
    ids[def.id] = true;
    if (!def.fund || !def.name || !def.name.en || !def.name.ru) errors.push(`${def.id}: fund and both names are required`);
  }
  if (!ids.sp500) errors.push('the sp500 index is required (sector members are checked against it)');
  return errors;
}
