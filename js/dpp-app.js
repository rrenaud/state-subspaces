// The three tools on dpp.html: span and area in the plane, k-DPP samples of states, and projection DPPs of subspaces.
(function () {
  "use strict";
  const { dot, pca, members, compare, mulberry32, shuffle, randomBasis, combine } = Subspace;
  // Datasets: the 50 states, the 2025-26 NBA season, and NBA careers (see index.html). Kept in the URL as ?ds=….
  const DS = { us: Subspace.prepare(STATES), nba: Subspace.prepare(NBA), careers: Subspace.prepare(CAREERS) };
  Object.values(DS).forEach(d => d.items.forEach((it, i) => (it.i = i)));
  let dsKey = "us", ds = DS.us;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const minus = s => s.replace(/-/g, "−");
  const fx = (x, d = 2) => minus((Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d));
  // Numbers that span orders of magnitude: three significant figures, scientific outside 0.001 to 100,000.
  const fs = x => {
    if (x === 0) return "0";
    if (Math.abs(x) >= 1e-3 && Math.abs(x) < 1e3) return minus(x.toPrecision(3));
    if (Math.abs(x) >= 1e3 && Math.abs(x) < 1e5) return minus(Math.round(x).toLocaleString("en-US"));
    const [m, e] = x.toExponential(2).split("e");
    return minus(m) + " × 10" + sup(+e);
  };
  // A real-valued exponent, e.g. ^2.5 → ²·⁵.
  const sup2 = x => String(x).split("").map(c => (c === "." ? "·" : sup(c))).join("");
  const sup = s => String(s).split("").map(c => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c])).join("");
  const SUB = i => "₀₁₂₃₄₅₆₇₈₉"[i];
  const deg = c => (Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI).toFixed(0) + "°";
  const plotW = id => Math.max(260, Math.round($(id).clientWidth || 300));
  const pressed = (sel, b) => document.querySelectorAll(sel).forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  const svgPoint = (svg, e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());

  /* ---------- 1. Three vectors in the plane ---------- */
  const toy = { v: [[2.2, 0.4], [0.9, 1.9], [-1.6, 1.1]], pair: [0, 1], drag: -1 };
  const VN = ["a", "b", "c"], VC = ["var(--s1)", "var(--s2)", "var(--rN)"];
  const PAIRS = [[0, 1], [0, 2], [1, 2]];
  let toySvg = null, toyScale = 1, toyW = 0, toyH = 0;

  function sin2(a, b) {
    const aa = dot(a, a), bb = dot(b, b), ab = dot(a, b);
    return aa && bb ? Math.max(0, 1 - ab * ab / (aa * bb)) : 0;
  }
  function drawToy() {
    const W = plotW("toyplot"), H = Math.round(Math.min(W * 0.8, 340));
    if (!toySvg || W !== toyW) {
      toyW = W; toyH = H;
      $("toyplot").innerHTML = '<svg class="sc toy" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Three draggable vectors in the plane and the parallelogram of a pair"><g></g></svg>';
      toySvg = $("toyplot").firstChild;
    }
    const k = toyScale = Math.min(W, H) / 6.6, cx = W / 2, cy = H / 2;
    const X = x => cx + x * k, Y = y => cy - y * k;
    let g = "";
    for (let i = -6; i <= 6; i++) {
      if (Math.abs(i * k) < W / 2) g += '<line class="gridl" x1="' + X(i) + '" x2="' + X(i) + '" y1="0" y2="' + H + '"/>';
      if (Math.abs(i * k) < H / 2) g += '<line class="gridl" y1="' + Y(i) + '" y2="' + Y(i) + '" x1="0" x2="' + W + '"/>';
    }
    g += '<line class="ax" x1="0" x2="' + W + '" y1="' + cy + '" y2="' + cy + '"/><line class="ax" y1="0" y2="' + H + '" x1="' + cx + '" x2="' + cx + '"/>';
    const [i, j] = toy.pair, a = toy.v[i], b = toy.v[j];
    if (sin2(a, b) > 1e-9) {
      g += '<path class="para" d="M' + X(0) + " " + Y(0) + "L" + X(a[0]) + " " + Y(a[1]) + "L" + X(a[0] + b[0]) + " " + Y(a[1] + b[1]) + "L" + X(b[0]) + " " + Y(b[1]) + 'Z"/>';
    } else {
      // A collinear pair spans only a line: draw it across the plot.
      const d = dot(a, a) > 1e-12 ? a : b, n = Math.hypot(d[0], d[1]) || 1, t = 20 / n;
      g += '<line class="spanline" x1="' + X(-d[0] * t) + '" y1="' + Y(-d[1] * t) + '" x2="' + X(d[0] * t) + '" y2="' + Y(d[1] * t) + '"/>';
    }
    toy.v.forEach((v, m) => {
      const L = Math.hypot(v[0], v[1]) * k, ux = v[0] * k / L, uy = -v[1] * k / L, tx = X(v[0]), ty = Y(v[1]);
      const hx = tx - ux * 11, hy = ty - uy * 11;
      g += '<line class="vec" style="stroke:' + VC[m] + '" x1="' + cx + '" y1="' + cy + '" x2="' + hx.toFixed(1) + '" y2="' + hy.toFixed(1) + '"/>' +
        '<path style="fill:' + VC[m] + '" d="M' + tx.toFixed(1) + " " + ty.toFixed(1) + "L" + (hx - uy * 5).toFixed(1) + " " + (hy + ux * 5).toFixed(1) +
        "L" + (hx + uy * 5).toFixed(1) + " " + (hy - ux * 5).toFixed(1) + 'Z"/>' +
        '<circle class="hdl' + (toy.drag === m ? " on" : "") + '" cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="9" style="stroke:' + VC[m] + '"/>' +
        '<text class="vlab" x="' + (tx + ux * 14).toFixed(1) + '" y="' + (ty + uy * 14 + 5).toFixed(1) + '" text-anchor="middle" style="fill:' + VC[m] + '">' + VN[m] + "</text>";
    });
    toySvg.firstChild.innerHTML = g;
    readToy();
  }
  function readToy() {
    const rows = PAIRS.map(([i, j]) => {
      const a = toy.v[i], b = toy.v[j], s2 = sin2(a, b);
      return { i, j, aa: dot(a, a), bb: dot(b, b), s2, d: dot(a, a) * dot(b, b) * s2 };
    });
    const tot = rows.reduce((t, r) => t + r.d, 0) || 1;
    const [pi, pj] = toy.pair, a = toy.v[pi], b = toy.v[pj];
    const G = [[dot(a, a), dot(a, b)], [dot(a, b), dot(b, b)]];
    const det3 = DPP.det(DPP.gram(toy.v));
    let h = '<h4>Span and area of each pair</h4><div class="ptab" role="list">' +
      '<div class="ph"><span>Pair</span><span>Span</span><span>|·|²·|·|²·sin²θ = area²</span><span>P(pair)</span></div>';
    rows.forEach(r => {
      const on = r.i === pi && r.j === pj;
      h += '<button type="button" class="prow' + (on ? " on" : "") + '" data-pair="' + r.i + "," + r.j + '" aria-pressed="' + on + '">' +
        '<span><b style="color:' + VC[r.i] + '">' + VN[r.i] + '</b>, <b style="color:' + VC[r.j] + '">' + VN[r.j] + "</b></span>" +
        "<span>" + (r.s2 > 1e-9 ? "ℝ², the plane" : "a line") + "</span>" +
        '<span class="m">' + fx(r.aa, 1) + "·" + fx(r.bb, 1) + "·" + fx(r.s2) + " = " + fx(r.d, 1) + "</span>" +
        '<span class="pb"><i style="width:' + (100 * r.d / tot).toFixed(1) + '%"></i><em>' + fx(r.d / tot) + "</em></span></button>";
    });
    h += "</div>" +
      '<div class="mat"><span>G for ' + VN[pi] + ", " + VN[pj] + ' =</span><table class="brk"><tr><td>' + fx(G[0][0]) + "</td><td>" + fx(G[0][1]) + "</td></tr><tr><td>" +
      fx(G[1][0]) + "</td><td>" + fx(G[1][1]) + "</td></tr></table><span>det G = " + fx(DPP.det(G)) + ", area = " + fx(Math.sqrt(Math.max(0, DPP.det(G)))) + "</span></div>" +
      '<p class="verdict">All three vectors together also span just the plane, and the determinant of their 3 × 3 Gram matrix is ' + fx(Math.abs(det3)) +
      ": three vectors in a plane enclose no volume. A DPP over these three items, picking pairs, uses the column on the right: each pair's squared area over the total.</p>";
    $("toyread").innerHTML = h;
  }
  function initToy() {
    drawToy();
    const plot = $("toyplot");
    plot.addEventListener("pointerdown", e => {
      if (!toySvg) return;
      const p = svgPoint(toySvg, e), cx = toyW / 2, cy = toyH / 2;
      let best = -1, bd = 22 * 22;
      toy.v.forEach((v, m) => { const d = (cx + v[0] * toyScale - p.x) ** 2 + (cy - v[1] * toyScale - p.y) ** 2; if (d < bd) { bd = d; best = m; } });
      if (best < 0) return;
      toy.drag = best;
      toySvg.setPointerCapture(e.pointerId);
      e.preventDefault();
      drawToy();
    });
    plot.addEventListener("pointermove", e => {
      if (toy.drag < 0) return;
      const p = svgPoint(toySvg, e), lim = [toyW / 2 / toyScale - 0.3, toyH / 2 / toyScale - 0.3];
      let v = [Math.max(-lim[0], Math.min(lim[0], (p.x - toyW / 2) / toyScale)), Math.max(-lim[1], Math.min(lim[1], (toyH / 2 - p.y) / toyScale))];
      const n = Math.hypot(v[0], v[1]);
      if (n < 0.3) v = n ? v.map(x => x * 0.3 / n) : [0.3, 0];
      // Snap onto another vector's line when within 3°, so a pair can be exactly dependent.
      toy.v.forEach((u, m) => {
        if (m === toy.drag) return;
        const c = dot(u, v) / Math.hypot(u[0], u[1]) / Math.hypot(v[0], v[1]);
        if (Math.abs(c) > Math.cos(3 * Math.PI / 180)) { const t = dot(u, v) / dot(u, u); v = u.map(x => x * t); }
      });
      toy.v[toy.drag] = v;
      drawToy();
    });
    const end = () => { if (toy.drag >= 0) { toy.drag = -1; drawToy(); } };
    plot.addEventListener("pointerup", end);
    plot.addEventListener("pointercancel", end);
    $("toyread").addEventListener("click", e => {
      const b = e.target.closest(".prow");
      if (b) { toy.pair = b.dataset.pair.split(",").map(Number); drawToy(); }
    });
  }

  /* ---------- 2. k-DPP samples of states ---------- */
  // Per dataset: the z-score vectors, their lengths, the item count N, the dimension d, and the top two principal
  // directions of all items for the plot. Reset by useDs.
  let Z, zlen, nat, N, d;
  function useDs(k) {
    dsKey = k; ds = DS[k]; Z = ds.items.map(it => it.z); zlen = Z.map(z => Math.sqrt(dot(z, z)));
    nat = pca(Z, 2).U; N = Z.length; d = ds.feats.length;
    Object.keys(memo).forEach(key => delete memo[key]);
    [pst.g1, pst.g2] = k === "us" ? ["all", "S"] : ds.def; pst.rot = null;
  }
  // A rough name for a direction's high end, from the dataset's word for each feature's ends; equal words pool.
  function hiName(v) {
    const sc = new Map();
    v.forEach((w, j) => { const key = ds.words[j][w >= 0 ? 0 : 1]; sc.set(key, (sc.get(key) || 0) + Math.abs(w)); });
    return [...sc].sort((a, b) => b[1] - a[1])[0][0];
  }
  // gamma: each state's vector keeps its direction and gets length |z|^γ (0: directions only, 1: the z-scores).
  // beta: P(S) ∝ det(L_S)^β (0: uniform, 1: the k-DPP, large: the max-volume set).
  const st = { k: 3, gamma: 1, beta: 1, sel: [], drawn: null, rng: mulberry32(2026) };
  const memo = {}, cached = (key, f) => (key in memo ? memo[key] : (memo[key] = f()));
  const exact = () => st.beta === 1;
  // Each item's quality: its distance from the average item, unless the dataset supplies one (careers: VORP).
  const qualityOf = i => (ds.quality ? ds.quality(ds.items[i]) : zlen[i]);
  const qname = () => (ds.qualityName || "|z|");
  const vecs = () => cached("v" + st.gamma, () => Z.map((z, i) => z.map(x => x / zlen[i] * qualityOf(i) ** st.gamma)));
  const kernel = () => cached("K" + st.gamma, () => DPP.linearKernel(vecs()));
  // 2,000 sets from the current process: the exact k-DPP sampler at β = 1, the swap chain otherwise.
  const samples = () => cached("s" + st.gamma + "_" + st.beta + "_" + st.k, () => {
    const rng = mulberry32(7 + st.k);
    return exact() ? [...Array(2000)].map(() => DPP.sampleK(kernel(), st.k, rng).S) : DPP.mcmcK(vecs(), st.k, st.beta, rng);
  });
  // Inclusion probabilities: exact at β = 1, estimated from the samples otherwise.
  const marg = () => cached("m" + st.gamma + "_" + st.beta + "_" + st.k, () => {
    if (exact()) return DPP.kdppMarginals(kernel(), st.k);
    const c = Array(N).fill(0), sm = samples();
    sm.forEach(S => S.forEach(i => c[i]++));
    return c.map(x => x / sm.length);
  });
  // log10 squared volumes of the samples and of 2,000 uniform sets, for the histogram.
  function hist() {
    const V = vecs(), lv = s => Math.log10(Math.max(1e-12, DPP.vol2(s.map(i => V[i]))));
    return {
      d: cached("hd" + st.gamma + "_" + st.beta + "_" + st.k, () => samples().map(lv)),
      u: cached("hu" + st.gamma + "_" + st.k, () => { const rng = mulberry32(99 + st.k); return [...Array(2000)].map(() => lv(shuffle(N, rng).slice(0, st.k))); })
    };
  }
  function marker(g, x, y, s, extra) {
    const [shape, cls] = ds.marks[g];
    const c = ' class="rg ' + cls + (extra || "") + '"';
    switch (shape) {
      case "square": return "<rect" + c + ' x="' + (x - s * .88).toFixed(1) + '" y="' + (y - s * .88).toFixed(1) + '" width="' + (s * 1.76).toFixed(1) + '" height="' + (s * 1.76).toFixed(1) + '"/>';
      case "triangle": return "<path" + c + ' d="M' + x.toFixed(1) + " " + (y - s * 1.15).toFixed(1) + "L" + (x + s * 1.1).toFixed(1) + " " + (y + s * .8).toFixed(1) + "L" + (x - s * 1.1).toFixed(1) + " " + (y + s * .8).toFixed(1) + 'Z"/>';
      case "diamond": return "<path" + c + ' d="M' + x.toFixed(1) + " " + (y - s * 1.2).toFixed(1) + "L" + (x + s * 1.2).toFixed(1) + " " + y.toFixed(1) + "L" + x.toFixed(1) + " " + (y + s * 1.2).toFixed(1) + "L" + (x - s * 1.2).toFixed(1) + " " + y.toFixed(1) + 'Z"/>';
      default: return "<circle" + c + ' cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + s + '"/>';
    }
  }
  function statesPlot() {
    const W = plotW("splot"), H = Math.round(Math.min(W * 0.62, Math.max(300, innerHeight * 0.62))), pad = 16, mt = 16, mb = 22, Ht = mt + H + mb;
    const pts = ds.items.map(it => ({ it, x: dot(it.z, nat[0]), y: dot(it.z, nat[1]) }));
    const ex = Math.max(...pts.map(p => Math.abs(p.x))) * 1.1, ey = Math.max(...pts.map(p => Math.abs(p.y))) * 1.1;
    const k = Math.min((W - 2 * pad) / (2 * ex), (H - 2 * pad) / (2 * ey)), X = x => W / 2 + x * k, Y = y => mt + H / 2 - y * k;
    const m = marg(), sel = new Set(st.sel);
    let g = '<svg class="sc" viewBox="0 0 ' + W + " " + Ht + '" role="img" aria-label="' + esc(ds.noun) + ' on the first two principal directions; click to select">' +
      '<line class="ax" x1="' + pad + '" x2="' + (W - pad) + '" y1="' + (mt + H / 2) + '" y2="' + (mt + H / 2) + '"/>' +
      '<line class="ax" x1="' + W / 2 + '" x2="' + W / 2 + '" y1="' + (mt + pad) + '" y2="' + (mt + H - pad) + '"/>' +
      '<text class="al" x="' + W / 2 + '" y="' + (mt - 3) + '" text-anchor="middle">↑ u₂ “' + esc(hiName(nat[1])) + '”</text>' +
      '<text class="al" x="' + (W - pad) + '" y="' + (Ht - 4) + '" text-anchor="end">u₁ “' + esc(hiName(nat[0])) + '” →</text>';
    pts.forEach(p => (g += '<circle class="halo" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + (36 * Math.sqrt(m[p.it.i])).toFixed(1) + '"/>'));
    pts.forEach(p => (g += marker(p.it.g, X(p.x), Y(p.y), sel.has(p.it.i) ? 6 : 4, sel.has(p.it.i) ? " pick" : "")));
    pts.filter(p => sel.has(p.it.i)).forEach(p => (g += '<text class="lb" x="' + (X(p.x) + 9).toFixed(1) + '" y="' + (Y(p.y) + 4).toFixed(1) + '">' + esc(ds.short(p.it)) + "</text>"));
    pts.forEach(p => (g += '<circle class="hit" data-i="' + p.it.i + '" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="8" data-t="' +
      esc((ds.tip ? ds.tip(p.it) : p.it.name) + (ds.quality ? "" : " · |z|² " + fx(dot(p.it.z, p.it.z), 1)) + " · in a sample " + (exact() ? "" : "≈ ") + (100 * m[p.it.i]).toFixed(1) + "%") + '"/>'));
    $("splot").innerHTML = g + "</svg>";
  }
  function histogram() {
    const { d, u } = hist(), W = plotW("shist"), H = 120, pad = 6, mb = 18;
    const all = d.concat(u), lo = Math.floor(Math.min(...all)), hi = Math.ceil(Math.max(...all)), nb = 30, bw = (hi - lo) / nb;
    const cnt = xs => { const c = Array(nb).fill(0); xs.forEach(x => c[Math.min(nb - 1, Math.floor((x - lo) / bw))]++); return c; };
    const cd = cnt(d), cu = cnt(u), top = Math.max(...cd, ...cu);
    const X = x => pad + (x - lo) / (hi - lo) * (W - 2 * pad), Y = c => H - c / top * (H - 8);
    let g = '<svg class="sc" viewBox="0 0 ' + W + " " + (H + mb) + '" role="img" aria-label="Histogram of squared volumes, k-DPP against uniform samples">';
    cu.forEach((c, i) => (g += '<rect class="hu" x="' + X(lo + i * bw).toFixed(1) + '" width="' + (X(lo + bw) - X(lo) - 1).toFixed(1) + '" y="' + Y(c).toFixed(1) + '" height="' + (H - Y(c)).toFixed(1) + '"/>'));
    g += '<path class="hd" d="' + cd.map((c, i) => (i ? "L" : "M") + X(lo + i * bw).toFixed(1) + " " + Y(c).toFixed(1) + "L" + X(lo + (i + 1) * bw).toFixed(1) + " " + Y(c).toFixed(1)).join("") + '"/>';
    g += '<line class="ax" x1="' + pad + '" x2="' + (W - pad) + '" y1="' + H + '" y2="' + H + '"/>';
    const step = hi - lo > 8 ? 2 : 1;
    for (let t = lo; t <= hi; t += step) g += '<text class="al" x="' + X(t).toFixed(1) + '" y="' + (H + 14) + '" text-anchor="' + (t === lo ? "start" : t + step > hi ? "end" : "middle") + '">10' + sup(t) + "</text>";
    if (st.sel.length === st.k) {
      const v = DPP.vol2(st.sel.map(i => vecs()[i]));
      if (v > 0) { const x = X(Math.max(lo, Math.min(hi, Math.log10(v)))); g += '<line class="cur" x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="0" y2="' + H + '"/>'; }
    }
    const med = xs => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
    return '<div class="legend"><div><span><span class="sw s1"></span>' + (exact() ? "k-DPP" : "Tempered (β = " + st.beta + ")") + ' samples, median det(L_S)</span><b>' + fs(10 ** med(d)) + "</b></div>" +
      '<div><span><span class="sw fl"></span>Uniform samples, median det(L_S)</span><b>' + fs(10 ** med(u)) + "</b></div></div>" + g + "</svg>";
  }
  function readStates() {
    const V = vecs(), S = st.sel, m = S.length;
    let h = "";
    if (!m) h = '<p class="verdict">Click ' + ds.noun + ' in the plot to build a set, or draw one.</p>';
    else {
      const q = S.map(i => dot(V[i], V[i])), qual = q.reduce((a, b) => a * b, 1), U = S.map(i => V[i].map(x => x / Math.sqrt(dot(V[i], V[i]))));
      const div = m > d ? 0 : Math.max(0, DPP.det(DPP.gram(U))), dL = qual * div, rk = DPP.rank(S.map(i => V[i]));
      h += "<h4>" + S.map(i => esc((ds.full || ds.short)(ds.items[i]))).join(", ") + "<small>" + m + " " + (m === 1 ? ds.noun.replace(/s$/, "") : ds.noun) + "</small></h4>" +
        '<div class="legend">' +
        "<div><span>Span</span><b>" + (rk === m ? "dimension " + rk + " of " + d : "dimension " + rk + " of " + d + ", from " + m + " vectors") + "</b></div>" +
        "<div><span>Quality q₁² ⋯ q" + SUB(Math.min(m, 9)) + "², qᵢ = " + (ds.quality ? qname() + "ᵢ" : "|zᵢ|") + (st.gamma === 1 ? "" : sup2(st.gamma)) + "</span><b>" + fs(qual) + "</b></div>" +
        "<div><span>Diversity det(C_S)</span><b>" + fs(div) + "</b></div>" +
        "<div><span><strong>det(L_S)</strong> = quality × diversity</span><b><strong>" + fs(dL) + "</strong></b></div>";
      if (m <= d && !exact()) {
        const mu = hist().u.slice().sort((a, b) => a - b)[1000];
        h += "<div><span>Weight det(L_S)" + sup2(st.beta) + "</span><b>" + fs(dL ** st.beta) + "</b></div>" +
          (m === st.k ? "<div><span>Relative to the median uniform " + m + "-set</span><b>" + fs((dL / 10 ** mu) ** st.beta) + "×</b></div>" : "");
      }
      if (m <= d && exact()) {
        const p = DPP.kdppProb(kernel(), S), pu = 1 / DPP.choose(N, m);
        h += "<div><span>P(this set) under the " + m + "-DPP</span><b>" + fs(p) + "</b></div>" +
          "<div><span>P(this set) under uniform sampling</span><b>" + fs(pu) + "</b></div>" +
          "<div><span>Ratio</span><b>" + (p / pu >= 10 ? Math.round(p / pu) : fx(p / pu)) + "×</b></div>";
      }
      h += "</div>";
      if (m > d) h += '<p class="verdict">' + m + " vectors in ℝ" + sup(d) + " are linearly dependent: they still span all " + d + " dimensions, but they enclose no " + m + "-dimensional volume, so a DPP never picks this set.</p>";
      else if (m >= 2 && m <= 5) {
        h += '<div class="mat"><span>C_S =</span><table class="brk">' + U.map(a => "<tr>" + U.map(b => "<td>" + fx(dot(a, b)) + "</td>").join("") + "</tr>").join("") + "</table><span>cosines between the " + ds.noun + "' directions</span></div>";
      }
      if (st.drawn && st.drawn.kind === "mcmc") h += '<p class="verdict">Drawn by the swap chain for P ∝ det(L_S)' + sup2(st.beta) + ": 3,000 steps, each proposing to swap one member of the set for an outsider.</p>";
      else if (st.drawn && st.drawn.kind === "dpp") h += '<p class="verdict">Drawn by the k-DPP: first it kept eigenvectors ' + st.drawn.eig.map(n => n + 1).join(", ") + " of L (the principal directions, numbered by variance), then it picked " + ds.noun + " by volume inside the subspace they span.</p>";
      else if (st.drawn && st.drawn.kind === "unif") h += '<p class="verdict">Drawn uniformly: every set of ' + st.k + " " + ds.noun + " equally likely.</p>";
    }
    $("sread").innerHTML = h;
    $("shist").innerHTML = "<h4>Squared volumes of " + st.k + "-" + ds.noun.replace(/s$/, "") + " sets<small>2,000 draws each</small></h4>" + histogram();
  }
  function renderStates() { statesPlot(); readStates(); }
  const legend = () => ds.base.map(g => '<span><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">' + marker(g, 6, 6, 4.2) + "</svg>" + esc(ds.groups[g]) + "</span>").join("") +
    '<span><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle class="halo" cx="8" cy="8" r="7"/></svg>chance of being in a sample</span>';
  function initStates() {
    $("rlegend").innerHTML = legend();
    document.querySelectorAll("#kseg button").forEach(b => (b.onclick = () => { st.k = +b.dataset.k; pressed("#kseg button", b); st.drawn = null; renderStates(); }));
    const knob = (id, key) => {
      const el = $(id), out = $(id + "v");
      el.addEventListener("input", () => { st[key] = +el.value; out.textContent = el.value; st.drawn = null; renderStates(); });
    };
    knob("gam", "gamma"); knob("bet", "beta");
    $("drawd").onclick = () => {
      if (exact()) { const r = DPP.sampleK(kernel(), st.k, st.rng); st.sel = r.S; st.drawn = { kind: "dpp", eig: r.eig }; }
      else { st.sel = DPP.mcmcK(vecs(), st.k, st.beta, st.rng, 1, 1, 3000)[0]; st.drawn = { kind: "mcmc" }; }
      renderStates();
    };
    $("drawu").onclick = () => { st.sel = shuffle(N, st.rng).slice(0, st.k).sort((a, b) => a - b); st.drawn = { kind: "unif" }; renderStates(); };
    $("clear").onclick = () => { st.sel = []; st.drawn = null; renderStates(); };
    const lab = $("lab"), tip = document.createElement("div");
    tip.className = "tip"; tip.hidden = true; lab.appendChild(tip);
    const nearest = (svg, e) => {
      const p = svgPoint(svg, e);
      let best = null, bd = 196;
      svg.querySelectorAll(".hit").forEach(h => { const d = (h.cx.baseVal.value - p.x) ** 2 + (h.cy.baseVal.value - p.y) ** 2; if (d < bd) { bd = d; best = h; } });
      return best;
    };
    $("splot").addEventListener("pointermove", e => {
      const svg = $("splot").firstChild, t = svg && nearest(svg, e);
      if (!t) { tip.hidden = true; $("splot").style.cursor = ""; return; }
      $("splot").style.cursor = "pointer";
      tip.textContent = t.dataset.t; tip.hidden = false;
      const b = lab.getBoundingClientRect();
      tip.style.left = Math.max(4, Math.min(e.clientX - b.left + 12, b.width - tip.offsetWidth - 4)) + "px";
      tip.style.top = (e.clientY - b.top + 14) + "px";
    });
    $("splot").addEventListener("pointerleave", () => (tip.hidden = true));
    $("splot").addEventListener("click", e => {
      const svg = $("splot").firstChild, t = svg && nearest(svg, e);
      if (!t) return;
      const i = +t.dataset.i;
      st.sel = st.sel.includes(i) ? st.sel.filter(x => x !== i) : st.sel.concat(i).sort((a, b) => a - b);
      st.drawn = null;
      renderStates();
    });
    renderStates();
  }

  /* ---------- 3. Projection DPPs of two subspaces ---------- */
  const pst = { g1: "all", g2: "S", r: 2, rot: null, seed: 0 };
  function renderProj() {
    const F = ds.feats;
    const grp = g => members(ds, g).map(it => it.z);
    let U1 = pca(grp(pst.g1), pst.r).U;
    if (pst.rot) U1 = pst.rot.map(row => combine(U1, row));
    const U2 = pca(grp(pst.g2), pst.r).U, c = compare(U1, U2);
    const d1 = DPP.projectionDist(U1), d2 = DPP.projectionDist(U2);
    const rows = d1.map((x, i) => ({ S: x.S, p1: x.p, p2: d2[i].p, m1: x.m, m2: d2[i].m })).sort((a, b) => Math.max(b.p1, b.p2) - Math.max(a.p1, a.p2));
    const show = rows.slice(0, 10), rest = rows.slice(10), pmax = Math.max(...show.map(r => Math.max(r.p1, r.p2)));
    const bar = (p, cls, s) => '<i class="bar ' + cls + " " + s + '" style="left:0;width:' + (100 * p / pmax).toFixed(1) + '%"></i>';
    let h = "<h4>Most likely sets of " + pst.r + (pst.r === 1 ? " feature" : " features") + "<small>" + rows.length + " sets in all</small></h4>" +
      '<div class="bh pbh"><span>Features</span><span></span><span>P₁ · P₂</span></div><div class="bars">';
    show.forEach(r => (h += '<div class="br pbr"><span>' + r.S.map(j => esc(F[j])).join(" + ") + '</span><span class="bt l0">' + bar(r.p1, "s1", "top") + bar(r.p2, "s2", "bot") +
      '</span><span class="bv">' + fx(r.p1, 3) + " · " + fx(r.p2, 3) + "</span></div>"));
    if (rest.length) h += '<div class="br pbr"><span class="vd">' + rest.length + ' other sets</span><span></span><span class="bv">' + fx(rest.reduce((t, r) => t + r.p1, 0), 3) + " · " + fx(rest.reduce((t, r) => t + r.p2, 0), 3) + "</span></div>";
    h += "</div><h4>Leverage: each feature's chance of being picked<small>adds up to r</small></h4>" + '<div class="bars">';
    const lev = U => F.map((_, j) => U.reduce((t, u) => t + u[j] * u[j], 0)), l1 = lev(U1), l2 = lev(U2);
    F.forEach((f, j) => (h += '<div class="br pbr"><span>' + esc(f) + '</span><span class="bt l0"><i class="bar s1 top" style="left:0;width:' + (100 * l1[j]).toFixed(1) +
      '%"></i><i class="bar s2 bot" style="left:0;width:' + (100 * l2[j]).toFixed(1) + '%"></i></span><span class="bv">' + fx(l1[j]) + " · " + fx(l2[j]) + "</span></div>"));
    $("psets").innerHTML = h + "</div>";

    const prod = c.s.reduce((t, x) => t * x, 1), cb = rows.reduce((t, r) => t + r.m1 * r.m2, 0), bc = rows.reduce((t, r) => t + Math.sqrt(r.p1 * r.p2), 0);
    let a = '<h4>' + esc(ds.groups[pst.g1]) + " vs " + esc(ds.groups[pst.g2]) + "<small>r = " + pst.r + "</small></h4>";
    c.s.forEach((s, i) => (a += '<div class="ang"><div class="ah"><span>θ' + SUB(i + 1) + " = " + deg(s) + "</span><span>cos θ" + SUB(i + 1) + " = " + fx(s, 3) +
      '</span></div><div class="cosbar"><i style="width:' + (100 * s).toFixed(1) + '%"></i></div></div>'));
    a += '<div class="legend">' +
      "<div><span>Π cos θᵢ</span><b>" + fx(prod, 3) + "</b></div>" +
      "<div><span>Σ_S det(U₁_S) · det(U₂_S) = det(U₁ᵀU₂)</span><b>" + fx(cb, 3) + "</b></div>" +
      "<div><span>Bhattacharyya Σ_S √(P₁(S) P₂(S))</span><b>" + fx(bc, 3) + "</b></div>" +
      "<div><span>Overlap (first page) = tr(K₁K₂) / r</span><b>" + fx(c.F, 3) + "</b></div></div>" +
      '<p class="verdict">' + (pst.rot ? "S₁'s basis is rotated. Each minor det(U₁_S) was multiplied by det R = " + (DPP.det(pst.rot) > 0 ? "+1, so nothing changed sign" : "−1, so the signed sum flipped sign") +
        ", and every probability, the angles and the Bhattacharyya coefficient are unchanged."
        : "The signed sum equals ± the product of cosines exactly (Cauchy–Binet). The Bhattacharyya coefficient drops the signs, so it can only be larger.") + "</p>";
    $("pread").innerHTML = a;
    $("punrot").disabled = !pst.rot;
  }
  function fillProj() {
    const opts = Object.keys(ds.groups).map(g => '<option value="' + g + '">' + esc(ds.groups[g]) + " (" + members(ds, g).length + ")</option>").join("");
    $("p1").innerHTML = opts; $("p2").innerHTML = opts;
    $("p1").value = pst.g1; $("p2").value = pst.g2;
  }
  function initProj() {
    $("p1").onchange = e => { pst.g1 = e.target.value; pst.rot = null; renderProj(); };
    $("p2").onchange = e => { pst.g2 = e.target.value; renderProj(); };
    document.querySelectorAll("#prseg button").forEach(b => (b.onclick = () => { pst.r = +b.dataset.r; pst.rot = null; pressed("#prseg button", b); renderProj(); }));
    $("prot").onclick = () => { pst.seed++; pst.rot = randomBasis(pst.r, pst.r, mulberry32(500 + pst.seed)); renderProj(); };
    $("punrot").onclick = () => { pst.rot = null; renderProj(); };
    renderProj();
  }

  // Switching datasets resets both state-data tools; the toy plane is unaffected.
  function setDs(k) {
    useDs(k);
    st.sel = []; st.drawn = null;
    document.querySelectorAll(".dsseg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.ds === k)));
    const q = k === "us" ? "" : "?ds=" + k;
    try { history.replaceState(null, "", location.pathname + q + location.hash); } catch (e) { /* file:// */ }
    document.querySelectorAll('a[href^="index.html"]').forEach(a => a.setAttribute("href", "index.html" + q));
    document.querySelectorAll(".dsnote").forEach(el => (el.textContent = ds.note));
    $("rlegend").innerHTML = legend();
    fillProj(); renderStates(); renderProj();
  }
  const want = new URLSearchParams(location.search).get("ds");
  useDs(want in DS ? want : "us");
  initToy(); initStates(); fillProj(); initProj();
  document.querySelectorAll(".dsseg button").forEach(b => (b.onclick = () => setDs(b.dataset.ds)));
  setDs(dsKey);
  let tW = 0, sW = 0, rt = 0;
  new ResizeObserver(() => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (Math.abs(plotW("toyplot") - tW) > 4) { tW = plotW("toyplot"); drawToy(); }
      if (Math.abs(plotW("splot") - sW) > 4) { sW = plotW("splot"); renderStates(); }
    }, 120);
  }).observe(document.body);
})();
