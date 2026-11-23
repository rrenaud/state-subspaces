// Prints the numbers behind dpp.html's write-up.
// Usage: node scripts/dpp_report.js
"use strict";
const S = require("../js/subspace.js");
const D = require("../js/dpp.js");
const STATES = S.prepare(require("../js/states.js"));

const F = STATES.feats, items = STATES.items, Z = items.map(it => it.z), K = D.linearKernel(Z);
const nm = i => STATES.postal[items[i].name];
const med = xs => xs.slice().sort((a, b) => a - b)[xs.length >> 1];

console.log("Kernel L = ZZᵀ over 50 states; eigenvalues:", K.lam.map(l => l.toFixed(1)).join(" "));
for (const k of [2, 3, 4]) {
  const rng = S.mulberry32(42 + k), reps = 20000, inc = Array(50).fill(0), ld = [], lu = [];
  for (let t = 0; t < reps; t++) {
    const s = D.sampleK(K, k, rng).S;
    s.forEach(i => inc[i]++);
    ld.push(Math.log10(D.vol2(s.map(i => Z[i]))));
    const u = S.shuffle(50, rng).slice(0, k);
    lu.push(Math.log10(D.vol2(u.map(i => Z[i]))));
  }
  const top = inc.map((c, i) => [c / reps, i]).sort((a, b) => b[0] - a[0]);
  console.log(`\nk = ${k}: median log10 det(L_S): DPP ${med(ld).toFixed(2)}, uniform ${med(lu).toFixed(2)}`);
  console.log("  most included:", top.slice(0, 6).map(([p, i]) => nm(i) + " " + (p * 100).toFixed(0) + "%").join(", "));
  console.log("  least included:", top.slice(-5).map(([p, i]) => nm(i) + " " + (p * 100).toFixed(1) + "%").join(", "));
  console.log("  uniform inclusion:", (k / 50 * 100).toFixed(0) + "%");
}
// Squared length of each state's z-vector (its 'quality' in L = ZZᵀ).
const len = Z.map((z, i) => [S.dot(z, z), i]).sort((a, b) => b[0] - a[0]);
console.log("\nlongest z-vectors:", len.slice(0, 5).map(([l, i]) => nm(i) + " " + l.toFixed(1)).join(", "));
console.log("shortest:", len.slice(-5).map(([l, i]) => nm(i) + " " + l.toFixed(2)).join(", "));

console.log("\nProjection DPPs over features");
const grp = g => S.members(STATES, g).map(it => it.z);
for (const r of [1, 2]) {
  const nat = S.pca(grp("all"), r).U, dist = D.projectionDist(nat).sort((a, b) => b.p - a.p);
  console.log(` nation r=${r}:`, dist.slice(0, 5).map(x => x.S.map(j => F[j]).join(" + ") + " " + x.p.toFixed(3)).join("; "));
  for (const g of ["S", "W", "N", "M"]) {
    const U2 = S.pca(grp(g), r).U, c = S.compare(nat, U2);
    const a = D.projectionDist(nat), b = D.projectionDist(U2);
    const bc = a.reduce((t, x, i) => t + Math.sqrt(x.p * b[i].p), 0);
    console.log(`   vs ${g}: Π cos θ ${c.s.reduce((t, x) => t * x, 1).toFixed(3)}, BC ${bc.toFixed(3)}, overlap ${c.F.toFixed(2)}`);
  }
}

// The two knobs: quality exponent γ (still an exact DPP) and temperature exponent β (swap chain).
console.log("\nKnobs, k = 3");
const scaled = g => Z.map(z => { const n = Math.sqrt(S.dot(z, z)); return z.map(x => x / n * n ** g); });
const medDet = (V, sets) => med(sets.map(s => Math.log10(D.vol2(s.map(i => V[i])))));
for (const g of [0, 1, 2, 3]) {
  const m = D.kdppMarginals(D.linearKernel(scaled(g)), 3).map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
  console.log(` γ=${g}, β=1: top ${m.slice(0, 4).map(([p, i]) => nm(i) + " " + (100 * p).toFixed(0) + "%").join(", ")}; ` +
    `bottom ${m.slice(-2).map(([p, i]) => nm(i) + " " + (100 * p).toFixed(1) + "%").join(", ")}; ` +
    `states above 1%: ${m.filter(x => x[0] > 0.01).length}`);
}
for (const b of [0, 1, 2, 4, 6]) {
  const V = scaled(1), sm = D.mcmcK(V, 3, b, S.mulberry32(5), 4000, 20, 4000), cnt = {}, inc = Array(50).fill(0);
  sm.forEach(s => { cnt[s.join()] = (cnt[s.join()] || 0) + 1; s.forEach(i => inc[i]++); });
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  console.log(` γ=1, β=${b}: median log10 det ${medDet(V, sm).toFixed(2)}; most frequent set ${top[0].split(",").map(Number).map(nm).join(" ")} ` +
    `${(100 * top[1] / sm.length).toFixed(0)}%; states in ≥1% of samples: ${inc.filter(c => c / sm.length >= 0.01).length}`);
}
// Brute-force max-volume 3-set for comparison.
let best = [-1, null];
D.subsets(50, 3).forEach(s => { const v = D.vol2(s.map(i => Z[i])); if (v > best[0]) best = [v, s]; });
console.log(" max-volume 3-set:", best[1].map(nm).join(" "), "log10 det", Math.log10(best[0]).toFixed(2));
