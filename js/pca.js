// Step 0: principal components of the 50 states, built up from one direction in two dimensions to all eight.
// Uses js/subspace.js (pca, jacobi, dot) and js/states.js; draws plain SVG and HTML, no dependencies.
(function () {
  "use strict";
  const { dot, pca } = Subspace;
  const DS = Subspace.prepare(STATES), F = DS.feats, n = F.length, N = DS.items.length;
  DS.items.forEach((it, i) => (it.i = i));
  const Z = DS.items.map(it => it.z);
  const ALL = pca(Z, n);  // all eight components, sign-fixed like the main page, largest variance first
  const EIG = ALL.frac.map(f => f * n);  // eigenvalues of the correlation matrix; they add up to n
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const f2 = x => (Math.abs(x) < 0.005 ? "0.00" : x.toFixed(2)).replace("-", "−");
  const sgn = x => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2);
  const SUB = ["₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈"];
  const PCN = ["affluence", "age", "size"];  // rough readings of the first three, as on the main page

  // Region markers: same colors and shapes as the main page, so regions read alike on both pages.
  const SHAPE = { N: "circle", M: "square", S: "triangle", W: "diamond" };
  function marker(g, x, y, s, extra, i) {
    const c = ' class="rg r' + g + (extra || "") + '"' + (i == null ? "" : ' data-i="' + i + '"');
    const P = (pts) => "<path" + c + ' d="M' + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L") + 'Z"/>';
    switch (SHAPE[g]) {
      case "square": return "<rect" + c + ' x="' + (x - s * .88).toFixed(1) + '" y="' + (y - s * .88).toFixed(1) + '" width="' + (s * 1.76).toFixed(1) + '" height="' + (s * 1.76).toFixed(1) + '"/>';
      case "triangle": return P([[x, y - s * 1.15], [x + s * 1.1, y + s * .8], [x - s * 1.1, y + s * .8]]);
      case "diamond": return P([[x, y - s * 1.2], [x + s * 1.2, y], [x, y + s * 1.2], [x - s * 1.2, y]]);
      default: return "<circle" + c + ' cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + s + '"/>';
    }
  }
  const legend = () => Object.keys(SHAPE).map(g => '<span><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">' +
    marker(g, 6, 6, 4.2) + "</svg>" + esc(DS.groups[g]) + "</span>").join("");

  // A shared tooltip per figure; hit targets carry their text in data-t.
  function tooltips(box) {
    const tip = document.createElement("div");
    tip.className = "tip"; tip.hidden = true; box.appendChild(tip);
    box.addEventListener("pointermove", e => {
      const t = e.target.closest && e.target.closest("[data-t]");
      if (!t) { tip.hidden = true; return; }
      tip.textContent = t.dataset.t; tip.hidden = false;
      const b = box.getBoundingClientRect();
      tip.style.left = Math.max(4, Math.min(e.clientX - b.left + 12, b.width - tip.offsetWidth - 4)) + "px";
      tip.style.top = (e.clientY - b.top + 14) + "px";
    });
    box.addEventListener("pointerleave", () => (tip.hidden = true));
  }

  /* ---------- 1. Standardizing: a few states, raw and z-scored ---------- */
  const UNITS = [v => v.toFixed(1) + "M", v => Math.round(v) + "/mi²", v => "$" + v.toFixed(0) + "k", v => v.toFixed(1),
    v => v.toFixed(0) + "%", v => v.toFixed(0) + "%", v => v.toFixed(1) + "%", v => v.toFixed(1) + "%"];
  function zTable() {
    const pick = ["Massachusetts", "Mississippi", "Utah", "Alaska"].map(nm => DS.items.find(it => it.name === nm));
    let h = "<table><thead><tr><th>State</th>" + F.map(f => "<th>" + esc(f.replace("log ", "")) + "</th>").join("") + "</tr></thead><tbody>";
    pick.forEach(it => {
      h += '<tr><td rowspan="2"><strong>' + esc(it.name) + "</strong></td>" + it.raw.map((v, j) => '<td class="n">' + UNITS[j](v) + "</td>").join("") + "</tr>";
      h += '<tr class="zrow">' + it.z.map(z => '<td class="n">' + sgn(z) + "</td>").join("") + "</tr>";
    });
    $("ztable").innerHTML = h + "</tbody></table>";
  }

  /* ---------- 2. One direction in two dimensions ---------- */
  const PAIRS = [[2, 4], [3, 6], [0, 3]];
  const s2 = { pair: 0, deg: 0 };
  const rad = d => d * Math.PI / 180;
  // Variance of the states' coordinates along the unit vector at angle d in the plane of features a and b.
  function varAt(a, b, d) {
    const c = Math.cos(rad(d)), s = Math.sin(rad(d));
    return Z.reduce((t, z) => t + (z[a] * c + z[b] * s) ** 2, 0) / (N - 1);
  }
  const best = (a, b) => { let m = 0; for (let d = 0; d < 180; d += 0.5) if (varAt(a, b, d) > varAt(a, b, m)) m = d; return m; };
  const corr = (a, b) => Z.reduce((t, z) => t + z[a] * z[b], 0) / (N - 1);
  const W2 = 400, H2 = 400, E2 = 3.4;  // the plot shows z from −3.4 to 3.4 on both axes
  const X2 = x => W2 / 2 + x / E2 * (W2 / 2 - 16), Y2 = y => H2 / 2 - y / E2 * (H2 / 2 - 16);
  function draw2d() {
    const [a, b] = PAIRS[s2.pair], d = s2.deg, c = Math.cos(rad(d)), s = Math.sin(rad(d));
    const L = E2 * 1.5;
    let g = '<svg class="sc drag" id="p2" viewBox="0 0 ' + W2 + " " + (H2 + 22) + '" role="img" aria-label="States by ' + esc(F[a]) + " and " + esc(F[b]) + ', with a direction and each state\'s projection onto it">' +
      '<defs><clipPath id="c2"><rect x="0" y="0" width="' + W2 + '" height="' + H2 + '"/></clipPath></defs>' +
      '<line class="ax" x1="16" x2="' + (W2 - 16) + '" y1="' + Y2(0) + '" y2="' + Y2(0) + '"/>' +
      '<line class="ax" x1="' + X2(0) + '" x2="' + X2(0) + '" y1="16" y2="' + (H2 - 16) + '"/>' +
      '<text class="al" x="' + (W2 - 16) + '" y="' + (Y2(0) - 6) + '" text-anchor="end">' + esc(F[a]) + " →</text>" +
      '<text class="al" x="' + (X2(0) + 6) + '" y="24">↑ ' + esc(F[b]) + "</text>" +
      '<g clip-path="url(#c2)"><line class="dir" x1="' + X2(-L * c) + '" y1="' + Y2(-L * s) + '" x2="' + X2(L * c) + '" y2="' + Y2(L * s) + '"/>';
    let segs = "", feet = "", pts = "";
    DS.items.forEach(it => {
      const x = it.z[a], y = it.z[b], p = x * c + y * s, fx = p * c, fy = p * s;
      segs += '<line class="perp" x1="' + X2(x).toFixed(1) + '" y1="' + Y2(y).toFixed(1) + '" x2="' + X2(fx).toFixed(1) + '" y2="' + Y2(fy).toFixed(1) + '"/>';
      feet += '<circle class="foot" cx="' + X2(fx).toFixed(1) + '" cy="' + Y2(fy).toFixed(1) + '" r="2.4"/>';
      pts += marker(it.g, X2(x), Y2(y), 4.4, "", it.i) + '<circle class="hit" cx="' + X2(x).toFixed(1) + '" cy="' + Y2(y).toFixed(1) + '" r="7" data-t="' +
        esc(it.name + " · " + F[a] + " " + sgn(x) + ", " + F[b] + " " + sgn(y) + " · along the line " + sgn(p)) + '"/>';
    });
    g += segs + feet + "</g>" + pts;
    g += '<text class="al" x="' + W2 / 2 + '" y="' + (H2 + 16) + '" text-anchor="middle">drag anywhere in the plot to turn the line</text></svg>';
    $("plot2").innerHTML = g;

    // Variance along and across the line, for every angle; the two always add to 2.
    const CW = 400, CH = 210, l = 34, r = 10, t = 12, bt = 34, top = 2;
    const CX = x => l + x / 180 * (CW - l - r), CY = v => t + (1 - v / top) * (CH - t - bt);
    const along = [], across = [];
    for (let k = 0; k <= 180; k += 2) { const v = varAt(a, b, k); along.push(CX(k).toFixed(1) + "," + CY(v).toFixed(1)); across.push(CX(k).toFixed(1) + "," + CY(2 - v).toFixed(1)); }
    const va = varAt(a, b, d), m = best(a, b);
    let cg = '<svg class="sc" viewBox="0 0 ' + CW + " " + CH + '" role="img" aria-label="Variance along and across the line as it turns">';
    [0, 1, 2].forEach(v => (cg += '<line class="grid" x1="' + l + '" x2="' + (CW - r) + '" y1="' + CY(v) + '" y2="' + CY(v) + '"/><text class="al" x="' + (l - 6) + '" y="' + (CY(v) + 4) + '" text-anchor="end">' + v + "</text>"));
    [0, 45, 90, 135, 180].forEach(k => (cg += '<text class="al" x="' + CX(k) + '" y="' + (CH - bt + 16) + '" text-anchor="middle">' + k + "°</text>"));
    cg += '<text class="al" x="' + ((l + CW - r) / 2) + '" y="' + (CH - 3) + '" text-anchor="middle">angle of the line</text>' +
      '<line class="mx" x1="' + CX(m) + '" x2="' + CX(m) + '" y1="' + t + '" y2="' + (CH - bt) + '"/>' +
      '<polyline class="cv acr" points="' + across.join(" ") + '"/><polyline class="cv alo" points="' + along.join(" ") + '"/>' +
      '<line class="now" x1="' + CX(d) + '" x2="' + CX(d) + '" y1="' + t + '" y2="' + (CH - bt) + '"/>' +
      '<circle class="dotA" cx="' + CX(d) + '" cy="' + CY(va) + '" r="5"/><circle class="dotB" cx="' + CX(d) + '" cy="' + CY(2 - va) + '" r="5"/></svg>';
    $("curve2").innerHTML = cg;
    $("read2").innerHTML =
      '<div><span><span class="sw s1"></span>Variance along the line</span><b>' + va.toFixed(2) + "</b></div>" +
      '<div><span><span class="sw s2"></span>Variance across it (mean squared gap)</span><b>' + (2 - va).toFixed(2) + "</b></div>" +
      '<div><span><span class="sw fl"></span>Total, at any angle</span><b>2.00</b></div>' +
      '<div><span>Correlation of the two features</span><b>' + f2(corr(a, b)) + "</b></div>" +
      '<div><span>Maximum: ' + (1 + Math.abs(corr(a, b))).toFixed(2) + " at " + m.toFixed(0) + "°</span><b>" + (Math.abs(d - m) < 1 ? "you are on it" : "") + "</b></div>";
    $("deg2").value = Math.round(d);
    $("deg2v").textContent = Math.round(d) + "°";
    document.querySelectorAll("#pair2 button").forEach((bn, k) => bn.setAttribute("aria-pressed", String(k === s2.pair)));
  }
  function init2d() {
    $("pair2").innerHTML = PAIRS.map(([a, b]) => '<button type="button">' + esc(F[a]) + " &amp; " + esc(F[b]) + "</button>").join("");
    $("pair2").querySelectorAll("button").forEach((bn, k) => (bn.onclick = () => { s2.pair = k; draw2d(); }));
    $("deg2").oninput = e => { s2.deg = +e.target.value; draw2d(); };
    $("max2").onclick = () => { s2.deg = best(...PAIRS[s2.pair]); draw2d(); };
    let dragging = false;
    const turn = e => {
      const svg = $("p2"), mtx = svg && svg.getScreenCTM();
      if (!mtx) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(mtx.inverse());
      let d = Math.atan2(-(p.y - H2 / 2), p.x - W2 / 2) * 180 / Math.PI;
      d = ((d % 180) + 180) % 180;
      s2.deg = Math.round(d); draw2d();
    };
    const box = $("plot2");
    box.addEventListener("pointerdown", e => { if (e.target.closest("svg")) { dragging = true; box.setPointerCapture(e.pointerId); turn(e); } });
    box.addEventListener("pointermove", e => dragging && turn(e));
    box.addEventListener("pointerup", () => (dragging = false));
    box.addEventListener("pointercancel", () => (dragging = false));
    draw2d();
  }

  /* ---------- 3. All eight: correlation matrix and the variance of each component ---------- */
  function corrMatrix() {
    const cell = 40, l = 92, t = 92, W = l + n * cell + 4, H = t + n * cell + 4;
    let g = '<svg class="sc" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Correlation matrix of the eight features">';
    F.forEach((f, j) => {
      g += '<text class="al" x="' + (l - 6) + '" y="' + (t + j * cell + cell / 2 + 4) + '" text-anchor="end">' + esc(f) + "</text>" +
        '<text class="al" transform="translate(' + (l + j * cell + cell / 2 + 4) + "," + (t - 6) + ') rotate(-55)">' + esc(f) + "</text>";
    });
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const r = corr(i, j), x = l + j * cell, y = t + i * cell;
      g += '<rect class="cc ' + (r >= 0 ? "pos" : "neg") + '" style="fill-opacity:' + Math.abs(r).toFixed(2) + '" x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (cell - 2) + '" height="' + (cell - 2) + '" rx="2"' +
        ' data-t="' + esc(F[i] + " & " + F[j] + ": " + f2(r)) + '"/>' +
        '<text class="cv-t' + (Math.abs(r) > 0.55 ? " inv" : "") + '" x="' + (x + cell / 2) + '" y="' + (y + cell / 2 + 4) + '" text-anchor="middle" pointer-events="none">' + f2(r).replace("0.", ".") + "</text>";
    }
    $("corr").innerHTML = g + "</svg>";
  }
  function scree() {
    const W = 400, H = 230, l = 34, r = 8, t = 18, b = 52, bw = (W - l - r) / n;
    const Y = v => t + (1 - v / 4) * (H - t - b);
    let g = '<svg class="sc" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Variance along each principal component">';
    [0, 1, 2, 3, 4].forEach(v => (g += '<line class="grid' + (v === 1 ? " one" : "") + '" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="al" x="' + (l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + "</text>"));
    let cum = 0;
    EIG.forEach((v, k) => {
      cum += ALL.frac[k];
      const x = l + k * bw + 4, w = bw - 8;
      g += '<rect class="sb' + (k < 3 ? " top3" : "") + '" x="' + x.toFixed(1) + '" y="' + Y(v).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (Y(0) - Y(v)).toFixed(1) + '" rx="2"' +
        ' data-t="' + esc("PC" + (k + 1) + ": variance " + v.toFixed(2) + ", " + (ALL.frac[k] * 100).toFixed(1) + "% of the total; first " + (k + 1) + " together " + (cum * 100).toFixed(0) + "%") + '"/>' +
        '<text class="al nm" x="' + (x + w / 2) + '" y="' + (Y(v) - 5) + '" text-anchor="middle">' + v.toFixed(2) + "</text>" +
        '<text class="al" x="' + (x + w / 2) + '" y="' + (H - b + 16) + '" text-anchor="middle">PC' + (k + 1) + "</text>" +
        '<text class="al" x="' + (x + w / 2) + '" y="' + (H - b + 32) + '" text-anchor="middle">' + Math.round(cum * 100) + "%</text>";
    });
    g += '<text class="al" x="' + (l - 6) + '" y="' + (H - b + 32) + '" text-anchor="end">Σ</text>' +
      '<text class="al" x="' + (W - r) + '" y="' + (Y(1) - 5) + '" text-anchor="end">one feature’s worth</text>' +
      '<text class="al" x="' + ((l + W - r) / 2) + '" y="' + (H - 3) + '" text-anchor="middle">cumulative share of the total variance (8)</text></svg>';
    $("scree").innerHTML = g;
  }

  /* ---------- 4. What the components mean: weights and the states' coordinates ---------- */
  const s4 = { pair: [0, 1] };
  function barStyle(v) { const w = Math.min(1, Math.abs(v)) * 50; return "left:" + (v >= 0 ? 50 : 50 - w) + "%;width:" + w + "%"; }
  function weights() {
    $("wts").innerHTML = [0, 1, 2].map(k => {
      const v = ALL.U[k];
      return '<div class="vec"><div class="vt">u' + SUB[k] + ' <b class="vn">“' + PCN[k] + '”</b> <span>· ' + Math.round(ALL.frac[k] * 100) + "% of the variance</span></div>" +
        '<div class="bars">' + F.map((f, j) => {
          const a = Math.abs(v[j]);
          return '<div class="br' + (a >= 0.3 ? " hi" : a < 0.15 ? " lo" : "") + '"><span>' + esc(f) + '</span><span class="bt"><i class="bar s1" style="' + barStyle(v[j]) + '"></i></span><span class="bv">' + f2(v[j]) + "</span></div>";
        }).join("") + "</div></div>";
    }).join("");
  }
  function scores() {
    const [a, b] = s4.pair, W = 520, H = 400, pad = 18, mb = 26;
    const pts = DS.items.map(it => ({ it, x: dot(it.z, ALL.U[a]), y: dot(it.z, ALL.U[b]) }));
    const ex = Math.max(...pts.map(p => Math.abs(p.x))) * 1.08, ey = Math.max(...pts.map(p => Math.abs(p.y))) * 1.08;
    const k = Math.min((W - 2 * pad) / (2 * ex), (H - 2 * pad) / (2 * ey));
    const X = x => W / 2 + x * k, Y = y => H / 2 - y * k;
    let g = '<svg class="sc" viewBox="0 0 ' + W + " " + (H + mb) + '" role="img" aria-label="The 50 states on principal components ' + (a + 1) + " and " + (b + 1) + '">' +
      '<line class="ax" x1="' + pad + '" x2="' + (W - pad) + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/>' +
      '<line class="ax" x1="' + X(0) + '" x2="' + X(0) + '" y1="' + pad + '" y2="' + (H - pad) + '"/>' +
      '<text class="al nm" x="' + (W - pad) + '" y="' + (H + mb - 6) + '" text-anchor="end">u' + SUB[a] + " “" + PCN[a] + "” →</text>" +
      '<text class="al nm" x="' + (X(0) + 6) + '" y="' + (pad - 4) + '">↑ u' + SUB[b] + " “" + PCN[b] + "”</text>";
    let hits = "";
    pts.forEach(p => {
      g += marker(p.it.g, X(p.x), Y(p.y), 4.6, "", p.it.i) + '<text class="lb" x="' + (X(p.x) + 7).toFixed(1) + '" y="' + (Y(p.y) + 4).toFixed(1) + '">' + DS.postal[p.it.name] + "</text>";
      hits += '<circle class="hit" data-i="' + p.it.i + '" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="8" data-t="' +
        esc(p.it.name + " · u" + SUB[a] + " " + sgn(p.x) + " · u" + SUB[b] + " " + sgn(p.y) + " · click to reconstruct") + '"/>';
    });
    $("scores").innerHTML = g + hits + "</svg>";
    document.querySelectorAll("#pair4 button").forEach(bn => bn.setAttribute("aria-pressed", String(bn.dataset.pair === s4.pair.join(","))));
  }

  /* ---------- 5. Keeping k components: reconstructing a state ---------- */
  const s5 = { state: DS.items.findIndex(it => it.name === "Alaska"), k: 2 };
  const ZM = 3.5, zx = z => 50 + 50 * Math.max(-1, Math.min(1, z / ZM));
  function recon() {
    const it = DS.items[s5.state], k = s5.k, rec = Array(n).fill(0), c = ALL.U.map(u => dot(it.z, u));
    for (let q = 0; q < k; q++) ALL.U[q].forEach((x, j) => (rec[j] += c[q] * x));
    const err = it.z.reduce((t, x, j) => t + (x - rec[j]) ** 2, 0), len = it.z.reduce((t, x) => t + x * x, 0);
    let h = '<div class="bh rh"><span>feature</span><span>z</span><span>−' + ZM + "   0   +" + ZM + "</span><span>rebuilt</span></div>";
    F.forEach((f, j) => {
      const a = Math.min(zx(0), zx(rec[j])), w = Math.abs(zx(rec[j]) - zx(0)), gap = Math.abs(it.z[j] - rec[j]);
      h += '<div class="br rr' + (gap > 0.75 ? " miss" : "") + '"><span>' + esc(f) + '</span><span class="bz">' + sgn(it.z[j]) + '</span><span class="bt">' +
        '<i class="gap" style="left:' + Math.min(zx(it.z[j]), zx(rec[j])) + "%;width:" + Math.abs(zx(it.z[j]) - zx(rec[j])) + '%"></i>' +
        '<i class="bar s1" style="left:' + a + "%;width:" + w + '%"></i><i class="zt" style="left:' + zx(it.z[j]) + '%"></i></span><span class="bv">' + sgn(rec[j]) + "</span></div>";
    });
    $("rbars").innerHTML = h;
    const kept = ALL.frac.slice(0, k).reduce((s, x) => s + x, 0);
    $("rcoef").innerHTML = k ? "Coordinates: " + c.slice(0, k).map((x, q) => "u" + SUB[q] + " " + sgn(x)).join(" · ") : "With no components, every state is rebuilt as the average state, all zeros.";
    $("rread").innerHTML =
      '<div><span>' + esc(it.name) + ": squared distance from average</span><b>" + len.toFixed(2) + "</b></div>" +
      '<div><span>' + esc(it.name) + ": squared error left with " + k + " component" + (k === 1 ? "" : "s") + "</span><b>" + err.toFixed(2) + " (" + Math.round(100 * err / len) + "%)</b></div>" +
      '<div><span>All 50 states: share of variance kept</span><b>' + Math.round(kept * 100) + "%</b></div>";
    $("rstate").value = String(s5.state);
    document.querySelectorAll("#kseg button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.k === k)));
  }
  function initRecon() {
    $("rstate").innerHTML = DS.items.map((it, i) => '<option value="' + i + '">' + esc(it.name) + "</option>").join("");
    $("rstate").onchange = e => { s5.state = +e.target.value; recon(); };
    $("kseg").innerHTML = [...Array(n + 1).keys()].map(k => '<button type="button" data-k="' + k + '">' + k + "</button>").join("");
    $("kseg").querySelectorAll("button").forEach(b => (b.onclick = () => { s5.k = +b.dataset.k; recon(); }));
    recon();
  }

  if (typeof document === "undefined" || !$("plot2")) return;
  zTable();
  init2d();
  corrMatrix();
  scree();
  weights();
  document.querySelectorAll("#pair4 button").forEach(b => (b.onclick = () => { s4.pair = b.dataset.pair.split(",").map(Number); scores(); }));
  scores();
  $("scores").addEventListener("click", e => {
    const t = e.target.closest && e.target.closest(".hit");
    if (t) { s5.state = +t.dataset.i; recon(); $("recon").scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  });
  initRecon();
  document.querySelectorAll(".rlegend").forEach(el => (el.innerHTML = legend()));
  ["w2d", "w8", "w4"].forEach(id => tooltips($(id)));
})();
