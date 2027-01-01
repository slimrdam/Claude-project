/* =============================================================================
   Adoption page, views "uses" and "banks". Live amounts come from tracker.json,
   everything a feed cannot know from usage.json. Counts, totals and the state of
   a deadline are worked out here from those rows, never typed in, so adding or
   correcting a row updates every figure that depends on it.
   ============================================================================= */
(function (root) {
"use strict";
const { t } = I18N, S = Shell, $ = id => document.getElementById(id);
const FR = () => I18N.lang === "fr";
const L = (o, k) => (FR() && o[k + "_fr"]) || o[k];
const REACH = { lock: "var(--up)", fees: "var(--eth)", little: "var(--neutral)", none: "var(--ink-3)" };
const RAIL = { public: "var(--eth)", l2: "#4fb6a8", private: "#6f7c93", open: "var(--ink-3)",
               none: "var(--ink-3)", other: "#c9825b", mixed: "var(--eth)" };
const SYM = { USD: "$", EUR: "€", JPY: "¥", AED: "AED", BRL: "R$" };
let T, A, U, H, fRail = "all", fArea = "all";

const today = () => new Date().toISOString().slice(0, 10);
const old = (d, n) => (Date.parse(today()) - Date.parse(d)) / 864e5 > (n || (T.review && T.review.days) || 45);
/* a deadline that has passed is neither met nor missed until someone checks */
const overdue = p => (p.next || []).some(n => n.to < today());
const meth = (v, dp) => S.num(v, dp == null ? 2 : dp) + "M ETH".replace("M", FR() ? " M" : "M");
const amount = (v, ccy) => {
  const y = ccy === "USD" && !FR() ? "US$" : SYM[ccy] || ccy, code = y === ccy;
  if (Math.abs(v) < 1e5) return FR() ? S.num(v, 0) + " " + y : (code ? y + " " : y) + S.num(v, 0);
  const b = Math.abs(v) >= 1e9, n = b ? v / 1e9 : v / 1e6, s = S.num(n, n >= 100 ? 0 : 1);
  return FR() ? s + (b ? " Md" : " M") + (code ? " " : "") + y : (code ? y + " " : y) + s + (b ? "B" : "M");
};
const age = d => old(d) ? ` <span class="asof">${t("us.old", { d: S.date(d) })}</span>` : "";

function feeflow() {
  const l = T.l2, b = T.burn, gw = T.basefee && T.basefee.gwei;
  if (!l) { $("feeflow").innerHTML = ""; $("feenote").textContent = ""; return; }
  const even = b && b.issued7 / (7 * 7200) * 1e9 / (b.gas_limit / 2);
  $("feeflow").innerHTML =
    H.cell(t("us.fee.l1"), amount(l.l1_fees, "USD"), t("us.fee.l1.x", { p: S.signed(l.l1_prev ? l.l1_fees / l.l1_prev - 1 : null, 0) })) +
    H.cell(t("us.fee.l2"), amount(l.fees, "USD"), t("us.fee.l2.x", { n: S.num(l.tx / l.tx_l1, 0) })) +
    H.cell(t("us.fee.rent"), S.pct(l.rent / l.fees, 1), t("us.fee.rent.x", { v: amount(l.rent, "USD") }), "var(--down)") +
    H.cell(t("us.fee.even"), even ? S.num(even, 1) + " gwei" : "—", gw != null ? t("us.fee.even.x", { g: S.num(gw, 2) }) : "");
  $("feenote").innerHTML = b ? t("us.fee.note", { b: S.num(b.burned7, 0), i: S.num(b.issued7, 0) }) : "";
}

function lead() {
  const f = U.figures, live = k => t("common.live") + " · " + S.date(H.seen(k)), ed = d => t("common.editorial") + " · " + S.date(d);
  const of = o => t("ad.en.of", { a: S.big(o.eth, "USD"), b: S.big(o.total, "USD") });
  const rows = [
    ["dep", f.deployments.l1, f.deployments.l2, t("us.en.dep.x", { n: f.deployments.n }) + H.src(f.deployments.src) + " · " + ed(f.deployments.as_of)],
    T.tvl && ["tvl", T.tvl.share, T.tvl.l2, of(T.tvl) + " · " + live("tvl")],
    T.stables && ["stables", T.stables.share, T.stables.l2, of(T.stables) + " · " + live("stables")],
    ["rwa", f.rwa.l1, f.rwa.l2, t("us.en.rwa.x", { v: S.big(f.rwa.total, "USD") }) + H.src(f.rwa.src) + " · " + ed(f.rwa.as_of)]
  ].filter(Boolean);
  $("engines").innerHTML = rows.map(([k, a, b, x]) =>
    `<div class="br"><span class="n"><b>${t("ad.en." + k)}</b><br><span class="dim" style="font-size:12px;line-height:1.45;display:inline-block">${x}</span></span>` +
    `<span class="t split"><i style="width:${(a * 100).toFixed(1)}%;background:${RAIL.public}"></i>` +
    (b ? `<i style="width:${(b * 100).toFixed(1)}%;background:${RAIL.l2}"></i>` : "") + `</span>` +
    `<span class="v">${S.pct(a, 1)}${b ? `<br><span style="color:${RAIL.l2};font-weight:500">+${S.pct(b, 1)}</span>` : ""}</span></div>`).join("");
  $("engkey").innerHTML = [["public", "us.key.l1"], ["l2", "us.key.l2"]].map(([c, k]) =>
    `<span class="lg"><span class="sq" style="background:${RAIL[c]}"></span>${t(k)}</span>`).join("");
}

function scale(id) {
  const f = U.figures, a = T.apps || {}, tr = T.treasuries && T.treasuries.eth;
  switch (id) {
    case "stables": return T.stables && S.big(T.stables.total, "USD");
    case "hold": return tr && meth(tr.total / 1e6 + f.funds.us + f.funds.other, 1);
    case "rwa": return S.big(f.rwa.total, "USD");
    case "deposits": return t("us.n.services", { n: U.programmes.filter(p => p.state !== "planned").length });
    case "defi": return T.tvl && S.big(T.tvl.eth, "USD");
    case "l2": return T.l2 && amount(T.l2.fees, "USD") + t("us.n.d30");
    case "agents": return T.agents && amount(T.agents.d30, "USD") + t("us.n.d30");
    case "predict": return a.polymarket_vol30 && S.big(a.polymarket_vol30, "USD") + t("us.n.d30");
    case "restaking": return a.eigencloud && S.big(a.eigencloud, "USD");
  }
  return null;
}
function uses() {
  $("usekey").innerHTML = Object.keys(REACH).map(k =>
    `<span class="lg"><span class="sq" style="background:${REACH[k]}"></span>${t("us.reach." + k)}</span>`).join("");
  const o = Object.keys(REACH);
  $("uselist").innerHTML = U.uses.slice().sort((a, b) => o.indexOf(a.reach) - o.indexOf(b.reach)).map(u =>
    `<details class="sig" style="--c:${REACH[u.reach]}"><summary><span class="nm">${L(u, "name")}</span>` +
    `<span class="vl">${scale(u.id) || ""}</span><span class="ru">${t("us.u." + u.id)}</span>` +
    `<span class="stt">${t("us.reach." + u.reach + ".s")}</span></summary>` +
    `<p><b>${t("us.scale")}</b> ${L(u, "scale")}<br><b>${t("us.brake")}</b> ${L(u, "brake")}${H.src(u.src)}${age(u.as_of)}</p></details>`).join("");
}

function supply() {
  const f = U.figures, sk = T.staking, tr = T.treasuries && T.treasuries.eth;
  if (!sk || !tr) { ["supbar", "supkey", "holders", "supnote"].forEach(k => { $(k).innerHTML = ""; }); return; }
  const tot = sk.supply / 1e6, staked = sk.staked / 1e6;
  const funds = f.funds.us * (1 - A.engines.etf.share) + f.funds.other;
  const firms = Math.max(tr.total / 1e6 - f.companies.staked, 0), free = tot - staked - funds - firms;
  const seg = [["staked", staked, "var(--eth)"], ["funds", funds, "#4fb6a8"], ["firms", firms, "var(--sbet)"], ["free", free, "var(--rule)"]];
  $("supbar").innerHTML = seg.map(x => `<i style="flex:${x[1].toFixed(3)} 0 0;background:${x[2]}"></i>`).join("");
  $("supkey").innerHTML = seg.map(x => `<span class="lg"><span class="sq" style="background:${x[2]}"></span>${t("us.sup." + x[0])} <b>${S.pct(x[1] / tot, 1)}</b></span>`).join("");
  const h = [[t("us.h.funds"), f.funds.us, "#4fb6a8"]].concat(tr.top.map(c => [c[0], c[2] / 1e6, "var(--sbet)"]),
    f.subfunds.list.map(c => [c[0], c[1], "#4fb6a8"])).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $("holders").innerHTML = h.map(([n, v, c]) => `<div class="br"><span class="n">${n}</span>` +
    `<span class="t"><i style="width:${(v / h[0][1] * 100).toFixed(1)}%;background:${c}"></i></span><span class="v">${meth(v)}</span></div>`).join("");
  const q = f.queue;
  $("supnote").innerHTML = t("us.sup.note", { d: S.date(f.funds.as_of) }) + " " +
    t("us.sup.queue", { d: S.date(q.as_of), a: meth(q.exit), b: meth(q.entry) }) + H.src(q.src);
}

function stack() {
  const n = r => U.programmes.filter(p => p.rail === r), ex = r => n(r).slice(0, 4).map(p => L(p, "name").split(",")[0]).join(", ");
  $("stack").innerHTML = ["private", "l2", "public"].map(r => `<div class="cell"><div class="tk" style="color:${RAIL[r]}">${t("us.rail." + r)}</div>` +
    `<div class="pv">${n(r).length}</div><div class="xx">${t("us.stk." + r)}<br><span class="dim">${ex(r)}</span></div>` +
    `<div class="pays"><b>${t("us.stk.pays")}</b> ${t("us.stk." + r + ".p")}</div></div>`).join("");
  $("stacknote").innerHTML = t("us.stk.note", { n: n("open").length, t: U.programmes.length }) + " " + L(A.banks, "text2");
}

function programmes() {
  const P = U.programmes, seg = (box, cur, keys, pre) => { $(box).innerHTML = keys.map(k =>
    `<button data-k="${k}" aria-pressed="${k === cur}">${t(pre + k)}</button>`).join(""); };
  seg("frail", fRail, ["all", "public", "l2", "private", "open"], "us.f.");
  seg("farea", fArea, ["all", "world", "europe", "america", "asia", "gulf"], "us.a.");
  const show = P.filter(p => (fRail === "all" || p.rail === fRail) && (fArea === "all" || p.area === fArea));
  $("progs").innerHTML = show.length ? show.map(p => {
    const tk = p.token && (T.tokens || {})[p.token], late = overdue(p), nx = (p.next || [])[0];
    return `<details class="sig" style="--c:${RAIL[p.rail]}"><summary><span class="nm">${L(p, "name")}</span>` +
      `<span class="vl">${tk && tk.total ? amount(tk.total, tk.ccy) : ""}</span>` +
      `<span class="ru">${L(p, "chain")}</span><span class="stt"${late ? ' style="color:var(--warn)"' : ""}>` +
      `${late ? t("us.late") : t("us.st." + p.state)}</span></summary>` +
      `<p>${L(p, "what")}${p.note ? " " + L(p, "note") : ""}${H.src(p.src)}` +
      (tk && tk.total ? `<br><b>${p.token}</b> ${t("us.tok", { a: amount(tk.total, tk.ccy), p: S.pct(tk.eth / tk.total, 0) })}` : "") +
      (p.launch || p.since ? `<br><b>${t("us.since")}</b> ${p.launch ? S.date(p.launch) : L(p, "since")}` : "") +
      (nx ? `<br><b>${t("us.next")}</b> ${L(nx, "label")}` : "") + (p.holds ? `<br><b>${t("us.holds")}</b>` : "") +
      `<span class="who">${p.who}${age(p.as_of)}</span></p></details>`; }).join("")
    : `<p class="note">${t("us.none")}</p>`;
}

function live(k) {
  const tk = (T.tokens || {})[k], a = (T.apps || {})[k];
  if (tk && tk.total) return amount(tk.total, tk.ccy);
  if (a) return S.big(a, "USD") + (/_vol30$/.test(k) ? t("us.n.d30") : "");
  const c = T.treasuries && T.treasuries.eth.top.find(x => x[1] === k);
  if (c) return meth(c[2] / 1e6);
  const f = T.l2 && T.l2.top_fees.find(x => x[0] === k);
  return f ? amount(f[1], "USD") + t("us.n.fees") : null;
}
function actors() {
  $("actors").innerHTML = U.actors.map(g => `<details class="act"><summary><b>${L(g, "name")}</b><span>${g.list.length}</span>` +
    `<span>${L(g, "sub")}</span></summary><p>${L(g, "holds")}</p><div class="chips">` + g.list.map(x => {
      const v = x.k ? live(x.k) : L(x, "m");
      return `<span class="${x.k && v ? "lv" : ""}">${x.n}${v ? `<b>${v}</b>` : ""}</span>`; }).join("") + `</div></details>`).join("");
}

/* ------------------------------------------------ access: hours and apps */
const key = (box, list, pre) => { $(box).innerHTML = list.map(k =>
  `<span class="lg"><span class="sq" style="background:${RAIL[k]}"></span>${t(pre + k)}</span>`).join(""); };
function access() {
  const h = T.hood, st = T.stocks, l = T.l2, of = (d, k) => ((d || []).find(x => x[0] === k) || [])[1];
  const fee = l && of(l.top_fees, "robinhood"), rent = l && of(l.top_rent, "robinhood");
  const led = U.venues.filter(v => v.ledger), on = led.filter(v => v.rail === "l2" || v.rail === "public").length;
  const up = h && h.prev30 ? h.d30 / h.prev30 - 1 : null;
  $("acfigs").innerHTML =
    H.cell(t("ac.f.net"), on + " / " + led.length, t("ac.f.net.x"), on ? "var(--up)" : "var(--down)") +
    (st ? H.cell(t("ac.f.stk"), amount(st.cap, "USD"), t("ac.f.stk.x", { n: S.num(st.n, 0) })) : "") +
    (h ? H.cell(t("ac.f.hood"), amount(h.d30, "USD"), t("ac.f.hood.x", { p: S.signed(up, 0) }), up >= 0 ? "var(--up)" : "var(--down)") : "") +
    (fee && rent ? H.cell(t("ac.f.rent"), S.pct(rent / fee, 1), t("ac.f.rent.x", { a: amount(rent, "USD"), b: amount(fee, "USD") })) : "");
  $("venues").innerHTML = U.venues.slice().sort((a, b) => a.hours - b.hours).map(v => {
    const late = overdue(v), nx = (v.next || [])[0];
    const s = v.state === "ref" ? "" : late ? t("us.late") : v.launch ? t("ac.since", { d: S.date(v.launch) }) : nx ? L(nx, "label") : t("ac.nodate");
    return `<div class="br"><span class="n"><b>${L(v, "name")}</b><br><span class="dim" style="font-size:12px;line-height:1.45;display:inline-block">` +
      `${s ? `<span style="color:var(${late ? "--warn" : v.state === "live" ? "--up" : "--ink-2"})">${s}</span>. ` : ""}${L(v, "text")}${v.src ? H.src(v.src) : ""}${age(v.as_of)}</span></span>` +
      `<span class="t"><i style="width:${(v.hours / 168 * 100).toFixed(1)}%;background:${RAIL[v.rail]}${v.state === "planned" ? ";opacity:.45" : ""}"></i></span>` +
      `<span class="v">${S.num(v.hours, v.hours % 1 ? 1 : 0)} h</span></div>`; }).join("");
  key("venkey", ["none", "l2", "other"], "ac.v.");
  H.cases("accases", "acsettle", U.access);

  const n = f => U.apps.filter(f).length;
  $("appcount").innerHTML = t("ac.count", { h: n(a => a.seen === "hidden"), n: U.apps.length, e: n(a => a.rail === "l2"), m: n(a => a.rail === "mixed"), o: n(a => a.rail === "other") });
  key("appkey", ["l2", "mixed", "other"], "ac.n.");
  $("applist").innerHTML = U.apps.map(a => { const tk = a.token && (T.tokens || {})[a.token];
    return `<details class="sig" style="--c:${RAIL[a.rail]}"><summary><span class="nm">${L(a, "name")}</span>` +
      `<span class="vl">${tk && tk.total ? amount(tk.total, tk.ccy) : ""}</span><span class="ru">${L(a, "see")}</span>` +
      `<span class="stt">${t("ac.seen." + a.seen)}</span></summary><p><b>${t("ac.under")}</b> ${L(a, "under")}${a.src2 ? H.src(a.src2) : ""}` +
      `<br><b>${t("ac.net")}</b> ${L(a, "net")}` +
      (tk && tk.total ? `<br><b>${a.token}</b> ${t("us.tok", { a: amount(tk.total, tk.ccy), p: S.pct(tk.eth / tk.total, 0) })}` : "") +
      `<br><b>${t("ac.limit")}</b> ${L(a, "limit")}${H.src(a.src)}${age(a.as_of)}</p></details>`; }).join("");
}

["frail", "farea"].forEach(id => $(id).addEventListener("click", e => { const b = e.target.closest("button");
  if (!b || !U) return; if (id === "frail") fRail = b.dataset.k; else fArea = b.dataset.k; programmes(); }));

root.Usage = {
  render(d, u, h) { T = d.tracker || {}; A = h.A; U = u; H = h; feeflow(); lead(); uses(); supply(); stack(); programmes(); actors(); access(); },
  /* the dated half of the programmes, in the shape the calendar and the feed use */
  dates: u => u.programmes.flatMap(p => (p.next || []).map(n => ({ date: n.to, by: true, label: n.label, label_fr: n.label_fr,
    tag: "bank", text: n.text, text_fr: n.text_fr, src: p.src }))).concat(u.venues.flatMap(p => (p.next || []).map(n => ({ date: n.to,
    by: true, label: n.label, label_fr: n.label_fr, tag: "xch", text: n.text, text_fr: n.text_fr, src: p.src })))),
  launches: u => u.programmes.filter(p => p.launch).map(p => ({ date: p.launch, tag: "bank",
    text: p.name + ". " + p.what, text_fr: (p.name_fr || p.name) + ". " + p.what_fr, src: p.src }))
    .concat(u.venues.filter(p => p.launch).map(p => ({ date: p.launch, tag: "xch", text: p.name + ". " + p.text, text_fr: p.name_fr + ". " + p.text_fr, src: p.src })))
};
})(window);
