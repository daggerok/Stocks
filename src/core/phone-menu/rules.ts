/** Pure rules of the phone layout; phone-menu.ts applies them to the page */

/** Below the sm breakpoint of the page */
export const PHONE_QUERY = '(max-width: 639.98px)';

/** Controls that leave their panel for the ☰ menu on a phone, in the menu order: above the menu actions and below them */
export const PHONE_MENU_TOP = ['signals-btn', 'sectors-btn', 'settings-btn', 'guide-btn', 'filters-btn', 'rank-btn', 'stale-control'];
export const PHONE_MENU_BOTTOM = ['lang-switch'];

/** Room kept above the table card once the panels are scrolled away (the Clear Filters pill sits there) */
const TOP_GAP = 20;

/** Height of the table box on a phone: the whole window without what is below the table, so the panels above scroll away */
export function phoneTableHeight(windowHeight: number, below: number): number {
  return Math.max(240, windowHeight - below - TOP_GAP);
}

/** The table does not scroll vertically until the page is at its bottom: a swipe on the table moves the panels away first */
export function tableWaitsForPage(scrollY: number, windowHeight: number, pageHeight: number): boolean {
  return scrollY + windowHeight < pageHeight - 2;
}
