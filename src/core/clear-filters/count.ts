/** What Clear Filters counts and clears on the shown table */
export type ShownFilters = {
  catalog: boolean; // All Stocks or the Watchlist: the screener chips and the Members filter narrow only these
  columns: number; // column header filters of the shown table, hidden columns too
  search: string; // the search of the shown tab
  chips: number; // chosen screener preset chips, included and excluded
  members: boolean; // the Members filter from the Sectors page
};

export function countFilters(shown: ShownFilters): number {
  const narrowing = shown.columns + (shown.search.trim() ? 1 : 0);
  return shown.catalog ? narrowing + shown.chips + (shown.members ? 1 : 0) : narrowing;
}
