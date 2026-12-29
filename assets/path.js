/* =============================================================================
   Part four: the rocky path to the part-two targets, ETH and BTC, to Dec 2030.
   Candles for the authored months come from scenarios.json verbatim; the rest
   are derived deterministically from the monthly closes, so the file stays
   editable by hand. Live spot is drawn over the top: the scenario is a drawing,
   and the drift from where it was drawn is shown rather than hidden.
   ============================================================================= */
Shell.mount("path");
(function () {
"use strict";
const { t } = I18N, S = Shell, $ = id => document.getElementById(id);
const FR = () => I18N.lang === "fr";

let SC = null, D = null;
let asset = "eth", mode = "bull", showRails = true, useLog = true, showSpot = true;
let sel = null, hover = null;

const M = { l: 14, r: 84, t: 18, b: 40 }, W = 920, H = 480;
const PW = W - M.l - M.r, PH = H - M.t - M.b;
const COL = { eth: "#8b9bff", btc: "#f0a340" };
const CASE = { base: "#5b9bd5", bull: "#2ec27e" };

/* ---------------------------------------------------------------- candles */
/* Deterministic wick from a seeded hash, so the chart is stable across reloads
   and across languages — a random wick would redraw differently every render. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}
/* scenario copy is authored in the JSON, English first with a French twin beside
   it: *_fr on the objects, a fourth element on the rails */
const fr2 = (o, key) => (FR() && o[key + "_fr"]) || o[key];
const railWhy = r => (FR() && r[3]) || r[2];

function candles(a, k) {
  const p = SC[a][k];
  if (p._c) return p._c;
  const out = [];
  for (let i = 0; i < p.closes.length; i++) {
    if (p.ohlc && p.ohlc[i]) { out.push(p.ohlc[i].slice()); continue; }
    const c = p.closes[i];
    const o = i ? p.closes[i-1] : c * 0.985;
    const hiB = Math.max(o, c), loB = Math.min(o, c);
    const r1 = hash(a + k + i + "h"), r2 = hash(a + k + i + "l");
    const swing = Math.abs(c / o - 1);
    const amp = 0.012 + swing * 0.55;
    out.push([Math.round(o), Math.round(hiB * (1 + amp * (0.35 + r1))),
              Math.round(loB * (1 - amp * (0.35 + r2))), Math.round(c)]);
  }
  p._c = out;
  return out;
}

const bounds = () => {
  const all = [];
  ["base","bull"].forEach(k => candles(asset, k).forEach(d => { all.push(d[1], d[2]); }));
  const sp = liveSpot();
  if (sp) all.push(sp);
  return [Math.min.apply(null, all) * 0.9, Math.max.apply(null, all) * 1.08];
};
let LO = 1, HI = 2;
const scale = p => {
  if (p <= 0) return M.t + PH;
  if (useLog) {
    const a = Math.log10(LO), b = Math.log10(HI);
    return M.t + PH - (Math.log10(p) - a) / (b - a) * PH;
  }
  return M.t + PH - (p - LO) / (HI - LO) * PH;
};
const slot = () => PW / SC.months.length;
const cx = i => M.l + slot() * (i + 0.5);
const el = (n, a) => { const e = document.createElementNS("http://www.w3.org/2000/svg", n);
  for (const k in a) e.setAttribute(k, a[k]); return e; };

function liveSpot() {
  if (!D) return null;
  return asset === "eth" ? D.stats.eth_now : (D.market && D.market.btc_usd);
}
function monthLabel(i) {
  const [y, m] = SC.months[i].split("-").map(Number);
  return new Date(Date.UTC(y, m-1, 1)).toLocaleDateString(S.loc(), {month:"short", year:"2-digit", timeZone:"UTC"});
}
const money = v => S.usd(v, 0);

/* ---------------------------------------------------------------- draw */
function draw() {
  const svg = $("chart");
  svg.textContent = "";
  [LO, HI] = bounds();

  /* rails */
  SC[asset].rails.forEach(r => {
    const [p, kind] = r, y = scale(p);
    if (y < M.t || y > M.t + PH) return;
    /* rails off still leaves a plain gridline, so the price axis stays readable */
    svg.appendChild(el("line", {x1:M.l, y1:y, x2:M.l+PW, y2:y,
      stroke: showRails ? (kind === "ath" ? "#c99a3c" : "var(--rule)") : "var(--rule-soft)",
      "stroke-width": showRails && kind === "ath" ? 1.2 : 1,
      "stroke-dasharray": showRails ? (kind === "ath" ? "none" : "2 5") : "none",
      opacity: showRails ? (kind === "ath" ? .85 : .5) : .6}));
    const tx = el("text", {x:M.l+PW+8, y:y+3.5, class:"axis"});
    if (kind === "ath") tx.setAttribute("fill", "#c99a3c");
    tx.textContent = (p >= 1000 ? (p/1000).toFixed(p % 1000 ? 1 : 0) + "k" : p) + (kind === "ath" ? "  ATH" : "");
    svg.appendChild(tx);
  });

  /* live spot */
  const sp = liveSpot();
  if (showSpot && sp) {
    const y = scale(sp);
    svg.appendChild(el("line", {x1:M.l, y1:y, x2:M.l+PW, y2:y, stroke:COL[asset],
      "stroke-width":1, "stroke-dasharray":"6 4", opacity:.75}));
    const tx = el("text", {x:M.l+PW+8, y:y+3.5, class:"axis", fill:COL[asset]});
    tx.textContent = FR() ? "réel" : "live";
    svg.appendChild(tx);
  }

  /* selected drawdown */
  if (sel) {
    const c = SC[asset][sel.k].corr[sel.i];
    const x0 = cx(c.a) - slot()*.5, x1 = cx(c.b) + slot()*.5;
    svg.appendChild(el("rect", {x:x0, y:M.t, width:Math.max(x1-x0,2), height:PH, fill:"#ef5350", opacity:.09}));
    [c.hi, c.lo].forEach(v => svg.appendChild(el("line",
      {x1:x0, y1:scale(v), x2:x1, y2:scale(v), stroke:"#ef5350", "stroke-width":1.2})));
    const lab = el("text", {x:(x0+x1)/2, y:scale(c.lo)+16, "text-anchor":"middle",
      fill:"#ef5350", "font-size":12, "font-weight":600});
    lab.textContent = "−" + S.num((1-c.lo/c.hi)*100, 1) + " %";
    svg.appendChild(lab);
  }

  if (mode === "both") {
    ["base","bull"].forEach(k => {
      const cs = candles(asset, k);
      const pts = cs.map((d, i) => [cx(i), scale(d[3])]);
      svg.appendChild(el("path", {d:"M"+pts.map(p=>p.join(",")).join(" L "), fill:"none",
        stroke:CASE[k], "stroke-width":2.2, "stroke-linejoin":"round"}));
      const last = pts[pts.length-1];
      svg.appendChild(el("circle", {cx:last[0], cy:last[1], r:4.5, fill:CASE[k],
        stroke:"var(--panel)", "stroke-width":2}));
    });
  } else {
    const cs = candles(asset, mode), sr = sel ? SC[asset][sel.k].corr[sel.i] : null;
    cs.forEach((d, i) => {
      const [o,h,l,c] = d, up = c >= o, col = up ? "#2ec27e" : "#ef5350";
      const dim = sr && (i < sr.a || i > sr.b) ? .45 : 1;
      const g = el("g", {opacity:dim});
      g.appendChild(el("line", {x1:cx(i), y1:scale(h), x2:cx(i), y2:scale(l), stroke:col, "stroke-width":1.5}));
      const yt = scale(Math.max(o,c)), yb = scale(Math.min(o,c));
      g.appendChild(el("rect", {x:cx(i)-slot()*.3, y:yt, width:Math.max(slot()*.6,1),
        height:Math.max(yb-yt,1.5), fill:col, rx:1}));
      svg.appendChild(g);
    });
  }

  /* x axis — every 4th month keeps the labels readable */
  SC.months.forEach((m, i) => {
    if (i % 4) return;
    const tx = el("text", {x:cx(i), y:M.t+PH+20, "text-anchor":"middle", class:"axis"});
    tx.textContent = monthLabel(i);
    svg.appendChild(tx);
  });

  if (hover != null)
    svg.appendChild(el("line", {x1:cx(hover), y1:M.t, x2:cx(hover), y2:M.t+PH,
      stroke:"var(--ink-3)", "stroke-width":1, "stroke-dasharray":"3 3"}));

  svg.appendChild(el("rect", {x:M.l, y:M.t, width:PW, height:PH, fill:"transparent"}));
  svg.appendChild(el("rect", {x:M.l, y:M.t, width:PW, height:PH, fill:"none",
    stroke:"var(--rule)", "stroke-width":1}));
  readout();
}

function readout() {
  const i = hover != null ? hover : SC.months.length - 1;
  if (mode === "both") {
    $("readout").innerHTML = `<span class="mo">${monthLabel(i)}</span>` +
      ["base","bull"].map(k => `<span style="color:${CASE[k]}">${t("common."+k)} ` +
        `<b style="color:${CASE[k]}">${money(candles(asset,k)[i][3])}</b></span>`).join("");
    return;
  }
  const d = candles(asset, mode)[i], ch = (d[3]/d[0]-1)*100;
  $("readout").innerHTML = `<span class="mo">${monthLabel(i)}</span>` +
    `<span>O <b>${money(d[0])}</b></span><span>H <b>${money(d[1])}</b></span>` +
    `<span>L <b>${money(d[2])}</b></span><span>C <b>${money(d[3])}</b></span>` +
    `<span style="color:${ch>=0?"var(--up)":"var(--down)"};font-weight:500">` +
    `${ch>=0?"+":"−"}${S.num(Math.abs(ch),1)} %</span>`;
}

/* ---------------------------------------------------------------- panels */
const cell = (k,v,x,col) => `<div class="cell"><div class="k">${k}</div>` +
  `<div class="v"${col?` style="color:${col}"`:""}>${v}</div><div class="x">${x||""}</div></div>`;

function stats() {
  const yr = SC.months[SC.months.length-1].split("-")[0];
  const sp = liveSpot() || SC.anchor[asset];
  if (mode === "both") {
    $("strip").innerHTML = ["base","bull"].map(k => {
      const p = SC[asset][k], mx = Math.max.apply(null, p.corr.map(c=>1-c.lo/c.hi))*100;
      return cell(t("common."+k)+" · "+t("common.target"), money(p.target),
                  t("pa.stat.mult",{x:S.num(p.target/sp,1)+"×"}), CASE[k]) +
             cell(t("common."+k)+" · "+t("pa.stat.worst"), "−"+S.num(mx,0)+" %", "", "var(--down)");
    }).join("");
    return;
  }
  const p = SC[asset][mode];
  const drops = p.corr.map(c => 1-c.lo/c.hi);
  const mx = Math.max.apply(null, drops)*100;
  const avg = drops.reduce((a,b)=>a+b,0)/drops.length*100;
  const ath = SC[asset].ath;
  let athMonth = "—";
  if (ath) {
    const idx = candles(asset, mode).findIndex(d => d[3] > ath);
    athMonth = idx >= 0 ? monthLabel(idx) : t("pa.never");
  }
  $("strip").innerHTML =
    cell(t("pa.stat.target",{year:yr}), money(p.target),
         t("pa.stat.mult",{x:S.num(p.target/sp,1)+"×"}), COL[asset]) +
    cell(t("pa.stat.worst"), "−"+S.num(mx,0)+" %", "", "var(--down)") +
    cell(t("pa.stat.count"), p.corr.length, t("pa.stat.avg",{x:"−"+S.num(avg,0)+" %"})) +
    cell(t("pa.stat.ath"), athMonth, ath ? money(ath) : "");
}

function corrections() {
  const ks = mode === "both" ? ["base","bull"] : [mode];
  $("corr").innerHTML = ks.map(k => SC[asset][k].corr.map((c,i) => {
    const pc = (1-c.lo/c.hi)*100, on = sel && sel.k===k && sel.i===i;
    return `<button class="crow" data-k="${k}" data-i="${i}" aria-pressed="${on}">` +
      `<span class="when">${fr2(c, "label")}<em${mode==="both"?` style="color:${CASE[k]}"`:""}>` +
      `${mode==="both"?t("common."+k):monthLabel(c.a)+(c.b!==c.a?" – "+monthLabel(c.b):"")}</em></span>` +
      `<span class="span">${money(c.hi)} → ${money(c.lo)}</span>` +
      `<span class="drop">−${S.num(pc,1)} %</span>` +
      `<p class="why">${fr2(c, "note")}</p></button>`;
  }).join("")).join("");
  $("corr").querySelectorAll(".crow").forEach(b => b.onclick = () => {
    const k = b.dataset.k, i = +b.dataset.i;
    sel = (sel && sel.k===k && sel.i===i) ? null : {k,i};
    if (sel && mode !== "both" && mode !== k) setMode(k); else { corrections(); draw(); }
  });
}

function ladder() {
  $("lhead").innerHTML = `<th>${t("pa.ladder.level")}</th><th style="text-align:left">${t("pa.ladder.why")}</th>` +
    `<th style="text-align:left">${t("pa.ladder.when")}</th>`;
  const ks = mode === "both" ? ["base","bull"] : [mode];
  $("ladder").innerHTML = SC[asset].rails.map(r => {
    const [p, kind] = r, why = railWhy(r);
    const cleared = ks.map(k => {
      const idx = candles(asset,k).findIndex(d => d[3] > p);
      return idx >= 0 ? monthLabel(idx) : t("pa.never");
    });
    return `<tr><td style="${kind==="ath"?"color:#c99a3c":""}">${money(p)}` +
      `${kind==="ath"?(FR()?" — record":" — ATH"):""}</td>` +
      `<td style="text-align:left">${why}</td>` +
      `<td style="text-align:left" class="mono">${ks.map((k,i)=>
        mode==="both" ? `<span style="color:${CASE[k]}">${cleared[i]}</span>` : cleared[i]).join(" / ")}</td></tr>`;
  }).join("");
}

function driftBox() {
  const sp = liveSpot(), anchor = SC.anchor[asset];
  if (!sp) { $("drift").innerHTML = ""; $("anchornote").textContent = ""; return; }
  const drift = sp/anchor - 1;
  $("anchornote").textContent = t("pa.anchor.note", {
    date: S.date(SC.authored), asset: t("common."+asset),
    anchor: money(anchor), now: money(sp), drift: S.signed(drift,1)});
  /* the drawing this one replaced, and how it did: `previous` in scenarios.json */
  const pv = (SC.previous || []).slice(-1)[0], e = pv && pv.expected && pv.expected[asset];
  $("prevnote").textContent = e ? t("pa.prev", {
    date: S.date(pv.authored), asset: t("common."+asset), from: money(pv.anchor[asset]),
    lo: money(e.base), hi: money(e.bull), now: money(anchor),
    gap: S.pct(1 - anchor / Math.min(e.base, e.bull), 0)}) : "";
  $("drift").innerHTML = Math.abs(drift)*100 > SC.drift_warn_pct
    ? `<div class="banner">${t("pa.anchor.warn",{pct:SC.drift_warn_pct+" %"})}</div>` : "";
}

/* ---------------------------------------------------------- ether in bitcoin */
/* Everything here is read against SC.ratio: the resistance line, the levels and
   the two drawn routes. History and averages are live (tracker.json > ratio). */
const DAY = 864e5, ms = d => Date.parse(d);
function lineAt(date) {
  const L = SC.ratio.line, a = ms(L.from[0]), b = ms(L.to[0]);
  return L.from[1] * Math.pow(L.to[1] / L.from[1], (ms(date) - a) / (b - a));
}
const r4 = v => S.num(v, 4);
function ratioNow() {
  const T = (D && D.tracker) || {}, r = T.ratio;
  return r ? { v: r.last, d: r.as_of, r } : { v: D.market.ethbtc, d: D.market.as_of.slice(0, 10), r: null };
}

function ratioChart() {
  const svg = $("rchart"), R = SC.ratio, hist = (ratioNow().r || { weeks: [] }).weeks;
  const W2 = Math.max(300, Math.min(920, svg.parentNode.clientWidth - 26)), H2 = W2 < 500 ? 300 : 360;
  const l = 6, r = 52, tp = 12, bt = 26, x0 = ms("2021-11-01"), x1 = ms("2031-01-15");
  const X = d => l + (d - x0) / (x1 - x0) * (W2 - l - r);
  const lo = Math.log(0.015), hi = Math.log(0.115), Y = v => tp + (hi - Math.log(v)) / (hi - lo) * (H2 - tp - bt);
  const path = p => p.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" ");
  let h = "";
  [0.02, 0.03, 0.04, 0.06, 0.08, 0.1].forEach(v => { h += `<line class="gl" x1="${l}" x2="${W2 - r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>` +
    `<text class="axis" x="${W2 - r + 8}" y="${(Y(v) + 4).toFixed(1)}">${S.num(v, 2)}</text>`; });
  for (let y = 2022; y <= 2030; y += W2 < 500 ? 2 : 1)
    h += `<text class="axis" x="${X(ms(y + "-07-01")).toFixed(1)}" y="${H2 - 7}" text-anchor="middle">${y}</text>`;
  [["confirm", "var(--ink)"], ["void", "var(--down)"]].forEach(([k, c]) => { const y = Y(R.levels[k]).toFixed(1);
    h += `<line x1="${X(ms("2026-06-01")).toFixed(1)}" x2="${W2 - r}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="1" stroke-dasharray="3 4"/>`; });
  const end = "2027-12-31";
  h += `<path d="${path([[X(ms(R.line.from[0])), Y(R.line.from[1])], [X(ms(end)), Y(lineAt(end))]])}" fill="none" stroke="#e0a33c" stroke-width="1.6"/>`;
  if (hist.length) h += `<path d="${path(hist.map(q => [X(ms(q[0]) + 6 * DAY), Y(q[1])]))}" fill="none" stroke="${COL.eth}" stroke-width="1.8" stroke-linejoin="round"/>`;
  /* a scenario point is a month's close; the first one is the day it was drawn */
  const mEnd = (m, i) => { if (!i) return ms(SC.authored); const [y, k] = m.split("-").map(Number); return Date.UTC(y, k, 0); };
  ["base", "bull"].forEach(k => { const p = R[k].map((v, i) => [X(mEnd(SC.months[i], i)), Y(v)]), e = p[p.length - 1];
    h += `<path d="${path(p)}" fill="none" stroke="${CASE[k]}" stroke-width="1.8" stroke-linejoin="round" stroke-dasharray="5 3"/>` +
      `<circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="4" fill="${CASE[k]}"/>`; });
  svg.setAttribute("viewBox", `0 0 ${W2} ${H2}`);
  svg.setAttribute("aria-label", t("pa.r"));
  svg.innerHTML = h;
  $("rkey").innerHTML = [[COL.eth, "pa.r.k.real"], ["#e0a33c", "pa.r.k.line"], [CASE.base, "common.base"], [CASE.bull, "common.bull"],
    ["var(--ink)", "pa.r.k.conf"], ["var(--down)", "pa.r.k.void"]].map(([c, k]) =>
    `<span class="lg"><span class="dash" style="background:${c}"></span>${t(k)}</span>`).join("");
}

function conditions(now) {
  const T = D.tracker || {}, L = SC.ratio.levels, r = now.r, c = T.caps, out = [];
  const add = (id, val, ok) => { if (ok != null) out.push([id, val, ok]); };
  const line = lineAt(now.d);
  if (r) {
    const wk = lineAt(new Date(ms(r.closed[0]) + 6 * DAY).toISOString().slice(0, 10));
    add("line", S.signed(r.closed[1] / wk - 1, 1), r.closed[1] > wk);
    add("d200", r4(r.d200), now.v > r.d200);
    add("high", r4(r.closed[1]), r.closed[1] > L.confirm);
    add("w200", r4(r.w200), now.v > r.w200);
  } else add("line", S.signed(now.v / line - 1, 1), now.v > line);
  if (c && T.etf_eth && T.etf_btc) {
    /* flows as a share of each coin's value, or the larger one always wins */
    const e = T.etf_eth.d5 * 1e6 / c.eth.cap, b = T.etf_btc.d5 * 1e6 / c.btc.cap, bp = v => (v < 0 ? "−" : "+") + S.num(Math.abs(v) * 1e4, 1);
    add("flows", t("pa.r.bp", { e: bp(e), b: bp(b) }), e > b);
  }
  if (T.stables) add("stables", S.pct(T.stables.share, 1), T.stables.share >= 0.5);
  /* 144 blocks a day at 3.125 bitcoin, until the halving of 2028 */
  if (T.staking && c) { const e = T.staking.issuance, b = 3.125 * 144 * 365 / c.btc.supply * (new Date() < new Date("2028-04-15") ? 1 : 0.5);
    add("supply", t("pa.r.sup", { e: S.num(e * 100, 2), b: S.num(b * 100, 2) }), e < b); }
  if (T.specs) add("pq", T.specs["EIP-8141"] === "Final" ? t("pa.r.pq.yes") : t("pa.r.pq.no"), T.specs["EIP-8141"] === "Final");
  $("ctitle").textContent = t("pa.r.cond", { a: out.filter(x => x[2]).length, n: out.length });
  $("conds").innerHTML = out.map(([id, v, ok]) => `<div class="cond" style="--c:${ok ? "var(--up)" : "var(--ink-3)"}"><b>${t("pa.r.c." + id)}</b>` +
    `<span class="vl">${v}</span><span class="ru">${t("pa.r.c." + id + ".r")}</span><span class="stt">${t(ok ? "pa.r.met" : "pa.r.unmet")}</span></div>`).join("");
}

function ratioView() {
  if (!SC.ratio || !D) return;
  const now = ratioNow(), L = SC.ratio.levels, line = lineAt(now.d), v = now.v;
  const st = v < L.void ? "void" : v < line ? "back" : (now.r ? now.r.closed[1] : v) > L.confirm ? "conf" : "young";
  const col = { void: "var(--down)", back: "var(--warn)", conf: "var(--up)", young: "var(--eth)" }[st];
  $("rfigs").innerHTML =
    cell(t("pa.r.now"), r4(v), t("pa.r.st." + st), col) +
    cell(t("pa.r.line"), r4(line), t("pa.r.line.x", { p: S.signed(v / line - 1, 1) })) +
    cell(t("pa.r.conf"), r4(L.confirm), t("pa.r.conf.x")) +
    cell(t("pa.r.void"), r4(L.void), t("pa.r.void.x"), "var(--down)");
  $("rnote").textContent = t("pa.r.note");
  $("rcases").innerHTML = ["base", "bull"].map(k => {
    const p = SC.ratio[k], e = p[p.length - 1];
    return `<div class="case"><div class="lbl" style="color:${CASE[k]}">${t("common." + k)}</div>` +
      `<div class="row"><span>${t("pa.r.end")}</span><b>${S.num(e, 3)}</b></div>` +
      `<p>${t("pa.r." + k + ".ta")}</p><p>${t("pa.r." + k + ".fa")}</p><p>${t("pa.r." + k + ".end")}</p></div>`; }).join("");
  conditions(now); ratioChart();
}
window.addEventListener("resize", () => { if (SC && SC.ratio && D) ratioChart(); });

/* ---------------------------------------------------------------- wiring */
/* ------------------------------------------------------- monthly momentum */
/* Both panels are drawn from monthly closes computed in the nightly job, so the
   page only has to lay them out. MACD is taken on the log of the close: an asset
   that has moved four orders of magnitude cannot be read on a linear one. */
const MM = { l: 46, r: 14, t: 14, b: 26 }, MW = 920;

function momX(n, i, w) { return MM.l + (n < 2 ? 0 : i / (n - 1) * w); }

/* Roughly eight labels, always a whole number of years apart, and always
   including the last month so the reader can see where the series ends. */
function momLabels(months, w, h) {
  const n = months.length, every = Math.max(12, Math.ceil(n / 8 / 12) * 12);
  let g = "";
  for (let i = n - 1; i >= 0; i -= every) {
    g += `<text class="axis" x="${momX(n, i, w).toFixed(1)}" y="${h - 8}" ` +
         `text-anchor="middle">${months[i].slice(0, 4)}</text>`;
  }
  return g;
}

function drawMacd(m) {
  const H = 240, w = MW - MM.l - MM.r, h = H - MM.t - MM.b;
  const n = m.months.length;
  const all = m.macd.concat(m.signal, m.hist);
  const hi = Math.max.apply(null, all), lo = Math.min.apply(null, all);
  const pad = (hi - lo) * 0.08 || 1;
  const Y = v => MM.t + h - (v - (lo - pad)) / ((hi + pad) - (lo - pad)) * h;
  const zero = Y(0);
  let g = `<line class="gl" x1="${MM.l}" x2="${MM.l + w}" y1="${zero.toFixed(1)}" y2="${zero.toFixed(1)}"/>` +
          `<text class="axis" x="${MM.l - 8}" y="${(zero + 4).toFixed(1)}" text-anchor="end">0</text>`;
  const bw = Math.max(w / n * 0.62, 1);
  m.hist.forEach((v, i) => {
    const x = momX(n, i, w), y = Y(v), y0 = zero;
    g += `<rect x="${(x - bw / 2).toFixed(1)}" y="${Math.min(y, y0).toFixed(1)}" ` +
         `width="${bw.toFixed(1)}" height="${Math.max(Math.abs(y0 - y), 0.8).toFixed(1)}" ` +
         `fill="${v >= 0 ? "#2ec27e" : "#ef5350"}" opacity=".78"><title>${m.months[i]}</title></rect>`;
  });
  const path = vals => vals.map((v, i) =>
    (i ? "L" : "M") + momX(n, i, w).toFixed(1) + " " + Y(v).toFixed(1)).join(" ");
  g += `<path d="${path(m.macd)}" fill="none" stroke="${COL[asset]}" stroke-width="1.8"/>`;
  g += `<path d="${path(m.signal)}" fill="none" stroke="var(--ink-3)" stroke-width="1.4" stroke-dasharray="4 3"/>`;
  g += momLabels(m.months, w, H);
  $("macd").innerHTML = g;
  $("macdkey").innerHTML =
    `<span class="lg"><span class="dash" style="background:#2ec27e"></span>${t("pa.macd.up")}</span>` +
    `<span class="lg"><span class="dash" style="background:#ef5350"></span>${t("pa.macd.dn")}</span>` +
    `<span class="lg"><span class="dash" style="background:${COL[asset]}"></span>${t("pa.macd.line")}</span>` +
    `<span class="lg"><span class="dash" style="background:var(--ink-3)"></span>${t("pa.macd.sig")}</span>`;
}

/* The conventional 30 and 70 are daily-chart levels: on monthly closes neither
   asset has ever printed below 40, so a fixed band would mark nothing. The
   builder supplies each asset's own tenth and ninetieth percentile instead. */
const rsiLo = m => m.rsi_lo != null ? m.rsi_lo : 30;
const rsiHi = m => m.rsi_hi != null ? m.rsi_hi : 70;

function drawRsi(m) {
  const H = 200, w = MW - MM.l - MM.r, h = H - MM.t - MM.b;
  const n = m.months.length;
  const lo = rsiLo(m), hi = rsiHi(m);
  /* Fit the axis to the readings. Drawing 0 to 100 would spend two thirds of the
     height on a range this asset has never entered, and turn the lower band into
     a slab rather than a band. */
  const vals = m.rsi.filter(v => v != null);
  const dMin = Math.max(0, Math.floor((Math.min.apply(null, vals) - 5) / 5) * 5);
  const dMax = Math.min(100, Math.ceil((Math.max.apply(null, vals) + 4) / 5) * 5);
  const Y = v => MM.t + h - (v - dMin) / (dMax - dMin) * h;
  let g = "";
  /* the bands are shaded rather than ruled: the point is how long price spends
     inside one, not the moment it touches the edge */
  g += `<rect x="${MM.l}" y="${Y(lo).toFixed(1)}" width="${w}" ` +
       `height="${(Y(dMin) - Y(lo)).toFixed(1)}" fill="#2ec27e" opacity=".1"/>`;
  g += `<rect x="${MM.l}" y="${Y(dMax).toFixed(1)}" width="${w}" ` +
       `height="${(Y(hi) - Y(dMax)).toFixed(1)}" fill="#ef5350" opacity=".1"/>`;
  /* label the two bands and the midpoint, dropping any tick that would collide */
  const ticks = [dMin, lo, 50, hi, dMax].filter((v, i, a) => a.indexOf(v) === i)
    .sort((a, b) => a - b)
    .filter((v, i, a) => i === 0 || Math.abs(Y(v) - Y(a[i - 1])) > 13);
  ticks.forEach(v => {
    const band = v === lo || v === hi;
    g += `<line class="gl" x1="${MM.l}" x2="${MM.l + w}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"` +
         `${band ? ' stroke-dasharray="3 4"' : ""}/>` +
         `<text class="axis" x="${MM.l - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end"` +
         `${band ? ` fill="${v === lo ? "#2ec27e" : "#ef5350"}"` : ""}>${S.num(v, 0)}</text>`;
  });
  const pts = [];
  m.rsi.forEach((v, i) => { if (v != null) pts.push([momX(n, i, w), Y(v), m.months[i]]); });
  g += `<path d="${pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ")}" ` +
       `fill="none" stroke="${COL[asset]}" stroke-width="1.8"/>`;
  const last = pts[pts.length - 1];
  if (last) g += `<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4" ` +
                 `fill="${COL[asset]}" stroke="var(--panel)" stroke-width="2"/>`;
  g += momLabels(m.months, w, H);
  $("rsi").innerHTML = g;
}

/* The longest unbroken run below 30 tells the reader what "prolonged" means in
   months rather than as an adjective. */
function longestOversold(m) {
  const lo = rsiLo(m);
  let best = 0, run = 0, bestEnd = null;
  m.rsi.forEach((v, i) => {
    if (v != null && v <= lo) { run++; if (run > best) { best = run; bestEnd = m.months[i]; } }
    else run = 0;
  });
  return { months: best, end: bestEnd };
}

function momentum() {
  const m = D && D.momentum && D.momentum[asset];
  if (!m || !m.months || m.months.length < 30) {
    ["macd","rsi","macdkey","momfigs"].forEach(i => { if ($(i)) $(i).innerHTML = ""; });
    if ($("momnote")) $("momnote").textContent = "";
    return;
  }
  const label = t("common." + asset);
  $("macdTitle").textContent = t("pa.macd.t", {asset: label});
  $("rsiTitle").textContent = t("pa.rsi.t", {asset: label});
  drawMacd(m); drawRsi(m);

  const hist = m.hist[m.hist.length - 1], r = m.rsi[m.rsi.length - 1];
  let run = 0;
  for (let i = m.hist.length - 1; i >= 0 && (m.hist[i] >= 0) === (hist >= 0); i--) run++;
  const os = longestOversold(m);
  $("momfigs").innerHTML =
    cell(t("pa.mom.phase"), t(hist >= 0 ? "pa.mom.green" : "pa.mom.red"),
         t("pa.mom.run", {n: run}), hist >= 0 ? "#2ec27e" : "#ef5350") +
    cell(t("pa.mom.rsi"), S.num(r, 0),
         t(r <= rsiLo(m) ? "pa.mom.oversold" : r >= rsiHi(m) ? "pa.mom.overbought" : "pa.mom.mid"),
         r <= rsiLo(m) ? "#2ec27e" : r >= rsiHi(m) ? "#ef5350" : "") +
    cell(t("pa.mom.long"), t("pa.mom.months", {n: os.months}),
         os.end ? t("pa.mom.ending", {when: os.end}) : "—");
  $("momnote").textContent = t("pa.mom.note", {
    asset: label, n: m.months.length,
    from: m.months[0], run: run,
    phase: t(hist >= 0 ? "pa.mom.green" : "pa.mom.red").toLowerCase()});
  $("momsrc").textContent = t("pa.mom.src", {source: (D.momentum.source || "")}) + " " +
    t("pa.rsi.bands", {lo: S.num(rsiLo(m), 0), hi: S.num(rsiHi(m), 0), asset: label});
}

function setMode(m) {
  mode = m;
  $("caseseg").querySelectorAll("button").forEach(b =>
    b.setAttribute("aria-pressed", String(b.dataset.k === m)));
  if (sel && m !== "both" && sel.k !== m) sel = null;
  render();
}
function setAsset(a) {
  asset = a; sel = null; hover = null;
  $("assetseg").querySelectorAll("button").forEach(b =>
    b.setAttribute("aria-pressed", String(b.dataset.a === a)));
  $("caseseg").classList.toggle("btc", a === "btc");
  render();
}
function render() {
  if (!SC) return;
  $("lede").textContent = t("pa.lede", {year: SC.months[SC.months.length-1].split("-")[0]});
  $("caseseg").querySelectorAll("button[data-k]").forEach(b => {
    if (b.dataset.k !== "both") b.textContent = t("common." + b.dataset.k);
  });
  driftBox(); stats(); corrections(); ladder(); momentum(); draw(); ratioView();
}

$("assetseg").onclick = e => { const b = e.target.closest("button"); if (b) setAsset(b.dataset.a); };
$("caseseg").onclick  = e => { const b = e.target.closest("button"); if (b) setMode(b.dataset.k); };
$("tRails").onchange = e => { showRails = e.target.checked; draw(); };
$("tLog").onchange   = e => { useLog = e.target.checked; draw(); };
$("tSpot").onchange  = e => { showSpot = e.target.checked; draw(); };

const svg = $("chart");
function locate(ev) {
  const box = svg.getBoundingClientRect();
  const x = (ev.clientX - box.left) / box.width * W;
  const i = Math.floor((x - M.l) / slot());
  return (i >= 0 && i < SC.months.length) ? i : null;
}
svg.addEventListener("pointermove", e => { const i = locate(e); if (i !== hover) { hover = i; draw(); } });
svg.addEventListener("pointerleave", () => { hover = null; draw(); });
Shell.onLang(render);

Promise.all([S.loadScenarios(), S.loadData()])
  .then(([sc, d]) => { SC = sc; D = d; setAsset("eth"); })
  .catch(e => Shell.fail($("strip"), e));
})();
