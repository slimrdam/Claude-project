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
import concurrent.futures as cf, csv, datetime as dt, io, json, pathlib, re, sys, time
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


def _ranked(tot):
    total = sum(tot.values())
    if not total or "Ethereum" not in tot:
        raise RuntimeError("no Ethereum row")
    top = sorted(tot.items(), key=lambda x: -x[1])[:4]
    return {"total": round(total / 1e9, 2), "eth": round(tot["Ethereum"] / 1e9, 2),
            "share": round(tot["Ethereum"] / total, 4),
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


def activity():
    """Daily active addresses and transactions, Ethereum plus its layer twos."""
    j = get("https://api.growthepie.xyz/v1/fundamentals.json").json()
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
    for y in (now.year, now.year - 1):                   # early January has no rows yet
        t = get("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
                f"daily-treasury-rates.csv/{y}/all?type=daily_treasury_yield_curve"
                f"&field_tdr_date_value={y}&page&_format=csv").text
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
          "fees": fees, "activity": activity, "agents": agents,
          "etf_btc": lambda: etf("btc"), "etf_eth": lambda: etf("eth"),
          "strategy": strategy, "treasuries": treasuries, "fed": fed, "yields": yields,
          "realized": realized, "hicp": hicp, "specs": specs}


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
    text = json.dumps(out, separators=(",", ":"))
    for k in BLOCKS:
        print(f"{'STALE' if k in out['stale'] else 'ok':<6}{k:<11}{json.dumps(out.get(k))[:420]}")
    if "--dry-run" not in sys.argv:
        OUT.write_text(text)
        print(f"wrote {OUT.name} ({len(text) // 1024} KB)")


if __name__ == "__main__":
    main()
