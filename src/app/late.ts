/// <reference types="bun" />
/**
 * @file Calls between modules that go against the order of the imports
 */
import { TabInfo } from './constants';

/**
 * Functions a module calls although they live in a module above it (render redraws the table, the table is drawn from the
 * catalog, ...). Importing them would close an import cycle, so main.tsx puts them here before anything runs.
 * Everything else is a plain import
 */
type Late = {
  applyTheme: () => void;
  toCsv: (rows: string[][]) => string;
  applyRestoredTab: () => void;
  renderTabButtons: (container: any, tabs: TabInfo[], alwaysShow: boolean) => void;
  render: (keepRows?: boolean) => void;
  patchSelectionInPlace: (key: string) => boolean;
  renderSubtitle: (text?: string) => void;
  prefetchActiveMeta: () => void;
  renderScreener: () => void;
  rebuildStore: () => void;
  reportEmbed: () => void;
  renderTickerPage: () => void;
  setSectorsOpen: (open: boolean) => void;
  setSectorsZoom: (id: string | null) => void;
  renderGuide: () => void;
  range52wCellHtml: (metrics: any, tdClass: string) => string;
  syncScreenerToggle: () => void;
  syncSearchPlaceholder: (tab: string) => void;
  sizeSearchPanel: (panel: any) => void;
};
export const late = {} as Late;

export function wire(calls: Late): void {
  Object.assign(late, calls);
}
