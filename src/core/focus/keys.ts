/// <reference lib="esnext" />
/**
 * The focus ring shows only while the keys walk the page, the same rule as in accounts (src/viewer/app/focus.ts): Tab, or an arrow that
 * steps along tabs or menu items, turns it on; a press of a mouse, a pen or a finger turns it off; Esc, Enter, Space and typing keep
 * what was. So a window opened with a click and closed with Esc gives the focus back to its button without a ring. trackKeys marks
 * <html data-keys>; index.css and the keyboard tooltips read it
 */
export const KEYS_ATTR = 'data-keys';
const STEP_ROLES = ['tab', 'menuitem', 'option', 'radio'];
const STEP_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];

/** Whether the rings show after a press: a pointer (key null) or a key that came to a control with this role */
export function keysAfter(was: boolean, key: string | null, role: string | null = null): boolean {
  if (key === null) return false;
  return key === 'Tab' || (STEP_KEYS.indexOf(key) >= 0 && role !== null && STEP_ROLES.indexOf(role) >= 0) || was;
}

export function trackKeys(doc: Document): void {
  const set = (key: string | null, role: string | null = null): void => {
    doc.documentElement.toggleAttribute(KEYS_ATTR, keysAfter(doc.documentElement.hasAttribute(KEYS_ATTR), key, role));
  };
  doc.addEventListener('pointerdown', () => set(null), true);
  doc.addEventListener('keydown', (e) => set(e.key, e.target instanceof Element ? e.target.getAttribute('role') : null), true);
}
