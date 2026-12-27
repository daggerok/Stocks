/// <reference types="bun" />
/**
 * @file The state of the page: DOM references, the choices of the user, the catalog store and the variables several modules share (`app`)
 */
import { ScreenerRow, Universe, CompoundersRows } from '../core/screener';
import { ClearFiltersPill } from '../core/clear-filters/pill';
import { OwnSet } from '../core/columns/sets';
import { SimilarConfig, SimilarContext, SimilarResult } from '../core/similar';
import { PricePeriod, StatementsView, TvInterval } from '../core/ticker';
import { createTvView } from '../core/ticker-page/tv-view';
import { ScoringConfig, ScoringResult, AppliedScores } from '../core/scoring';
import { buyConfigOf, RuleValues } from '../core/scoring/buy-settings';
import { SignalsDoc } from '../core/signals';
import { Choices, MembersFilter, parseChoices, SectorsDoc } from '../core/sectors';
import { ActiveTab, SortDirection, DEFAULT_STALE_DAYS } from './constants';
import { ColType } from '../filter-engine';
import { CatalogColumn } from './columns';

// =========================================================================
// 2. DOM references, application state & compact catalog store
// =========================================================================

function byId(id: string): any {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element;
}

export const el = {
  themeToggle: byId('theme-toggle'),
  tickerCount: byId('ticker-count'),
  subtitle: byId('app-subtitle'),
  loadWarning: byId('load-warning'),
  searchInput: byId('search-input'),
  searchClearBtn: byId('search-clear-btn'),
  searchSuggest: byId('search-suggest'),
  tabsBar: byId('tabs-bar'),
  selectedTabsPanel: byId('selected-tabs-panel'),
  selectedTabsBar: byId('selected-tabs-bar'),
  copyBtn: byId('copy-btn'),
  exportCsvBtn: byId('export-csv-btn'),
  exportTxtBtn: byId('export-txt-btn'),
  resetBtn: byId('reset-btn'),
  blacklistBtn: byId('blacklist-btn'),
  blacklistPanel: byId('blacklist-panel'),
  blacklistInput: byId('blacklist-input'),
  blacklistAddBtn: byId('blacklist-add-btn'),
  blacklistClearBtn: byId('blacklist-clear-btn'),
  blacklistChips: byId('blacklist-chips'),
  blacklistEmpty: byId('blacklist-empty'),
  exchangeBtn: byId('exchange-btn'),
  exchangePanel: byId('exchange-panel'),
  exchangeSummary: byId('exchange-summary'),
  exchangeBadge: byId('exchange-badge'),
  sectorBtn: byId('sector-btn'),
  sectorPanel: byId('sector-panel'),
  sectorSummary: byId('sector-summary'),
  sectorBadge: byId('sector-badge'),
  columnsBtn: byId('columns-btn'),
  columnsPanel: byId('columns-panel'),
  columnsSummary: byId('columns-summary'),
  columnsBadge: byId('columns-badge'),
  filtersBtn: byId('filters-btn'),
  filtersSummary: byId('filters-summary'),
  filtersBadge: byId('filters-badge'),
  clearFiltersBtn: byId('clear-filters-btn'),
  rankBtn: byId('rank-btn'),
  rankSummary: byId('rank-summary'),
  staleToggle: byId('stale-toggle'),
  staleDays: byId('stale-days'),
  loadProgress: byId('load-progress'),
  tableHead: byId('table-head'),
  tableBody: byId('table-body'),
  tableScroll: byId('table-scroll'),
  busyOverlay: byId('busy-overlay'),
  busyLabel: byId('busy-label'),
  staticLoadSentinel: byId('static-load-sentinel'),
  staticLoadStatus: byId('static-load-status'),
  screenerPanel: byId('screener-panel'),
  langSwitch: byId('lang-switch'),
  settingsBtn: byId('settings-btn'),
  settingsPanel: byId('settings-panel'),
  settingsBody: byId('settings-body'),
  settingsClose: byId('settings-close'),
  guideBtn: byId('guide-btn'),
  guidePanel: byId('guide-panel'),
  guideTitle: byId('guide-title'),
  guideSearch: byId('guide-search'),
  guideClose: byId('guide-close'),
  guideBody: byId('guide-body'),
  signalsBtn: byId('signals-btn'),
  signalsPage: byId('signals-page'),
  signalsTitle: byId('signals-title'),
  signalsClose: byId('signals-close'),
  signalsBody: byId('signals-body'),
  sectorsBtn: byId('sectors-btn'),
  sectorsPage: byId('sectors-page'),
  sectorsTitle: byId('sectors-title'),
  sectorsClose: byId('sectors-close'),
  sectorsBody: byId('sectors-body'),
  sectorsZoom: byId('sectors-zoom'),
  sectorsZoomTitle: byId('sectors-zoom-title'),
  sectorsZoomClose: byId('sectors-zoom-close'),
  sectorsZoomBody: byId('sectors-zoom-body'),
  membersChip: byId('members-chip'),
  membersChipName: byId('members-chip-name'),
  tickerPage: byId('ticker-page'),
  tickerPageTitle: byId('tp-title'),
  tickerPageTabs: byId('tp-tabs'),
  tickerPageClose: byId('tp-close'),
  tickerPageBody: byId('tp-body'),
  tickerPageEnd: byId('tp-end'),
  tickerPageEndText: byId('tp-end-text'),
  tickerPageEndBtn: byId('tp-end-btn'),
  tickerPageEndBar: byId('tp-end-bar'),
  tickerPageTopBar: byId('tp-top-bar'),
  tickerPageContent: byId('tp-content'),
  tickerPageNone: byId('tp-none'),
  tickerPageTv: byId('tp-tv'),
  tickerPageFundamentals: byId('tp-fundamentals'),
  tickerPageFundamentalsLoading: byId('tp-fundamentals-loading'),
  tickerPageFundamentalsFrame: byId('tp-fundamentals-frame'),
  tickerPageSwitches: byId('tp-switches'),
  tickerPageBusy: byId('tp-busy'),
  tickerPageBusyLabel: byId('tp-busy-label'),
};

type AppState = {
  selected: Set<string>; // tickers
  blacklist: Set<string>;
  hiddenExchanges: Set<string>;
  hiddenSectors: Set<string>; // sectors unchecked in the sector filter ('' is the "no sector" bucket)
  hiddenCols: Set<string>; // columns unchecked in the Columns menu (keys of COLS); empty by default = every column shown
  hideStale: boolean;
  staleDays: number;
  filters: Record<string, Record<string, string>>; // scope (catalog, fundamentals, dividends, history) -> column key -> filter expression
  typeOverrides: Record<string, Record<string, ColType>>; // scope -> column key -> type chosen with the header badge
  showFilters: boolean;
  stickyRank: boolean; // # = rank in the sorted table before the column filters (gaps when filters hide rows) instead of 1..N
  activeTab: ActiveTab;
  activeKey: string | null;
  queryByTab: Record<string, string>;
  sortKey: string;
  sortDir: SortDirection;
  sortByTab: Record<string, { key: string; dir: SortDirection }>;
  loading: boolean;
};

export const state: AppState = {
  selected: new Set(),
  blacklist: new Set(),
  hiddenExchanges: new Set(),
  hiddenSectors: new Set(),
  hiddenCols: new Set(), // every column is shown until the user hides some (owner 2026-12-26)
  hideStale: false,
  staleDays: DEFAULT_STALE_DAYS,
  filters: {},
  typeOverrides: {},
  showFilters: true,
  stickyRank: false,
  activeTab: 'All',
  activeKey: null,
  queryByTab: {},
  sortKey: 'statusScore',
  sortDir: 'desc',
  sortByTab: {},
  loading: true,
};

export type SearchField = 'ticker' | 'name' | 'exchange' | 'sector' | 'industry' | 'basis';

/**
 * Compact in-memory catalog. Sortable numerics live in Float64Arrays (NaN =
 * unavailable); exchange and sector are small integer dictionary ids. The raw
 * feed rows stay referenced only for the overview tab and display strings.
 */
export type Store = {
  version: number;
  n: number;
  raw: any[];
  exchangeId: Uint8Array;
  exchanges: string[];
  sectorId: Uint16Array;
  sectors: string[];
  num: Record<string, Float64Array>;
  /** texts of the text columns (TEXT_KEYS) */
  text: Record<string, string[]>;
  ticker: string[];
  name: string[];
  exchangeText: string[];
  sectorText: string[];
  industryText: string[];
  search: string[];
  fields: Record<SearchField, string[]>;
  keyIndex: Map<string, number>;
  rankCache: Record<string, Float64Array>;
  /** the engine rows of the raw rows, same order (a result index is a store id); they carry the buy criteria */
  engine: ScreenerRow[];
};
export const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

type SheetEntry = { headers: string[]; rows: string[][]; nextPage: number; manifest: any; loading: boolean };

export const metaCache: Map<string, any> = new Map();
export const metaInFlight: Map<string, Promise<any>> = new Map();
export const metaFailures = new Set<string>();
export const sheetState: Map<string, SheetEntry> = new Map();

export type ActiveFilter = { col: CatalogColumn; type: ColType; test: (num: number, text: string) => boolean };

// ---- filter dropdowns: one reusable MultiSelect (exchanges, sectors, columns) -------

export type DropdownItem = { id: string; label: string; count: number; selected: boolean; badges?: string; locked?: boolean; tip?: string }; // locked: always selected, cannot be toggled

export type Dropdown = { refresh(): void; open(query?: string): void; close(restoreFocus?: boolean): void; isOpen(): boolean; relabel(): void };

// ---- keep the view where it was across re-renders (filter or search removed, columns changed) ----

export type ViewAnchor = { tab: string; top: number; left: number; cols: number; col: number; colOffset: number; rows: { key: string; offset: number }[] };
type SavedView = Pick<ViewAnchor, 'rows' | 'col' | 'colOffset' | 'cols'>;
export const settledViewTabs = new Set<string>();

/**
 * A tab is restored once its rows exist and the feed is loaded
 * and their height has stopped changing for a few frames: right after the first render the CDN styles are not applied yet,
 * so positions measured then would be wrong.
 */
export const restoringViewTabs = new Set<string>();

export const filterTimers: Map<string, any> = new Map();

// ---- ticker page: an overlay opened from the ticker cell of the table (plan stages 6 and 7) ----

type TickerPageState = {
  ticker: string | null;
  tab: string;
  group: string; // a similar.json group id or 'custom'
  custom: string[];
  picked: Record<string, boolean>; // hits ticked for "Add to peer group"
  message: string;
  messageAt: string; // the pane the message belongs to
  usd: boolean; // statements and charts of a foreign issuer in USD
  view: StatementsView | null; // the statements as charts or as a table; null: the fuller one of the company
  period: PricePeriod; // of the price history
  intervals: TvInterval[]; // of the TradingView charts, in the order they were clicked
};

// One long page (sections and their order: core/ticker/sections.ts): the jump links follow the scroll and a link scrolls to its
// section. The panes stand in index.html and keep their place, each redraw fills only what changed, so no frame loads again
export const tickerPage: TickerPageState = { ticker: null, tab: 'chart', group: 'business', custom: [], picked: {}, message: '', messageAt: '', usd: false, view: null, period: '5Y', intervals: ['D'] };

// ---- signals (plan stage 8): api/stocks/signals.json written by the updater, filtered by date and type, tickers open their page ----

type SignalsView = { open: boolean; status: 'idle' | 'loading' | 'ready' | 'missing' | 'failed'; doc: SignalsDoc | null; error: string; date: string; type: string };
export const signalsView: SignalsView = { open: false, status: 'idle', doc: null, error: '', date: '', type: '' };

// ---- sectors page (sector P/E plan step 4): api/stocks/sectors.json, drawn from src/core/sectors/view.ts ----

type SectorsViewState = {
  open: boolean;
  status: 'idle' | 'loading' | 'ready' | 'missing' | 'failed' | 'unknown';
  doc: SectorsDoc | null;
  error: string;            // message of a failed load
  reason: string;           // 'shape' | 'schema' | 'method' of an unknown document
  value: string;            // the schema or method value that was not understood
  choices: Choices;         // as stored; the page draws effectiveChoices(choices, doc)
  colors: Record<string, string>;    // period -> #rrggbb picked by the owner (stored apart, SECTORS_COLORS_KEY)
  colorPop: string | null;  // period whose color popover is open (not stored)
  expanded: Record<string, boolean>; // group id -> the top members are shown (not stored)
  zoom: string | null;      // group id of the open history chart
};
export const sectorsView: SectorsViewState = { open: false, status: 'idle', doc: null, error: '', reason: '', value: '', choices: parseChoices(null), colors: {}, colorPop: null, expanded: {}, zoom: null };

/**
 * The variables more than one module reads or writes, in one object: an imported `let` cannot be assigned.
 * A variable of a single module stays a `let` in that module
 */
export const app = {
  store: null as Store | null,
  storeVersion: 0,
  generatedAt: '',
  usingRemote: false,
  feedFailed: false, // the stock feed could not be read and no cached copy stood in (embed mode reports it as an error)

  catalogChunkSig: '',
  catalogRenderedCount: 0, // end (exclusive) of the mounted window of catalogVisibleIds
  catalogRenderedFrom: 0, // start of the mounted window: above it a spacer row stands for the rows that are not mounted
  catalogRowHeight: 41, // px of one catalog row, measured after every render (the spacer is catalogRenderedFrom rows tall)
  catalogViewRows: 14, // catalog rows the table viewport shows, read where the layout is read anyway (captureViewAnchor, scrolling)
  catalogVisibleIds: [] as number[],
  viewCache: null as { sig: string; ids: number[] } | null,
  baselineCache: null as { sig: string; ids: number[]; rank: Int32Array } | null,
  blacklistVersion: 0,
  filtersSig: '',

  /**
   * The compounder measures of every stock (plan compounder-tools S-C3) from the data repo compounders-scores, read with the loader
   * of the pinned core scores-core: the folder next to the page first (on Pages the same origin), then
   * https://daggerok.github.io/compounders-scores/api/; ?api=local or ?api=remote picks one, as for the feed. Not answering is
   * quiet: the columns stay empty and the compounder presets report the fields as unavailable. Merged into the store once it arrives
   */
  compounderRows: null as CompoundersRows | null,

  // ---- busy overlay: spinner over the table while data loads or more rows are mounted ----

  busyCount: 0,

  catalogTypeCache: null as { version: number; types: Map<string, ColType> } | null,

  catalogFilterCache: null as { sig: string; list: ActiveFilter[] } | null,

  // ---- filters bar: exchange, sector and column multi-selects, hide stale prices --------

  exchangeDd: null as Dropdown | null,
  sectorDd: null as Dropdown | null,
  columnsDd: null as Dropdown | null,
  exchangeItems: [] as DropdownItem[],
  sectorItems: [] as DropdownItem[],

  // ---- Columns menu: ready and own sets, switches of whole groups (rules in src/core/columns/sets.ts) ----

  ownColumnSets: [] as OwnSet[],
  setNameDraft: null as string | null, // the typed name while the "save the current one" field is open
  lastRenderedTab: '',
  savedViews: {} as Record<string, SavedView>,
  saveViewTimer: 0 as any,

  /**
   * Resolves when the saved view of the tab being rendered has been put back (or at once when there is nothing to restore).
   * The loading spinner waits for it: the restore re-mounts rows and scrolls, and without the spinner that was a lag right after it.
   */
  viewRestoreDone: Promise.resolve() as Promise<void>,

  clearFiltersPill: null as ClearFiltersPill | null,

  /** ONE cached baseline of the shown sheet: its rows after the search, sorted, before the column filters, with the rank of each row. */
  gridBaselineCache: null as { sig: string; origin: unknown; source: Array<{ raw: any[]; cells: string[] }>; rows: any[]; rank: Map<any, number> } | null,

  stockCompanies: [] as any[], // rows of api/stocks/index.json
  mineTickers: null as string[] | null, // the owner's list as the feed publishes it (index.json mineTickers), null before the feed has it
  screenUniverse: null as { version: number; universe: Universe } | null,
  baseScoringConfig: null as ScoringConfig | null, // src/core/scoring/config.json as dist/scoring.json, null until loaded or when invalid
  scoringConfig: null as ScoringConfig | null, // the same with the user's rules over it (Settings); the same object without them, so scores.json stays usable
  ruleValues: {} as RuleValues, // the user's rules, only what differs from the defaults
  buyRules: buyConfigOf({}), // the rules of the buy criteria the rows, the ticker page and the presets use
  settingsOpen: false,
  similarConfig: null as SimilarConfig | null, // src/core/similar/config.json as dist/similar.json (owner answer N33), null until loaded or when invalid
  scoringResult: null as ScoringResult | null, // one entry per store row, rebuilt with the universe
  scoresApplied: null as { version: number; applied: AppliedScores } | null, // the snapshot used for this store version: base preset bits
  guideOpen: false,
  tvView: null as ReturnType<typeof createTvView> | null,
  payoutsNear: null as IntersectionObserver | null,
  similarCache: null as { universe: Universe; ctx: SimilarContext } | null,
  lastSimilar: null as { ticker: string; metrics: string[]; result: SimilarResult } | null,

  /** set by bindEdgePull: the wheel and the touch over the SEC charts frame (its messages) feed the same pull as the page's own */
  framePull: null as { wheel: (deltaY: number, at: number) => void; touch: (phase: 'start' | 'move' | 'end' | 'cancel', y: number) => void } | null,
  membersFilter: null as MembersFilter | null, // { group, colsBefore }: the group the table is narrowed to and the hidden columns from before it
  membersSet: null as Set<string> | null,      // tickers of that group once sectors.json is loaded; null = the filter does not narrow anything
};
