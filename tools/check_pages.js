/* Opens every page, both languages, phone and desktop, with and without the live feeds,
   and fails on script errors, missing texts, unfilled values or anything off screen.
   node tools/check_pages.js     (needs playwright; about a minute)                    */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const R = path.join(__dirname, ".."), T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg" };
const KNOWN = new Set(["case.html 390"]);               // a wide table there scrolls inside its own box
const PAGES = ["index", "thesis", "allocation", "path", "sentiment", "sbet", "case", "strategy"].map(p => p + ".html")
  .concat(["case", "uses", "access", "banks", "signals", "dates"].map(v => "adoption.html#" + v));
const srv = http.createServer((q, r) => {
  const u = q.url.split("?")[0].slice(1) || "index.html", f = path.join(R, u);
  if (!f.startsWith(R) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f);
  if (u === "data.json") {                                // what the nightly build will fold in
    const d = JSON.parse(b);
    for (const k of ["notes", "assumptions"]) d[k] = JSON.parse(fs.readFileSync(path.join(R, k + ".json")));
    b = JSON.stringify(d);
  }
  r.writeHead(200, { "content-type": T[path.extname(f)] || "text/plain" }); r.end(b);
}).listen(0, async () => {
  const base = `http://localhost:${srv.address().port}/`, b = await chromium.launch(); let bad = 0, n = 0;
  const jobs = []; for (const l of ["fr", "en"]) for (const w of [390, 1280]) for (const live of [true, false]) jobs.push([l, w, live]);
  await Promise.all(jobs.map(async ([l, w, live]) => {
    const c = await b.newContext({ viewport: { width: w, height: 850 } });
    await c.addInitScript(x => localStorage.setItem("thesis.lang", x), l);
    await c.route(u => u.hostname !== "localhost", r => r.abort());
    if (!live) await c.route("**/tracker.json", r => r.fulfill({ status: 404, body: "" }));
    for (const p of PAGES) {
      const g = await c.newPage(), err = [];
      g.on("pageerror", e => err.push(e.message)); g.on("console", m => { if (/i18n/.test(m.text())) err.push(m.text()); });
      await g.goto(base + p, { waitUntil: "domcontentloaded" }); await g.waitForTimeout(p === "sentiment.html" ? 2500 : 900);
      const x = await g.evaluate(() => {
        const de = document.documentElement, m = document.querySelector("main");
        m.querySelectorAll("details").forEach(d => { d.open = true; });
        return { over: de.scrollWidth - de.clientWidth,
          bad: m.innerText.match(/\{[a-z0-9]+\}|undefined|NaN|\bnull\b|Infinity|\b(ad|us|ac|pa)\.[a-z]+\.[a-z.]+/g) || [],
          clip: [...m.querySelectorAll("*")].filter(e => !e.children.length && e.textContent.trim() && !e.closest("svg,.tbl-scroll") && e.getClientRects().length)
            .filter(e => { const r = e.getBoundingClientRect(); return r.right > de.clientWidth + 1 || r.left < -1; }).map(e => e.textContent.slice(0, 30)).slice(0, 4) };
      });
      n++;
      if (err.length || x.over > 0 || x.bad.length || (x.clip.length && !KNOWN.has(p + " " + w))) {
        bad++; console.log("BAD", p, l, w, live ? "" : "no feeds", JSON.stringify(x), err.join(" | "));
      }
      await g.close();
    }
  }));
  const keys = {}; for (const m of fs.readFileSync(path.join(R, "assets/i18n.js"), "utf8").matchAll(/^  "([^"]+)": /gm)) keys[m[1]] = (keys[m[1]] || 0) + 1;
  const odd = Object.keys(keys).filter(k => keys[k] !== 2); if (odd.length) { bad++; console.log("BAD translations", odd); }
  console.log(`${n} views checked, ${bad} problems`); await b.close(); process.exit(bad ? 1 : 0);
});
