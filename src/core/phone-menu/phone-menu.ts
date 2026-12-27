import { PHONE_MENU_BOTTOM, PHONE_MENU_TOP, PHONE_QUERY, tableWaitsForPage } from './rules';

export const isPhone = (): boolean => typeof matchMedia === 'function' && matchMedia(PHONE_QUERY).matches;

const separator = (): HTMLElement => {
  const line = document.createElement('div');
  line.className = 'am-sep';
  line.setAttribute('role', 'separator');
  return line;
};

/** What the arrow keys of the menu reach inside a moved control: its buttons, else the control itself */
const menuItems = (node: HTMLElement): HTMLElement[] => node.tagName === 'BUTTON'
  ? [node]
  : Array.from(node.querySelectorAll<HTMLElement>('button, [role="switch"]'));

/**
 * On a phone the secondary controls live in the ☰ menu. The elements themselves move (same ids and handlers)
 * and go back to their places on a wider screen
 */
export function setupPhoneMenu(panel: HTMLElement): void {
  const homes: { node: HTMLElement; home: Comment }[] = [];
  const added: HTMLElement[] = [];
  const move = (id: string, before: ChildNode | null): void => {
    const node = document.getElementById(id);
    if (!node) return;
    const home = document.createComment(id);
    node.before(home);
    panel.insertBefore(node, before);
    node.classList.add('am-moved');
    menuItems(node).forEach(item => {
      if (item.getAttribute('role') !== 'switch') item.setAttribute('role', 'menuitem');
      item.tabIndex = -1;
    });
    homes.push({ node, home });
  };
  const line = (before: ChildNode | null): void => { const sep = separator(); added.push(sep); panel.insertBefore(sep, before); };
  const apply = (): void => {
    if (isPhone() === homes.length > 0) return;
    if (!homes.length) {
      const first = panel.firstChild;
      PHONE_MENU_TOP.forEach(id => move(id, first));
      line(first);
      line(null);
      PHONE_MENU_BOTTOM.forEach(id => move(id, null));
      return;
    }
    homes.splice(0).forEach(({ node, home }) => {
      node.classList.remove('am-moved');
      menuItems(node).forEach(item => {
        if (item.getAttribute('role') === 'menuitem') item.removeAttribute('role');
        item.removeAttribute('tabindex');
      });
      home.replaceWith(node);
    });
    added.splice(0).forEach(sep => sep.remove());
  };
  apply();
  matchMedia(PHONE_QUERY).addEventListener('change', apply);
}

/** Holds the table's own vertical scroll while a phone page still has panels to scroll away */
export function holdTableScroll(table: HTMLElement): void {
  const wait = isPhone() && tableWaitsForPage(window.scrollY, window.innerHeight, document.documentElement.scrollHeight);
  table.style.overflowY = wait ? 'hidden' : '';
}

/** Gives the focus back to the button that opened a window; a button hidden in the ☰ menu cannot take it, ☰ does */
export function focusOpener(button: HTMLElement): void {
  (button.classList.contains('am-moved') ? document.getElementById('actions-btn') : button)?.focus();
}
