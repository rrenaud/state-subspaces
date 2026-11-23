// Prints the numbers behind the NBA paragraphs on both pages.
// Usage: node scripts/nba_report.js            (the 2025-26 season)
//        node scripts/nba_report.js careers    (great players' first, peak and last seasons)
"use strict";
const S = require("../js/subspace.js");
const D = require("../js/dpp.js");
const careers = process.argv[2] === "careers";
const NBA = S.prepare(require(careers ? "../js/careers.js" : "../js/nba.js"));

const F = NBA.feats, items = NBA.items, Zall = items.map(it => it.z), N = items.length;
const Z = g => S.members(NBA, g).map(it => it.z);
const deg = c => (Math.acos(Math.min(1, c)) * 180 / Math.PI).toFixed(0) + "°";
const terms = v => v.map((x, i) => [x, i]).sort((p, q) => Math.abs(q[0]) - Math.abs(p[0])).slice(0, 4).map(([x, i]) => x.toFixed(2) + " " + F[i]).join(", ");
const nm = it => (NBA.full ? NBA.full(it).replace(NBA.short(it), it.name) : it.name);
const med = xs => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
const ends = v => { const sc = items.map(it => [S.dot(it.z, v), nm(it)]).sort((a, b) => a[0] - b[0]); return "low: " + sc.slice(0, 3).map(s => s[1]).join(", ") + " | high: " + sc.slice(-3).reverse().map(s => s[1]).join(", "); };

const all = S.pca(Zall, 3);
console.log(`Top directions, all ${N} players`);
all.U.forEach((v, k) => console.log(`  ${k + 1} ${(all.frac[k] * 100).toFixed(0)}%  ${terms(v)}\n     ${ends(v)}`));
for (const g of NBA.base) {
  const p = S.pca(Z(g), 2);
  p.U.forEach((v, k) => console.log(`  ${NBA.groups[g]} (${Z(g).length}) u${k + 1} ${(p.frac[k] * 100).toFixed(0)}%  ${terms(v)}`));
}

// Size-matched null: random groups of the same size drawn from all players, compared the same way.
console.log("\nComparisons: overlap, and its percentile among 1,000 random groups of the same sizes");
function cmp(g1, g2, r) {
  const a = Z(g1), b = Z(g2), c = S.compare(S.pca(a, r).U, S.pca(b, r).U), rng = S.mulberry32(77 + r), nul = [];
  for (let t = 0; t < 1000; t++) {
    const pick = n => S.shuffle(N, rng).slice(0, n).map(i => Zall[i]);
    nul.push(S.compare(S.pca(g1 === "all" ? Zall : pick(a.length), r).U, S.pca(pick(b.length), r).U).F);
  }
  const pct = nul.filter(x => x <= c.F).length / nul.length;
  console.log(`  ${g1} vs ${g2} r=${r}: angles ${c.s.map(deg).join(", ")}, overlap ${c.F.toFixed(2)}, random median ${med(nul).toFixed(2)}, percentile ${(pct * 100).toFixed(0)}%, floor ${(r / 9).toFixed(2)}`);
  c.a.forEach((v, i) => console.log(`     pair ${i + 1}: ${terms(v)}  |  ${terms(c.b[i])}`));
}
const B = NBA.base;
for (const [a, b] of [...B.map(g => ["all", g]), [B[0], B[1]], [B[1], B[2]], [B[0], B[2]]]) cmp(a, b, 2);
// Spread of each position along the league's top two directions, relative to the league.
const vr = (rows, v) => { const p = rows.map(z => S.dot(z, v)), m = p.reduce((s, x) => s + x, 0) / p.length; return p.reduce((s, x) => s + (x - m) ** 2, 0) / (p.length - 1); };
for (const g of NBA.base) console.log(`  spread of ${g} on league u1, u2: ${[0, 1].map(k => (vr(Z(g), all.U[k]) / vr(Zall, all.U[k])).toFixed(2)).join(", ")}`);

console.log(`\nk-DPP over all ${N} (L = ZZᵀ)`);
for (const g of [0, 1, 2]) {
  // Quality: the dataset's own (careers: VORP) or else distance from the average item.
  const V = Zall.map((z, i) => { const n = Math.sqrt(S.dot(z, z)), q = NBA.quality ? NBA.quality(items[i]) : n; return z.map(x => x / n * q ** g); }), K = D.linearKernel(V);
  for (const k of [3, 5]) {
    const m = D.kdppMarginals(K, k).map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
    console.log(`  γ=${g} k=${k}: top ${m.slice(0, 6).map(([p, i]) => nm(items[i]) + " " + (100 * p).toFixed(0) + "%").join(", ")}; bottom ${m.slice(-3).map(([p, i]) => nm(items[i]) + " " + (100 * p).toFixed(1) + "%").join(", ")}; uniform ${(100 * k / N).toFixed(1)}%; range ${(100 * m[m.length - 1][0]).toFixed(1)}–${(100 * m[0][0]).toFixed(1)}%`);
  }
}
const len = Zall.map((z, i) => [S.dot(z, z), i]).sort((a, b) => b[0] - a[0]);
console.log("  longest:", len.slice(0, 5).map(([l, i]) => nm(items[i]) + " " + l.toFixed(1)).join(", "), "| shortest:", len.slice(-4).map(([l, i]) => nm(items[i]) + " " + l.toFixed(2)).join(", "));
// Max-volume sets use the same vectors as γ = 1.
const V1 = Zall.map((z, i) => { const n = Math.sqrt(S.dot(z, z)), q = NBA.quality ? NBA.quality(items[i]) : n; return z.map(x => x / n * q); });
let best = [-1];
D.subsets(N, 3).forEach(s => { const v = D.vol2(s.map(i => V1[i])); if (v > best[0]) best = [v, s]; });
console.log(`  max-volume 3-set of ${D.choose(N, 3)}:`, best[1].map(i => nm(items[i])).join(", "));
const ch = D.mcmcK(V1, 5, 8, S.mulberry32(3), 3000, 10, 5000);
let b5 = [-1];
ch.forEach(s => { const v = D.vol2(s.map(i => V1[i])); if (v > b5[0]) b5 = [v, s]; });
// How often each stage appears in γ = 1 k-DPP samples of 5.
{ const K = D.linearKernel(V1), m = D.kdppMarginals(K, 5), by = {};
  items.forEach((it, i) => (by[it.g] = (by[it.g] || 0) + m[i]));
  console.log("  expected count per stage in a 5-set (γ = 1):", Object.entries(by).map(([g, x]) => g + " " + x.toFixed(2)).join(", ")); }
console.log("  largest-volume 5-set seen at β = 8:", b5[1].map(i => nm(items[i])).join(", "));
const zs = it => nm(it) + ": " + F.map((f, j) => f + " " + it.z[j].toFixed(1)).join(", ");
[...new Set(best[1].concat(b5[1]))].forEach(i => console.log("   ", zs(items[i])));

console.log("\nProjection DPPs over features, r = 2");
for (const g of ["all", ...NBA.base]) {
  const d = D.projectionDist(S.pca(Z(g), 2).U).sort((a, b) => b.p - a.p);
  console.log(`  ${g}: ${d.slice(0, 4).map(x => x.S.map(j => F[j]).join(" + ") + " " + x.p.toFixed(3)).join("; ")}`);
}
