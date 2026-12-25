/**
 * The Clear Filters pill of accounts (ui/ClearFilters.tsx), plain DOM: it floats in the gap above the table box, takes no
 * layout room, fades in and, once nothing is left to clear, fades out before it leaves (clear-filters.css).
 */
const FADE_MS = 160;

export type ClearFiltersPill = { update(count: number, label: string, title: string): void };

/** `button` starts hidden; with a count of 0 `title` is ignored, so the fading pill keeps its number */
export function createClearFiltersPill(button: HTMLButtonElement, onClear: () => void): ClearFiltersPill {
  let leaving: ReturnType<typeof setTimeout> | undefined;
  button.addEventListener('click', onClear);
  return {
    update(count, label, title) {
      button.textContent = label;
      const on = count > 0;
      if (on) button.title = title;
      button.toggleAttribute('data-leaving', !on);
      button.tabIndex = on ? 0 : -1;
      if (on) button.removeAttribute('aria-hidden');
      else button.setAttribute('aria-hidden', 'true');
      if (on) {
        clearTimeout(leaving);
        leaving = undefined;
        button.hidden = false;
      } else if (!button.hidden && leaving === undefined) {
        leaving = setTimeout(() => { leaving = undefined; button.hidden = true; }, FADE_MS);
      }
    },
  };
}
