/// <reference types="bun" />
/**
 * @file Settings: the user's own rules of the scores
 */
import { pick } from '../core/i18n';
import { focusOpener } from '../core/phone-menu/phone-menu';
import { blockFields, buyConfigOf, labelRules, parseRules, ruleBlocks, RuleField, RuleValues, scoringConfigOf, withoutBlock, withRule } from '../core/scoring/buy-settings';
import { readRule, settingsHtml, syncSettings } from '../core/scoring/buy-settings-view';
import { SCORE_SETTINGS_KEY } from './constants';
import { app, el } from './state';
import { late } from './late';
import { lsSet, lsRemove, lsGetJson, escapeHtml, L } from './helpers';
import { screener, rebuildStore } from './screener';

// ---- Settings: the user's own rules of both score blocks (src/core/scoring/buy-settings.ts) ----

export const ruleTools = { pick, L, escapeHtml };

/** Reads the saved rules; the scores part is checked again once its config is loaded */
export function restoreRules(): void {
  app.ruleValues = parseRules(lsGetJson(SCORE_SETTINGS_KEY, {}), null);
  app.buyRules = buyConfigOf(app.ruleValues);
  labelRules(app.buyRules);
}

/** New rules: saved, then every row, score, preset, count and the open ticker page are computed again; the table and the window keep their place */
export function setRules(next: RuleValues): void {
  if (JSON.stringify(next) === JSON.stringify(app.ruleValues)) return;
  app.ruleValues = next;
  if (Object.keys(next).length) lsSet(SCORE_SETTINGS_KEY, JSON.stringify(next));
  else lsRemove(SCORE_SETTINGS_KEY);
  app.buyRules = buyConfigOf(next);
  labelRules(app.buyRules);
  if (app.baseScoringConfig) app.scoringConfig = scoringConfigOf(app.baseScoringConfig, next);
  if (app.settingsOpen) syncSettings(el.settingsBody, ruleBlocks(app.baseScoringConfig), app.ruleValues);
  screener.rulesChanged();
  app.screenUniverse = null;
  if (app.store) rebuildStore();
  late.renderGuide();
}

export function renderSettings(): void {
  el.settingsPanel.hidden = !app.settingsOpen;
  if (app.settingsOpen) el.settingsBody.innerHTML = settingsHtml(ruleBlocks(app.baseScoringConfig), app.ruleValues, ruleTools);
}

function setSettingsOpen(open: boolean): void {
  app.settingsOpen = open;
  el.settingsBtn.setAttribute('aria-expanded', String(open));
  renderSettings();
  if (open) el.settingsClose.focus({ preventScroll: true });
  else focusOpener(el.settingsBtn);
}

export function bindSettingsEvents(): void {
  el.settingsBtn.addEventListener('click', () => setSettingsOpen(!app.settingsOpen));
  el.settingsClose.addEventListener('click', () => setSettingsOpen(false));
  el.settingsPanel.addEventListener('click', (event: any) => { if (event.target === el.settingsPanel) setSettingsOpen(false); });
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && app.settingsOpen) setSettingsOpen(false); });
  el.settingsBody.addEventListener('change', (event: any) => {
    const blocks = ruleBlocks(app.baseScoringConfig);
    const id = event.target.dataset ? event.target.dataset.rule : undefined;
    const field = blocks.reduce((all: RuleField[], b) => all.concat(blockFields(b)), []).filter(f => f.id === id)[0];
    if (!field) return;
    const next = withRule(app.ruleValues, app.baseScoringConfig, field.id, readRule(field, event.target));
    syncSettings(el.settingsBody, blocks, next); // an unreadable number goes back to the saved one
    setTimeout(() => setRules(next), 0); // the window shows the change before the rows are computed again
  });
  el.settingsBody.addEventListener('click', (event: any) => {
    const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-rule-reset]') : null;
    const block = button ? ruleBlocks(app.baseScoringConfig).filter(b => b.id === button.dataset.ruleReset)[0] : undefined;
    if (block) setRules(withoutBlock(app.ruleValues, block));
  });
}
