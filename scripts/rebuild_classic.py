"""Recompute the ten shipped packages from their OHLC without external raw feeds."""
import argparse
import json
from pathlib import Path

from build_pa_markets import DAILY_20Y_CONFIGS, run_causal_pa_engine
from build_master_mind import CLASSIC_10, MARKETS_DIR, generate_master_ledger


def rebuild(source):
    meta = dict(source["meta"])
    for mid, _, name, _, _, _, tick, _, _ in DAILY_20Y_CONFIGS:
        if mid == meta["id"]:
            meta.update(displayName=name, tick=tick)
    data = run_causal_pa_engine(source["bars"], meta["digits"], meta["isRth"], meta["tfMinutes"])
    meta["eventCount"] = len(data["events"])
    meta["ictEventCount"] = sum(1 for e in data["events"] if e["realm"] == 5 or e.get("ictEquiv"))
    out = {**source, "meta": meta, **data}
    out.pop("master", None)
    out["master"] = generate_master_ledger(out, meta["id"])
    return out


def validate(d):
    m, b, ledger = d["meta"], d["bars"], d["master"]
    n, tick = m["totalBars"], m["tick"]
    assert all(len(v) == n for v in b.values())
    assert all(a < z for a, z in zip(b["t"], b["t"][1:]))
    assert all(l <= min(o, c) <= max(o, c) <= h for o, h, l, c in zip(*(b[k] for k in "ohlc")))
    assert all(e["barIdx"] <= e["confirmIdx"] < n for e in d["events"])
    # Re-run the PA detector with the future removed, independently of the
    # trading ledger harness (which slices precomputed features).
    for length in (1200, 2400):
        head = {k: b[k][:length] for k in ("t", "o", "h", "l", "c")}
        earlier = run_causal_pa_engine(head, m["digits"], m["isRth"], m["tfMinutes"])
        for key, values in earlier["bars"].items():
            assert values == b[key][:length], (m["id"], length, key)
        for key in ("events", "swings"):
            assert earlier[key] == [e for e in d[key] if e["confirmIdx"] < length], (m["id"], length, key)
    fills = {t["signalIdx"]: t for t in ledger["trades"] if t["entryIdx"] > t["signalIdx"]}
    for plan in ledger["plans"]:
        i, side = plan["signalIdx"], plan["side"]
        for key in ("plannedEntry", "stopPx", "targetPx"):
            assert abs(round(plan[key] / tick) - plan[key] / tick) < 1e-6, (m["id"], i, key)
        if plan["orderStyle"] == "STOP":
            extreme = b["h" if side > 0 else "l"][i]
            assert (plan["plannedEntry"] - extreme) * side >= tick - 1e-8
        fill = fills.pop(i, None)
        assert bool(plan.get("filled")) == bool(fill)
        if fill:
            assert fill["entryIdx"] == plan["resolvedIdx"]
        if "resolvedIdx" in plan:
            assert i < plan["resolvedIdx"] <= plan["validUntil"]
        else:
            assert plan["validUntil"] >= n
    assert not fills
    for t in ledger["trades"]:
        for action in ("entry", "exit"):
            k, px = t[action + "Idx"], t[action + "Px"]
            assert b["l"][k] <= px <= b["h"][k], (m["id"], t["id"], action, px)
        assert (t["targetPx"] - t["entryPx"]) * t["side"] > 0
        assert (t["entryPx"] - t["stopPx"]) * t["side"] > 0
        sig = t["signalIdx"]
        if t["setup"] == "TWENTY_GB":
            assert sig >= 19 and all(
                (b["l" if t["side"] > 0 else "h"][j] - b["ema20"][j]) * t["side"] > 0
                for j in range(sig - 19, sig + 1)
            )
        if t["setup"] == "BO_FOLLOW_THROUGH":
            assert any(e["confirmIdx"] == sig and e["side"] == t["side"] and e["kind"] == "BREAKOUT_FT_OK" for e in d["events"])
        if t["setup"] in ("M2B_PB", "M2S_PB"):
            assert b["hCount" if t["side"] > 0 else "lCount"][t["signalIdx"]] == 2


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    outputs = {}
    for mid in CLASSIC_10:
        path = Path(MARKETS_DIR, mid + ".json")
        src = json.loads(path.read_text(encoding="utf8"))
        out = rebuild(src)
        validate(out)
        if not args.write and out != src:
            raise SystemExit(f"{mid}: stale data. Run rebuild_classic.py --write")
        outputs[path] = out
        print(mid, out["meta"]["eventCount"], "events", len(out["master"]["plans"]), "plans", len(out["master"]["trades"]), "trades")
    if args.write:
        for path, out in outputs.items():
            path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
