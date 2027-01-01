"""Free feeds for tokenised stocks, perpetuals and crypto inside consumer apps."""
import concurrent.futures as cf, json, requests
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/125.0 Safari/537.36"}
def J(u):
    r = requests.get(u, headers=UA, timeout=40); r.raise_for_status(); return r.json()
def protos():
    out = []
    for p in J("https://api.llama.fi/protocols"):
        n = (p["name"] + " " + (p.get("parentProtocol") or "")).lower()
        if any(k in n for k in ("xstock", "ondo", "robinhood", "bstock", "backed", "dinari", "stock", "superstate", "coinbase", "trade.xyz", "ostium", "lighter", "swarm", "kraken", "securitize")):
            out.append([p["slug"], p.get("category"), p.get("parentProtocol"), round((p.get("tvl") or 0) / 1e6, 1), {k: round(v / 1e6, 1) for k, v in sorted((p.get("chainTvls") or {}).items(), key=lambda z: -z[1])[:5]}])
    return out
def rwa():
    o = {}
    for u in ("https://api.llama.fi/rwa", "https://api.llama.fi/rwa/current", "https://api.llama.fi/overview/open-interest?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true", "https://api.llama.fi/overview/derivatives?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true", "https://api.llama.fi/overview/dexs/robinhood%20chain?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true", "https://api.llama.fi/overview/derivatives/robinhood%20chain?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true"):
        try:
            j = J(u); o[u[21:60]] = {k: (v if not isinstance(v, (list, dict)) else len(v)) for k, v in j.items()} if isinstance(j, dict) else [len(j), str(j[0])[:600]]
        except Exception as e: o[u[21:60]] = str(e)[:100]
    return o
def gecko():
    o = {}
    for c in ("tokenized-stock", "xstocks-ecosystem", "ondo-tokenized-assets", "robinhood-stock-tokens", "tokenized-stocks"):
        try:
            j = J(f"https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category={c}&per_page=250")
            o[c] = [len(j), sum(x["market_cap"] or 0 for x in j), sum(x["total_volume"] or 0 for x in j), [[x["id"], x["market_cap"]] for x in j[:5]]]
        except Exception as e: o[c] = str(e)[:100]
    try: o["cats"] = [[x["id"], x["market_cap"], x.get("volume_24h")] for x in J("https://api.coingecko.com/api/v3/coins/categories") if "stock" in x["id"] or "equit" in x["id"]]
    except Exception as e: o["cats"] = str(e)[:100]
    return o
def hyper():
    o = {}
    d = requests.post("https://api.hyperliquid.xyz/info", json={"type": "perpDexs"}, timeout=30).json(); names = [x["name"] for x in d if x]; o["dexs"] = names
    for n in names[:12]:
        m, c = requests.post("https://api.hyperliquid.xyz/info", json={"type": "metaAndAssetCtxs", "dex": n}, timeout=30).json()
        r = sorted(((a["name"], round(float(b["dayNtlVlm"]) / 1e6, 1), round(float(b["openInterest"]) * float(b["markPx"]) / 1e6, 1)) for a, b in zip(m["universe"], c)), key=lambda z: -z[1])
        o[n] = [round(sum(x[1] for x in r)), round(sum(x[2] for x in r)), r[:8]]
    return o
with cf.ThreadPoolExecutor(5) as ex:
    js = {f.__name__: ex.submit(f) for f in (protos, rwa, gecko, hyper)}
    for k, f in js.items():
        try: print("==", k, json.dumps(f.result(), default=str)[:6000])
        except Exception as e: print("==", k, "FAIL", type(e).__name__, str(e)[:200])
