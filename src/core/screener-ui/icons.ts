/// <reference lib="esnext" />
/**
 * Export and Import as icons (owner 2026-12-04: "is this looks like upload or download? can we use some icon / emoji for that
 * instead of text button? text can be tooltipped"; pattern docs/patterns/export-import-icons of the workspace): a standalone button
 * that downloads a file is a tray with the arrow down, one that reads a file is the same tray with the arrow up. No text in the
 * button: the words go into `title` (the tooltip) and the same text into `aria-label`, as "<Verb>: <what it does>" from the i18n.
 * The ONE place of these drawings in Stocks (the screener panel, the peer group editor, the research tools of the ticker page);
 * the ETFs hub gets them with the screener panel. Look: `.scr-icon` in screener.css
 */

export type IconName = 'export' | 'import';

// 24 x 24, stroke 2, round caps and joins, the text colour (the drawings of accounts src/viewer/ui/icons.tsx)
const TRAY = '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />';
const PATHS: Record<IconName, string> = {
  export: `${TRAY}<path d="M7 10l5 5 5-5" /><path d="M12 15V3" />`,
  import: `${TRAY}<path d="M17 8l-5-5-5 5" /><path d="M12 3v12" />`,
};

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
