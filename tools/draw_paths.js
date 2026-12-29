/* Re-authors scenarios.json from a handful of waypoints: bitcoin, and ETH/BTC.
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
function fill(a, k, pts, r) {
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

/* Two things are drawn: bitcoin in dollars, and ether in bitcoin. Ether in dollars
   is their product, so the two assets can never tell different stories. Waypoints
   share their months for the same reason. */
const at = k => A[k].eth_usd / A[k].btc_usd;
const BTC = {
  base: [[0,btcSpot],[2,43000],[7,62000],[9,49500],[15,82000],[18,64000],[24,104000],[27,81000],[35,148000],[40,96000],[LAST,A.base.btc_usd]],
  bull: [[0,btcSpot],[2,45000],[6,71000],[8,56000],[14,104000],[17,79000],[24,150000],[27,110000],[34,228000],[39,138000],[LAST,A.bull.btc_usd]] };
const spotRatio = ethSpot / btcSpot;
const RATIO = {
  base: [[0,spotRatio],[2,0.0297],[7,0.0352],[9,0.0312],[15,0.0400],[18,0.0345],[24,0.0465],[27,0.0435],[35,0.0740],[40,0.0610],[LAST,at("base")]],
  bull: [[0,spotRatio],[2,0.0312],[6,0.0412],[8,0.0365],[14,0.0470],[17,0.0415],[24,0.0660],[27,0.0570],[34,0.0880],[39,0.0750],[LAST,at("bull")]] };
/* the resistance the present drawing starts from: weekly highs of September 2022
   and August 2025 on ETH/BTC, joined on a log scale */
const LINE = { from: ["2022-09-07", 0.0856], to: ["2025-08-24", 0.0433] };
const LEVELS = { void: 0.0272, confirm: 0.0338, next: 0.0433, peak: 0.0884 };

const NOTE = {
  eth: {
    base: [
      ["The break stalls. Ether turns back under its 200-week average, near $2,560, and the ratio falls back from 0.035, its ceiling since January 2026. US rates are still rising and buyers from September sell to recover their money.",
       "La cassure s'essouffle. L'ether échoue sous sa moyenne de 200 semaines, vers 2 560 $, et le ratio repart de 0,035, son plafond depuis janvier 2026. Les taux américains montent encore, et les acheteurs de septembre vendent pour récupérer leur mise."],
      ["Bitcoin's halving, due around April 2028. In 2024 ether lost a fifth of its value in bitcoin in the seven months after it. The ratio turns back at 0.040, close to its own 200-week average.",
       "Le halving de bitcoin, attendu vers avril 2028. En 2024, l'ether avait perdu un cinquième de sa valeur en bitcoin dans les sept mois suivants. Le ratio bute sur 0,040, près de sa propre moyenne de 200 semaines."],
      ["First attempt at the 2025 record, and a refusal. The ratio has just passed 0.043, its August 2025 high, and returns to test it from above.",
       "Première tentative sur le record de 2025, et refus. Le ratio vient de franchir 0,043, son sommet d'août 2025, et revient le tester par le haut."],
      ["The fall that decides who still holds in 2030. Ether loses more than bitcoin, as it did from peak to trough in 2018, 2022 and 2026, and gives back part of its gain against it.",
       "La chute qui décide de qui détient encore en 2030. L'ether perd plus que le bitcoin, comme de sommet à creux en 2018, 2022 et 2026, et rend une partie de son avance sur lui."]],
    bull: [
      ["A pause, not a failure. The ratio reaches 0.041, meets its 200-week average, and holds above 0.034, the ceiling of 2026. Ethereum's quantum upgrade is live or dated, and part of the good news is already in the price.",
       "Une pause, pas un échec. Le ratio atteint 0,041, rencontre sa moyenne de 200 semaines et tient au-dessus de 0,034, le plafond de 2026. La mise à jour quantique d'Ethereum est en service ou datée, et une part de la bonne nouvelle est déjà dans le cours."],
      ["Ether reaches its 2025 record for the first time and is turned away, weeks before bitcoin's halving draws attention back to bitcoin.",
       "L'ether touche son record de 2025 pour la première fois et se fait repousser, quelques semaines avant que le halving ne ramène l'attention sur le bitcoin."],
      ["A flush of borrowed positions after the price doubles its old record: violent, with no particular news behind it, and over within a quarter.",
       "Une purge des positions à crédit après un doublement de l'ancien record : violente, sans nouvelle particulière, et réglée en un trimestre."],
      ["The ratio meets 0.088, its December 2021 peak, and fails there. Ether falls further than bitcoin, from the highest price of the path.",
       "Le ratio rencontre 0,088, son sommet de décembre 2021, et y échoue. L'ether chute plus que le bitcoin, depuis le prix le plus élevé de la trajectoire."]] } };
const BN = [
  ["The rebound fails below the 200-week average, near $69,000, the level bitcoin lost in the December fall. Rates and the unsettled quantum question both weigh.",
   "Le rebond échoue sous la moyenne de 200 semaines, vers 69 000 $, le niveau perdu dans la chute de décembre. Les taux et la question quantique, non réglée, pèsent tous deux."],
  ["The months around the halving. Expectations run ahead of the event and unwind after it.",
   "Les mois qui entourent le halving. Les attentes devancent l'événement, puis se dégonflent."],
  ["A flush of borrowed positions in a rising market: violent, with no particular news behind it, and largely over within a quarter.",
   "Une purge des positions à crédit dans un marché haussier : violente, sans nouvelle particulière, et réglée en un trimestre environ."],
  ["The fall that decides who still holds in 2030. It starts from the highest price of the path and lasts long enough to look permanent.",
   "La chute qui décide de qui détient encore en 2030. Elle part du prix le plus élevé de la trajectoire et dure assez longtemps pour sembler définitive."]];
NOTE.btc = { base: BN, bull: [["A pause at the 200-week average, near $69,000, first resistance after the December fall. The low that follows stays well above December's.",
   "Une pause sur la moyenne de 200 semaines, vers 69 000 $, première résistance après la chute de décembre. Le creux qui suit reste bien au-dessus de celui de décembre."]].concat(BN.slice(1)) };

const DRAWN = { btc: {}, eth: {}, ratio: {} };
for (const k of ["base", "bull"]) {
  DRAWN.btc[k] = fill("btc", k, BTC[k], 100);
  DRAWN.ratio[k] = fill("ratio", k, RATIO[k], 0.0001).map(v => +v.toFixed(4));
  DRAWN.eth[k] = DRAWN.btc[k].map((b, i) => i === 0 ? ethSpot : i === LAST ? A[k].eth_usd
    : Math.round(b * DRAWN.ratio[k][i] / 10) * 10);
}

for (const a of ["eth", "btc"]) for (const k of ["base", "bull"]) {
  const pts = BTC[k], closes = DRAWN[a][k], cs = candles(a, k, closes), corr = [];
  for (let j = 2, n = 0; j + 1 < pts.length - 1; j += 2, n++) {
    const p = pts[j][0], q = pts[j + 1][0];
    const hi = Math.max(cs[p][1], cs[p + 1][1]), lo = cs[q][2];
    corr.push({ a: p, b: q, label: span(p, q, EN), hi, lo, note: NOTE[a][k][n][0], label_fr: span(p, q, FR), note_fr: NOTE[a][k][n][1] });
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
/* a drawing replaced within its own first month has nothing to be judged on yet */
if (SC.authored !== authored && OLD.months[0] !== months[0]) {
  /* what the outgoing drawing expected for the month this one starts in */
  const i = OLD.months.indexOf(months[0]), at = a => ({ base: OLD[a].base.closes[i], bull: OLD[a].bull.closes[i] });
  SC.previous.push({ authored: SC.authored, anchor: SC.anchor, ...(i < 0 ? {} : { expected: { month: months[0], eth: at("eth"), btc: at("btc") } }) });
}
SC.ratio = { line: LINE, levels: LEVELS, base: DRAWN.ratio.base, bull: DRAWN.ratio.bull };
SC.authored = authored; SC.anchor = { eth: ethSpot, btc: btcSpot };
SC.months = months; SC.authored_ohlc_months = 0;
SC._comment = "Illustrative scenario paths, not forecasts. Written by tools/draw_paths.js from a few waypoints per path; ether is bitcoin multiplied by the ratio drawn in `ratio`; each month is a close from which the page derives a deterministic candle. Live spot is drawn against these so drift from the anchor is visible rather than hidden. `previous` keeps the anchors of earlier drawings, so the page can show how they fared. French copy sits in *_fr fields and in a fourth element on each rail.";
fs.writeFileSync("scenarios.json", JSON.stringify(SC, null, 1) + "\n");
