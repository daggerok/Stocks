/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { en } from '../i18n/en';
import { ru } from '../i18n/ru';
import { iconButtonHtml, iconFileHtml, iconSvg } from '.';

const attr = (html: string, name: string): string => {
  const found = new RegExp(`\\s${name}="([^"]*)"`).exec(html.slice(0, html.indexOf('>')));
  return found ? found[1] : '';
};
const visibleText = (html: string): string => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>/g, '').trim();

// the six standalone Export and Import controls: screener preset, screener panel, peer group editor, ticker page research tools
const TIPS: Array<{ key: string; icon: 'export' | 'import' }> = [
  { key: 'screener.export.tip', icon: 'export' }, { key: 'screener.import.tip', icon: 'import' },
  { key: 'peers.export.tip', icon: 'export' }, { key: 'peers.import.tip', icon: 'import' },
  { key: 'research.export.tip', icon: 'export' }, { key: 'research.import.tip', icon: 'import' },
];

describe('export and import icons', () => {
  test('a button holds only the drawing, its title equals its aria-label and starts with the verb', () => {
    const html = iconButtonHtml('export', 'Export: downloads gold.json', 'data-act="export"');
    expect(visibleText(html)).toBe('');
    expect(html).toContain('<svg');
    expect(attr(html, 'title')).toBe('Export: downloads gold.json');
    expect(attr(html, 'aria-label')).toBe(attr(html, 'title'));
    expect(attr(html, 'data-act')).toBe('export');
    expect(html.startsWith('<button type="button" class="dd-act scr-icon"')).toBe(true);
  });

  test('an Import label keeps the hidden file input and has no text either', () => {
    const html = iconFileHtml('import', 'Import: reads an exported peers.json', '<input type="file" id="scr-peers-import" hidden />');
    expect(visibleText(html)).toBe('');
    expect(html).toContain('id="scr-peers-import"');
    expect(attr(html, 'title')).toBe(attr(html, 'aria-label'));
    expect(attr(html, 'class')).toBe('dd-act scr-icon scr-import');
  });

  test('the drawings: a tray with the arrow down for Export and up for Import, hidden from screen readers', () => {
    expect(iconSvg('export')).toContain('d="M7 10l5 5 5-5"');
    expect(iconSvg('import')).toContain('d="M17 8l-5-5-5 5"');
    expect(iconSvg('export')).toContain('aria-hidden="true"');
  });

  test('the label is escaped once', () => {
    const html = iconButtonHtml('export', 'Export: "a" & <b>');
    expect(attr(html, 'title')).toBe('Export: &quot;a&quot; &amp; &lt;b&gt;');
    expect(attr(html, 'aria-label')).toBe(attr(html, 'title'));
  });

  test('every tooltip says the verb first, in both languages', () => {
    for (const { key, icon } of TIPS) {
      expect(en[key].startsWith(icon === 'export' ? 'Export: ' : 'Import: ')).toBe(true);
      expect(ru[key].startsWith(icon === 'export' ? 'Экспорт: ' : 'Импорт: ')).toBe(true);
    }
  });
});
