#!/usr/bin/env python3
"""
Build tracker.json: the live half of the adoption page, plus fresher inputs for
two blocks the other pages already draw.

Kept apart from update.py on purpose. That script feeds the core dashboard and is
allowed to fail the job; nothing here is. Each block is fetched on its own, in
parallel, and a block whose source is down keeps its previous value and is listed
in `stale`, so the page can say so. The exit code is always 0.

    python tracker.py              # fetch and write
    python tracker.py --dry-run    # fetch and print
"""
import concurrent.futures as cf, csv, datetime as dt, functools, io, json, pathlib, re, sys, threading, time
import requests

ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT / "tracker.json"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/125.0 Safari/537.36"}


def get(url):
    last = None
    for attempt in range(3):
        try:
            r = requests.get(url, headers=UA, timeout=25)
            if r.status_code == 200:
                return r
            last = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            last = str(e)[:120]
        time.sleep(1 + attempt * 2)
    raise RuntimeError(f"{url[:80]}: {last}")


def _day(ts):
    return dt.datetime.fromtimestamp(int(ts), dt.timezone.utc).date().isoformat()


def _n(x):
    return float(str(x).replace(",", ""))


# ---------------------------------------------------------------- blocks

def caps():
    j = get("https://api.coingecko.com/api/v3/coins/markets"
            "?vs_currency=usd&ids=bitcoin,ethereum").json()
    out = {}
    for x in j:
        k = {"bitcoin": "btc", "ethereum": "eth"}[x["id"]]
        out[k] = {"price": x["current_price"], "cap": x["market_cap"],
                  "supply": round(x["circulating_supply"])}
    if len(out) != 2 or not all(v["cap"] and v["supply"] for v in out.values()):
        raise RuntimeError("market caps incomplete")
    return out


# Ethereum's layer twos under the names DefiLlama gives them. A chain missing from
# this list is counted with the rivals, so the layer-two share is a floor.
LAYER2 = {"Base", "Arbitrum", "Robinhood Chain", "OP Mainnet", "Ink", "Unichain", "Mantle", "Starknet",
          "Linea", "ZKsync Era", "Scroll", "Soneium", "World Chain", "X Layer", "MegaETH", "Celo", "Ronin",
          "Taiko", "Mode", "Abstract", "Lisk", "Arbitrum Nova", "Metis", "Manta", "Katana"}


def _ranked(tot):
    total = sum(tot.values())
    if not total or "Ethereum" not in tot:
        raise RuntimeError("no Ethereum row")
    top = sorted(tot.items(), key=lambda x: -x[1])[:4]
    return {"total": round(total / 1e9, 2), "eth": round(tot["Ethereum"] / 1e9, 2),
            "share": round(tot["Ethereum"] / total, 4),
            "l2": round(sum(v for n, v in tot.items() if n in LAYER2) / total, 4),
            "top": [[n, round(v / 1e9, 2)] for n, v in top]}


def stables():
    j = get("https://stablecoins.llama.fi/stablecoinchains").json()
    return _ranked({c["name"]: float((c.get("totalCirculatingUSD") or {}).get("peggedUSD") or 0)
                    for c in j})


def tvl():
    j = get("https://api.llama.fi/v2/chains").json()
    return _ranked({c["name"]: float(c.get("tvl") or 0) for c in j})


def staking():
    p = get("https://ultrasound.money/api/v2/fees/supply-parts").json()
    s = get("https://ultrasound.money/api/v2/fees/supply-over-time").json()
    staked = int(p["beaconBalancesSum"]) / 1e9          # gwei
    out = {"staked": round(staked)}
    d30 = s.get("d30") or []
    a, b = d30[0], d30[-1]
    span = (dt.datetime.fromisoformat(b["timestamp"].replace("Z", "+00:00")) -
            dt.datetime.fromisoformat(a["timestamp"].replace("Z", "+00:00"))).total_seconds() / 86400
    if span < 20:
        raise RuntimeError(f"supply window only {span:.0f} days")
    out["supply"] = round(b["supply"])
    out["share"] = round(staked / b["supply"], 4)
    out["issuance"] = round((b["supply"] / a["supply"] - 1) * 365 / span, 5)
    return out


def basefee():
    j = get("https://ultrasound.money/api/v2/fees/base-fee-per-gas-stats?time_frame=d7").json()
    return {"gwei": round(j["average"] / 1e9, 3)}


def fees():
    j = get("https://api.llama.fi/summary/fees/ethereum").json()
    chart = [v for _, v in j["totalDataChart"]]
    return {"d30": round(sum(chart[-30:])), "prev30": round(sum(chart[-60:-30])),
            "y1": round(sum(chart[-365:]))}


_gtp_lock = threading.Lock()


@functools.lru_cache(1)
def _gtp_load():
    return get("https://api.growthepie.xyz/v1/fundamentals.json").json()


def _gtp():
    """One download, shared by the two blocks that read it."""
    with _gtp_lock:
        return _gtp_load()


def activity():
    """Daily active addresses and transactions, Ethereum plus its layer twos."""
    j = _gtp()
    out = {}
    for key in ("daa", "txcount"):
        by, eth = {}, {}
        for x in j:
            if x["metric_key"] == key:
                by[x["date"]] = by.get(x["date"], 0) + x["value"]
                if x["origin_key"] == "ethereum":
                    eth[x["date"]] = x["value"]
        days = sorted(by)
        if len(days) < 70:
            raise RuntimeError(f"growthepie {key}: {len(days)} days")
        mean = lambda d, src: sum(src.get(k, 0) for k in d) / len(d)
        out[key] = round(mean(days[-7:], by))
        out[key + "_then"] = round(mean(days[:7], by))
        out[key + "_l1"] = round(mean(days[-7:], eth))
        out["as_of"], out["then"] = days[-1], days[3]
    return out


def l2():
    """What users pay on Ethereum and on its layer twos, and what the second pays the first.

    Polygon PoS is in the source but runs its own validators, so it is left out."""
    by = {}
    for x in _gtp():
        if x["origin_key"] != "polygon_pos" and x["metric_key"] in ("fees_paid_usd", "rent_paid_usd", "txcount"):
            by.setdefault(x["metric_key"], {}).setdefault(x["origin_key"], {})[x["date"]] = x["value"] or 0
    days = sorted(by["fees_paid_usd"]["ethereum"])
    if len(days) < 60:
        raise RuntimeError(f"growthepie fees: {len(days)} days")
    now, then = days[-30:], days[-60:-30]
    tot = lambda m, o, w: sum(by[m].get(o, {}).get(d, 0) for d in w)
    chains = [o for o in by["fees_paid_usd"] if o != "ethereum"]
    fees = {o: tot("fees_paid_usd", o, now) for o in chains}
    rent = {o: tot("rent_paid_usd", o, now) for o in by.get("rent_paid_usd", {}) if o != "ethereum"}
    txs = {o: tot("txcount", o, now) / 30 for o in by["txcount"]}
    if not sum(fees.values()) or not sum(rent.values()):
        raise RuntimeError("layer-two fees or rent are empty")
    top = lambda d: [[k, round(v)] for k, v in sorted(d.items(), key=lambda x: -x[1])[:8]]
    return {"l1_fees": round(tot("fees_paid_usd", "ethereum", now)),
            "l1_prev": round(tot("fees_paid_usd", "ethereum", then)),
            "fees": round(sum(fees.values())), "rent": round(sum(rent.values())),
            "tx": round(sum(v for k, v in txs.items() if k != "ethereum")), "tx_l1": round(txs["ethereum"]),
            "top_fees": top(fees), "top_rent": top(rent), "as_of": days[-1]}


def burn():
    """Ether issued and destroyed over seven days, and the block size that links the two."""
    b = get("https://ultrasound.money/api/v2/fees/burn-sums").json()["d7"]["sum"]["eth"]
    i = get("https://ultrasound.money/api/v2/fees/issuance-estimate").json()["issuance_per_slot_gwei"]
    r = requests.post("https://ethereum-rpc.publicnode.com", headers=UA, timeout=25, json={
        "jsonrpc": "2.0", "id": 1, "method": "eth_getBlockByNumber", "params": ["latest", False]}).json()
    out = {"issued7": round(i * 7200 * 7 / 1e9), "burned7": round(b, 1), "gas_limit": int(r["result"]["gasLimit"], 16)}
    if not 5e3 < out["issued7"] < 1e5 or not 2e7 < out["gas_limit"] < 2e9:
        raise RuntimeError(f"implausible: {out}")
    return out


# id on DefiLlama where the token has one; None is looked up by symbol, so a token
# still to be listed starts showing the day it appears.
TOKENS = {"USDT": "1", "USDC": "2", "PYUSD": "120", "RLUSD": "250", "OUSD": "443", "EURC": "50", "EURCV": "254",
          "EURAU": "319", "JPYSC": "427", "DDSC": "458", "MUSD": "504",
          "EURQI": None, "JPMD": None, "SOFIUSD": None}
PEG = {"peggedUSD": "USD", "peggedEUR": "EUR", "peggedJPY": "JPY", "peggedAED": "AED", "peggedREAL": "BRL"}


def tokens():
    """Amount in circulation of the coins the banking and payments rows are about."""
    j = get("https://stablecoins.llama.fi/stablecoins?includePrices=false").json()["peggedAssets"]
    ids, syms = {c["id"]: c for c in j}, {}
    for c in j:
        syms.setdefault(c["symbol"].upper(), c)
    out = {}
    for sym, i in TOKENS.items():
        c = ids.get(i) if i else syms.get(sym)
        if not c or c["pegType"] not in PEG:
            continue
        peg = c["pegType"]
        eth = ((c.get("chainCirculating") or {}).get("Ethereum") or {}).get("current") or {}
        out[sym] = {"ccy": PEG[peg], "total": round((c.get("circulating") or {}).get(peg) or 0),
                    "eth": round(eth.get(peg) or 0)}
    if "USDT" not in out or "USDC" not in out:
        raise RuntimeError(f"only found {list(out)}")
    return out


APPS = ("aave", "lido", "morpho", "spark", "ethena", "maker", "uniswap")


def apps():
    """Money deposited per application, and Polymarket's traded volume."""
    out = {}
    for p in get("https://api.llama.fi/protocols").json():
        k = (p.get("parentProtocol") or "").replace("parent#", "")
        if k in APPS:
            out[k] = out.get(k, 0) + (p.get("tvl") or 0)
        if p.get("slug") == "eigencloud":
            out["eigencloud"] = p.get("tvl") or 0
    for name in ("polymarket", "uniswap"):
        c = get(f"https://api.llama.fi/summary/dexs/{name}").json()["totalDataChart"]
        out[name + "_vol30"] = sum(v for _, v in c[-30:])
    missing = [k for k in APPS + ("eigencloud",) if not out.get(k)]
    if missing:
        raise RuntimeError(f"no figure for {missing}")
    return {k: round(v / 1e9, 2) for k, v in out.items()}


def hood():
    """Everything traded on the exchanges of Robinhood Chain, not stock tokens alone."""
    j = get("https://api.llama.fi/overview/dexs/robinhood%20chain"
            "?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true").json()
    if not j.get("total30d") or not j.get("total60dto30d"):
        raise RuntimeError("Robinhood Chain volume is empty")
    return {"d30": round(j["total30d"]), "prev30": round(j["total60dto30d"])}


def stocks():
    """Value of tokenised shares and funds. The 500 largest CoinGecko lists: the next 500 add about 5%."""
    seen = {}
    for page in (1, 2):
        url = ("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd"
               f"&category=tokenized-stock&per_page=250&page={page}")
        for wait in (20, 35, 0):                         # the free tier allows a few calls a minute
            try:
                rows = get(url).json()
                break
            except RuntimeError:
                if not wait:
                    raise
                time.sleep(wait)
        seen.update({x["id"]: x["market_cap"] or 0 for x in rows})
        if len(rows) < 250:
            break
        time.sleep(12)
    held = [v for v in seen.values() if v > 0]
    if len(held) < 50:
        raise RuntimeError(f"{len(held)} tokenised shares priced")
    return {"cap": round(sum(held)), "n": len(held)}


def agents():
    """x402 settlement volume, as DefiLlama's adapter counts it."""
    j = get("https://api.llama.fi/summary/dexs/x402").json()
    c = [(int(t), float(v)) for t, v in j["totalDataChart"]]
    if len(c) < 61:
        raise RuntimeError(f"x402 series has {len(c)} rows")
    months = {}
    for t, v in c:
        m = _day(t)[:7]
        months[m] = months.get(m, 0) + v
    out = {"d30": round(sum(v for _, v in c[-30:])), "prev30": round(sum(v for _, v in c[-60:-30])),
           "months": [[m, round(v)] for m, v in sorted(months.items())][-14:],
           "as_of": _day(c[-1][0])}
    chains = {}
    for t, by in (j.get("totalDataChartBreakdown") or [])[-30:]:
        for ch, apps in by.items():
            chains[ch] = chains.get(ch, 0) + sum(apps.values())
    if sum(chains.values()):
        s = sum(chains.values())
        out["chains"] = [[k, round(v / s, 4)] for k, v in sorted(chains.items(), key=lambda x: -x[1])[:4]]
    return out


def ratio():
    """Ether priced in bitcoin: weekly closes since late 2021, and the two long averages.

    The last weekly row is the week in progress, so `closed` is the last finished one."""
    def k(iv, limit):
        return get("https://data-api.binance.vision/api/v3/klines"
                   f"?symbol=ETHBTC&interval={iv}&limit={limit}").json()
    w, d = k("1w", 500), k("1d", 201)
    wc, dc = [float(x[4]) for x in w], [float(x[4]) for x in d]
    if len(wc) < 400 or len(dc) < 200 or not 0.005 < wc[-1] < 0.3:
        raise RuntimeError(f"{len(wc)} weeks, {len(dc)} days, last {wc[-1]}")
    rows = [[_day(x[0] / 1000), round(float(x[4]), 5)] for x in w]
    return {"last": round(dc[-1], 5), "as_of": _day(d[-1][0] / 1000), "closed": rows[-2],
            "d200": round(sum(dc[-200:]) / 200, 5), "w200": round(sum(wc[-200:]) / 200, 5),
            "weeks": [r for r in rows if r[0] >= "2021-11"]}


def etf(coin):
    """Net flows into the US spot funds, Farside. Parentheses are outflows."""
    html = get(f"https://farside.co.uk/{coin}/").text
    rows, total = [], None
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S):
        c = [re.sub(r"<[^>]+>|&nbsp;", "", x).strip()
             for x in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.S)]
        if len(c) < 5:
            continue
        val = lambda s: (-1 if s.startswith("(") else 1) * _n(s.strip("()"))
        if c[0] == "Total":
            total = val(c[-1])
        m = re.fullmatch(r"(\d{2} \w{3} \d{4})", c[0])
        # a session not reported yet is a row of dashes with a 0.0 total
        if m and any(x not in ("-", "") for x in c[1:-1]):
            rows.append([dt.datetime.strptime(c[0], "%d %b %Y").date().isoformat(), val(c[-1])])
    if not rows or total is None:
        raise RuntimeError(f"farside {coin}: {len(rows)} rows")
    mon = rows[-1][0][:7]
    return {"as_of": rows[-1][0], "last": rows[-1][1],
            "d5": round(sum(v for _, v in rows[-5:]), 1), "n": min(5, len(rows)),
            "mtd": round(sum(v for d, v in rows if d.startswith(mon)), 1),
            "mtd_full": rows[0][0][8:] <= "03" or not rows[0][0].startswith(mon),
            "total": total, "rows": rows[-12:]}


def strategy():
    """The company's own dashboard: coins, debt, preferred shares, dollars."""
    k = get("https://api.strategy.com/btc/bitcoinKpis").json()
    m = get("https://api.strategy.com/btc/mstrKpiData").json()[0]
    r = k["results"]
    out = {"btc": round(_n(r["btcHoldings"])), "debt": _n(m["debt"]) / 1e3,
           "pref": _n(m["pref"]) / 1e3, "usd": _n(m["usdAssets"]) / 1e3,
           "mnav": r["mNav"], "months": round(r["usdMonthsOfDividends"], 1),
           "price": _n(m["price"]), "as_of": k["timestamp"][:10]}
    if out["btc"] < 1e5 or out["debt"] + out["pref"] <= 0:
        raise RuntimeError(f"implausible: {out}")
    return out


def treasuries():
    out = {}
    for coin, k in (("bitcoin", "btc"), ("ethereum", "eth")):
        j = get(f"https://api.coingecko.com/api/v3/companies/public_treasury/{coin}").json()
        out[k] = {"total": round(j["total_holdings"]),
                  "pct": j.get("market_cap_dominance"),
                  "top": [[c["name"], c["symbol"].split(".")[0], round(c["total_holdings"]),
                           round(c.get("total_entry_value_usd") or 0)] for c in j["companies"][:5]]}
    return out


def fed():
    x = get("https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json").json()["refRates"][0]
    return {"lo": x["targetRateFrom"], "hi": x["targetRateTo"], "as_of": x["effectiveDate"]}


def yields():
    now = dt.date.today()
    for y in (now.year, now.year - 1):                   # early January: no rows, or no file yet
        try:
            t = get("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
                    f"daily-treasury-rates.csv/{y}/all?type=daily_treasury_yield_curve"
                    f"&field_tdr_date_value={y}&page&_format=csv").text
        except RuntimeError:
            if y == now.year and now.month == 1:
                continue
            raise
        rows = list(csv.DictReader(io.StringIO(t)))
        if rows:
            m, d, yy = rows[0]["Date"].split("/")
            return {"y2": float(rows[0]["2 Yr"]), "y10": float(rows[0]["10 Yr"]), "as_of": f"{yy}-{m}-{d}"}
    raise RuntimeError("treasury returned no rows")


def realized():
    j = get("https://bitcoin-data.com/v1/realized-price/last").json()
    return {"price": round(float(j["realizedPrice"])), "as_of": j["d"]}


def hicp():
    """Euro-area inflation from Eurostat, in the shape update.py's fetch_hicp returns.

    The series update.py reads (ECB dataflow ICP) stopped at December 2025, when
    Eurostat moved the index to a new classification. This is the successor, on the
    2015=100 base, headline index unchanged by the move.
    """
    base = ("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
            "prc_hicp_minr?geo=EA&coicop18=TOTAL&unit=")

    def series(unit, since):
        j = get(f"{base}{unit}&sinceTimePeriod={since}").json()
        pos = j["dimension"]["time"]["category"]["index"]
        return [(p, float(j["value"][str(i)])) for p, i in sorted(pos.items()) if str(i) in j["value"]]

    idx, ann = series("I15", "2000-01"), series("RCH_A", "2026-01")
    if len(idx) < 300 or idx[0][0] != "2000-01":
        raise RuntimeError(f"index has {len(idx)} months from {idx[0][0]}")
    first, last = idx[0], idx[-1]
    win = {}
    for y in (3, 5, 10):
        p0, v0 = idx[-1 - y * 12]
        win[str(y)] = {"rate": round((last[1] / v0) ** (1 / y) - 1, 4), "from": p0}
    win["all"] = {"rate": round((last[1] / first[1]) ** (12 / len(idx)) - 1, 4), "from": first[0]}
    peak, at = max((idx[i][1] / idx[i - 12][1] - 1, idx[i][0]) for i in range(len(idx) - 60, len(idx)))
    return {"annual_rate": ann[-1][1], "annual_rate_date": ann[-1][0],
            "loss_since": round(1 - first[1] / last[1], 4), "base_date": first[0], "index_date": last[0],
            "avg": win, "peak_12m": round(peak, 4), "peak_12m_date": at, "source": "Eurostat"}


def specs():
    """Status line of each upgrade proposal, read from the repositories themselves."""
    out = {}
    for n in (8141, 8558):
        t = get(f"https://raw.githubusercontent.com/ethereum/EIPs/master/EIPS/eip-{n}.md").text
        out[f"EIP-{n}"] = re.search(r"^status:\s*(.+)$", t, re.M).group(1).strip()
    for n in (360, 361):
        t = get(f"https://raw.githubusercontent.com/bitcoin/bips/master/bip-0{n}.mediawiki").text
        out[f"BIP-{n}"] = re.search(r"^\s*Status:\s*(.+)$", t, re.M).group(1).strip()
    return out


BLOCKS = {"caps": caps, "stables": stables, "tvl": tvl, "staking": staking, "basefee": basefee,
          "fees": fees, "activity": activity, "agents": agents, "l2": l2, "burn": burn,
          "tokens": tokens, "apps": apps, "ratio": ratio, "hood": hood, "stocks": stocks,
          "etf_btc": lambda: etf("btc"), "etf_eth": lambda: etf("eth"),
          "strategy": strategy, "treasuries": treasuries, "fed": fed, "yields": yields,
          "realized": realized, "hicp": hicp, "specs": specs}


REVIEW_DAYS = 45          # an editorial entry older than this is due for a second look


def review(today):
    """What no feed can refresh: entries whose date has passed, or that have aged out.

    Only lists them. Deciding what happened is for a reader, so the page shows
    "outcome to confirm" rather than guessing that a launch took place."""
    late, old = [], []
    now = dt.date.fromisoformat(today)
    U = json.loads((ROOT / "usage.json").read_text())
    A = json.loads((ROOT / "adoption.json").read_text())
    for p in U["programmes"]:
        late += [f"{p['id']}: {n['text']}" for n in p.get("next", []) if n["to"] < today]
    for v in U["venues"]:
        late += [f"{v['id']}: {n['text']}" for n in v.get("next", []) if n["to"] < today]
    late += [f"calendar: {e['text']}" for e in A["calendar"] if e["date"] < today
             and e["tag"] in ("pq", "eth", "law", "bank", "xch") and not e.get("closed")]
    dated = [(f"programme {p['id']}", p["as_of"]) for p in U["programmes"]]
    dated += [(f"use {u['id']}", u["as_of"]) for u in U["uses"]]
    dated += [(f"figure {k}", v["as_of"]) for k, v in U["figures"].items()]
    dated += [(f"venue {v['id']}", v["as_of"]) for v in U["venues"] if v["state"] != "ref"]
    dated += [(f"app {x['id']}", x["as_of"]) for x in U["apps"]] + [("access", U["access"]["as_of"])]
    dated += [("actors", U["actors_as_of"]), ("narratives", A["as_of"])]
    dated += [(f"signal {k}", v["as_of"]) for k, v in A["signals"].items()]
    dated += [(f"engine {k}", v["as_of"]) for k, v in A["engines"].items()]
    old = [n for n, d in dated if (now - dt.date.fromisoformat(d)).days > REVIEW_DAYS]
    return {"late": late, "old": old, "days": REVIEW_DAYS, "checked": len(dated)}


def main():
    try:
        prev = json.loads(OUT.read_text())
    except Exception:
        prev = {}
    out = {"generated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
           "stale": [], "fetched": dict(prev.get("fetched") or {})}
    today = out["generated"][:10]
    with cf.ThreadPoolExecutor(len(BLOCKS)) as ex:
        jobs = {k: ex.submit(f) for k, f in BLOCKS.items()}
        for k, j in jobs.items():
            try:
                out[k] = j.result()
                out["fetched"][k] = today
            except Exception as e:
                print(f"warn: {k}: {type(e).__name__} {str(e)[:200]}", file=sys.stderr)
                out["stale"].append(k)
                if prev.get(k):
                    out[k] = prev[k]
    try:
        out["review"] = review(today)
        n = len(out["review"]["late"]) + len(out["review"]["old"])
        if n:                                            # shows on the run's summary page
            print(f"::warning title=Adoption page::{n} entries to review: "
                  + "; ".join(out["review"]["late"] + out["review"]["old"])[:900])
    except Exception as e:
        print(f"warn: review: {type(e).__name__} {str(e)[:200]}", file=sys.stderr)
    text = json.dumps(out, separators=(",", ":"))
    for k in BLOCKS:
        print(f"{'STALE' if k in out['stale'] else 'ok':<6}{k:<11}{json.dumps(out.get(k))[:420]}")
    if "--dry-run" not in sys.argv:
        OUT.write_text(text)
        print(f"wrote {OUT.name} ({len(text) // 1024} KB)")


if __name__ == "__main__":
    main()
