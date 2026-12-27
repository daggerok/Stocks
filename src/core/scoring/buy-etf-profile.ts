/// <reference lib="esnext" />
/**
 * ETF strategy badges (plan etf-strategy-enums-da4f86e6, section 5): the five closed lists, their names and tooltips, the
 * validator of the label file buy-etf-profile.json and the resolver of one ticker. The hub publishes the result as
 * api/criteria/etf-profile.json. Pure: no fs, no DOM
 *
 * - category and tags are the owner's own classification, shown as they are
 * - benchmark, weighting, taxCharacter and role are claims: verified only with an https address in `sources`, else shown with `?`
 *   (CORE_BENCHMARK is the owner's rule and needs no address)
 * - NO_K1_VERIFIED and SCHEDULE_K1 are never written in the label file: they come from buy-etf-tax.json
 */
import type { Text2 } from './buy-criteria';

export const ETF_STRATEGY_CATEGORIES = ['BROAD_INDEX', 'HIGH_YIELD_VALUE', 'DIVIDEND_GROWTH', 'DIVIDEND_ARISTOCRATS', 'LOW_VOLATILITY', 'INTERNATIONAL_EQUITY', 'CURRENCY_HEDGED', 'SECTOR_SPECIFIC', 'ENERGY_INFRASTRUCTURE', 'METALS_AND_MINERS', 'COMMODITIES', 'OPTIONS_INCOME', 'DEFINED_OUTCOME_BUFFER'] as const;
export type EtfStrategyCategory = (typeof ETF_STRATEGY_CATEGORIES)[number];
export const ETF_INDEX_BENCHMARKS = ['SP500', 'NASDAQ_100', 'DOW_JONES', 'RUSSELL_2000', 'MSCI_EAFE', 'COUNTRY_SINGLE', 'SECTOR_OR_THEMATIC', 'OTHER_INDEX', 'ACTIVE_NON_INDEXED'] as const;
export type EtfIndexBenchmark = (typeof ETF_INDEX_BENCHMARKS)[number];
export const ETF_WEIGHTING_METHODS = ['MARKET_CAP_WEIGHTED', 'EQUAL_WEIGHTED', 'DIVIDEND_YIELD_WEIGHTED', 'FUNDAMENTAL_WEIGHTED', 'VOLATILITY_WEIGHTED', 'ACTIVE_DISCRETIONARY'] as const;
export type EtfWeightingMethod = (typeof ETF_WEIGHTING_METHODS)[number];
export const ETF_TAX_FORM_PROFILES = ['FORM_1099_QUALIFIED_DIV', 'FORM_1099_MIXED_ROC_QDI', 'FORM_1099_ORDINARY_FX', 'NO_K1_VERIFIED', 'SCHEDULE_K1'] as const;
export type EtfTaxFormProfile = (typeof ETF_TAX_FORM_PROFILES)[number];
export const ETF_EXECUTION_ROLES = ['DRIP_COMPOUNDER', 'OPTIONS_WHEEL_READY', 'CORE_BENCHMARK'] as const;
export type EtfExecutionRole = (typeof ETF_EXECUTION_ROLES)[number];
/** the tax values a label may claim; the other two are derived */
export const ETF_TAX_CHARACTERS = ['FORM_1099_QUALIFIED_DIV', 'FORM_1099_MIXED_ROC_QDI', 'FORM_1099_ORDINARY_FX'] as const;
export type EtfTaxCharacter = (typeof ETF_TAX_CHARACTERS)[number];
/** an official qualified dividend share from this percent up is FORM_1099_QUALIFIED_DIV */
export const QDI_QUALIFIED_MIN = 95;

const T = (en: string, ru: string): Text2 => ({ en, ru });

export const ETF_BADGE_NAMES: Record<string, Text2> = {
  BROAD_INDEX: T('Broad index', 'Широкий индекс'),
  HIGH_YIELD_VALUE: T('High-yield value', 'Высокая доходность'),
  DIVIDEND_GROWTH: T('Dividend growth', 'Рост дивидендов'),
  DIVIDEND_ARISTOCRATS: T('Aristocrats', 'Аристократы'),
  LOW_VOLATILITY: T('Low volatility', 'Низкая волатильность'),
  INTERNATIONAL_EQUITY: T('International', 'Международные'),
  CURRENCY_HEDGED: T('Currency-hedged', 'Валютный хедж'),
  SECTOR_SPECIFIC: T('Sector', 'Сектор'),
  ENERGY_INFRASTRUCTURE: T('Energy infrastructure', 'Энергоинфраструктура'),
  METALS_AND_MINERS: T('Metals and miners', 'Металлы и добытчики'),
  COMMODITIES: T('Commodities', 'Сырьё'),
  OPTIONS_INCOME: T('Options income', 'Опционный доход'),
  DEFINED_OUTCOME_BUFFER: T('Buffer', 'Буфер'),
  SP500: T('S&P 500', 'S&P 500'),
  NASDAQ_100: T('Nasdaq-100', 'Nasdaq-100'),
  DOW_JONES: T('Dow Jones', 'Dow Jones'),
  RUSSELL_2000: T('Russell 2000', 'Russell 2000'),
  MSCI_EAFE: T('MSCI EAFE', 'MSCI EAFE'),
  COUNTRY_SINGLE: T('Single country', 'Одна страна'),
  SECTOR_OR_THEMATIC: T('Sector or theme', 'Сектор или тема'),
  OTHER_INDEX: T('Other index', 'Другой индекс'),
  ACTIVE_NON_INDEXED: T('Active, no index', 'Активный, без индекса'),
  MARKET_CAP_WEIGHTED: T('Cap-weighted', 'По капитализации'),
  EQUAL_WEIGHTED: T('Equal-weighted', 'Равные веса'),
  DIVIDEND_YIELD_WEIGHTED: T('Yield-weighted', 'По доходности'),
  FUNDAMENTAL_WEIGHTED: T('Fundamental', 'Фундаментальные веса'),
  VOLATILITY_WEIGHTED: T('Volatility-weighted', 'По волатильности'),
  ACTIVE_DISCRETIONARY: T('Active', 'Активные веса'),
  FORM_1099_QUALIFIED_DIV: T('1099 QDI', '1099 QDI'),
  FORM_1099_MIXED_ROC_QDI: T('1099 ROC + QDI', '1099 ROC + QDI'),
  FORM_1099_ORDINARY_FX: T('1099 ordinary', '1099 обычный доход'),
  NO_K1_VERIFIED: T('1099-Only', 'Только 1099'),
  SCHEDULE_K1: T('K-1', 'K-1'),
  DRIP_COMPOUNDER: T('DRIP', 'DRIP'),
  OPTIONS_WHEEL_READY: T('Options wheel', 'Опционное колесо'),
  CORE_BENCHMARK: T('Core', 'Ядро'),
};

/** only these ids carry a tooltip */
export const ETF_BADGE_TIPS: Record<string, Text2> = {
  OTHER_INDEX: T(
    'The fund follows an index that is none of the listed ones, its name is in the source. Example: SCHD and VIG. How to use: read the index name and its rules in the fund prospectus before you compare the fund with an S&P 500 one',
    'Фонд повторяет индекс, которого нет среди перечисленных, его название есть в источнике. Пример: SCHD и VIG. Как использовать: прочитайте название индекса и его правила в проспекте фонда, прежде чем сравнивать фонд с фондом на S&P 500'),
  FORM_1099_QUALIFIED_DIV: T('Form 1099; 95% or more of the dividends qualified', 'Форма 1099; квалифицированных дивидендов 95% и больше'),
  FORM_1099_MIXED_ROC_QDI: T('Form 1099; part return of capital, part qualified dividends', 'Форма 1099; часть возврат капитала, часть квалифицированные дивиденды'),
  FORM_1099_ORDINARY_FX: T('Form 1099; mostly ordinary income', 'Форма 1099; в основном обычный доход'),
  NO_K1_VERIFIED: T(
    'Checked: on the SEC list of registered fund series (the 1940 Act), reports on Form 1099, no Schedule K-1',
    'Проверено: есть в списке SEC зарегистрированных серий фондов (закон 1940 года), отчитывается по форме 1099, без Schedule K-1'),
  SCHEDULE_K1: T(
    'The fund sends a Schedule K-1 tax form instead of a 1099. Example: the oil fund USO. How to use: check this before you buy, the form comes late and complicates the tax return',
    'Фонд присылает налоговую форму Schedule K-1 вместо 1099. Пример: нефтяной фонд USO. Как использовать: проверьте это до покупки, форма приходит поздно и усложняет декларацию'),
  DRIP_COMPOUNDER: T('Buy and reinvest; its options are not used', 'Покупать и реинвестировать; опционы по нему не используются'),
  OPTIONS_WHEEL_READY: T('Liquid options: covered calls and cash-secured puts', 'Ликвидные опционы: covered call и cash-secured put'),
  CORE_BENCHMARK: T('The core holding the others are compared with', 'Ядро портфеля, с ним сравниваются остальные'),
};

export type EtfProfileField = 'benchmark' | 'weighting' | 'taxCharacter' | 'role';
export type EtfProfileEntry = { category: EtfStrategyCategory; tags?: EtfStrategyCategory[]; benchmark?: EtfIndexBenchmark; weighting?: EtfWeightingMethod; taxCharacter?: EtfTaxCharacter; role?: EtfExecutionRole; sources?: Partial<Record<EtfProfileField, string>> };
export type EtfProfileFile = Record<string, EtfProfileEntry>;
export type EtfBadge = { id: string; verified: boolean };
export type EtfProfile = { ticker: string; category: EtfStrategyCategory; tags: EtfStrategyCategory[]; benchmark: EtfBadge | null; weighting: EtfBadge | null; tax: EtfBadge[]; role: EtfBadge | null };
export type EtfTaxEntry = { taxForm: string; status: string; source?: string };
export type EtfEnumName = 'category' | 'benchmark' | 'weighting' | 'tax' | 'role';
export type EtfProfileSnapshot = { schemaVersion: number; generatedAt: string; enums: Record<EtfEnumName, Array<{ id: string; name: Text2; tip: Text2 | null }>>; fields: string[]; rows: unknown[][] };

export const ETF_PROFILE_SCHEMA_VERSION = 1;
export const ETF_PROFILE_MAX_BYTES = 262144;
export const ETF_PROFILE_FIELDS: string[] = ['ticker', 'category', 'tags', 'benchmark', 'benchmarkVerified', 'weighting', 'weightingVerified', 'tax', 'taxVerified', 'role', 'roleVerified'];

const CLAIMS: Array<[EtfProfileField, readonly string[]]> = [
  ['benchmark', ETF_INDEX_BENCHMARKS], ['weighting', ETF_WEIGHTING_METHODS], ['taxCharacter', ETF_TAX_CHARACTERS], ['role', ETF_EXECUTION_ROLES],
];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isOneOf = (list: readonly string[], v: unknown): boolean => typeof v === 'string' && list.indexOf(v) >= 0;

/** every problem of a label file as one text line; [] = valid */
export function validateEtfProfiles(file: unknown): string[] {
  if (!isObject(file)) return ['the label file is not an object'];
  const out: string[] = [];
  for (const [ticker, entry] of Object.entries(file)) {
    const bad = (field: string, text: string) => out.push(`${ticker}: ${field} ${text}`);
    if (!/^[A-Z0-9-]{1,10}$/.test(ticker)) bad('ticker', 'is not a ticker');
    if (!isObject(entry)) {
      bad('entry', 'is not an object');
      continue;
    }
    if (!isOneOf(ETF_STRATEGY_CATEGORIES, entry.category)) bad('category', `is missing or unknown: ${JSON.stringify(entry.category)}`);
    if (entry.tags !== undefined && !Array.isArray(entry.tags)) bad('tags', 'is not a list');
    const tags: unknown[] = Array.isArray(entry.tags) ? entry.tags : [];
    tags.forEach((tag, i) => {
      if (!isOneOf(ETF_STRATEGY_CATEGORIES, tag)) bad('tags', `has an unknown id: ${JSON.stringify(tag)}`);
      else if (tag === entry.category) bad('tags', `repeats the category: ${String(tag)}`);
      else if (tags.indexOf(tag) < i) bad('tags', `names an id twice: ${String(tag)}`);
    });
    for (const [field, list] of CLAIMS) {
      if (entry[field] !== undefined && !isOneOf(list, entry[field])) bad(field, `has an unknown id: ${JSON.stringify(entry[field])}`);
    }
    if (entry.sources === undefined) continue;
    if (!isObject(entry.sources)) {
      bad('sources', 'is not an object');
      continue;
    }
    for (const [key, url] of Object.entries(entry.sources)) {
      if (!CLAIMS.some(([field]) => field === key)) bad(`sources.${key}`, 'is not a claim field');
      else if (entry[key] === undefined) bad(`sources.${key}`, 'has no value to prove');
      if (typeof url !== 'string' || !url.startsWith('https://')) bad(`sources.${key}`, 'is not an https address');
    }
  }
  return out;
}

export function resolveEtfProfile(ticker: string, entry: EtfProfileEntry | undefined, tax: EtfTaxEntry | undefined, qdiOfficial: number | null): EtfProfile | null {
  if (!entry) return null;
  const sourced = (field: EtfProfileField) => typeof entry.sources?.[field] === 'string';
  const claim = (field: EtfProfileField): EtfBadge | null => {
    const id = entry[field];
    return id ? { id, verified: sourced(field) } : null;
  };
  const taxBadges: EtfBadge[] = [];
  // a K-1 fund sends no 1099, so no FORM_1099 value goes with it
  if (tax?.taxForm === 'k1') taxBadges.push({ id: 'SCHEDULE_K1', verified: tax.status === 'verified' });
  else {
    if (tax?.taxForm === '1099' && tax.status === 'verified') taxBadges.push({ id: 'NO_K1_VERIFIED', verified: true });
    if (qdiOfficial !== null && qdiOfficial >= QDI_QUALIFIED_MIN) taxBadges.push({ id: 'FORM_1099_QUALIFIED_DIV', verified: true });
    // an official share under the limit contradicts a QUALIFIED_DIV label, so it shows nothing
    else if (entry.taxCharacter && !(entry.taxCharacter === 'FORM_1099_QUALIFIED_DIV' && qdiOfficial !== null)) {
      taxBadges.push({ id: entry.taxCharacter, verified: sourced('taxCharacter') });
    }
  }
  return {
    ticker,
    category: entry.category,
    tags: ETF_STRATEGY_CATEGORIES.filter((c) => c !== entry.category && !!entry.tags && entry.tags.indexOf(c) >= 0),
    benchmark: claim('benchmark'),
    weighting: claim('weighting'),
    tax: taxBadges,
    role: entry.role === 'CORE_BENCHMARK' ? { id: entry.role, verified: true } : claim('role'),
  };
}

export function buildEtfProfiles(file: EtfProfileFile, tax: Record<string, EtfTaxEntry>, qdi: Record<string, number>, now: string): EtfProfileSnapshot {
  const list = (ids: readonly string[]) => ids.map((id) => ({ id, name: ETF_BADGE_NAMES[id], tip: ETF_BADGE_TIPS[id] ?? null }));
  const rows: unknown[][] = [];
  for (const ticker of Object.keys(file).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    const p = resolveEtfProfile(ticker, file[ticker], tax[ticker], typeof qdi[ticker] === 'number' ? qdi[ticker] : null);
    if (!p) continue;
    rows.push([
      ticker, p.category, p.tags, p.benchmark?.id ?? null, p.benchmark?.verified ?? false, p.weighting?.id ?? null, p.weighting?.verified ?? false,
      p.tax.map((b) => b.id), p.tax.map((b) => b.verified), p.role?.id ?? null, p.role?.verified ?? false,
    ]);
  }
  return {
    schemaVersion: ETF_PROFILE_SCHEMA_VERSION,
    generatedAt: now,
    enums: {
      category: list(ETF_STRATEGY_CATEGORIES), benchmark: list(ETF_INDEX_BENCHMARKS), weighting: list(ETF_WEIGHTING_METHODS),
      tax: list(ETF_TAX_FORM_PROFILES), role: list(ETF_EXECUTION_ROLES),
    },
    fields: ETF_PROFILE_FIELDS,
    rows,
  };
}

/** the file text: head, then one row a line, as criteriaText of buy-snapshot.ts writes; throws above ETF_PROFILE_MAX_BYTES */
export function etfProfilesText(s: EtfProfileSnapshot): string {
  const j = (v: unknown) => JSON.stringify(v);
  const rows = s.rows.length ? `[\n${s.rows.map((r) => j(r)).join(',\n')}\n]` : '[]';
  const text = `{"schemaVersion": ${s.schemaVersion}, "generatedAt": ${j(s.generatedAt)},\n"enums": ${j(s.enums)},\n"fields": ${j(s.fields)},\n"rows": ${rows}\n}\n`;
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > ETF_PROFILE_MAX_BYTES) throw new Error(`etf-profile.json is ${bytes} bytes, above the budget of ${ETF_PROFILE_MAX_BYTES}`);
  return text;
}
