/* =============================================================================
   App shell: navigation, language toggle, shared data loading and formatting.
   Every page includes this, sets PAGE to its own id, then calls Shell.mount().
   ============================================================================= */
(function (root) {
"use strict";
const { t, apply, setLang } = root.I18N;

const PAGES = [
  { id: "home",       href: "index.html",      n: "00", key: "nav.home" },
  { id: "thesis",     href: "thesis.html",     n: "01", key: "nav.thesis" },
  { id: "allocation", href: "allocation.html", n: "02", key: "nav.allocation" },
  { id: "adoption",   href: "adoption.html",   n: "03", key: "nav.adoption" },
  { id: "path",       href: "path.html",       n: "04", key: "nav.path" },
  { id: "sentiment",  href: "sentiment.html",  n: "05", key: "nav.sentiment" },
  { id: "sbet",       href: "sbet.html",       n: "06", key: "nav.sbet" },
  { id: "case",       href: "case.html",       n: "07", key: "nav.case" },
  { id: "strategy",   href: "strategy.html",   n: "08", key: "nav.strategy" }
];

/* ---------------------------------------------------------------- formatting */
const loc = () => (root.I18N.lang === "fr" ? "fr-FR" : "en-GB");

function money(v, ccy, dp) {
  if (v == null || !isFinite(v)) return "—";
  if (dp == null) dp = Math.abs(v) >= 1000 ? 0 : 2;
  return new Intl.NumberFormat(loc(), {
    style: "currency", currency: ccy || "USD",
    minimumFractionDigits: dp, maximumFractionDigits: dp
  }).format(v);
}
const usd = (v, dp) => money(v, "USD", dp);
const eur = (v, dp) => money(v, "EUR", dp);

function num(v, dp) {
  if (v == null || !isFinite(v)) return "—";
  return new Intl.NumberFormat(loc(), {
    minimumFractionDigits: dp == null ? 0 : dp,
    maximumFractionDigits: dp == null ? 0 : dp
  }).format(v);
}
function pct(v, dp) {
  if (v == null || !isFinite(v)) return "—";
  return num(v * 100, dp == null ? 1 : dp) + " %";
}
function signed(v, dp) {
  if (v == null || !isFinite(v)) return "—";
  return (v >= 0 ? "+" : "−") + num(Math.abs(v) * 100, dp == null ? 1 : dp) + " %";
}
/* Big money in words. The argument is given in billions, so $23,000bn reads
   as $23.0T in English and 23 000 Md$ in French, where the suffix carries the
   unit and the symbol closes the amount. */
const SYM = { USD: "$", EUR: "€" };
function big(v, ccy) {
  if (v == null || !isFinite(v)) return "—";
  const dp = Math.abs(v) >= 100 ? 0 : 1;
  if (root.I18N.lang === "fr") return num(v, dp) + " Md" + (SYM[ccy] || "");
  if (Math.abs(v) >= 1000) return money(v / 1000, ccy, 1) + "T";
  return money(v, ccy, dp) + "B";
}
function date(iso) {
  if (!iso) return "—";
  const parts = String(iso).split("-").map(Number);
  const d = parts.length >= 3 ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
                              : new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, 1));
  return d.toLocaleDateString(loc(), {
    day: parts.length >= 3 ? "numeric" : undefined,
    month: "short", year: "numeric", timeZone: "UTC"
  });
}

/* ---------------------------------------------------------------- data */
const cache = {};
function loadJSON(path) {
  if (!cache[path]) {
    cache[path] = fetch(path + "?t=" + Date.now(), { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error(path + " → HTTP " + r.status); return r.json(); });
  }
  return cache[path];
}
/* data.json carries assumptions once the workflow has rebuilt it; until then,
   and if that ever regresses, fall back to reading assumptions.json directly so
   the pages render rather than blanking. */
let ready = null;
function loadData() {
  if (!ready) ready = Promise.all([loadJSON("data.json"), loadJSON("tracker.json").catch(() => null)])
    .then(([d, T]) => {
      enrich(d, T);
      if (d.assumptions) return d;
      return loadJSON("assumptions.json").then(a => { d.assumptions = a; return d; });
    });
  return ready;
}
/* tracker.json is the second, optional feed (tracker.py). Where it holds a newer
   reading of something the pages already draw, it replaces the older one here, in
   one place, and marks it so the page can say where the figure came from:
   inflation, because the ECB series behind data.json ended in December 2025, and
   the treasury companies' holdings, which used to be typed in by hand. */
function enrich(d, T) {
  if (!T) return;
  d.tracker = T;
  const m = d.market || (d.market = {}), n = d.notes || {};
  if (T.hicp && (!m.hicp || T.hicp.index_date > m.hicp.index_date)) m.hicp = T.hicp;
  const s = T.strategy, g = n.strategy;
  if (s && g && (!g.as_of || s.as_of >= g.as_of)) {
    g.btc_held = s.btc;
    g.senior_claims_usd_bn = s.debt + s.pref;
    g.debt_usd_bn = s.debt; g.pref_usd_bn = s.pref; g.usd_bn = s.usd; g.cover_months = s.months;
    g.as_of = s.as_of; g.live = true;
  }
  const tw = n.treasuries, held = T.treasuries;
  if (tw && tw.rows && held) {
    const by = {};
    ["btc", "eth"].forEach(k => ((held[k] || {}).top || []).forEach(r => { by[r[1]] = r[2]; }));
    if (s) by.MSTR = s.btc;
    if (d.config && d.config.eth_held) by.SBET = d.config.eth_held;
    tw.rows.forEach(r => { if (by[r.ticker]) r.coins = by[r.ticker]; });
    if (T.fetched && T.fetched.treasuries) { tw.as_of = T.fetched.treasuries; tw.live = true; }
  }
}
const loadScenarios = () => loadJSON("scenarios.json");

/* ---------------------------------------------------------------- chrome */
function mount(pageId) {
  const nav = document.createElement("div");
  nav.className = "topbar";
  nav.innerHTML =
    '<div class="wrap topbar-in">' +
      '<a class="brand" href="index.html"><span class="dot"></span>' +
        '<span class="full" data-i18n="app.name"></span>' +
        '<span class="short" data-i18n="app.short"></span></a>' +
      '<nav class="navlinks" aria-label="Sections">' +
        PAGES.map(p =>
          `<a href="${p.href}"${p.id === pageId ? ' aria-current="page"' : ""}>` +
          `<span class="n">${p.n}</span><span data-i18n="${p.key}"></span></a>`).join("") +
      '</nav>' +
      '<div class="langsw" role="group" aria-label="Language">' +
        root.I18N.langs.map(l =>
          `<button data-lang="${l}" aria-pressed="${l === root.I18N.lang}">${l.toUpperCase()}</button>`).join("") +
      '</div>' +
    '</div>';
  document.body.insertBefore(nav, document.body.firstChild);

  /* On a phone the strip scrolls, so bring the current chip into view — otherwise
     the reader has to scroll sideways just to find out where they are. Sets
     scrollLeft on the strip rather than calling scrollIntoView, which would also
     scroll the page. */
  const strip = nav.querySelector(".navlinks");
  const here = strip.querySelector('a[aria-current="page"]');
  if (here) requestAnimationFrame(() => {
    const over = strip.scrollWidth - strip.clientWidth;
    if (over > 1) strip.scrollLeft = Math.max(0, Math.min(over,
      here.offsetLeft - (strip.clientWidth - here.offsetWidth) / 2));
  });

  nav.querySelector(".langsw").addEventListener("click", e => {
    const b = e.target.closest("button[data-lang]");
    if (!b) return;
    setLang(b.dataset.lang);
    nav.querySelectorAll("[data-lang]").forEach(x =>
      x.setAttribute("aria-pressed", String(x.dataset.lang === root.I18N.lang)));
  });

  const foot = document.createElement("footer");
  foot.className = "app";
  foot.innerHTML =
    '<div class="wrap">' +
      '<p data-i18n="foot.disclaimer" style="margin-bottom:8px"></p>' +
      '<p data-i18n="foot.sources" style="margin-bottom:8px"></p>' +
      '<p class="asof"><span data-i18n="foot.updated"></span> <span id="shell-updated">—</span></p>' +
    '</div>';
  document.body.appendChild(foot);

  /* The tab title is part of the app's name, so it follows the language toggle
     rather than sitting in the HTML as one fixed English string per page. */
  const setTitle = () => {
    const p = PAGES.filter(x => x.id === pageId)[0];
    document.title = pageId === "home"
      ? t("app.name") + " — " + t("home.eyebrow")
      : t(p ? p.key : "app.name") + " — " + t("app.name");
  };
  setTitle();
  root.addEventListener("langchange", setTitle);

  mountDefs();
  apply();
  loadData().then(d => {
    const u = document.getElementById("shell-updated");
    if (u && d.market && d.market.as_of) u.textContent = d.market.as_of;
    else if (u) u.textContent = d.generated || "—";
  }).catch(() => {});
}

/* ------------------------------------------------------------------ defs */
/* A term the reader may not know is written inline and carries its definition
   with it, rather than the page stopping to explain. Any element with data-def
   opens the panel; the copy lives in the dictionary under def.<key>.t / .d, so a
   term explained once is explained the same way everywhere.

   It opens as a sheet from the bottom on a phone and as a centred card on a
   larger screen: one element, one behaviour, no anchoring maths to get wrong
   next to the edge of the viewport. */
let sheet = null, defOpener = null;
/* A page can supply values for placeholders inside a definition, so an
   explanation can quote the same live figure the page is showing rather than a
   number written into the dictionary and left to go stale. */
let defVars = {};
const setDefVars = v => { defVars = v || {}; };

function mountDefs() {
  sheet = document.createElement("div");
  sheet.className = "sheet";
  sheet.hidden = true;
  sheet.innerHTML =
    '<div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="sheet-t">' +
      '<button class="sheet-x" type="button" data-close aria-label="Close">&times;</button>' +
      '<p class="sheet-k" id="sheet-k"></p>' +
      '<h3 id="sheet-t"></h3>' +
      '<div class="sheet-b" id="sheet-b"></div>' +
    '</div>';
  document.body.appendChild(sheet);

  sheet.addEventListener("click", e => {
    if (e.target === sheet || e.target.closest("[data-close]")) closeDef();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !sheet.hidden) closeDef();
  });
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-def]");
    if (!el) return;
    e.preventDefault();
    openDef(el.dataset.def, el);
  });
}

function openDef(key, from) {
  if (!sheet) return;
  const title = t("def." + key + ".t", defVars);
  document.getElementById("sheet-k").textContent = t("def.kicker");
  document.getElementById("sheet-t").textContent = title;
  document.getElementById("sheet-b").innerHTML = t("def." + key + ".d", defVars);
  defOpener = from || null;
  sheet.hidden = false;
  document.documentElement.style.overflow = "hidden";
  sheet.querySelector(".sheet-x").focus();
}

function closeDef() {
  if (!sheet || sheet.hidden) return;
  sheet.hidden = true;
  document.documentElement.style.overflow = "";
  if (defOpener && defOpener.isConnected) defOpener.focus();
  defOpener = null;
}

/* Pages register a redraw so switching language re-renders generated content. */
const redraws = [];
function onLang(fn) {
  redraws.push(fn);
  root.addEventListener("langchange", () => { try { fn(); } catch (e) { console.error(e); } });
}

function fail(el, err) {
  if (!el) return;
  el.innerHTML = `<div class="banner err">${t("common.error")} — ${err && err.message ? err.message : err}</div>`;
}

/* Sentiment label and colour. Derived from the value, never from the API's own
   value_classification, which is English only and would leak into the French UI. */
const RAMP = [[0,[255,59,78]],[25,[255,138,52]],[50,[244,208,63]],[75,[84,210,122]],[100,[16,201,95]]];
function fngColor(v, alpha) {
  v = Math.max(0, Math.min(100, v));
  let a = RAMP[0], b = RAMP[RAMP.length - 1];
  for (let i = 0; i < RAMP.length - 1; i++)
    if (v >= RAMP[i][0] && v <= RAMP[i+1][0]) { a = RAMP[i]; b = RAMP[i+1]; break; }
  const f = (v - a[0]) / ((b[0] - a[0]) || 1);
  const c = a[1].map((ch, i) => Math.round(ch + (b[1][i] - ch) * f));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha == null ? 1 : alpha})`;
}
const fngLabel = v => v < 25 ? t("se.fear") : v < 45 ? t("se.fear2")
                    : v <= 55 ? t("se.neutral") : v <= 75 ? t("se.greed2") : t("se.greed");

root.Shell = { mount, onLang, loadJSON, loadData, loadScenarios, fail, PAGES, openDef, setDefVars,
               usd, eur, money, num, pct, signed, big, date, loc, fngLabel, fngColor };
})(window);
