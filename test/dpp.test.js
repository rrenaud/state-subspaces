"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../js/subspace.js");
const D = require("../js/dpp.js");
const STATES = S.prepare(require("../js/states.js"));

const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);

test("Gram determinant is the squared area of a parallelogram, 0 for dependent vectors", () => {
  close(D.vol2([[2, 0], [1, 3]]), 36);
  close(D.vol2([[1, 2], [2, 4]]), 0);
  close(D.vol2([[1, 0], [0, 1], [1, 1]]), 0);
  assert.equal(D.rank([[1, 2], [2, 4]]), 1);
  assert.equal(D.rank([[1, 2], [2, 4.1]]), 2);
});

test("k-DPP probabilities over all k-subsets sum to 1", () => {
  const rng = S.mulberry32(5), Z = [...Array(7)].map(() => [S.gauss(rng), S.gauss(rng), S.gauss(rng)]);
  const K = D.linearKernel(Z);
  for (const k of [1, 2, 3]) close(D.subsets(7, k).reduce((t, s) => t + D.kdppProb(K, s), 0), 1, 1e-9);
});

test("k-DPP marginals match enumeration and add up to k", () => {
  const rng = S.mulberry32(9), Z = [...Array(7)].map(() => [S.gauss(rng), S.gauss(rng), S.gauss(rng)]), K = D.linearKernel(Z);
  for (const k of [1, 2, 3]) {
    const m = D.kdppMarginals(K, k), all = D.subsets(7, k);
    m.forEach((x, i) => close(x, all.filter(s => s.includes(i)).reduce((t, s) => t + D.kdppProb(K, s), 0), 1e-9));
    close(m.reduce((a, b) => a + b, 0), k, 1e-9);
  }
});

test("the k-DPP sampler matches the exact distribution", () => {
  const rng = S.mulberry32(6), Z = [...Array(6)].map(() => [S.gauss(rng), S.gauss(rng), S.gauss(rng)]);
  const K = D.linearKernel(Z), k = 2, reps = 40000, count = {};
  for (let i = 0; i < reps; i++) { const s = D.sampleK(K, k, rng).S.join(); count[s] = (count[s] || 0) + 1; }
  D.subsets(6, k).forEach(s => close((count[s.join()] || 0) / reps, D.kdppProb(K, s), 0.01));
});

test("the tempered swap chain matches det(L_S)^β", () => {
  const rng = S.mulberry32(10), Z = [...Array(6)].map(() => [S.gauss(rng), S.gauss(rng), S.gauss(rng)]);
  for (const beta of [0, 1, 2.5]) {
    const all = D.subsets(6, 2), w = all.map(s => D.vol2(s.map(i => Z[i])) ** beta), tot = w.reduce((a, b) => a + b, 0);
    const count = {}, samples = D.mcmcK(Z, 2, beta, rng, 30000, 5, 1000);
    samples.forEach(s => (count[s.join()] = (count[s.join()] || 0) + 1));
    all.forEach((s, i) => close((count[s.join()] || 0) / samples.length, w[i] / tot, 0.015));
  }
});

test("a projection DPP depends only on the subspace", () => {
  const rng = S.mulberry32(7), U = S.randomBasis(8, 3, rng), R = S.randomBasis(3, 3, rng);
  const a = D.projectionDist(U), b = D.projectionDist(R.map(row => S.combine(U, row)));
  close(a.reduce((t, x) => t + x.p, 0), 1);
  a.forEach((x, i) => close(x.p, b[i].p, 1e-12));
});

test("Cauchy–Binet: Σ_S det(U1_S) det(U2_S) = ±Π cos θ, and the Bhattacharyya coefficient is at least that", () => {
  const rng = S.mulberry32(8);
  for (const r of [1, 2, 3]) {
    const U1 = S.randomBasis(8, r, rng), U2 = S.randomBasis(8, r, rng);
    const a = D.projectionDist(U1), b = D.projectionDist(U2), c = S.compare(U1, U2);
    const prod = c.s.reduce((t, x) => t * x, 1), cb = a.reduce((t, x, i) => t + x.m * b[i].m, 0);
    close(Math.abs(cb), prod, 1e-9);
    assert.ok(a.reduce((t, x, i) => t + Math.sqrt(x.p * b[i].p), 0) >= prod - 1e-12);
  }
});

test("projection DPP marginals are the squared row norms of U and add up to r", () => {
  const U = S.pca(STATES.items.map(it => it.z), 2).U, dist = D.projectionDist(U);
  for (let j = 0; j < 8; j++) close(dist.filter(x => x.S.includes(j)).reduce((t, x) => t + x.p, 0), U[0][j] ** 2 + U[1][j] ** 2, 1e-12);
});

test("careers: with VORP as quality, the largest-volume 3-set is three peaks", () => {
  const C = S.prepare(require("../js/careers.js"));
  const V = C.items.map(it => { const n = S.norm(it.z); return it.z.map(x => x / n * C.quality(it)); });
  let best = [-1];
  D.subsets(V.length, 3).forEach(s => { const v = D.vol2(s.map(i => V[i])); if (v > best[0]) best = [v, s]; });
  assert.deepEqual(best[1].map(i => C.items[i].name + "|" + C.items[i].g).sort(), ["John Stockton|P", "Kevin Garnett|P", "Michael Jordan|P"]);
});
