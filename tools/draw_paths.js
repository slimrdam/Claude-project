/* Re-authors scenarios.json from a handful of waypoints per path.
   node tools/draw_paths.js <eth spot> <btc spot> <YYYY-MM-DD>
   Months between waypoints are filled on a log scale with a small seeded
   wobble, so the output is identical on every run. The 2030 targets are read
   from assumptions.json; only the road to them is drawn here. */
const fs = require("fs");
const [ethSpot, btcSpot, authored] = [+process.argv[2], +process.argv[3], process.argv[4]];
if (!ethSpot || !btcSpot || !authored) { console.error("usage: draw_paths.js eth btc date"); process.exit(1); }
const A = JSON.parse(fs.readFileSync("assumptions.json")).cases;
const SC = JSON.parse(fs.readFileSync("scenarios.json")), OLD = JSON.parse(fs.readFileSync("scenarios.json"));

const months = [];
for (let y = 2026, m = 12; y < 2031; m === 12 ? (y++, m = 1) : m++) months.push(`${y}-${String(m).padStart(2, "0")}`);
const LAST = months.length - 1;

function hash(s) { let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000; }
function fill(a, k, pts) {
  const out = [];
  for (let j = 0; j < pts.length - 1; j++) {
    const [i0, p0] = pts[j], [i1, p1] = pts[j + 1];
    for (let i = i0; i < i1; i++) {
      const f = (i - i0) / (i1 - i0);
      const mid = i === i0 ? 1 : 1 + (hash(a + k + i + "w") - 0.5) * 0.05;
      const v = p0 * Math.pow(p1 / p0, f) * mid;
      out.push(v);
    }
  }
  out.push(pts[pts.length - 1][1]);
  const r = a === "eth" ? 10 : 100;
  return out.map((v, i) => i === LAST ? v : Math.round(v / r) * r);
}
/* must match candles() in assets/path.js */
function candles(a, k, closes) {
  return closes.map((c, i) => { const o = i ? closes[i - 1] : c * 0.985;
    const hiB = Math.max(o, c), loB = Math.min(o, c), r1 = hash(a + k + i + "h"), r2 = hash(a + k + i + "l");
    const amp = 0.012 + Math.abs(c / o - 1) * 0.55;
    return [Math.round(o), Math.round(hiB * (1 + amp * (0.35 + r1))), Math.round(loB * (1 - amp * (0.35 + r2))), Math.round(c)]; });
}
const EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const FR = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const lab = (i, L) => { const [y, m] = months[i].split("-"); return [L[m - 1], y]; };
const cap = s => s[0].toUpperCase() + s.slice(1);
function span(a, b, L) { const [m0, y0] = lab(a, L), [m1, y1] = lab(b, L);
  return cap(y0 === y1 ? `${m0}–${m1} ${y0}` : `${m0} ${y0} – ${m1} ${y1}`); }

const WAY = {
  eth: {
    base: [[0,ethSpot],[2,1290],[7,2200],[9,1690],[14,2900],[17,2150],[24,4700],[27,3350],[35,10800],[41,6700],[LAST,A.base.eth_usd]],
    bull: [[0,ethSpot],[2,1380],[6,2900],[8,2180],[13,4700],[15,3350],[23,9800],[26,6500],[34,21000],[39,11200],[LAST,A.bull.eth_usd]] },
  btc: {
    base: [[0,btcSpot],[2,41500],[7,62000],[9,49500],[15,82000],[18,64000],[24,104000],[27,81000],[35,148000],[40,96000],[LAST,A.base.btc_usd]],
    bull: [[0,btcSpot],[2,43500],[6,71000],[8,56000],[14,104000],[17,79000],[24,150000],[27,110000],[34,228000],[39,138000],[LAST,A.bull.btc_usd]] } };

const NOTE = [
  ["The first recovery fails. Coins bought during the December fall are sold as soon as they are back in profit, and much of the ground regained is lost.",
   "La première reprise échoue. Les jetons achetés pendant la chute de décembre sont vendus dès leur retour en gain, et une bonne part du terrain repris est reperdue."],
  ["The months around the bitcoin halving. Expectations run ahead of the event and unwind after it.",
   "Les mois qui entourent le halving de bitcoin. Les attentes devancent l'événement, puis se dégonflent."],
  ["A leverage flush in a rising market: violent, with no particular news behind it, and largely over within a quarter.",
   "Une purge des positions à effet de levier dans un marché haussier : violente, sans nouvelle particulière, et réglée en un trimestre environ."],
  ["The fall that decides who still holds in 2030. It starts from the highest price of the path and lasts long enough to look permanent.",
   "La chute qui décide de qui détient encore en 2030. Elle part du prix le plus élevé de la trajectoire et dure assez longtemps pour sembler définitive."]];

for (const a of ["eth", "btc"]) for (const k of ["base", "bull"]) {
  const pts = WAY[a][k], closes = fill(a, k, pts), cs = candles(a, k, closes), corr = [];
  for (let j = 2, n = 0; j + 1 < pts.length - 1; j += 2, n++) {
    const p = pts[j][0], q = pts[j + 1][0];
    const hi = Math.max(cs[p][1], cs[p + 1][1]), lo = cs[q][2];
    corr.push({ a: p, b: q, label: span(p, q, EN), hi, lo, note: NOTE[n][0], label_fr: span(p, q, FR), note_fr: NOTE[n][1] });
  }
  SC[a][k] = { ...SC[a][k], ohlc: [], closes, corr };
  delete SC[a][k]._c;
  /* any close-to-close fall over 20% that is not in the list would make the
     page's own count wrong */
  let pk = 0;
  closes.forEach((c, i) => { if (c > closes[pk]) pk = i;
    if (1 - c / closes[pk] > 0.2 && !corr.some(x => i >= x.a && i <= x.b + 8)) console.log("UNLISTED", a, k, months[pk], months[i], (1 - c / closes[pk]).toFixed(2)); });
  console.log(a, k, corr.map(c => `${c.label} ${c.hi}→${c.lo} -${((1 - c.lo / c.hi) * 100).toFixed(0)}%`).join(" | "));
}
if (!SC.previous) SC.previous = [];
if (SC.authored !== authored) {
  /* what the outgoing drawing expected for the month this one starts in */
  const i = OLD.months.indexOf(months[0]), at = a => ({ base: OLD[a].base.closes[i], bull: OLD[a].bull.closes[i] });
  SC.previous.push({ authored: SC.authored, anchor: SC.anchor, ...(i < 0 ? {} : { expected: { month: months[0], eth: at("eth"), btc: at("btc") } }) });
}
SC.authored = authored; SC.anchor = { eth: ethSpot, btc: btcSpot };
SC.months = months; SC.authored_ohlc_months = 0;
SC._comment = "Illustrative scenario paths, not forecasts. Written by tools/draw_paths.js from a few waypoints per path; each month is a close from which the page derives a deterministic candle. Live spot is drawn against these so drift from the anchor is visible rather than hidden. `previous` keeps the anchors of earlier drawings, so the page can show how they fared. French copy sits in *_fr fields and in a fourth element on each rail.";
fs.writeFileSync("scenarios.json", JSON.stringify(SC, null, 1) + "\n");
