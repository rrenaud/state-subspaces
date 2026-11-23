// Determinantal point processes on the same data: Gram determinants, exact k-DPP sampling for a linear kernel
// L = ZZᵀ, and projection DPPs P(S) = det(U_S)² defined by an orthonormal basis U of a subspace.
// Depends on subspace.js for dot, jacobi, gramSchmidt and the random number generator.
(function (root) {
  "use strict";
  const S = typeof module !== "undefined" ? require("./subspace.js") : root.Subspace;
  const { dot, jacobi, gramSchmidt } = S;

  // Determinant by Gaussian elimination with partial pivoting.
  function det(A) {
    const n = A.length, a = A.map(r => r.slice());
    let d = 1;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
      if (Math.abs(a[p][c]) < 1e-300) return 0;
      if (p !== c) { [a[p], a[c]] = [a[c], a[p]]; d = -d; }
      d *= a[c][c];
      for (let r = c + 1; r < n; r++) {
        const f = a[r][c] / a[c][c];
        for (let k = c; k < n; k++) a[r][k] -= f * a[c][k];
      }
    }
    return d;
  }
  const gram = vs => vs.map(a => vs.map(b => dot(a, b)));
  // det of the Gram matrix = squared volume of the parallelotope the vectors span; 0 for dependent vectors.
  const vol2 = vs => (vs.length ? Math.max(0, det(gram(vs))) : 1);

  // Rank of a set of vectors (the dimension of their span), by Gram-Schmidt with a relative tolerance.
  function rank(vs) {
    const sc = Math.max(1e-300, ...vs.map(v => Math.sqrt(dot(v, v))));
    return gramSchmidt(vs.map(v => v.map(x => x / sc))).length;
  }

  // Elementary symmetric polynomials: E[l][m] = e_l(λ_1..λ_m).
  function elemSym(lam, k) {
    const N = lam.length, E = [...Array(k + 1)].map(() => Array(N + 1).fill(0));
    for (let m = 0; m <= N; m++) E[0][m] = 1;
    for (let l = 1; l <= k; l++) for (let m = 1; m <= N; m++) E[l][m] = E[l][m - 1] + lam[m - 1] * E[l - 1][m - 1];
    return E;
  }
  const choose = (n, k) => { let c = 1; for (let i = 0; i < k; i++) c = c * (n - i) / (i + 1); return c; };

  // The kernel L = ZZᵀ over the rows of Z. Its nonzero eigenpairs come from the small d×d matrix ZᵀZ:
  // if ZᵀZ w = λw then L (Zw) = λ (Zw), and v = Zw/√λ is a unit eigenvector of L.
  function linearKernel(Z) {
    const d = Z[0].length;
    const C = [...Array(d)].map((_, i) => [...Array(d)].map((_, j) => Z.reduce((s, z) => s + z[i] * z[j], 0)));
    const e = jacobi(C), lam = [], V = [];
    e.vals.forEach((l, n) => {
      if (l < 1e-9 * e.vals[0]) return;
      lam.push(l);
      V.push(Z.map(z => dot(z, e.vecs[n]) / Math.sqrt(l)));
    });
    return { Z, lam, V };
  }
  // P(S) under the k-DPP: det(L_S) / e_k(λ).
  function kdppProb(K, S) {
    const E = elemSym(K.lam, S.length);
    return vol2(S.map(i => K.Z[i])) / E[S.length][K.lam.length];
  }

  // Inclusion probabilities under the k-DPP: P(i ∈ S) = Σ_n v_n(i)² · λ_n e_{k-1}(λ without λ_n) / e_k(λ).
  function kdppMarginals(K, k) {
    const N = K.lam.length, ek = elemSym(K.lam, k)[k][N];
    const w = K.lam.map((l, n) => { const rest = K.lam.filter((_, m) => m !== n); return l * elemSym(rest, k - 1)[k - 1][N - 1] / ek; });
    return K.Z.map((_, i) => K.V.reduce((t, v, n) => t + w[n] * v[i] * v[i], 0));
  }

  // Sample a projection DPP whose kernel is VVᵀ, V given as k orthonormal vectors over the items.
  // Each step picks item i with probability ∝ Σ v(i)², then restricts the basis to vectors that vanish at i.
  function sampleProjection(V, rng) {
    V = V.map(v => v.slice());
    const out = [];
    while (V.length) {
      const N = V[0].length, w = [...Array(N)].map((_, i) => V.reduce((s, v) => s + v[i] * v[i], 0));
      let u = rng() * w.reduce((a, b) => a + b, 0), i = 0;
      while (i < N - 1 && (u -= w[i]) > 0) i++;
      out.push(i);
      let j = 0;
      V.forEach((v, t) => { if (Math.abs(v[i]) > Math.abs(V[j][i])) j = t; });
      const vj = V[j];
      V = gramSchmidt(V.filter((_, t) => t !== j).map(v => { const f = v[i] / vj[i]; return v.map((x, m) => x - f * vj[m]); }));
    }
    return out.sort((a, b) => a - b);
  }
  // Exact k-DPP sample: choose k eigenvectors (eigenvector n with the right probability given how many are left),
  // then sample the projection DPP on the subspace they span.
  function sampleK(K, k, rng) {
    const E = elemSym(K.lam, k), pick = [];
    let l = k;
    for (let m = K.lam.length; m >= 1 && l > 0; m--) {
      if (rng() < K.lam[m - 1] * E[l - 1][m - 1] / E[l][m]) { pick.push(m - 1); l--; }
    }
    return { S: sampleProjection(pick.map(n => K.V[n]), rng), eig: pick.reverse() };
  }

  // Tempered k-DPP, P(S) ∝ det(L_S)^β, by a swap chain: propose replacing one member with one non-member, accept
  // with probability min(1, (det'/det)^β). β = 1 is the k-DPP, β = 0 uniform, large β approaches the max-volume set.
  // Returns n sets, one every `thin` steps after `burn` steps.
  function mcmcK(V, k, beta, rng, n = 2000, thin = 20, burn = 2000) {
    const N = V.length, ld = s => Math.log(Math.max(1e-300, vol2(s.map(i => V[i]))));
    let S = shuffle(N, rng).slice(0, k), cur = ld(S);
    const out = [];
    for (let t = 0; t < burn + n * thin; t++) {
      const inS = new Set(S), a = Math.floor(rng() * k);
      let b;
      do b = Math.floor(rng() * N); while (inS.has(b));
      const T = S.slice(); T[a] = b;
      const nl = ld(T);
      if (beta * (nl - cur) >= 0 || rng() < Math.exp(beta * (nl - cur))) { S = T; cur = nl; }
      if (t >= burn && (t - burn) % thin === thin - 1) out.push(S.slice().sort((x, y) => x - y));
    }
    return out;
  }
  function shuffle(n, rng) {
    const idx = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return idx;
  }

  function subsets(n, k) {
    const out = [], cur = [];
    (function go(s) {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (let i = s; i < n; i++) { cur.push(i); go(i + 1); cur.pop(); }
    })(0);
    return out;
  }
  // A projection DPP from an orthonormal basis U (r vectors in R^n): every r-subset of coordinates S with its
  // signed minor det(U_S); its probability is the minor squared. Rotating U multiplies every minor by det R = ±1.
  function projectionDist(U) {
    const r = U.length, n = U[0].length;
    return subsets(n, r).map(S => { const m = det(S.map(i => U.map(u => u[i]))); return { S, m, p: m * m }; });
  }

  const api = { det, gram, vol2, rank, elemSym, choose, linearKernel, kdppProb, kdppMarginals, sampleProjection, sampleK, mcmcK, subsets, projectionDist };
  if (typeof module !== "undefined") module.exports = api;
  else root.DPP = api;
})(globalThis);
