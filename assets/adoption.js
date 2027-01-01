/* =============================================================================
   Part three: adoption. Two narratives with the evidence on both sides, the
   shares of the market Ethereum already holds, and a board of signals.
   Live figures come from tracker.json (tracker.py), dated editorial ones from
   adoption.json; usage.js draws the "uses" and "banks" views from usage.json.
   No signal is rated by hand where a feed exists: each carries a
   printed rule, and the rating is that rule applied to the figure on screen.
   ============================================================================= */
Shell.mount("adoption");
(function () {
"use strict";
const { t } = I18N, S = Shell, $ = id => document.getElementById(id);
const FR = () => I18N.lang === "fr";
const L = (o, k) => (FR() && o[k + "_fr"]) || o[k];
const C = { eth: "var(--eth)", btc: "var(--btc)", sbet: "var(--sbet)", up: "var(--up)",
            down: "var(--down)", flat: "var(--neutral)", dim: "var(--ink-3)" };
const ST = { good: C.up, flat: C.flat, bad: C.down };
let D = null, T = null, A = null, B = null, U = null, view = "case", fTag = "all", fState = "all", fPillar = "all", hover = null;

const cell = (k, v, x, col) => `<div class="cell"><div class="k">${k}</div>` +
  `<div class="v"${col ? ` style="color:${col}"` : ""}>${v}</div><div class="x">${x || ""}</div></div>`;
const src = s => s ? ` <a class="src" href="${s[1]}" target="_blank" rel="noopener">${s[0]} ↗</a>` : "";
const musd = (v, dp) => v == null ? "—" : FR() ? S.num(v, dp) + " M$" : S.usd(v, dp) + "M";
const signedM = v => v == null ? "—" : (v >= 0 ? "+" : "−") + musd(Math.abs(v), 0);
const signedPt = v => v == null ? "—" : (v >= 0 ? "+" : "−") + S.num(Math.abs(v), 2) + " pt";
const seen = k => T.fetched && T.fetched[k];

/* ------------------------------------------------------------ baseline */
function baseline() {
  const c = T.caps || {}, st = D.stats, eth = c.eth || {}, btc = c.btc || {};
  const e = eth.price || st.eth_now, b = btc.price || D.market.btc_usd;
  /* mNAV is quoted at the last close, so it stays paired with the close it was
     computed on rather than with a live ether price */
  return { eth: e, btc: b, ratio: e / b, mnav: st.mnav_now, sbet: st.sbet_now,
    ecap: eth.cap, bcap: btc.cap, esup: eth.supply, bsup: btc.supply,
    eurusd: D.market.eurusd && D.market.eurusd.rate };
}

/* ------------------------------------------------------------ signals */
/* rule(): good above/below `g`, bad past `b`, flat between. Direction is read
   from the order of the two limits. */
const rule = (v, g, b) => v == null ? null : g > b ? (v >= g ? "good" : v <= b ? "bad" : "flat")
                                                    : (v <= g ? "good" : v >= b ? "bad" : "flat");
function signals() {
  const M = D.market || {}, ed = A.signals, out = [];
  const add = (id, p, value, state, asof, link) => { if (state) out.push({ id, p, value, state, asof, link }); };
  const fee = T.fees && T.fees.prev30 ? T.fees.d30 / T.fees.prev30 - 1 : null;
  const rp = T.realized && B.btc ? B.btc / T.realized.price - 1 : null;
  const mid = T.fed ? (T.fed.lo + T.fed.hi) / 2 : null, sp = T.yields && mid != null ? T.yields.y2 - mid : null;
  const ag = T.agents, agUp = ag && ag.prev30 ? ag.d30 / ag.prev30 - 1 : null;
  const last = D.series[D.series.length - 1].d;

  add("mnav", "net", S.num(B.mnav, 2), rule(B.mnav, 0.85, 1.1), last);
  add("ratio", "net", S.num(B.ratio, 4), rule(B.ratio, 0.035, 0.03), seen("caps"));
  add("basefee", "net", T.basefee && S.num(T.basefee.gwei, 2) + " gwei", T.basefee && rule(T.basefee.gwei, 1, 0.3), seen("basefee"));
  add("fees", "net", S.signed(fee, 0), rule(fee, 0.1, -0.1), seen("fees"));

  add("realized", "flow", S.signed(rp, 1), rule(rp, 0.05, -0.05), T.realized && T.realized.as_of);
  add("etfbtc", "flow", T.etf_btc && signedM(T.etf_btc.d5), T.etf_btc && rule(T.etf_btc.d5, 250, -250), T.etf_btc && T.etf_btc.as_of);
  add("etfeth", "flow", T.etf_eth && signedM(T.etf_eth.d5), T.etf_eth && rule(T.etf_eth.d5, 50, -50), T.etf_eth && T.etf_eth.as_of);
  add("fng", "flow", M.fng && String(M.fng.value), M.fng && rule(M.fng.value, 25, 75), M.fng && M.fng.date);
  const sg = T.strategy;
  add("forced", "flow", sg && t("ad.months", { n: S.num(sg.months, 0) }),
      sg && (sg.months >= 24 && sg.mnav >= 1 ? "good" : sg.months < 12 ? "bad" : "flat"), sg && sg.as_of);

  add("spread", "macro", signedPt(sp), rule(sp, 0, 0.5), T.yields && T.yields.as_of);
  add("y10", "macro", T.yields && S.num(T.yields.y10, 2) + " %", T.yields && rule(T.yields.y10, 4, 4.75), T.yields && T.yields.as_of);
  add("pce", "macro", S.pct(ed.pce.value, 1), rule(ed.pce.value, 0.025, 0.03), ed.pce.as_of, ed.pce.src);
  add("claims", "macro", S.num(ed.claims.value * 1000, 0), rule(ed.claims.value, 230, 200), ed.claims.as_of);

  add("stables", "use", T.stables && S.pct(T.stables.share, 1), T.stables && rule(T.stables.share, 0.5, 0.4), seen("stables"));
  add("tvl", "use", T.tvl && S.pct(T.tvl.share, 1), T.tvl && rule(T.tvl.share, 0.5, 0.4), seen("tvl"));
  add("agents", "use", ag && musd(ag.d30 / 1e6, 1),
      ag && (ag.d30 >= 25e6 && agUp > 0 ? "good" : ag.d30 < 10e6 || agUp < -0.5 ? "bad" : "flat"), ag && ag.as_of);
  add("pq_eth", "use", t("ad.sg.pq_eth.v"), ed.pq_eth.state, ed.pq_eth.as_of, ed.pq_eth.src);
  add("pq_btc", "use", t("ad.sg.pq_btc.v"), ed.pq_btc.state, ed.pq_btc.as_of, ed.pq_btc.src);
  add("law", "use", t("ad.sg.law.v"), ed.law.state, ed.law.as_of, ed.law.src);
  return out;
}

const count = (list, s) => list.filter(x => x.state === s).length;
const verdictKey = p => p >= 0.6 ? "broad" : p >= 0.3 ? "mixed" : "weak";

function drawTop(sg) {
  const g = count(sg, "good"), mult = B.bcap / B.ecap;
  const today = new Date().toISOString().slice(0, 10);
  const nx = A.calendar.filter(e => e.date >= today && (e.tag === "pq" || e.tag === "eth"))[0];
  $("top").innerHTML =
    cell(t("ad.top.sig"), g + " / " + sg.length, t("ad.v." + verdictKey(g / sg.length) + ".s"),
         ST[g / sg.length >= 0.6 ? "good" : g / sg.length >= 0.3 ? "flat" : "bad"]) +
    cell(t("ad.top.next"), nx ? S.date(nx.date) : "—", nx ? L(nx, "text") : "") +
    cell(t("ad.top.ai"), T.agents ? musd(T.agents.d30 / 1e6, 1) : "—", t("ad.top.ai.x")) +
    cell(t("ad.top.flip"), isFinite(mult) ? S.num(mult, 1) + "×" : "—", t("ad.top.flip.x"), C.eth);
}

/* ------------------------------------------------------------ narratives */
const Y0 = 2027, Y1 = 2036;
const RC = { eth: C.eth, btc: C.btc, alt: "#4fb6a8", bank: "#6f7c93" };
function drawRace() {
  const x = y => (y - Y0) / (Y1 - Y0) * 100;
  const yrs = [2027, 2029, 2031, 2033, 2035].map(y => `<span style="left:${x(y)}%">${y}</span>`).join("");
  $("race").innerHTML = `<div class="r"><span></span><div class="yrs">${yrs}</div></div>` +
    A.race.map(r => {
      const a = x(r.from), open = r.to == null, b = open ? 100 : x(r.to);
      /* the label sits after the bar; if the bar ends near the edge, before it, or on it
         when it also starts near the other edge */
      const lab = open ? `left:10px` : b < 60 ? `left:calc(${b}% + 9px)` : a < 35 ? `left:calc(${a}% + 9px);color:#fff` : `right:calc(${100 - a}% + 9px)`;
      return `<div class="r"><div class="who" style="color:${RC[r.kind]}">${L(r, "who")}</div>` +
        `<div class="lane"><i class="${open ? "open" : ""}" style="left:${a}%;width:${b - a}%;` +
        `background-color:${RC[r.kind]};opacity:${open ? .28 : .85}"></i>` +
        `<span style="${lab}">${L(r, "target")}</span></div>` +
        `<p class="st">${L(r, "status")}${src(r.src)}</p></div>`;
    }).join("");
}
const pts = list => `<ul class="pts">${list.map(p => `<li>${L(p, "text")}${src(p.src)}</li>`).join("")}</ul>`;
function drawCases(box, settle, n) {
  $(box).innerHTML = [["for", C.up], ["against", C.down]].map(([k, col]) =>
    `<div class="case"><div class="lbl" style="color:${col}">${t("ad." + k)}</div>${pts(n[k])}</div>`).join("");
  $(settle).innerHTML = `<b>${t("ad.settle")}</b> ${L(n, "settle")}`;
}

function month(m) {
  const [y, k] = m.split("-").map(Number);
  return new Date(Date.UTC(y, k - 1, 1)).toLocaleDateString(S.loc(), { month: "short", year: "2-digit", timeZone: "UTC" });
}
function drawAgents() {
  const g = T.agents;
  if (!g) { $("aifigs").innerHTML = ""; return; }
  const up = g.prev30 ? g.d30 / g.prev30 - 1 : null, ch = g.chains || [];
  $("aifigs").innerHTML =
    cell(t("ad.ai.d30"), musd(g.d30 / 1e6, 1), t("ad.ai.d30.x", { p: S.signed(up, 0) }), up >= 0 ? C.up : C.down) +
    cell(t("ad.ai.share"), T.stables ? S.num(g.d30 / (T.stables.total * 1e9) * 1e6, 0) + " $" : "—", t("ad.ai.share.x")) +
    cell(t("ad.ai.chain"), ch[0] ? ch[0][0] + " " + S.pct(ch[0][1], 0) : "—",
         ch.slice(1, 4).map(c => c[0] + " " + S.pct(c[1], 0)).join(" · "));
  /* drawn at the width it is shown at, so the labels stay readable on a phone */
  const W = Math.max(300, Math.min(920, $("aichart").parentNode.clientWidth - 26)), H = 230, l = W < 500 ? 30 : 52, r = 10, top = 14, bot = 30, ms = g.months, n = ms.length;
  const max = Math.max.apply(null, ms.map(m => m[1])), step = max > 40e6 ? 20e6 : max > 12e6 ? 5e6 : 2e6;
  const hi = Math.ceil(max / step) * step, sl = (W - l - r) / n;
  const Y = v => top + (H - top - bot) * (1 - v / hi);
  let h = "";
  for (let v = 0; v <= hi; v += step)
    h += `<line class="gl" x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}"/>` +
         `<text class="axis" x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${S.num(v / 1e6, 0)}</text>`;
  const partial = i => i === n - 1 && g.as_of.slice(0, 7) === ms[i][0];
  ms.forEach((m, i) => {
    h += `<rect x="${(l + sl * i + sl * .18).toFixed(1)}" y="${Y(m[1]).toFixed(1)}" width="${(sl * .64).toFixed(1)}" ` +
      `height="${Math.max(H - bot - Y(m[1]), 1.5).toFixed(1)}" rx="2" fill="${C.eth}" ` +
      `opacity="${hover === i ? 1 : partial(i) ? .4 : .75}"/>` +
      ((n - 1 - i) % (W < 500 ? 4 : 2) === 0 ? `<text class="axis" x="${(l + sl * (i + .5)).toFixed(1)}" y="${H - 9}" text-anchor="middle">${month(m[0])}</text>` : "") +
      `<rect data-i="${i}" x="${(l + sl * i).toFixed(1)}" y="${top}" width="${sl.toFixed(1)}" height="${H - top}" fill="transparent"/>`;
  });
  const svg = $("aichart");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("aria-label", t("ad.ai.chart"));
  svg.innerHTML = h;
  const i = hover == null ? n - 1 : hover;
  $("airead").innerHTML = `<span>${t("ad.ai.chart")}</span><span class="mo">${month(ms[i][0])}</span>` +
    `<b>${musd(ms[i][1] / 1e6, 1)}</b>${partial(i) ? `<span>${t("ad.ai.partial", { d: S.date(g.as_of) })}</span>` : ""}`;
  $("ainote").textContent = t("ad.ai.note", { d: S.date(g.as_of) });
}

/* ------------------------------------------------------------ engines */
function drawEngines() {
  const sk = T.staking || {}, gap = B.bcap - B.ecap, mult = B.bcap / B.ecap;
  $("flip").innerHTML =
    cell(t("ad.flip.gap"), S.big(gap / 1e9, "USD"),
         t("ad.flip.gap.x", { b: S.big(B.bcap / 1e9, "USD"), e: S.big(B.ecap / 1e9, "USD") })) +
    cell(t("ad.flip.price"), S.usd(B.bcap / B.esup, 0), t("ad.flip.price.x", { x: S.num(mult, 1) }), C.eth) +
    cell(t("ad.flip.ratio"), S.num(B.bsup / B.esup, 4), t("ad.flip.ratio.x", { r: S.num(B.ratio, 4) }));
  $("engnote").innerHTML = t("ad.en.note", { iss: S.signed(sk.issuance, 1) }) + src(A.events.filter(x => x.src[0] === "Benzinga").map(x => x.src)[0]);
}

/* ------------------------------------------------------------ board */
function drawBoard(sg) {
  const n = sg.length;
  $("tally").innerHTML = ["good", "flat", "bad"].map(s =>
    `<i style="flex:${count(sg, s)} 0 0;background:${ST[s]}"></i>`).join("");
  $("tallykey").innerHTML = ["good", "flat", "bad"].map(s =>
    `<span class="lg"><span class="sq" style="background:${ST[s]}"></span>${t("ad.st." + s)} <b>${count(sg, s)}</b></span>`).join("");
  const p = count(sg, "good") / n;
  $("verdict").innerHTML = t("ad.v." + verdictKey(p), { p: S.pct(p, 0), q: S.pct(count(sg, "bad") / n, 0) });
  const seg = (box, cur, keys, pre) => $(box).innerHTML = keys.map(k =>
    `<button data-k="${k}" aria-pressed="${k === cur}">${t(pre + k)}</button>`).join("");
  seg("fstate", fState, ["all", "good", "flat", "bad"], "ad.st.");
  seg("fpillar", fPillar, ["all", "net", "flow", "macro", "use"], "ad.pl.");
  const show = sg.filter(x => (fState === "all" || x.state === fState) && (fPillar === "all" || x.p === fPillar));
  $("sigs").innerHTML = show.length ? show.map(x =>
    `<details class="sig" style="--c:${ST[x.state]}"><summary>` +
      `<span class="nm">${t("ad.sg." + x.id + ".t")}</span><span class="vl">${x.value}</span>` +
      `<span class="ru">${t("ad.sg." + x.id + ".r")}</span><span class="stt">${t("ad.st." + x.state)}</span></summary>` +
      `<p>${t("ad.sg." + x.id + ".d")} <span class="asof">${S.date(x.asof)}</span>${src(x.link)}</p></details>`).join("")
    : `<p class="note">${t("ad.st.none")}</p>`;
}

/* ------------------------------------------------------------ chain + simulator */
let sim = null;
function drawChain() {
  const f = T.fed, y = T.yields;
  const c = (tk, col, v, x) => `<div class="cell"><div class="tk" style="color:${col}">${tk}</div>` +
    `<div class="pv">${v}</div><div class="xx">${x}</div></div>`;
  $("chain").innerHTML =
    c("SBET → ETH", C.sbet, S.num(B.mnav, 2), t("ad.ch.sbet", { p: S.usd(B.sbet, 2), g: S.pct(Math.abs(1 - B.mnav), 0),
      w: t(B.mnav < 1 ? "ad.ch.under" : "ad.ch.over") })) +
    c("ETH → BTC", C.eth, S.num(B.ratio, 4), t("ad.ch.eth", { p: S.usd(B.eth, 0),
      g: S.pct(Math.abs(1 - B.ratio / D.assumptions.ethbtc_reference.avg_10y), 0),
      w: t(B.ratio < D.assumptions.ethbtc_reference.avg_10y ? "ad.ch.under" : "ad.ch.over") })) +
    c("BTC → USD", C.btc, S.usd(B.btc, 0), T.realized ? t("ad.ch.btc", { r: S.usd(T.realized.price, 0) }) : "") +
    c("USD", "var(--ink-2)", f ? S.num(f.lo, 2) + "–" + S.num(f.hi, 2) + " %" : "—", y ? t("ad.ch.usd", { y: S.num(y.y2, 2) }) : "") +
    c("EUR", "var(--ink-2)", B.eurusd ? S.num(B.eurusd, 3) + " $" : "—",
      D.market.hicp ? t("ad.ch.eur", { i: S.num(D.market.hicp.annual_rate, 1), l: S.pct(D.market.hicp.loss_since, 0) }) : "");
}
const PRE = { now: () => [B.mnav, B.ratio], back: () => [1, 0.05], flip: () => [1, B.bsup / B.esup],
              worse: () => [0.5, 0.02] };
function drawSim() {
  if (!sim) sim = PRE.back();
  $("smnav").value = sim[0]; $("sratio").value = sim[1];
  $("vmnav").textContent = S.num(sim[0], 2); $("vratio").textContent = S.num(sim[1], 4);
  $("mnav0").textContent = S.num(0.4, 1); $("mnav1").textContent = S.num(2, 1);
  $("ratio0").textContent = S.num(0.015, 3); $("ratio1").textContent = S.num(0.17, 2);
  const a = sim[0] / B.mnav, b = sim[1] / B.ratio, x = a * b;
  $("simout").textContent = S.num(x, 2) + " BTC";
  $("simout").style.color = x >= 1.005 ? C.up : x <= 0.995 ? C.down : "var(--ink)";
  $("simread").textContent = t("ad.sim.read", { a: S.num(a, 2), b: S.num(b, 2), e: S.num(B.ratio / a, 4) });
  $("presets").innerHTML = Object.keys(PRE).map(k => {
    const p = PRE[k](), on = Math.abs(p[0] - sim[0]) < 0.006 && Math.abs(p[1] - sim[1]) < 0.0004;
    return `<button data-k="${k}" aria-pressed="${on}">${t("ad.pre." + k)}</button>`;
  }).join("");
}

/* ------------------------------------------------------------ feed */
const GROUP = { pq: "eth", eth: "eth", bank: "bank", xch: "bank", law: "law", macro: "macro", btc: "macro" };
function drawFeed() {
  const now = new Date().toISOString().slice(0, 10);
  const days = d => Math.round((Date.parse(d) - Date.parse(now)) / 864e5);
  const mine = e => fTag === "all" || GROUP[e.tag] === fTag;
  const row = (e, tag) => `<div class="e"><span class="d">${e.by ? L(e, "label") : S.date(e.date)}${tag ? `<b>${tag}</b>` : ""}</span>` +
    `<span>${L(e, "text")}${src(e.src)}</span></div>`;
  $("ftag").innerHTML = ["all", "eth", "bank", "law", "macro"].map(k =>
    `<button data-k="${k}" aria-pressed="${k === fTag}">${t("ad.tag." + k)}</button>`).join("");
  const all = A.calendar.concat(Usage.dates(U)).filter(mine).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  /* a passed deadline waits for its outcome; market dates simply expire */
  const late = all.filter(e => e.date < now && !e.closed && e.tag !== "macro" && e.tag !== "btc");
  $("late").innerHTML = late.length ? `<div class="panel" style="margin-top:14px;border-color:var(--warn)"><h3>${t("ad.late")}</h3>` +
    `<p class="note" style="margin:6px 0 12px">${t("ad.late.d")}</p><div class="feed">${late.map(e => row(e)).join("")}</div></div>` : "";
  const next = all.filter(e => e.date >= now);
  $("calendar").innerHTML = next.length ? next.map(e => { const n = days(e.date);
    return row(e, e.by ? "" : n === 0 ? t("ad.today") : n === 1 ? t("ad.tomorrow") : t("ad.in", { n })); }).join("")
    : `<p class="note">${t("ad.cal.none")}</p>`;
  const past = A.events.concat(Usage.launches(U)).filter(mine).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).slice(0, 16);
  $("events").innerHTML = past.length ? past.map(e => row(e)).join("") : `<p class="note">${t("ad.cal.none")}</p>`;
  const rv = T.review, n = rv ? rv.late.length + rv.old.length : 0;
  $("srcnote").textContent = t("ad.src", { d: S.date(A.as_of), g: T.generated || "—" }) +
    (rv ? " " + (n ? t("ad.src.due", { n, m: rv.checked, k: rv.days }) : t("ad.src.ok", { m: rv.checked, k: rv.days })) : "");
}

/* ------------------------------------------------------------ views */
const VIEWS = ["case", "uses", "access", "banks", "signals", "dates"];
function drawViews() {
  $("views").innerHTML = VIEWS.map(k => `<button data-k="${k}" aria-pressed="${k === view}">${t("ad.vw." + k)}</button>`).join("");
  document.querySelectorAll("[data-view]").forEach(e => { e.hidden = e.dataset.view !== view; });
}
function go(k, move) {
  if (!VIEWS.includes(k)) k = "case";
  view = k; drawViews();
  if (D && view === "case") drawAgents();               // needs its box on screen to be measured
  const bar = document.querySelector(".views");
  if (move && bar.getBoundingClientRect().top <= document.querySelector(".topbar").offsetHeight + 2) {
    bar.style.position = "static";
    const y = bar.getBoundingClientRect().top + scrollY - document.querySelector(".topbar").offsetHeight;
    bar.style.position = ""; scrollTo(0, y);
  }
}

/* ------------------------------------------------------------ wiring */
function render() {
  if (!D) return;
  B = baseline();
  const sg = signals();
  $("stale").innerHTML = T.stale && T.stale.length ? `<div class="banner">${t("common.stale_market")}</div>` : "";
  drawTop(sg); drawRace(); drawCases("pqcases", "pqsettle", A.pqai);
  drawAgents(); drawCases("aicases", "aisettle", A.agents);
  drawEngines(); drawBoard(sg); drawChain(); drawSim(); drawFeed(); drawViews();
  Usage.render(D, U, { A, cell, src, seen, cases: drawCases });
}
const pick = (box, fn) => $(box).addEventListener("click", e => { const b = e.target.closest("button"); if (b) { fn(b.dataset.k); } });
pick("fstate", k => { fState = k; drawBoard(signals()); });
pick("fpillar", k => { fPillar = k; drawBoard(signals()); });
pick("ftag", k => { fTag = k; drawFeed(); });
pick("views", k => { history.replaceState(null, "", "#" + k); go(k, true); });
window.addEventListener("hashchange", () => go(location.hash.slice(1)));
go(location.hash.slice(1));
pick("presets", k => { sim = PRE[k](); drawSim(); });
["smnav", "sratio"].forEach((id, i) => $(id).addEventListener("input", e => { if (!sim) return; sim[i] = +e.target.value; drawSim(); }));
$("aichart").addEventListener("pointermove", e => { const i = e.target.dataset && e.target.dataset.i;
  if (i != null && +i !== hover) { hover = +i; drawAgents(); } });
$("aichart").addEventListener("pointerleave", () => { hover = null; drawAgents(); });
const bar = () => document.querySelector(".page").style.setProperty("--tb", document.querySelector(".topbar").offsetHeight + "px");
window.addEventListener("resize", () => { bar(); if (D && view === "case") drawAgents(); });
bar();
Shell.onLang(render);
Promise.all([S.loadData(), S.loadJSON("adoption.json"), S.loadJSON("usage.json")])
  .then(([d, a, u]) => { D = d; T = d.tracker || {}; A = a; U = u; render(); })
  .catch(e => Shell.fail($("top"), e));
})();
