/** `Export .txt`: the tickers of the shown rows, one per line, in the shown order, each once, no header, blank and dash cells left out. */
export function tickersText(tickers: readonly string[]): string {
  return Array.from(new Set(tickers.map(ticker => ticker.trim()).filter(ticker => !['', '-', '–', '—'].includes(ticker)))).join('\n');
}
