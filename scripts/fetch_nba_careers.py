"""Build the NBA careers dataset: great retired players at three points of their careers. Writes js/careers.js and
data/nba_careers.csv.

Reads Basketball-Reference's advanced table for every season from 1979-80 to 2026-27 (one page each, a few seconds
apart, under the site's rate limit). Then:
  * Players: retired (absent from 2025-26 and 2026-27) and first seen in 1984-85 or later, ranked by career VORP;
    the top 40.
  * Each stat is put relative to its season: (value - league mean) / league SD, over players with 500+ minutes that
    season, so the 3-point boom and other league-wide drifts don't dominate.
  * Three rows per player, all from seasons with 1,000+ minutes (fewer makes rate stats noisy): the first such season,
    the peak (the three consecutive such seasons with the most VORP, minutes-weighted average), and the last such season.
A traded player's season is his combined row (team 2TM/3TM), which the page lists first.

Standard library only. Usage: python3 scripts/fetch_nba_careers.py [cache_dir]
(cache_dir keeps the downloaded pages so a rerun doesn't fetch them again.)
"""
import csv
import html
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL = "https://www.basketball-reference.com/leagues/NBA_{}_advanced.html"
FIRST, LAST = 1980, 2027          # seasons by ending year
START = 1985                      # careers must begin in or after this season
ACTIVE = (2026, 2027)             # anyone listed here is still playing
TOP, MIN_MP, MIN_STAGE = 40, 500, 1000   # league averages use MIN_MP+ minutes; career stages MIN_STAGE+
COLS = ["fg3a_per_fga_pct", "fta_per_fga_pct", "trb_pct", "ast_pct", "stl_pct", "blk_pct", "tov_pct", "usg_pct", "ts_pct"]


def page(season, cache):
    f = cache / f"adv{season}.html" if cache else None
    if f and f.exists():
        return f.read_text()
    req = urllib.request.Request(URL.format(season), headers={"User-Agent": "Mozilla/5.0 (state-subspaces data script)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        text = r.read().decode("utf-8")
    if f:
        f.write_text(text)
    time.sleep(3.5)
    return text


def rows(text):
    """{player id: cells} for one season, first row per player (the combined row for traded players)."""
    if 'id="advanced"' not in text:
        return {}
    table = text[text.index('id="advanced"'):]
    table = table[:table.index("</table>")]
    out = {}
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", table, re.S):
        pid = re.search(r'data-append-csv="([^"]+)"[^>]*data-stat="name_display"', row)
        if not pid or pid.group(1) in out:
            continue
        cells = {k: html.unescape(re.sub(r"<[^>]+>", "", v)).strip()
                 for k, v in re.findall(r'<t[dh][^>]*data-stat="([a-z_0-9]+)"[^>]*>(.*?)</t[dh]>', row, re.S)}
        if cells.get("mp", "").isdigit():
            out[pid.group(1)] = cells
    return out


def num(x):
    try:
        return float(x)
    except ValueError:
        return 0.0


def main():
    cache = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
    seasons = {s: rows(page(s, cache)) for s in range(FIRST, LAST + 1)}
    # Season-relative values: z-score each stat among that season's players with MIN_MP+ minutes.
    rel = {}
    for s, ps in seasons.items():
        q = [c for c in ps.values() if int(c["mp"]) >= MIN_MP]
        if len(q) < 30:
            continue
        stats = []
        for col in COLS:
            v = [num(c[col]) for c in q]
            m = sum(v) / len(v)
            sd = (sum((x - m) ** 2 for x in v) / (len(v) - 1)) ** 0.5 or 1
            stats.append((m, sd))
        for pid, c in ps.items():
            rel[(pid, s)] = [(num(c[col]) - m) / sd for col, (m, sd) in zip(COLS, stats)]
    careers = {}
    for s, ps in sorted(seasons.items()):
        for pid, c in ps.items():
            careers.setdefault(pid, []).append((s, c))
    active = {pid for s in ACTIVE for pid in seasons.get(s, {})}
    cands = []
    for pid, seas in careers.items():
        if pid in active or seas[0][0] < START:
            continue
        q = [(s, c) for s, c in seas if int(c["mp"]) >= MIN_STAGE and (pid, s) in rel]
        if len(q) < 3:
            continue
        cands.append((sum(num(c["vorp"]) for _, c in seas), pid, q))
    cands.sort(key=lambda t: -t[0])
    out = []
    for vorp, pid, q in cands[:TOP]:
        name = q[0][1]["name_display"]
        k = max(range(len(q) - 2), key=lambda i: sum(num(c["vorp"]) for _, c in q[i:i + 3]))
        peak = q[k:k + 3]
        mp = sum(int(c["mp"]) for _, c in peak)
        pv = [sum(rel[(pid, s)][j] * int(c["mp"]) for s, c in peak) / mp for j in range(len(COLS))]
        lbl = lambda s: f"{s - 1}–{str(s)[2:]}"
        v = lambda c: num(c["vorp"])
        # Row: name, stage, seasons, team, minutes, VORP (the peak's is the three seasons' average), then the 9 stats.
        out.append([name, "R", lbl(q[0][0]), q[0][1]["team_name_abbr"], int(q[0][1]["mp"]), v(q[0][1])] + rel[(pid, q[0][0])])
        out.append([name, "P", lbl(peak[0][0]) + " to " + lbl(peak[-1][0]), "/".join(dict.fromkeys(c["team_name_abbr"] for _, c in peak)), mp // 3,
                    round(sum(v(c) for _, c in peak) / 3, 2)] + pv)
        out.append([name, "L", lbl(q[-1][0]), q[-1][1]["team_name_abbr"], int(q[-1][1]["mp"]), v(q[-1][1])] + rel[(pid, q[-1][0])])
        print(f"{name:28s} VORP {vorp:6.1f}  first {lbl(q[0][0])}  peak {lbl(peak[0][0])}..{lbl(peak[-1][0])}  last {lbl(q[-1][0])}")
    with open(ROOT / "data/nba_careers.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["player", "stage", "seasons", "team", "minutes", "VORP", "3PA rate", "FT rate", "Rebound %", "Assist %",
                    "Steal %", "Block %", "Turnover %", "Usage %", "TS %"])
        w.writerows([r[:6] + [round(x, 3) for x in r[6:]] for r in out])
    body = ",\n".join("      " + json.dumps([r[0], r[1]] + [round(x, 2) for x in r[6:]], ensure_ascii=False) for r in out)
    info = json.dumps({r[0] + "|" + r[1]: r[2] + " · " + r[3] + " · " + str(r[4]) + " min · VORP " + str(r[5]) for r in out}, ensure_ascii=False)
    vorp = json.dumps({r[0] + "|" + r[1]: r[5] for r in out}, ensure_ascii=False)
    js = (ROOT / "js/careers.js").read_text()
    js = re.sub(r"(rows: \[).*?\n(    \])", lambda m: m.group(1) + "\n" + body + "\n" + m.group(2), js, flags=re.S)
    js = re.sub(r"CAREERS\.info = \{.*?\};", lambda m: "CAREERS.info = " + info + ";", js, flags=re.S)
    js = re.sub(r"CAREERS\.vorp = \{.*?\};", lambda m: "CAREERS.vorp = " + vorp + ";", js, flags=re.S)
    (ROOT / "js/careers.js").write_text(js)
    print(len(out), "rows written")


if __name__ == "__main__":
    main()
