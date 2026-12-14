# Updating the static Stocks data

Run the updater with Bun:

```bash
bun test
./scripts/update-data.ts
```

Run `./scripts/update-data.ts -h` (or `--help`) to print every configuration variable with its default and usage examples

## Publishing

GitHub Pages serves the `gh-pages` branch (Settings -> Pages -> Deploy from a branch). `./scripts/update-data.ts --publish` (`bun run publish-local`) builds the site with the local `api/stocks`, refuses an `index.json` that is missing or lists no companies, and force-pushes `dist` to `gh-pages` as one parentless commit (git plumbing with its own index, no checkout of the branch, no clone): the branch never keeps the history of the feed, and unchanged files are the same blobs, so a push uploads only what changed. `--no-build` publishes an existing `dist`

The data workflow runs every workday at 8:09, 12:13, 16:23 and 22:14 New York time and by hand. You can also update and publish from your machine, no Actions run needed (`../scripts/update-data.sh Stocks` in investments does all of it: restore when the site is newer, update with `--signals`, `--prune`, publish)

```bash
./scripts/update-data.ts --signals
bun run publish-local
```

Optional, on top of the schedule: a local cron entry (`crontab -e`; `.local/` is in `.gitignore`):

```
0 6 * * 6 cd ~/Documents/code/private/agentic/investments/Stocks && mkdir -p .local && ./scripts/update-data.ts --signals >> .local/cron.log 2>&1 && bun run publish-local >> .local/cron.log 2>&1
```

cron runs with a short `PATH`: put `PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$HOME/.bun/bin` on the line above the entry so `bun` and `git` are found, and the Mac must be awake at that time

The feed is not committed: `api/stocks/` is in `.gitignore` and lives on the site, in the Actions cache and in your local folder. The **Update Stocks data** workflow (scheduled every workday, or by hand with `gh workflow run update-data.yml`)

1. restores the previous `api/stocks` from the Actions cache (`feed-stocks-*`), then `./scripts/update-data.ts --restore-from <site> --if-newer` replaces it with the published feed when the site is newer (a local publish) or the cache is empty, so the never-shrinking index and the rotation cursor (`update-state.json`) keep working
2. runs the updater as before, then saves `api/stocks` to the cache (also after a partly failed run: every stock is either fully updated or kept)
3. compares the feed with the published one (`--feed-digest`: sha256 of `api/stocks` without our clock fields such as `generatedAt`, keys sorted, against the `feed-digest.txt` every `--publish` writes next to `index.html`); an equal feed ends the run here, no build and no publish
4. builds the site (`bun run build-github-pages` copies `api` into `dist`) and runs `--publish --no-build` (job permission `contents: write`, the token only in that step)

A code change pushed to `main` (the **GitHub Pages** workflow) restores the feed the same way before it builds and publishes with the same guard, so it never replaces the site with one that has no data. The cache is evicted after 7 days without use; the site is the fallback, so a lost cache costs one download

Locally the updater still writes to `api/stocks`. `./scripts/update-data.ts --restore-from [url]` fills an empty `api/stocks` from the published feed (or another `.../api/stocks/` URL) and refuses to overwrite a local `index.json`: to start over, add `-y` (`--yes`), which removes `api/stocks` only after the published `index.json` was fetched and checked, or delete `api/stocks` first

Defaults live in `scripts/update-data.config.json` (every control as a string). An explicitly set environment variable overrides the file, even when it is empty. The **Update Stocks data** GitHub Actions workflow uses the same resolver (`resolveControls` in `scripts/update-data.ts`): individual `workflow_dispatch` inputs are blank by default and inherit the file, and the `advanced` input accepts a JSON object with any control except `SEC_UA` (for example `{"VERBOSE":"true"}`). Precedence: file defaults < advanced JSON < nonblank inputs < environment. `USE_SYSTEM_CA` is set through `advanced`; `SEC_UA` comes from the environment (your shell locally, the repository secret `SEC_UA` in the workflow; the run fails at the start when the secret is missing), else locally from the one line of `~/.config/daggerok/sec-ua`, never from a repo file. The workflow always writes to `api/stocks` only and publishes it to the `gh-pages` branch (see [Publishing](updating-data.md#publishing)). All supplied filters use **AND** logic

## Watchlist

`scripts/All.txt` (or, if it is missing or lists nothing, `scripts/All.csv`) is the owner's list. It does not narrow the feed: a run without `TICKERS` covers every stock on `EXCHANGES`. The list marks the owner's stocks and puts them first in every full-universe run, so they are refreshed every week while the rotation cursor works through the rest of the universe; a stock that is not in the list is never removed because of it

- `All.txt`: tickers separated by new lines, spaces, commas or semicolons; `All.csv`: the first cell of each row, a `Symbol` or `Ticker` header is ignored
- Spellings are matched to the SEC table: an exchange prefix is dropped (`NYSE:TTE` -> `TTE`) and `BRK.B`, `BRK/B` and `BRK-B` are the same ticker. Then the `TICKER_ALIASES` table at the top of `scripts/update-data.ts` maps known spellings (`BRKB` -> `BRK-B`); grow it when a new spelling shows up. Without an entry, a ticker that is not in the table as written matches the one listed ticker with the same letters, an ambiguous one is reported as not found
- ETFs and funds in the list are not in the SEC table or are reported by Yahoo as funds, so they are not stock rows (they still count for `mineTickers`); a preferred share, warrant or unit in the list is updated, unlike the rest of the universe
- `TICKERS` runs exactly the given tickers, inside or outside the list, and never moves the rotation cursor
- Every published row carries `isMine` (true for the tickers of the list, false for all rows without a list) and `index.json` lists every ticker of the file, ETFs included, in `mineTickers`: the screener's "Mine" preset reads them
