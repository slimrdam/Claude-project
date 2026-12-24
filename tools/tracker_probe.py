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
F="https://fred.stlouisfed.org/graph/fredgraph.csv?id=%s&cosd=2025-06-01"
for s in ("DFEDTARU","DGS2","ICSA","IC4WSA","PCEPILFE","PCEPI","DTWEXBGS","VIXCLS"):
    show("fred "+s,F%s,lambda r:r.text.strip().splitlines()[-2:])
show("ecb dfr","https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?lastNObservations=1&format=csvdata")
for k in ("HICP/M.U2.N.000000.4D0.ANR","HICP/M.U2.N.TOTAL.4D0.ANR","ICP/M.U2.N.000000.4.ANR"):
    show("ecb "+k,f"https://data-api.ecb.europa.eu/service/data/{k}?lastNObservations=2&format=csvdata")
show("eurostat hicp","https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&unit=RCH_A&coicop18=TOTAL&lastTimePeriod=3")
show("cg markets","https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum",lambda r:[{k:x[k] for k in("id","current_price","market_cap","circulating_supply")} for x in r.json()])
for a in("bitcoin","ethereum"):
    show("cg treasury "+a,f"https://api.coingecko.com/api/v3/companies/public_treasury/{a}",lambda r:[r.json().get("total_holdings"),r.json()["companies"][:4]])
def rwa(r):
    ch={};tot=0;n=0
    for p in r.json():
        if p.get("category")=="RWA":
            n+=1
            for c,v in (p.get("chainTvls") or {}).items():
                if "-" in c or c in("staking","pool2","borrowed","treasury","vesting","OwnTokens"):continue
                ch[c]=ch.get(c,0)+v
    t=sum(ch.values()); return n,round(t/1e9,2),[(c,round(v/1e9,2),round(v/t,3)) for c,v in sorted(ch.items(),key=lambda x:-x[1])[:8]]
show("llama rwa","https://api.llama.fi/protocols",rwa)
show("llama chains","https://api.llama.fi/v2/chains",lambda r:[(c["name"],round(c["tvl"]/1e9,2)) for c in sorted(r.json(),key=lambda c:-c["tvl"])[:6]])
show("llama stable chains","https://stablecoins.llama.fi/stablecoinchains",lambda r:[(c["name"],round(c["totalCirculatingUSD"].get("peggedUSD",0)/1e9,2)) for c in sorted(r.json(),key=lambda c:-c["totalCirculatingUSD"].get("peggedUSD",0))[:6]])
show("llama fees eth","https://api.llama.fi/overview/fees/ethereum?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true",lambda r:{k:v for k,v in r.json().items() if k.startswith("total") or k.startswith("change")})
show("llama eth chain fees","https://api.llama.fi/summary/fees/ethereum",lambda r:{k:v for k,v in r.json().items() if k.startswith("total") and not isinstance(v,(list,dict))})
show("ultrasound supply","https://ultrasound.money/api/v2/fees/supply-over-time",lambda r:r.text[:300])
show("ultrasound staked","https://ultrasound.money/api/v2/fees/supply-parts")
show("ultrasound eff","https://ultrasound.money/api/fees/effective-balance-sum")
show("ultrasound basefee","https://ultrasound.money/api/v2/fees/base-fee-per-gas-stats?time_frame=d7")
show("lido apr","https://eth-api.lido.fi/v1/protocol/steth/apr/sma")
show("growthepie","https://api.growthepie.xyz/v1/fundamentals.json",lambda r:(r.json()[:1],sorted({x['metric_key'] for x in r.json()})))
show("growthepie master","https://api.growthepie.com/v1/landing_page.json",lambda r:r.text[:900])
show("strategy kpi","https://api.strategy.com/btc/bitcoinKpis")
show("strategy mstr","https://api.strategy.com/btc/mstrKpiData")
show("strategy strc","https://www.strategy.com/strc",lambda r:[r.text[i:i+200] for i in [r.text.find("dividendRate")]])
show("realized","https://bitcoin-data.com/v1/realized-price/last")
show("farside eth","https://farside.co.uk/eth/")
show("validatorqueue","https://www.validatorqueue.com/",lambda r:r.text[:200])
show("x402 llama","https://api.llama.fi/protocol/x402",lambda r:r.text[:200])
show("bips 363","https://raw.githubusercontent.com/bitcoin/bips/master/README.mediawiki",lambda r:[l for l in r.text.splitlines() if "363" in l or "0360" in l or "0361" in l][:9])
try:
    r=requests.post("https://ethereum-rpc.publicnode.com",json={"jsonrpc":"2.0","id":1,"method":"eth_feeHistory","params":["0x400","latest",[]]},headers=UA,timeout=30)
    f=[int(x,16)/1e9 for x in r.json()["result"]["baseFeePerGas"]]; print("\n== rpc base fee",r.status_code,sum(f)/len(f))
except Exception as e: print("rpc ERR",e)

end=time.time()+60
for n,j in JOBS:
    try: print(f"\n== {n}: {j.result(timeout=max(0.1,end-time.time()))}")
    except Exception as e: print(f"\n== {n}: TIMED OUT")
import sys; sys.stdout.flush(); os._exit(0)
