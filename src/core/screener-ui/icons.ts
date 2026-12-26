/// <reference lib="esnext" />
/**
 * Export and Import as icons (owner 2026-12-04: "is this looks like upload or download? can we use some icon / emoji for that
 * instead of text button? text can be tooltipped"; pattern docs/patterns/export-import-icons of the workspace): a standalone button
 * that downloads a file is a tray with the arrow down, one that reads a file is the same tray with the arrow up. No text in the
 * button: the words go into `title` (the tooltip) and the same text into `aria-label`, as "<Verb>: <what it does>" from the i18n.
 * The ONE place of these drawings in Stocks (the screener panel, the peer group editor, the research tools of the ticker page);
 * the ETFs hub gets them with the screener panel. Look: `.scr-icon` in screener.css
 *
 * Since 2026-12-26 also every other sign of the app that was an emoji or a character (theme, search, menu, close, the small arrows, expand):
 * `uiIcon`, one line weight, 18 px in an icon button and 14 px beside a text (`.ui-ico` in src/index.css)
 */

export type IconName = 'export' | 'import';
export type UiIconName = 'sun' | 'moon' | 'search' | 'menu' | 'close' | 'expand' | 'chevron-down' | 'chevron-up' | 'chevron-right';

// 24 x 24, stroke 2, round caps and joins, the text colour (the drawings of accounts src/viewer/ui/icons.tsx)
const TRAY = '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />';
const PATHS: Record<IconName, string> = {
  export: `${TRAY}<path d="M7 10l5 5 5-5" /><path d="M12 15V3" />`,
  import: `${TRAY}<path d="M17 8l-5-5-5 5" /><path d="M12 3v12" />`,
};

const UI_PATHS: Record<UiIconName, string> = {
  sun: '<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />',
  search: '<circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" />',
  menu: '<path d="M4 6h16M4 12h16M4 18h16" />',
  close: '<path d="M18 6 6 18M6 6l12 12" />',
  expand: '<path d="M15 3h6v6" /><path d="M9 21H3v-6" /><path d="M21 3l-7 7" /><path d="M3 21l7-7" />',
  'chevron-down': '<path d="m6 9 6 6 6-6" />',
  'chevron-up': '<path d="m6 15 6-6 6 6" />',
  'chevron-right': '<path d="m9 6 6 6-6 6" />',
};

/** A drawing of the interface, hidden from screen readers (its control has the name): 18 px, with `small` 14 px */
export function uiIcon(name: UiIconName, small = false): string {
  const size = small ? 14 : 18;
  return `<svg class="ui-ico${small ? ' is-sm' : ''}" data-icon="${name}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${UI_PATHS[name]}</svg>`;
}

/** Whether a word of the markup (`data-ui-icon` of index.html) names a drawing */
export function isUiIcon(name: string | undefined): name is UiIconName {
  return name !== undefined && Object.prototype.hasOwnProperty.call(UI_PATHS, name);
}

const escapeAttr = (value: string): string => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char] || char));

/** The 18 px drawing, hidden from screen readers (the button's aria-label names it) */
export function iconSvg(name: IconName): string {
  return `<svg class="scr-icon-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}

/** An icon button: `label` (plain text, escaped here) is both the tooltip and the accessible name; `attrs` are the caller's data attributes */
export function iconButtonHtml(name: IconName, label: string, attrs = ''): string {
  const text = escapeAttr(label);
  return `<button type="button" class="dd-act scr-icon"${attrs ? ` ${attrs}` : ''} title="${text}" aria-label="${text}">${iconSvg(name)}</button>`;
}

/** An Import control: a label around the caller's hidden file input, so a click opens the file picker */
export function iconFileHtml(name: IconName, label: string, inputHtml: string): string {
  const text = escapeAttr(label);
  return `<label class="dd-act scr-icon scr-import" title="${text}" aria-label="${text}">${iconSvg(name)}${inputHtml}</label>`;
}
