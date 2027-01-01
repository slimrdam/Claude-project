"""What the weekly refresh has to look at: every hand-written entry, oldest first,
then what comes due within 14 days. Reads the files only.   python tools/weekly_due.py"""
import datetime as dt, json, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
J = lambda f: json.loads((R / f).read_text())
U, A, N, T = J("usage.json"), J("adoption.json"), J("notes.json"), J("tracker.json")
today = dt.date.today(); soon = (today + dt.timedelta(14)).isoformat()
print("feeds down:", T["stale"] or "none", "| deadlines passed:", T["review"]["late"] or "none")
rows = [(x["as_of"], k, x["id"]) for k in ("uses", "programmes", "venues", "apps") for x in U[k] if x.get("state") != "ref"]
rows += [(v["as_of"], "figure", k) for k, v in U["figures"].items()] + [(v["as_of"], "signal", k) for k, v in A["signals"].items()]
rows += [(U["access"]["as_of"], "case", "access"), (A["as_of"], "case", "pqai, agents, race"), (N["as_of"], "notes", "quotes and commentary")]
for d, k, i in sorted(rows):
    print(f"{(today - dt.date.fromisoformat(d)).days:>4} d  {k:<10} {i}")
print("\ndue before", soon)
due = [(e["date"], e["text"]) for e in A["calendar"]] + [(n["to"], n["text"]) for k in ("programmes", "venues") for p in U[k] for n in p.get("next", [])]
for d, x in sorted(due):
    if d <= soon:
        print(" ", d, x)
