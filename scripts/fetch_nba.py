"""Fetch NBA players from Basketball-Reference's advanced table and write js/nba.js and data/nba.csv.

The 2025-26 regular season, the 120 players with the most minutes; a player traded mid-season appears once, on his
combined row (team 2TM/3TM), which the page lists before the per-team rows. Positions are as listed: PG and SG are
guards, SF and PF forwards, C centers (a combined listing like "SF-PF" uses its first position).

One page request, well under the site's rate limit. Standard library only.
Usage: python3 scripts/fetch_nba.py
"""
import csv
import html
import json
import re
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL = "https://www.basketball-reference.com/leagues/NBA_{}_advanced.html"
SEASONS = [2026]
TOP = 120
GROUP = {"PG": "G", "SG": "G", "SF": "F", "PF": "F", "C": "C"}
# (data-stat on the page, feature name, scale to percent)
COLS = [("fg3a_per_fga_pct", "3PA rate", 100), ("fta_per_fga_pct", "FT rate", 100), ("trb_pct", "Rebound %", 1),
        ("ast_pct", "Assist %", 1), ("stl_pct", "Steal %", 1), ("blk_pct", "Block %", 1), ("tov_pct", "Turnover %", 1),
        ("usg_pct", "Usage %", 1), ("ts_pct", "True shooting %", 100)]


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (state-subspaces data script)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8")


def players(page):
    """Rows of the advanced table as {data-stat: text}, first row per player (the combined row for traded players)."""
    table = page[page.index('id="advanced"'):]
    table = table[:table.index("</table>")]
    seen, out = set(), []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", table, re.S):
        cells = {k: html.unescape(re.sub(r"<[^>]+>", "", v)).strip()
                 for k, v in re.findall(r'<t[dh][^>]*data-stat="([a-z_0-9]+)"[^>]*>(.*?)</t[dh]>', row, re.S)}
        name = cells.get("name_display", "")
        if not name or name == "Player" or not cells.get("mp", "").isdigit() or name in seen:
            continue
        seen.add(name)
        out.append(cells)
    return out


def main():
    rows = []
    for k, season in enumerate(SEASONS):
        if k:
            time.sleep(4)
        ps = sorted(players(get(URL.format(season))), key=lambda c: -int(c["mp"]))[:TOP]
        for c in ps:
            pos = c["pos"].split("-")[0]
            g = GROUP[pos]
            rows.append([c["name_display"], g, c["team_name_abbr"], pos, int(c["mp"])] +
                        [round(float(c[s] or 0) * m, 1) for s, _, m in COLS])
    with open(ROOT / "data/nba.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["player", "group", "team", "pos", "minutes"] + [n for _, n, _ in COLS])
        w.writerows(rows)
    body = ",\n".join("      " + json.dumps([r[0], r[1]] + r[5:], ensure_ascii=False) for r in rows)
    info = json.dumps({r[0] + "|" + r[1]: r[2] + " · " + r[3] + " · " + str(r[4]) + " min" for r in rows}, ensure_ascii=False)
    js = (ROOT / "js/nba.js").read_text()
    js = re.sub(r"(rows: \[).*?\n(    \])", lambda m: m.group(1) + "\n" + body + "\n" + m.group(2), js, flags=re.S)
    js = re.sub(r"NBA\.info = \{.*?\};", lambda m: "NBA.info = " + info + ";", js, flags=re.S)
    (ROOT / "js/nba.js").write_text(js)
    print(len(rows), "player-seasons written")


if __name__ == "__main__":
    main()
