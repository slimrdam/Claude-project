"""Which sources behind the tracker answer from a runner, and in what shape."""
import requests, json, time, os
from concurrent.futures import ThreadPoolExecutor
POOL=ThreadPoolExecutor(24); JOBS=[]
UA={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36"}
def show(name,url,f=lambda r:r.text[:400],**k): JOBS.append((name,POOL.submit(one,name,url,f,k)))
def one(name,url,f,k):
    try:
        r=requests.get(url,headers=UA,timeout=20,**k)
        return f"{r.status_code} {len(r.content)}b\n    "+(str(f(r))[:1500] if r.ok else r.text[:160])
    except Exception as e: return "ERR "+str(e)[:200]
import re
FR="https://fred.stlouisfed.org/graph/fredgraph.csv?id=%s&cosd=2026-09-01"
show("fred1 one at a time",FR%"DGS2",lambda r:r.text[-60:])
show("nyfed","https://markets.newyorkfed.org/api/rates/unsecured/effr/last/2.json")
show("ust","https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv",lambda r:r.text.splitlines()[:3])
def yh(r):
    x=r.json()["chart"]["result"][0]; c=[v for v in x["indicators"]["quote"][0]["close"] if v]; return x["meta"]["regularMarketPrice"],len(c),c[:1],c[-3:]
for s_ in("DX-Y.NYB","%5EVIX","%5EGSPC","%5EMOVE","MSTR","BMNR","QTUM"):
    show("yahoo "+s_,f"https://query1.finance.yahoo.com/v8/finance/chart/{s_}?range=1y&interval=1d",yh)
show("bls core cpi","https://api.bls.gov/publicAPI/v2/timeseries/data/CUUR0000SA0L1E?latest=true")
show("dbn pce","https://api.db.nomics.world/v22/series/BEA/NIPA-T20811/DPCCRC-M?observations=1")
show("dbn search","https://api.db.nomics.world/v22/search?q=core+PCE+price+index+monthly&limit=5",lambda r:[(x.get("provider_code"),x.get("code"),x.get("name")) for x in r.json()["results"]["docs"]])
show("claims dol","https://oui.doleta.gov/press/2026/122426.pdf",lambda r:r.headers.get("content-type"))
show("claims dol2","https://www.dol.gov/ui/data.pdf",lambda r:r.headers.get("content-type"))
def far(r):
    rows=re.findall(r"<tr[^>]*>(.*?)</tr>",r.text,re.S); out=[]
    for x in rows:
        c=[re.sub("<[^>]+>","",y).strip() for y in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>",x,re.S)]
        if c: out.append(c)
    return out[:4]+["..."]+out[-8:]
show("farside eth","https://farside.co.uk/eth/",far)
show("farside btc","https://farside.co.uk/btc/",far)
show("strategy kpi","https://api.strategy.com/btc/bitcoinKpis",lambda r:r.text[:2200])
show("strategy mstr","https://api.strategy.com/btc/mstrKpiData",lambda r:r.text[:900])
for e in("strcKpiData","creditKpis","mstrKpis","purchases","debt","preferred","capitalStructure"):
    show("strategy "+e,"https://api.strategy.com/btc/"+e,lambda r:r.text[:500])
show("x402 llama","https://api.llama.fi/protocol/x402",lambda r:r.text[:735])
show("x402 vol","https://api.llama.fi/summary/dexs/x402",lambda r:r.text[:300])
def gtp(r):
    from collections import defaultdict
    d=defaultdict(lambda:defaultdict(float))
    for x in r.json():
        if x["metric_key"] in("daa","txcount") : d[x["metric_key"]][x["date"]]+=x["value"]
    return {k:(sorted(v.items())[:1],sorted(v.items())[-3:]) for k,v in d.items()}
show("growthepie","https://api.growthepie.xyz/v1/fundamentals.json",gtp)
show("euro hist","https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&unit=I25&coicop18=TOTAL&sinceTimePeriod=2000-01",lambda r:(len(r.json()["value"]),list(r.json()["value"].items())[:1],list(r.json()["value"].items())[-1:],r.json().get("error")))
show("euro hist15","https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&unit=I15&coicop18=TOTAL&sinceTimePeriod=2000-01",lambda r:(len(r.json()["value"]),list(r.json()["value"].items())[:1],list(r.json()["value"].items())[-1:]))
show("ecb hicp new","https://data-api.ecb.europa.eu/service/data/HICP/M.U2.N.000000.4D0.INX?lastNObservations=1&format=csvdata")
show("hoodi/eth forks","https://raw.githubusercontent.com/ethereum/EIPs/master/EIPS/eip-8558.md",lambda r:r.text[:700])
show("defillama quantum","https://api.llama.fi/quantum-readiness")
show("gh bips pr","https://api.github.com/repos/bitcoin/bips/contents/bip-0363.mediawiki")

end=time.time()+60
for n,j in JOBS:
    try: print(f"\n== {n}: {j.result(timeout=max(0.1,end-time.time()))}")
    except Exception as e: print(f"\n== {n}: TIMED OUT")
import sys; sys.stdout.flush(); os._exit(0)
