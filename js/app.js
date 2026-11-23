// The interactive tool: pick two groups of states, see their principal subspaces, angles and overlap.
(function () {
  "use strict";
  const { dot, mulberry32, pca, randomBasis, combine, compare, members, floorStats } = Subspace;
  // Datasets: the 50 states, and NBA player-seasons. Each supplies its groups, markers, feature words and labels.
  const DS = { us: Subspace.prepare(STATES), nba: Subspace.prepare(NBA), careers: Subspace.prepare(CAREERS) };
  Object.values(DS).forEach(ds => ds.items.forEach((it, i) => (it.i = i)));
  const cur = () => DS[st.ds];
  const ceilStats = (g, r) => Subspace.ceilStats(st.ds + g, members(cur(), g).map(it => it.z), r);
  const SUB = ["₁", "₂", "₃"];

  const st = { ds: "us", g1: "all", g2: "S", r: 2, rot: null, rotSeed: 1, pair: [0, 1] };
  const $ = id => document.getElementById(id);
  const f2 = x => (Math.abs(x) < 0.005 ? "0.00" : x.toFixed(2)).replace("-", "−");
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

  // The vector as a weighted sum of its largest terms, e.g. "0.51 Income + 0.48 Bachelor's + 0.43 Urban + …".
  function describe(v, feats) {
    const order = v.map((x, i) => [x, i]).sort((p, q) => Math.abs(q[0]) - Math.abs(p[0]));
    const top = order.filter(([x]) => Math.abs(x) >= 0.25).slice(0, 3);
    if (!top.length) return "spread evenly";
    const more = order.slice(top.length).some(([x]) => Math.abs(x) >= 0.15);
    return top.map(([x, i], k) => (k ? (x > 0 ? " + " : " − ") : (x > 0 ? "" : "−")) + Math.abs(x).toFixed(2) + " " + feats[i]).join("") + (more ? " + …" : "");
  }
  // An approximate name for each end of a direction, from what its large weights mean for an item, using the
  // dataset's words for each feature's two ends: "affluent, educated" at the high end and the opposites at the low
  // end. Features that share a word pool their weights.
  function nameEnds(v) {
    const score = new Map();
    v.forEach((w, j) => {
      const [hi, lo] = cur().words[j], key = w >= 0 ? hi : lo;
      const e = score.get(key) || { w: 0, lo: w >= 0 ? lo : hi };
      e.w += Math.abs(w); score.set(key, e);
    });
    const top = [...score].sort((p, q) => q[1].w - p[1].w).filter(([, e], k, a) => k < 2 && e.w >= 0.25 && e.w >= 0.6 * a[0][1].w);
    if (!top.length) return { hi: "mixed", lo: "mixed" };
    return { hi: top.map(t => t[0]).join(", "), lo: top.map(t => t[1].lo).join(", ") };
  }
  // A name is tied to its own vector, e.g. u₂ “older”: the quotes mark it as a rough reading, and u₂ and v₂ can
  // both read “older” while being different directions.
  const tag = (sym, k, word) => sym + SUB[k] + " “" + esc(word) + "”";
  // Rows whose weight matters are emphasized; near-zero rows fade.
  function rowCls(series, j) {
    const m = Math.max(...series.map(s => Math.abs(s.v[j])));
    return m >= 0.3 ? " hi" : m < 0.15 ? " lo" : "";
  }
  // All 50 states projected onto a basis, equal scale on both axes; the group's states are colored and labeled.
  // Each region has a color and a shape, so regions stay apart without relying on color alone.
  // Each base group has a shape and a color class, so groups stay apart without relying on color alone.
  function marker(g, x, y, s, extra, i) {
    const [shape, cls] = cur().marks[g];
    const c = ' class="rg ' + cls + (extra || "") + '"' + (i == null ? "" : ' data-i="' + i + '"');
    switch (shape) {
      case "square": return "<rect" + c + ' x="' + (x - s * .88).toFixed(1) + '" y="' + (y - s * .88).toFixed(1) + '" width="' + (s * 1.76).toFixed(1) + '" height="' + (s * 1.76).toFixed(1) + '"/>';
      case "triangle": return "<path" + c + ' d="M' + x.toFixed(1) + " " + (y - s * 1.15).toFixed(1) + "L" + (x + s * 1.1).toFixed(1) + " " + (y + s * .8).toFixed(1) + "L" + (x - s * 1.1).toFixed(1) + " " + (y + s * .8).toFixed(1) + 'Z"/>';
      case "diamond": return "<path" + c + ' d="M' + x.toFixed(1) + " " + (y - s * 1.2).toFixed(1) + "L" + (x + s * 1.2).toFixed(1) + " " + y.toFixed(1) + "L" + x.toFixed(1) + " " + (y + s * 1.2).toFixed(1) + "L" + (x - s * 1.2).toFixed(1) + " " + y.toFixed(1) + 'Z"/>';
      default: return "<circle" + c + ' cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + s + '"/>';
    }
  }
  function regionLegend(ds) {
    return ds.base.map(g => '<span><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">' + marker(g, 6, 6, 4.2) + "</svg>" + esc(ds.groups[g]) + "</span>").join("");
  }

  // Plots are drawn at the panel's pixel width (one viewBox unit per CSS pixel), so a wider window gives a bigger
  // plot area while text and markers keep their size.
  const plotW = () => Math.max(280, Math.round(($("b1") && $("b1").clientWidth) || 300));
  // All 50 states projected onto a basis. Two or more dimensions: a scatter of the chosen pair of basis vectors,
  // equal scale on both axes. One dimension: one lane per region, so the marks spread out instead of piling up.
  // The group's states are full size and labeled; the rest are small and faded.
  function scatter(ds, members, U, sym) {
    const inG = new Set(members);
    const tip = (p, coords) => p.it.name + " (" + ds.groups[p.it.g] + ") · " + coords;
    let g, hits = "";
    if (U.length === 1) {
      const lanes = ds.base, laneH = 60, top = 6, left = 88, pad = 12, W = plotW();
      const H = top + lanes.length * laneH + 18;
      const pts = ds.items.map(it => ({ it, x: dot(it.z, U[0]), m: inG.has(it) }));
      const ext = Math.max(...pts.map(p => Math.abs(p.x))) * 1.06 || 1;
      const X = x => left + (x / ext + 1) / 2 * (W - left - pad);
      g = '<svg class="sc" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="States by region along ' + sym + SUB[0] + '">' +
        '<line class="ax" x1="' + X(0) + '" x2="' + X(0) + '" y1="' + top + '" y2="' + (top + lanes.length * laneH) + '"/>' +
        '<text class="al nm" x="' + (W - pad) + '" y="' + (H - 4) + '" text-anchor="end">' + tag(sym, 0, nameEnds(U[0]).hi) + " →</text>" +
        '<text class="al nm" x="' + left + '" y="' + (H - 4) + '">← ' + tag(sym, 0, nameEnds(U[0]).lo) + "</text>";
      lanes.forEach((r, li) => {
        const y = top + li * laneH + laneH / 2;
        g += '<line class="lane" x1="' + left + '" x2="' + (W - pad) + '" y1="' + y + '" y2="' + y + '"/>' +
          '<text class="al" x="0" y="' + (y + 4.5) + '">' + esc((ds.laneNames || ds.groups)[r]) + "</text>";
        const lp = pts.filter(p => p.it.g === r);
        lp.filter(p => !p.m).forEach(p => (g += marker(r, X(p.x), y, 3.2, " dim", p.it.i)));
        // Greedy label rows: each label takes the first row (just above, just below, then further out) whose
        // previous label is at least a label's width to the left, or else the row that has been free longest.
        // A crowded lane (more than 16 members) labels only where a row is free, so longer names don't pile up.
        const rows = [-9, 17, -21, 29], last = rows.map(() => -Infinity), lastW = rows.map(() => 0), mem = lp.filter(p => p.m), crowded = mem.length > 16;
        mem.sort((a, b) => a.x - b.x).forEach(p => {
          // Centered labels: two in a row clear each other when their centers are half of both widths apart.
          const x = X(p.x), w = crowded ? 7.3 * ds.short(p.it).length + 4 : 15;
          let ri = rows.findIndex((_, i) => x - last[i] >= (crowded ? (w + lastW[i]) / 2 : w));
          g += marker(r, x, y, 5, "", p.it.i);
          if (ri < 0 && crowded) return;
          if (ri < 0) ri = last.indexOf(Math.min(...last));
          last[ri] = x; lastW[ri] = w;
          g += '<text class="lb" text-anchor="middle" x="' + x.toFixed(1) + '" y="' + (y + rows[ri]).toFixed(1) + '">' + ds.short(p.it) + "</text>";
        });
        lp.forEach(p => (hits += '<circle class="hit" data-i="' + p.it.i + '" cx="' + X(p.x).toFixed(1) + '" cy="' + y + '" r="6" data-t="' + esc(tip(p, sym + SUB[0] + " " + f2(p.x))) + '"/>'));
      });
      return g + hits + "</svg>";
    }
    const [a, b] = U.length > 2 ? st.pair : [0, 1];
    // Axis names sit in margins outside the data: u_b's high end above, its low end and then u_a's two ends below.
    const W = plotW(), H = Math.round(Math.min(W * 0.87, Math.max(260, innerHeight * 0.62))), pad = 16, mt = 14;
    const pts = ds.items.map(it => ({ it, x: dot(it.z, U[a]), y: dot(it.z, U[b]), m: inG.has(it) }));
    // Equal scale on both axes, as large as fits the panel in both directions.
    const ex = Math.max(...pts.map(p => Math.abs(p.x))) * 1.08 || 1, ey = Math.max(...pts.map(p => Math.abs(p.y))) * 1.08 || 1;
    const k = Math.min((W - 2 * pad) / (2 * ex), (H - 2 * pad) / (2 * ey));
    const X = x => W / 2 + x * k, Y = y => mt + H / 2 - y * k;
    const na = nameEnds(U[a]), nb = nameEnds(U[b]);
    // u_a's two end names share the bottom line unless they would collide, then the high end drops a line.
    const wide = 7.3 * (tag(sym, a, na.lo).length + tag(sym, a, na.hi).length + 6) > W - 2 * pad - 12;
    const mb = wide ? 44 : 30, Ht = mt + H + mb;
    g = '<svg class="sc" viewBox="0 0 ' + W + " " + Ht + '" role="img" aria-label="' + esc(ds.noun) + ' projected onto this basis">' +
      '<line class="ax" x1="' + pad + '" x2="' + (W - pad) + '" y1="' + (mt + H / 2) + '" y2="' + (mt + H / 2) + '"/>' +
      '<line class="ax" x1="' + W / 2 + '" x2="' + W / 2 + '" y1="' + (mt + pad) + '" y2="' + (mt + H - pad) + '"/>' +
      '<text class="al nm" x="' + W / 2 + '" y="' + (mt - 3) + '" text-anchor="middle">↑ ' + tag(sym, b, nb.hi) + "</text>" +
      '<text class="al nm" x="' + W / 2 + '" y="' + (mt + H + 9) + '" text-anchor="middle">↓ ' + tag(sym, b, nb.lo) + "</text>" +
      '<text class="al nm" x="' + pad + '" y="' + (Ht - (wide ? 17 : 3)) + '">← ' + tag(sym, a, na.lo) + "</text>" +
      '<text class="al nm" x="' + (W - pad) + '" y="' + (Ht - 3) + '" text-anchor="end">' + tag(sym, a, na.hi) + " →</text>";
    pts.filter(p => !p.m).forEach(p => (g += marker(p.it.g, X(p.x), Y(p.y), 3.2, " dim", p.it.i)));
    // States label every member (postal codes are short). Otherwise labels go farthest-from-center first and skip
    // any that would overlap a label already placed.
    const mem = pts.filter(p => p.m), lab = new Set();
    if (ds.labelAll && mem.length <= 50) mem.forEach(p => lab.add(p));
    else {
      const boxes = [];
      mem.slice().sort((p, q) => (q.x ** 2 + q.y ** 2) - (p.x ** 2 + p.y ** 2)).forEach(p => {
        const x0 = X(p.x) + 7, y0 = Y(p.y) - 6, w = 7.3 * ds.short(p.it).length, h = 12;
        if (boxes.some(b => x0 < b[0] + b[2] && b[0] < x0 + w && y0 < b[1] + b[3] && b[1] < y0 + h)) return;
        boxes.push([x0, y0, w, h]);
        lab.add(p);
      });
    }
    mem.forEach(p => {
      g += marker(p.it.g, X(p.x), Y(p.y), 5.2, "", p.it.i) + (lab.has(p) ?
        '<text class="lb" x="' + (X(p.x) + 8).toFixed(1) + '" y="' + (Y(p.y) + 4).toFixed(1) + '">' + esc(ds.short(p.it)) + "</text>" : "");
    });
    pts.forEach(p => (hits += '<circle class="hit" data-i="' + p.it.i + '" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="8" data-t="' +
      esc(tip(p, sym + SUB[a] + " " + f2(p.x) + " · " + sym + SUB[b] + " " + f2(p.y))) + '"/>'));
    return g + hits + "</svg>";
  }

  function barStyle(v) {
    const w = Math.min(1, Math.abs(v)) * 50;
    return "left:" + (v >= 0 ? 50 : 50 - w) + "%;width:" + w + "%";
  }
  // Basis panels (marks = true) also carry a z tick and a z × weight bar, drawn while a state is hovered.
  function bars(feats, series, marks) {
    const two = series.length === 2;
    return '<div class="bars">' + (marks ? '<div class="bh"><span>feature</span><span>z</span><span>− weight +</span>' +
      '<span>weight</span></div>' : "") + feats.map((f, j) =>
      '<div class="br' + rowCls(series, j) + '"><span>' + esc(f) + '</span><span class="bz"></span><span class="bt">' +
      series.map((s, k) => '<i class="bar ' + s.cls + (two ? (k ? " bot" : " top") : "") + '" style="' + barStyle(s.v[j]) + '"></i>').join("") +
      (marks ? '<i class="zp ' + series[0].cls + '"></i><i class="zt"></i>' : "") +
      '</span><span class="bv" data-w="' + series.map(s => f2(s.v[j])).join(" ") + '">' + series.map(s => f2(s.v[j])).join(" ") + "</span></div>").join("") + "</div>";
  }

  // Hovering a state writes its z-score and z × weight on every row of each basis vector; the products sum to
  // the state's coordinate along that vector. The same state is ringed in both plots.
  // The product bar shares the weight bar's ±1 scale, so it is the weight bar stretched by z (and flipped when
  // z is negative); past ±1 it is clamped and squared off. The z tick has its own ±3 scale.
  const ZMAX = 3, zpos = x => 50 + 50 * Math.max(-1, Math.min(1, x / ZMAX));
  const sgn = x => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2);
  let shown = -1;
  function showState(i) {
    if (i === shown) return;
    shown = i;
    const it = cur().items[i];
    document.querySelectorAll("#b1 .vec, #b2 .vec").forEach(el => {
      const v = st.view[el.dataset.p][+el.dataset.k];
      let sum = 0;
      el.querySelectorAll(".br").forEach((row, j) => {
        const c = it.z[j] * v[j];
        sum += c;
        row.querySelector(".bz").textContent = sgn(it.z[j]);
        row.querySelector(".bv").textContent = sgn(c);
        const zp = row.querySelector(".zp");
        zp.style.cssText = barStyle(c);
        zp.classList.toggle("over", Math.abs(c) > 1);
        zp.classList.toggle("neg", c < 0);
        row.querySelector(".zt").style.left = zpos(it.z[j]) + "%";
        row.classList.toggle("hot", Math.abs(c) >= 0.3);
      });
      sumRow(el.querySelector(".srow"), it.z.map((z, j) => z * v[j]), sum);
      el.querySelector(".bh span:last-child").textContent = "z × w";
      el.querySelector(".vt span").textContent = "· " + cur().short(it) + " " + sgn(sum);
    });
    document.querySelectorAll(".sc .hl").forEach(m => m.classList.remove("hl"));
    document.querySelectorAll('.sc .rg[data-i="' + i + '"]').forEach(m => m.classList.add("hl"));
    $("lab").classList.add("hovering");
  }
  // The sum row stacks the products on the vector's own scale: positive ones rightward from 0, negative ones
  // leftward, in feature order. The black tick is where they net out, the state's coordinate.
  function sumRow(row, cs, sum) {
    const m = +row.dataset.max, x = t => 50 + 50 * t / m;
    let pos = 0, neg = 0, h = "";
    cs.forEach(c => {
      if (Math.abs(c) < 1e-9) return;
      const a = c > 0 ? pos : neg, b = a + c;
      if (c > 0) pos = b; else neg = b;
      h += '<i class="sseg ' + row.dataset.cls + '" style="left:' + Math.min(x(a), x(b)) + "%;width:" + Math.abs(x(b) - x(a)) + '%"></i>';
    });
    row.querySelector(".bt").innerHTML = h + '<i class="zt" style="left:' + x(sum) + '%"></i>';
    row.querySelector(".bv").textContent = sgn(sum);
  }
  // The sum row's scale is fixed per vector: wide enough for every state's stacked products, rounded up to 0.5.
  function sumScale(ds, v, cls) {
    let m = 0;
    ds.items.forEach(it => {
      let p = 0, n = 0;
      it.z.forEach((z, j) => (z * v[j] > 0 ? (p += z * v[j]) : (n -= z * v[j])));
      m = Math.max(m, p, n);
    });
    m = Math.ceil(m * 2) / 2;
    return '<div class="srow" data-max="' + m + '" data-cls="' + cls + '"><span>Sum</span><span class="bz">±' + m.toFixed(1) +
      '</span><span class="bt"></span><span class="bv"></span></div>';
  }
  function clearState() {
    if (shown < 0) return;
    shown = -1;
    document.querySelectorAll("#b1 .br, #b2 .br").forEach(row => {
      row.querySelector(".bz").textContent = "";
      row.querySelector(".bv").textContent = row.querySelector(".bv").dataset.w;
      row.classList.remove("hot");
    });
    document.querySelectorAll("#b1 .srow, #b2 .srow").forEach(row => {
      row.querySelector(".bt").innerHTML = "";
      row.querySelector(".bv").textContent = "";
    });
    document.querySelectorAll("#b1 .bh span:last-child, #b2 .bh span:last-child").forEach(sp => (sp.textContent = "weight"));
    document.querySelectorAll("#b1 .vt span, #b2 .vt span").forEach(sp => (sp.textContent = sp.dataset.meta));
    document.querySelectorAll(".sc .hl").forEach(m => m.classList.remove("hl"));
    $("lab").classList.remove("hovering");
  }

  function randomRotation(r, seed) {
    const rng = mulberry32(seed * 7919);
    return randomBasis(r, r, rng);
  }

  function render() {
    shown = -1;
    $("lab").classList.remove("hovering");
    const ds = DS[st.ds], feats = ds.feats, n = feats.length, r = st.r;
    const I1 = members(ds, st.g1), I2 = members(ds, st.g2);
    const p1 = pca(I1.map(i => i.z), r), p2 = pca(I2.map(i => i.z), r);
    let U1 = p1.U;
    if (st.rot) U1 = st.rot.map(row => combine(p1.U, row));
    const cmp = compare(U1, p2.U);

    const basisPanel = (which, label, items, U, frac, rotated) => {
      const cnt = items.length;
      const cls = which === 1 ? "s1" : "s2", sym = which === 1 ? "u" : "v";
      let h = '<h4><span class="sw ' + cls + '"></span>S' + SUB[which - 1] + " · " + esc(label) + " <small>" + cnt + " " + ds.noun + "</small></h4>" +
        scatter(ds, items, U, sym);
      U.forEach((v, k) => {
        const meta = rotated ? "rotated basis vector" : Math.round(frac[k] * 100) + "% of the group's variance";
        const nm = nameEnds(v);
        h += '<div class="vec" data-p="' + which + '" data-k="' + k + '"><div class="vt">' + sym + SUB[k] +
           ' <b class="vn">“' + esc(nm.hi) + "” ↔ “" + esc(nm.lo) + '”</b> <span data-meta="· ' + esc(meta) + '">· ' + esc(meta) + "</span></div>" +
          bars(feats, [{ v, cls }], true) + sumScale(ds, v, cls) + "</div>";
      });
      return h;
    };
    st.view = { 1: U1, 2: p2.U };
    $("b1").innerHTML = basisPanel(1, ds.groups[st.g1], I1, U1, p1.frac, !!st.rot);
    $("b2").innerHTML = basisPanel(2, ds.groups[st.g2], I2, p2.U, p2.frac, false);

    // angles
    let h = "<h4>Principal angles</h4>";
    h += '<div class="mat"><span>U' + SUB[0] + "ᵀU" + SUB[1] + ' =</span><span class="brk"><table>' +
      cmp.M.map(row => "<tr>" + row.map(x => "<td>" + f2(x) + "</td>").join("") + "</tr>").join("") +
      "</table></span><span>singular values: " + cmp.s.map(f2).join(", ") + "</span></div>";
    cmp.s.forEach((c, i) => {
      const deg = Math.acos(Math.min(1, c)) * 180 / Math.PI;
      h += '<div class="ang"><div class="ah"><b>θ' + SUB[i] + " = " + deg.toFixed(0) + "°</b><span>cos θ" + SUB[i] + " = " + f2(c) + "</span></div>" +
        '<div class="cosbar"><i style="width:' + (c * 100).toFixed(1) + '%"></i></div>' +
        '<div class="vd"><span class="sw s1"></span>' + esc(describe(cmp.a[i], feats)) + '<br><span class="sw s2"></span>' + esc(describe(cmp.b[i], feats)) + "</div>" +
        bars(feats, [{ v: cmp.a[i], cls: "s1" }, { v: cmp.b[i], cls: "s2" }]) + "</div>";
    });
    $("angles").innerHTML = h;

    // score
    const fl = floorStats(n, r), c1 = ceilStats(st.g1, r), c2 = ceilStats(st.g2, r);
    const ceils = [c1, c2].filter(Boolean).map(c => c.mean);
    let verdict;
    if (st.g1 === st.g2) verdict = "Same group on both sides, so the subspaces are identical. Rotating S₁'s basis changes the matrix, not the score.";
    else if (cmp.F <= fl.hi) verdict = "Inside the range of two random " + r + "-dimensional subspaces of ℝ" + supN(n) + ". No evidence of shared structure.";
    else if (ceils.length && cmp.F >= Math.min(...ceils)) verdict = "As high as two halves of one group score against each other. The two groups vary along essentially the same directions.";
    else verdict = "Above chance, but below what a group shares with itself. The groups share some directions and not others; the principal angles show which.";
    if (st.g1 !== st.g2 && ceils.length && Math.max(...ceils) <= fl.hi)
      verdict = "Even two halves of the same group don't agree beyond chance here: the group's variance is spread almost evenly across directions, so its top " + r + " are not well determined. No comparison of these subspaces can say much.";
    else if (st.g1 !== st.g2) {
      const d1 = Math.acos(Math.min(1, cmp.s[0])) * 180 / Math.PI, dHi = Math.acos(fl.c1.hi) * 180 / Math.PI;
      verdict += cmp.s[0] > fl.c1.hi
        ? " The closest pair of directions (θ₁ = " + d1.toFixed(0) + "°) is tighter than random subspaces get: 95% of random pairs have θ₁ above " + dHi.toFixed(0) + "°."
        : " Even the closest pair of directions (θ₁ = " + d1.toFixed(0) + "°) is within what random subspaces give.";
    }
    const pos = x => (Math.max(0, Math.min(1, x)) * 100).toFixed(1) + "%";
    let strip = '<div class="strip" aria-hidden="true"><div class="axis"></div>' +
      '<div class="band" style="left:' + pos(fl.lo) + ";width:" + ((fl.hi - fl.lo) * 100).toFixed(1) + '%"></div>' +
      '<div class="mk" style="left:' + pos(fl.mean) + ';background:var(--frozen)"></div>';
    if (c1) strip += '<div class="mk" style="left:' + pos(c1.mean) + ';background:var(--s1)"></div>';
    if (c2) strip += '<div class="mk" style="left:' + pos(c2.mean) + ';background:var(--s2)"></div>';
    strip += '<div class="dot" style="left:' + pos(cmp.F) + '"></div>' +
      [0, .25, .5, .75, 1].map(t => '<span class="tick" style="left:' + t * 100 + '%">' + t + "</span>").join("") + "</div>";
    const ceilRow = (c, cls, g) => '<div><span><span class="sw ' + cls + '"></span>Ceiling: ' + esc(ds.groups[g]) + " split in half</span><b>" +
      (c ? f2(c.mean) + " (" + f2(c.lo) + "–" + f2(c.hi) + ")" : "too few " + ds.noun) + "</b></div>";
    $("scorebox").innerHTML = "<h4>Overlap ‖U" + SUB[0] + "ᵀU" + SUB[1] + "‖²<sub>F</sub> / r</h4>" +
      '<div class="big">' + cmp.F.toFixed(2) + '</div><p class="verdict">' + verdict + "</p>" + strip +
      '<div class="legend">' +
      '<div><span><span class="sw fg"></span>This pair</span><b>' + f2(cmp.F) + "</b></div>" +
      '<div><span><span class="sw fl"></span>Floor: random subspaces, r/n = ' + f2(r / n) + "</span><b>" + f2(fl.mean) + " (" + f2(fl.lo) + "–" + f2(fl.hi) + ")</b></div>" +
      ceilRow(c1, "s1", st.g1) + (st.g2 !== st.g1 ? ceilRow(c2, "s2", st.g2) : "") +
      '</div><p class="fine" style="margin:0">Ranges are 5th to 95th percentiles: 400 random subspace pairs for the floor, 80 random half-splits for each ceiling.</p>';

    $("unrot").disabled = !st.rot;
    $("pairs").hidden = r < 3;
    document.querySelectorAll("#pairseg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.pair === st.pair.join(","))));
  }
  function supN(n) { return String(n).split("").map(d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d]).join(""); }

  function fillSelects() {
    const ds = DS[st.ds];
    ["g1", "g2"].forEach(id => {
      $(id).innerHTML = Object.entries(ds.groups).map(([k, label]) =>
        '<option value="' + k + '"' + (st[id] === k ? " selected" : "") + ">" + esc(label) + " (" + members(ds, k).length + ")</option>").join("");
    });
    $("dsnote").textContent = ds.note;
    $("rlegend").innerHTML = regionLegend(ds);
  }

  // The dataset is kept in the URL (?ds=nba, ?ds=careers), and links to the other page carry it along.
  function setDs(k) {
    st.ds = k; st.g1 = DS[k].def[0]; st.g2 = DS[k].def[1]; st.rot = null;
    document.querySelectorAll("#dsseg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.ds === k)));
    const q = k === "us" ? "" : "?ds=" + k;
    try { history.replaceState(null, "", location.pathname + q + location.hash); } catch (e) { /* file:// */ }
    document.querySelectorAll('a[href^="dpp.html"]').forEach(a => a.setAttribute("href", "dpp.html" + q));
    fillSelects(); render();
  }

  if (typeof document !== "undefined" && document.getElementById("lab")) {
    document.querySelectorAll("#rseg button").forEach(b => (b.onclick = () => {
      st.r = +b.dataset.r; st.rot = null; st.pair = [0, 1];
      document.querySelectorAll("#rseg button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      render();
    }));
    $("g1").onchange = e => { st.g1 = e.target.value; st.rot = null; render(); };
    $("g2").onchange = e => { st.g2 = e.target.value; render(); };
    const lab = $("lab"), tip = document.createElement("div");
    tip.className = "tip"; tip.hidden = true; lab.appendChild(tip);
    // The nearest state within 20 plot units of the pointer is the hovered one, so moving between marks
    // switches states instead of flickering off in the gaps.
    const nearest = (svg, e) => {
      const m = svg.getScreenCTM();
      if (!m) return null;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      let best = null, bd = 400;
      svg.querySelectorAll(".hit").forEach(h => {
        const d = (h.cx.baseVal.value - p.x) ** 2 + (h.cy.baseVal.value - p.y) ** 2;
        if (d < bd) { bd = d; best = h; }
      });
      return best;
    };
    lab.addEventListener("pointermove", e => {
      const svg = e.target.closest && e.target.closest("svg.sc"), t = svg && nearest(svg, e);
      if (!t) { tip.hidden = true; clearState(); return; }
      if (tip.textContent !== t.dataset.t) tip.textContent = t.dataset.t;
      tip.hidden = false;
      showState(+t.dataset.i);
      const b = lab.getBoundingClientRect();
      tip.style.left = Math.max(4, Math.min(e.clientX - b.left + 12, b.width - tip.offsetWidth - 4)) + "px";
      tip.style.top = (e.clientY - b.top + 14) + "px";
    });
    lab.addEventListener("pointerleave", () => { tip.hidden = true; clearState(); });
    let drawnW = 0, resizeT = 0;
    new ResizeObserver(() => {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => { if (Math.abs(plotW() - drawnW) > 4) { drawnW = plotW(); render(); } }, 120);
    }).observe($("b1"));
    $("rot").onclick = () => { st.rotSeed++; st.rot = randomRotation(st.r, st.rotSeed); render(); };
    $("unrot").onclick = () => { st.rot = null; render(); };
    document.querySelectorAll("#pairseg button").forEach(b => (b.onclick = () => { st.pair = b.dataset.pair.split(",").map(Number); render(); }));
    document.querySelectorAll("#dsseg button").forEach(b => (b.onclick = () => setDs(b.dataset.ds)));
    const want = new URLSearchParams(location.search).get("ds");
    setDs(want in DS ? want : "us");
  }
})();
