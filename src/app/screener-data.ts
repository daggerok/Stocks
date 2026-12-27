/// <reference types="bun" />
/**
 * @file Loading the configs, presets and scores of the screener, and what the address asks for
 */
import { SIMILAR_CONFIG_URL, validateSimilarConfig } from '../core/similar';
import { tickerLink } from '../core/ticker';
import { SCORING_CONFIG_URL, validateScoringConfig } from '../core/scoring';
import { parseRules, scoringConfigOf } from '../core/scoring/buy-settings';
import { app, tickerPage } from './state';
import { fetchJson } from './feed';
import { screener, rebuildStore, loadScoresSnapshot } from './screener';
import { openTickerPage } from './ticker-embed';
import { renderTickerPage } from './ticker-page';
import { renderSignals, setSignalsOpen } from './signals';
import { setSectorsOpen } from './sectors';
import { renderSettings } from './settings';

/** The scoring config next to the page; an invalid or missing one leaves the scoring columns empty with a warning. `before` (scores.json, peers) is awaited first */
async function loadScoringConfig(before: Promise<unknown> = Promise.resolve()): Promise<void> {
  try {
    const [config] = await Promise.all([fetchJson(SCORING_CONFIG_URL), before]);
    const problems = validateScoringConfig(config);
    if (problems.length) throw new Error(problems.slice(0, 5).join('; '));
    app.baseScoringConfig = config;
    app.ruleValues = parseRules(app.ruleValues, app.baseScoringConfig);
    app.scoringConfig = scoringConfigOf(config, app.ruleValues);
    renderSettings();
  } catch (error) {
    console.warn(`Scoring config unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
  app.screenUniverse = null;
  if (app.store) rebuildStore(); // new store version: the score columns are filled and their types detected again
}

/** The Similar to X config next to the page; an invalid or missing one leaves the Similar section with a notice */
async function loadSimilarConfig(): Promise<void> {
  try {
    const config = await fetchJson(SIMILAR_CONFIG_URL);
    const problems = validateSimilarConfig(config);
    if (problems.length) throw new Error(problems.slice(0, 5).join('; '));
    app.similarConfig = config;
  } catch (error) {
    console.warn(`Similar config unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (tickerPage.ticker) renderTickerPage();
}

export async function loadScreenerData(): Promise<void> {
  await Promise.all([loadScoringConfig(Promise.all([loadScoresSnapshot(), screener.loadRepoPeers()])), loadSimilarConfig()]);
  await screener.loadPresets();
  app.screenUniverse = null;
  const message = screener.applyHashPreset();
  screener.changed(message);
  renderSignals(); // preset and flag names of the signals
}

export function onHashChange(): void {
  if (applyHashView()) return;
  const message = screener.applyHashPreset();
  if (!message) return;
  screener.changed(message);
}

/** #signals opens the Signals view, #sectors the Sectors page, #ticker=AAPL the ticker page, #ticker=AAPL&tab=dividends at a section; true when the hash was one of them */
export function applyHashView(): boolean {
  const hash = String(location.hash || '').replace(/^#/, '');
  const link = tickerLink(hash);
  if (hash !== 'signals' && hash !== 'sectors' && !link) return false;
  if (link) openTickerPage(link.ticker, link.tab);
  else if (hash === 'sectors') setSectorsOpen(true);
  else setSignalsOpen(true);
  return true;
}
