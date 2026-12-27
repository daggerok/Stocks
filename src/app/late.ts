/// <reference types="bun" />
/**
 * @file Calls between modules that go against the order of the imports
 */

/**
 * Functions a module calls although they live in a module above it (render redraws the table, the table is drawn from the
 * catalog, ...). Importing them would close an import cycle, so main.tsx puts them here before anything runs.
 * Everything else is a plain import
 */
type Late = {
  applyRestoredTab: () => void;
  render: (keepRows?: boolean) => void;
  renderSubtitle: (text?: string) => void;
  prefetchActiveMeta: () => void;
  renderScreener: () => void;
  rebuildStore: () => void;
  reportEmbed: () => void;
  renderTickerPage: () => void;
  syncScreenerToggle: () => void;
};
export const late = {} as Late;

export function wire(calls: Late): void {
  Object.assign(late, calls);
}
