/// <reference lib="esnext" />
/** Types of the sector P/E core. Dates are `YYYY-MM-DD` strings, money is in dollars, percents are 0-100 */

export type Localized = { en: string; ru: string };
export type Provider = 'spdr' | 'invesco';
export type GroupDef = { id: string; provider: Provider; fund: string; name: Localized };

export type SectorsConfig = {
  schemaVersion: number;
  method: number;
  lagQuarterDays: number;
  lagAnnualDays: number;
  quarterGapDays: [number, number];
  ttmMaxAgeDays: number;
  annualMaxAgeDays: number;
  sharesRatioClamp: [number, number];
  minCoverage: number;
  cheapPct: number;
  expensivePct: number;
  percentileWindowYears: number;
  minPointsForPercentile: number;
  earningsBadgePct: [number, number];
  forwardMinWeeksForChange: number;
  forwardMinWeeksForPercentile: number;
  weeklyKeep: number;
  weeklyFreezeTimeNy: string;
  yahooDisagreePct: number;
  drawdownStepPct: number;
  lookbacks: string[];
  lookbackMaxDriftDays: number;
  changePeriods: string[];
  backfillQuarterFrom: string;
  backfillAnnualFrom: string;
  topMembers: number;
  indexes: GroupDef[];
  sectors: GroupDef[];
  reasons: Record<string, string>;
};

/** One row of a holdings page of a brand feed */
export type HoldingRow = Record<string, string | undefined>;

/** Tickers per group id (config `indexes` and `sectors`), in the order of the fund's holdings (largest first) */
export type Membership = { asOf: string | null; groups: Record<string, string[]> };

export type Close = { d: string; c: number };

/** Column arrays of the SEC layer, newest first, as `fundamentals.sec.quarters` and `.fy` of a company `meta.json` */
export type SecSeries = {
  end: string[];
  period?: Array<string | null>;
  filed?: Array<string | null>;
  netIncome: Array<number | null>;
  sharesDiluted?: Array<number | null>;
};

/** A Yahoo fiscal year of `fundamentals.annual`, newest first */
export type AnnualRow = { end?: string | null; netIncome?: number | null; eps?: number | null };

export type SectorCompany = {
  ticker: string;
  cik: number | null;
  /** date of `cap`, `pe` and `forwardPe` */
  asOf: string;
  cap: number | null;
  pe: number | null;
  forwardPe: number | null;
  quarters: SecSeries | null;
  fy: SecSeries | null;
  annual: AnnualRow[];
  /** split adjusted closes, oldest first */
  closes: Close[];
  /** closes before `date` were divided by `ratio` for a spin-off (`priceBasis` of the SEC layer) */
  priceBasis?: Array<{ date: string; ratio: number }>;
};

export type Basis = 'quarter' | 'annual';
export type EarningsSource = Basis;
export type Ttm = { netIncome: number; basis: Basis; end: string };

/** A stored point of a group. Frozen once written: nothing in it depends on later data */
export type SectorPoint = {
  date: string;
  /** null = "n/m": the summed earnings are zero or negative */
  pe: number | null;
  earningsYield: number | null;
  /** recorded on the day only, never rebuilt */
  forwardPe: number | null;
  /** share of the group's market cap whose earnings are counted, 0-1 */
  coverage: number;
  basis: Basis;
  /** `then` = the members of that day, `today` = computed later with the members of the day it was computed */
  membership: 'then' | 'today';
  method: number;
  /** companies counted */
  n: number;
  /** companies with a market cap on that day */
  members: number;
  cap: number;
  netIncome: number;
};

export type Contributor = { ticker: string; cap: number; weight: number; netIncome: number | null; pe: number | null; source: EarningsSource | null };

export type Aggregate = {
  point: SectorPoint;
  capAll: number;
  sources: Record<EarningsSource, number>;
  /** counted companies whose past cap has no share count correction */
  sharesUnadjusted: number;
  top: Contributor[];
  forwardCoverage: number;
};

export type Verdict = 'cheap' | 'normal' | 'expensive';
export type Percentile = {
  /** `short` = fewer usable points than `minPointsForPercentile`, `none` = the anchor itself is not usable */
  status: 'ok' | 'short' | 'none';
  /** 0 = the cheapest of the window, 100 = the most expensive */
  value: number | null;
  verdict: Verdict | null;
  n: number;
  from: string | null;
  /** share of the window's points on the annual basis, 0-1 */
  annualShare: number;
};
export type Range = { min: number; median: number; max: number; n: number; from: string; to: string };
export type EarningsBadge = { growth1y: number | null; growth3y: number | null; percentile: number | null; badge: 'peak' | 'depressed' | null };
export type Lookback = { period: string; target: string; exact: boolean; point: SectorPoint };
export type Split = {
  from: string;
  to: string;
  /** P/E change in percent, null when either side has no P/E */
  peChangePct: number | null;
  priceChangePct: number | null;
  earningsChangePct: number | null;
  /** log parts of the P/E change: pricePart + earningsPart = ln(pe to / pe from) */
  pricePart: number | null;
  earningsPart: number | null;
};
/** A group against an index: relative P/E = group P/E / index P/E on the same date, ranked in the group's own history of that ratio */
export type Relative = {
  /** null when either side has no P/E or the index has no point on the anchor's date */
  ratio: number | null;
  /** 0 = the cheapest against the index in the window, 100 = the most expensive */
  percentile: Percentile;
  /** the ratio at every lookback of the config, null where either side has no covered point with a P/E on that date */
  points: Record<string, number | null>;
};
export type ForwardSignal = { weeks: number; changePct: number | null; percentile: number | null };

/** Everything the page shows for one group at one anchor date, from the stored rows up to that date only */
export type View = {
  anchor: SectorPoint;
  percentile: Percentile;
  range: Range | null;
  earnings: EarningsBadge;
  points: Record<string, Lookback | null>;
  changes: Record<string, Split | null>;
  forward: ForwardSignal;
  /** by index id; empty without benchmarks */
  relative: Record<string, Relative>;
};

export type Drawdown = { high: number; highDate: string; last: number; lastDate: string; pct: number; rungs: number[]; reached: number | null };

export type GroupNow = SectorPoint & {
  forwardCoverage: number;
  /** counted companies by where their earnings come from; `yahoo` only in a document of method 3 or older */
  sources: Record<EarningsSource, number> & { yahoo?: number };
  sharesUnadjusted: number;
  top: Contributor[];
  percentile: Percentile;
  earnings: EarningsBadge;
  changes: Record<string, Split | null>;
  forward: ForwardSignal;
  /** against every index of the config but itself, by index id */
  relative: Record<string, Relative>;
  drawdown?: Drawdown;
};

export type GroupDoc = {
  id: string;
  name: Localized;
  now: GroupNow;
  points: Record<string, Lookback | null>;
  range: Range | null;
  monthly: SectorPoint[];
  weekly: SectorPoint[];
  /** index groups only: the drawdown at the end of every stored month the price history reaches, by YYYY-MM */
  drawdownByMonth?: Record<string, Drawdown>;
};

export type SectorsDoc = {
  schemaVersion: number;
  method: number;
  asOf: string;
  config: Omit<SectorsConfig, 'reasons'>;
  membership: Membership;
  indexes: Record<string, GroupDoc>;
  sectors: Record<string, GroupDoc>;
  diagnostics: { missing: string[]; unclassified: string[]; yahooDisagree: string[] };
};
