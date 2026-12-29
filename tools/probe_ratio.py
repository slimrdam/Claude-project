"""ETH/BTC, ETH and BTC price history from the exchange's public archive, weekly since 2017 and daily for two years."""
import json, requests, datetime as dt
B = "https://data-api.binance.vision/api/v3/klines"
def k(sym, iv, start=0):
    out = []
    while True:
        r = requests.get(B, params={"symbol": sym, "interval": iv, "startTime": start, "limit": 1000}, timeout=30); r.raise_for_status()
        j = r.json(); out += j
        if len(j) < 1000: return out
        start = j[-1][0] + 1
d = lambda t: dt.datetime.fromtimestamp(t / 1000, dt.timezone.utc).date().isoformat()
S = int(dt.datetime(2024, 9, 1, tzinfo=dt.timezone.utc).timestamp() * 1000)
out = {}
for s in ("ETHBTC", "ETHUSDT", "BTCUSDT"):
    for iv, st in (("1w", 0), ("1d", S)):
        out[f"{s}_{iv}"] = [[d(x[0])] + [float(v) for v in x[1:5]] + [round(float(x[7]), 1)] for x in k(s, iv, st)]
print("<<<JSON"); print(json.dumps(out, separators=(",", ":"))); print("JSON>>>")
