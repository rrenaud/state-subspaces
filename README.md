# state-subspaces

**Live page: https://rrenaud.github.io/state-subspaces/**

An interactive explainer of principal angles between subspaces: how to tell whether two groups vary along the same
directions. The example is the 50 US states, grouped by Census region. Pick two groups, and hover a state to see how
its coordinates come from its z-scores and the basis weights.

A second page, **[Volumes, Not Spans](https://rrenaud.github.io/state-subspaces/dpp.html)** (`dpp.html`), contrasts the span of a
set of vectors with the volume a determinantal point process (DPP) measures: k-DPP samples of states, and projection DPPs
as subspaces, whose overlap is the product of the cosines of the principal angles (Cauchy–Binet).

[![Screenshot: All states vs the South, Massachusetts hovered](docs/screenshot.png)](https://rrenaud.github.io/state-subspaces/)

Both pages also switch to a second dataset, **NBA players** (`?ds=nba`): the 120 players with the most minutes in
the 2025–26 regular season, as 9 Basketball-Reference rate stats, grouped by position. A third, **NBA careers** (`?ds=careers`),
follows 40 great retired players at their first season, peak and last season, with each stat relative to its season's league.

Data: 2022 American Community Survey 1-year estimates, 2020 Census urban share and 2022 Gazetteer land area, downloaded
from the Census Bureau by `scripts/fetch_census.py` (raw values in `data/census.csv`).

## Run locally

No build step and no dependencies: open `index.html` in a browser.

```sh
node --test test/*.test.js   # math checks and the page's headline numbers
node scripts/report.js       # every number in the write-up
node scripts/dpp_report.js   # every number in dpp.html's write-up
node scripts/nba_report.js   # every NBA number on both pages (add "careers" for the careers dataset)
python3 scripts/fetch_census.py   # re-download the data
python3 scripts/fetch_nba.py      # re-download the NBA data (one Basketball-Reference page)
python3 scripts/fetch_nba_careers.py [cache_dir]   # rebuild NBA careers (48 season pages, about 3 minutes)
```
