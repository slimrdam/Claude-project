"""Shapes of the feeds behind the use-case and banking views of the adoption page."""
import concurrent.futures as cf, json, requests
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/125.0 Safari/537.36"}
def J(u, **k):
    r = requests.get(u, headers=UA, timeout=40); r.raise_for_status(); return r.json()

def gtp():
    j = J("https://api.growthepie.xyz/v1/fundamentals.json")
    last = {}
    for x in j: last.setdefault(x["metric_key"], {}).setdefault(x["origin_key"], []).append((x["date"], x["value"]))
    out = {}
    for m, by in last.items():
        out[m] = {"n": len(by), "last": max(v[-1][0] for v in by.values()),
                  "d30": dict(sorted(((k, round(sum(a for _, a in sorted(v)[-30:]))) for k, v in by.items()), key=lambda z: -z[1])[:7])}
    return out
def queue():
    out = {}
    for u in ("https://raw.githubusercontent.com/etheralpha/validatorqueue-com/main/historical_data.json",
              "https://beaconcha.in/api/v1/validators/queue"):
        try:
            j = J(u); out[u[-40:]] = j[-2:] if isinstance(j, list) else j
        except Exception as e: out[u[-40:]] = str(e)[:150]
    return out
def rates():
    out = {}
    for p in ("gauge-rates", "burn-sums", "burn-rates", "issuance-breakdown", "issuance-estimate"):
        try: out[p] = json.dumps(J("https://ultrasound.money/api/v2/fees/" + p))[:700]
        except Exception as e: out[p] = str(e)[:120]
    r = requests.post("https://ethereum-rpc.publicnode.com", json={"jsonrpc": "2.0", "id": 1, "method": "eth_getBlockByNumber", "params": ["latest", False]}, timeout=30).json()["result"]
    out["gas"] = [int(r["gasLimit"], 16), int(r["gasUsed"], 16), int(r["baseFeePerGas"], 16)]
    return out
def coins():
    j = J("https://stablecoins.llama.fi/stablecoins?includePrices=false")["peggedAssets"]
    want = {"USDT","USDC","EURCV","EURC","EURAU","EURQI","JPYSC","DDSC","SOFIUSD","OUSD","RLUSD","PYUSD","FRNT","MUSD","USDCV","EURR","AUDF","BRL1","JPYC","CHFAU","USDE","USDS","JPMD","EURXT"}
    out = []
    for c in j:
        if c["symbol"].upper() in want or "qivalis" in c["name"].lower():
            e = (c.get("chainCirculating") or {}).get("Ethereum") or {}
            out.append([c["id"], c["name"], c["symbol"], c["pegType"], c.get("circulating"), e.get("current")])
    return out
def protos():
    j = J("https://api.llama.fi/protocols"); cat = {}
    for p in j:
        for ch, v in (p.get("chainTvls") or {}).items():
            if "-" in ch or ch in ("borrowed", "staking", "pool2", "vesting", "treasury", "offers"): continue
            if p.get("category") == "RWA": cat[ch] = cat.get(ch, 0) + (v or 0)
    names = ("aave", "lido", "morpho", "uniswap", "eigen", "ethena", "sky", "spark", "polymarket", "buidl", "ondo", "usyc", "benji", "securitize", "centrifuge", "maple", "tether gold", "paxos gold", "symbiotic", "wisdomtree", "superstate")
    hit = [[p["slug"], p.get("category"), round((p.get("tvl") or 0) / 1e6), round(((p.get("chainTvls") or {}).get("Ethereum") or 0) / 1e6)]
           for p in j if any(n in p["name"].lower() for n in names) and (p.get("tvl") or 0) > 5e7]
    par = {}
    for p in j:
        k = p.get("parentProtocol")
        if k: par[k] = par.get(k, 0) + (p.get("tvl") or 0)
    return {"rwa_by_chain": sorted(((k, round(v / 1e6)) for k, v in cat.items()), key=lambda z: -z[1])[:12], "rwa_total": round(sum(cat.values()) / 1e6),
            "hits": hit, "parents": sorted(((k, round(v / 1e6)) for k, v in par.items()), key=lambda z: -z[1])[:16]}
def llama_l2():
    c = J("https://api.llama.fi/v2/chains"); s = J("https://stablecoins.llama.fi/stablecoinchains")
    return {"tvl": [[x["name"], round(x["tvl"] / 1e6)] for x in sorted(c, key=lambda x: -(x.get("tvl") or 0))[:45]],
            "st": [[x["name"], round((x.get("totalCirculatingUSD") or {}).get("peggedUSD", 0) / 1e6)] for x in sorted(s, key=lambda x: -(x.get("totalCirculatingUSD") or {}).get("peggedUSD", 0))[:40]]}
def poly():
    out = {}
    for u in ("https://api.llama.fi/summary/dexs/polymarket", "https://api.llama.fi/summary/fees/polymarket", "https://api.llama.fi/summary/dexs/uniswap", "https://api.llama.fi/summary/fees/eigenlayer"):
        try:
            j = J(u); c = j["totalDataChart"]; out[u[24:]] = [round(sum(v for _, v in c[-30:])), len(c), c[-1]]
        except Exception as e: out[u[24:]] = str(e)[:120]
    return out
with cf.ThreadPoolExecutor(8) as ex:
    js = {f.__name__: ex.submit(f) for f in (gtp, queue, rates, coins, protos, llama_l2, poly)}
    for k, f in js.items():
        try: print("==", k, json.dumps(f.result(), default=str)[:5000])
        except Exception as e: print("==", k, "FAIL", type(e).__name__, str(e)[:200])
