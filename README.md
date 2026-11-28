# state-subspaces

**Live page: https://rrenaud.github.io/state-subspaces/**

An interactive explainer of principal angles between subspaces: how to tell whether two groups vary along the same
directions. The example is the 50 US states, grouped by Census region. Pick two groups, and hover a state to see how
its coordinates come from its z-scores and the basis weights.

[![Screenshot: All states vs the South, Massachusetts hovered](docs/screenshot.png)](https://rrenaud.github.io/state-subspaces/)

Step 0, [`pca.html`](https://rrenaud.github.io/state-subspaces/pca.html), comes first: principal component analysis built up on the
same data, from the direction of most variance between two features to all eight components and rebuilding a state from
a few of them.

Data: 2022 American Community Survey 1-year estimates, 2020 Census urban share and 2022 Gazetteer land area, downloaded
from the Census Bureau by `scripts/fetch_census.py` (raw values in `data/census.csv`).

## Run locally

No build step and no dependencies: open `index.html` in a browser.

```sh
node --test test/*.test.js   # math checks and the page's headline numbers
node scripts/report.js       # every number in the write-up
python3 scripts/fetch_census.py   # re-download the data
```
