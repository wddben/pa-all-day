#!/usr/bin/env python3
"""
PA All Day — Strict Causal Al Brooks Engine Evaluation Harness
=============================================================
Read-only evaluator across CLASSIC_10 markets:
  1. Per-market cadence, 0-trade day %, WR%, AvgR, PF, Scalp/Swing, Target Reaction %,
     Same-Bar Stop %, and Avg Wait Bars.
  2. Grand totals + 1st-half vs 2nd-half chronological split stability.
  3. Breakdowns by setup, orderStyle, tradeStyle, stop type, targetBasis, and mmKind.
  4. Strict Zero-Lookahead Prefix-Invariance Test on CLASSIC_10 (T=1200, 2400).
  5. Structural MM Integrity Audit (causal anchors, LEG1_LEG2 / SYMMETRY_50_100 math,
     inward price rounding from mmGuide.dPx, SPIKE_MM <= 30% check).
  6. 2-Day Intraday Visual Trace on spx_5m.

NEVER modifies `public/data/markets/*.json`.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
import importlib.util
import io
import json
import os
import sys
import time
from types import ModuleType, SimpleNamespace
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_MODULE = os.path.join(ROOT, "scripts", "build_master_mind.py")
DEFAULT_MARKETS_DIR = os.path.join(ROOT, "public", "data", "markets")

CLASSIC_10 = [
    "spx_5m",
    "ndx_5m",
    "xau_15m",
    "eur_15m",
    "btc_15m",
    "spx_1d",
    "ndx_1d",
    "xau_1d",
    "btc_1d",
    "eur_1h",
]

PREFIX_TEST_MARKETS = tuple(CLASSIC_10)
PREFIX_CUTOFFS = (1200, 2400)
PREFIX_TRADE_FIELDS = (
    "signalIdx",
    "entryIdx",
    "side",
    "setup",
    "orderStyle",
    "entryPx",
    "stopPx",
    "targetPx",
    "tp1Px",
    "mmGuide",
)


def trading_day_info(ts: int, is_rth: bool) -> datetime:
    """Return DST-exact America/New_York datetime for RTH instruments, UTC datetime for 24h."""
    dt = datetime.fromtimestamp(ts, tz=timezone.utc)
    if not is_rth:
        return dt
    year = dt.year
    mar1 = datetime(year, 3, 1, 7, 0, tzinfo=timezone.utc)
    dst_start = mar1 + timedelta(days=(6 - mar1.weekday()) % 7 + 7)
    nov1 = datetime(year, 11, 1, 6, 0, tzinfo=timezone.utc)
    dst_end = nov1 + timedelta(days=(6 - nov1.weekday()) % 7)
    offset_hours = 4 if dst_start <= dt < dst_end else 5
    return dt - timedelta(hours=offset_hours)


def trading_day_key(ts: int, is_rth: bool) -> int:
    return trading_day_info(ts, is_rth).toordinal()


def resolve_module_path(module_arg: str) -> str:
    if os.path.isfile(module_arg):
        return os.path.abspath(module_arg)
    rel_root = os.path.join(ROOT, module_arg)
    if os.path.isfile(rel_root):
        return os.path.abspath(rel_root)
    raise FileNotFoundError(f"Module file not found: {module_arg}")


def load_module(module_path: str) -> ModuleType:
    spec = importlib.util.spec_from_file_location("eval_target_master_mind", module_path)
    if spec is None or spec.loader is None:
        raise ImportError(f"Could not load module spec from {module_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def copy_bundle_no_master(d: dict[str, Any]) -> dict[str, Any]:
    """Fast structural copy of a market bundle excluding `master` so engines run cleanly."""
    out: dict[str, Any] = {
        "schemaVersion": d.get("schemaVersion", 2),
        "meta": dict(d["meta"]),
        "bars": {k: list(v) for k, v in d["bars"].items()},
        "events": [
            {**e, "auxBars": list(e["auxBars"])} if "auxBars" in e else dict(e)
            for e in d.get("events", [])
        ],
        "swings": [dict(s) for s in d.get("swings", [])],
        "fvgs": [dict(f) for f in d.get("fvgs", [])],
        "trendlines": [dict(tl) for tl in d.get("trendlines", [])],
        "measuredMoves": [dict(mm) for mm in d.get("measuredMoves", [])],
        "magnets": [dict(mg) for mg in d.get("magnets", [])],
    }
    if "eventsByCore" in d:
        out["eventsByCore"] = {k: list(v) for k, v in d["eventsByCore"].items()}
    return out


def slice_bundle_prefix(d: dict[str, Any], cutoff_t: int) -> dict[str, Any]:
    """Strictly causal prefix slice to bars[:T] matching build_pa_markets.py on bars[:T]."""
    bars_full = d["bars"]
    t_len = min(cutoff_t, len(bars_full["t"]))
    bars_sliced = {k: list(v[:t_len]) for k, v in bars_full.items()}

    events_sliced: list[dict[str, Any]] = []
    events_by_core: dict[str, list[int]] = {}
    for ev in d.get("events", []):
        if ev["confirmIdx"] <= t_len - 1:
            ev_c = {**ev, "auxBars": list(ev["auxBars"])} if "auxBars" in ev else dict(ev)
            idx = len(events_sliced)
            events_sliced.append(ev_c)
            events_by_core.setdefault(ev_c["coreId"], []).append(idx)

    swings_sliced = [
        dict(sw) for sw in d.get("swings", []) if sw["confirmIdx"] <= t_len - 1
    ]

    fvgs_sliced: list[dict[str, Any]] = []
    for fvg in d.get("fvgs", []):
        if fvg["confirmIdx"] <= t_len - 1:
            fc = dict(fvg)
            if fc.get("mitigatedIdx") is not None and fc["mitigatedIdx"] > t_len - 1:
                del fc["mitigatedIdx"]
            fc["endIdx"] = min(fc["endIdx"], t_len - 1)
            fvgs_sliced.append(fc)

    tls_sliced: list[dict[str, Any]] = []
    for tl in d.get("trendlines", []):
        if tl["confirmIdx"] <= t_len - 1:
            tc = dict(tl)
            if tc.get("brokenIdx") is not None and tc["brokenIdx"] > t_len - 1:
                del tc["brokenIdx"]
            tc["endIdx"] = min(tc["endIdx"], t_len - 1)
            tls_sliced.append(tc)

    mms_sliced: list[dict[str, Any]] = []
    for mm in d.get("measuredMoves", []):
        if mm["confirmIdx"] <= t_len - 1:
            mc = dict(mm)
            mc["endIdx"] = min(mc["endIdx"], t_len - 1)
            mms_sliced.append(mc)

    magnets_sliced: list[dict[str, Any]] = []
    for mg in d.get("magnets", []):
        if mg["startIdx"] <= t_len - 1:
            mgc = dict(mg)
            mgc["endIdx"] = min(mgc["endIdx"], t_len - 1)
            magnets_sliced.append(mgc)

    meta_sliced = dict(d["meta"])
    meta_sliced["totalBars"] = t_len
    meta_sliced["lastTime"] = bars_sliced["t"][-1]
    meta_sliced["warmupEndIdx"] = min(meta_sliced.get("warmupEndIdx", 200), t_len)
    meta_sliced["eventCount"] = len(events_sliced)
    meta_sliced["ictEventCount"] = sum(
        1 for e in events_sliced if e.get("realm") == 5 or e.get("ictEquiv")
    )

    return {
        "schemaVersion": d.get("schemaVersion", 2),
        "meta": meta_sliced,
        "bars": bars_sliced,
        "events": events_sliced,
        "swings": swings_sliced,
        "fvgs": fvgs_sliced,
        "trendlines": tls_sliced,
        "measuredMoves": mms_sliced,
        "magnets": magnets_sliced,
        "eventsByCore": events_by_core,
    }


def invoke_engine(mod: ModuleType, d: dict[str, Any], market_id: str) -> dict[str, Any]:
    """Call mod.generate_master_ledger(d, market_id) or safe in-memory baseline adapter."""
    d_in = copy_bundle_no_master(d)
    if hasattr(mod, "generate_master_ledger"):
        res = mod.generate_master_ledger(d_in, market_id)
        if isinstance(res, tuple):
            res = res[0]
        if not isinstance(res, dict) or "trades" not in res:
            raise TypeError(f"generate_master_ledger returned invalid ledger for {market_id}")
        return res

    if not hasattr(mod, "build_master_for_bundle"):
        raise AttributeError(
            f"Module {mod.__file__} exposes neither `generate_master_ledger` nor `build_master_for_bundle`"
        )

    # Safe in-memory adapter for baseline build_master_mind.py (intercepts open/json so ZERO disk I/O happens)
    orig_json = mod.__dict__.get("json", json)
    has_open = "open" in mod.__dict__
    orig_open = mod.__dict__.get("open")

    class _DummyIO(io.StringIO):
        def close(self) -> None:
            pass

    def fake_open(file: Any, mode: str = "r", *args: Any, **kwargs: Any) -> _DummyIO:
        if any(m in mode for m in ("w", "a", "x", "+")):
            return _DummyIO()
        return _DummyIO()

    def fake_json_load(_fp: Any, *args: Any, **kwargs: Any) -> dict[str, Any]:
        return d_in

    def fake_json_dump(_obj: Any, _fp: Any, *args: Any, **kwargs: Any) -> None:
        return None

    proxy_json = SimpleNamespace(
        load=fake_json_load,
        dump=fake_json_dump,
        loads=orig_json.loads,
        dumps=orig_json.dumps,
    )

    try:
        mod.__dict__["open"] = fake_open
        mod.__dict__["json"] = proxy_json
        res = mod.build_master_for_bundle(market_id)
    finally:
        if has_open:
            mod.__dict__["open"] = orig_open
        else:
            mod.__dict__.pop("open", None)
        mod.__dict__["json"] = orig_json

    ledger = res[0] if isinstance(res, tuple) else res
    if not isinstance(ledger, dict) or "trades" not in ledger:
        raise TypeError(f"build_master_for_bundle returned invalid ledger for {market_id}")
    return ledger


def calc_trade_group_metrics(trades: list[dict[str, Any]]) -> dict[str, Any]:
    n = len(trades)
    if n == 0:
        return {"n": 0, "wins": 0, "losses": 0, "wr": 0.0, "avg_r": 0.0, "pf": 0.0, "gp": 0.0, "gl": 0.0}
    wins = sum(1 for t in trades if t["rMult"] > 0.10)
    losses = n - wins
    rs = [t["rMult"] for t in trades]
    gp = sum(r for r in rs if r > 0)
    gl = abs(sum(r for r in rs if r < 0))
    pf = gp / gl if gl > 1e-9 else (99.99 if gp > 0 else 0.0)
    return {
        "n": n,
        "wins": wins,
        "losses": losses,
        "wr": wins / n * 100.0,
        "avg_r": sum(rs) / n,
        "pf": pf,
        "gp": gp,
        "gl": gl,
    }


def classify_stop_type(stop_basis: str) -> str:
    if not stop_basis:
        return "UNKNOWN"
    if "信号" in stop_basis or "1R" in stop_basis:
        return "SIG_1R"
    if "波段" in stop_basis or "摆动" in stop_basis or "极值" in stop_basis:
        return "SWING"
    if "突破" in stop_basis or "缺口" in stop_basis or "起源" in stop_basis:
        return "BO_ORIGIN"
    if "压缩" in stop_basis or "箱体" in stop_basis or "通道" in stop_basis:
        return "STRUCTURE"
    return stop_basis.replace("计划 · ", "")


def clean_target_basis(target_basis: str) -> str:
    if not target_basis:
        return "UNKNOWN"
    return target_basis.replace("计划 · ", "")


def compute_market_metrics(
    market_id: str, d: dict[str, Any], ledger: dict[str, Any]
) -> dict[str, Any]:
    meta = d["meta"]
    bars = d["bars"]
    ts = bars["t"]
    n_bars = len(ts)
    tf_min = meta["tfMinutes"]
    is_rth = meta["isRth"]
    trades = ledger["trades"]

    gm = calc_trade_group_metrics(trades)
    scalp_cnt = sum(1 for t in trades if t.get("tradeStyle") == "SCALP")
    swing_cnt = sum(1 for t in trades if t.get("tradeStyle") == "SWING")

    th_trades = [t for t in trades if t["outcome"] == "TARGET_HIT"]
    tr_cnt = sum(1 for t in th_trades if t.get("targetReacted"))
    th_pct = (len(th_trades) / gm["n"] * 100.0) if gm["n"] else 0.0
    react_pct = (tr_cnt / len(th_trades) * 100.0) if th_trades else 0.0

    same_bar_stops = sum(
        1 for t in trades if t["exitIdx"] == t["entryIdx"] and t["outcome"] == "STOP_LOSS"
    )
    same_bar_stop_pct = (same_bar_stops / gm["n"] * 100.0) if gm["n"] else 0.0

    inter_gaps = [
        trades[k]["signalIdx"] - trades[k - 1]["exitIdx"] for k in range(1, len(trades))
    ]
    avg_wait_gap = (sum(inter_gaps) / len(inter_gaps)) if inter_gaps else 0.0
    avg_fill_wait = (
        sum(t.get("waitBars", 0) for t in trades) / gm["n"] if gm["n"] else 0.0
    )

    if tf_min < 1440:
        day_counts = Counter(trading_day_key(t, is_rth) for t in ts)
        counts_sorted = sorted(day_counts.values())
        med_day_bars = counts_sorted[len(counts_sorted) // 2] if counts_sorted else 1
        full_days = {k for k, cnt in day_counts.items() if cnt >= max(4, med_day_bars // 2)}
        trade_days = {trading_day_key(ts[t["entryIdx"]], is_rth) for t in trades}
        zero_full = sum(1 for dk in full_days if dk not in trade_days)
        zero_all = sum(1 for dk in day_counts if dk not in trade_days)
        n_full_days = max(1, len(full_days))
        cadence_val = gm["n"] / n_full_days
        cadence_unit = "/d"
        zero_day_pct = zero_full / n_full_days * 100.0
        zero_day_detail = f"{zero_full}/{len(full_days)}"
        zero_day_all_pct = zero_all / max(1, len(day_counts)) * 100.0
    else:
        years = max(1.0, (ts[-1] - ts[0]) / (365.25 * 86400.0))
        cadence_val = gm["n"] / years
        cadence_unit = "/yr"
        zero_day_pct = None
        zero_day_detail = "-"
        zero_day_all_pct = None

    mid = n_bars // 2
    h1_trades = [t for t in trades if t["entryIdx"] < mid]
    h2_trades = [t for t in trades if t["entryIdx"] >= mid]

    return {
        "market": market_id,
        "tfMin": tf_min,
        "bars": n_bars,
        "trades": trades,
        "metrics": gm,
        "cadenceVal": cadence_val,
        "cadenceUnit": cadence_unit,
        "zeroDayPct": zero_day_pct,
        "zeroDayDetail": zero_day_detail,
        "zeroDayAllPct": zero_day_all_pct,
        "scalpCnt": scalp_cnt,
        "swingCnt": swing_cnt,
        "thCnt": len(th_trades),
        "trCnt": tr_cnt,
        "thPct": th_pct,
        "reactPct": react_pct,
        "sameBarStops": same_bar_stops,
        "sameBarStopPct": same_bar_stop_pct,
        "avgWaitGap": avg_wait_gap,
        "avgFillWait": avg_fill_wait,
        "h1": calc_trade_group_metrics(h1_trades),
        "h2": calc_trade_group_metrics(h2_trades),
        "h1Trades": h1_trades,
        "h2Trades": h2_trades,
        "skippedCount": len(ledger.get("skipped", [])),
    }


def print_per_market_and_splits(results: list[dict[str, Any]]) -> None:
    print("\n=== 1. CLASSIC_10 PER-MARKET SUMMARY ===")
    hdr = (
        f"{'Market':8s} {'Bars':>5s} {'Tr':>4s} {'Cadence':>8s} {'0d%(full)':>10s} "
        f"{'WR%':>6s} {'AvgR':>6s} {'PF':>6s} {'Sc/Sw':>7s} "
        f"{'TH%':>5s} {'React%':>7s} {'SBStp%':>6s} {'WaitG':>6s}"
    )
    print(hdr)
    print("-" * len(hdr))

    all_trades: list[dict[str, Any]] = []
    all_h1: list[dict[str, Any]] = []
    all_h2: list[dict[str, Any]] = []
    tot_scalp = tot_swing = tot_th = tot_tr = tot_sb = tot_skip = 0
    wait_gaps_all: list[float] = []
    fill_waits_all: list[int] = []
    intraday_zero_pcts: list[float] = []

    for r in results:
        gm = r["metrics"]
        cad = f"{r['cadenceVal']:.2f}{r['cadenceUnit']}"
        zd = f"{r['zeroDayPct']:4.1f}%({r['zeroDayDetail']})" if r["zeroDayPct"] is not None else "    -     "
        scsw = f"{r['scalpCnt']}/{r['swingCnt']}"
        print(
            f"{r['market']:8s} {r['bars']:5d} {gm['n']:4d} {cad:>8s} {zd:>10s} "
            f"{gm['wr']:5.1f}% {gm['avg_r']:+5.2f}R {gm['pf']:6.2f} {scsw:>7s} "
            f"{r['thPct']:4.1f}% {r['reactPct']:6.1f}% {r['sameBarStopPct']:5.1f}% {r['avgWaitGap']:5.1f}B"
        )
        all_trades.extend(r["trades"])
        all_h1.extend(r["h1Trades"])
        all_h2.extend(r["h2Trades"])
        tot_scalp += r["scalpCnt"]
        tot_swing += r["swingCnt"]
        tot_th += r["thCnt"]
        tot_tr += r["trCnt"]
        tot_sb += r["sameBarStops"]
        tot_skip += r["skippedCount"]
        if r["zeroDayPct"] is not None and r["tfMin"] <= 15:
            intraday_zero_pcts.append(r["zeroDayPct"])
        trs = r["trades"]
        wait_gaps_all.extend(trs[k]["signalIdx"] - trs[k - 1]["exitIdx"] for k in range(1, len(trs)))
        fill_waits_all.extend(t.get("waitBars", 0) for t in trs)

    grand = calc_trade_group_metrics(all_trades)
    win_rs = [t["rMult"] for t in all_trades if t["rMult"] > 0.10]
    loss_rs = [t["rMult"] for t in all_trades if t["rMult"] <= 0.10]
    avg_w = sum(win_rs) / max(1, len(win_rs))
    avg_l = sum(loss_rs) / max(1, len(loss_rs))
    avg_gap_all = sum(wait_gaps_all) / max(1, len(wait_gaps_all))
    avg_fill_all = sum(fill_waits_all) / max(1, len(fill_waits_all))
    react_tot = tot_tr / max(1, tot_th) * 100.0
    th_tot = tot_th / max(1, grand["n"]) * 100.0
    sb_tot = tot_sb / max(1, grand["n"]) * 100.0
    avg_5_15m_0d = sum(intraday_zero_pcts) / max(1, len(intraday_zero_pcts))

    print("-" * len(hdr))
    print(
        f"GRAND TOTAL: Trades={grand['n']} | W/L={grand['wins']}/{grand['losses']} | "
        f"WR={grand['wr']:.1f}% | AvgR={grand['avg_r']:+.2f}R (AvgW={avg_w:+.2f}R AvgL={avg_l:+.2f}R) | "
        f"PF={grand['pf']:.2f}"
    )
    print(
        f"  Scalp/Swing={tot_scalp}/{tot_swing} ({tot_scalp/max(1,grand['n'])*100:.1f}%/{tot_swing/max(1,grand['n'])*100:.1f}%) | "
        f"TARGET_HIT={tot_th}/{grand['n']} ({th_tot:.1f}%) | TargetReact={tot_tr}/{tot_th} ({react_tot:.1f}%) | "
        f"SameBarStop={tot_sb} ({sb_tot:.1f}%) | AvgWaitGap={avg_gap_all:.1f}B (AvgFillWait={avg_fill_all:.2f}B) | "
        f"5m/15m Mean 0-TradeDays={avg_5_15m_0d:.1f}% | Skipped={tot_skip}"
    )

    print("\n=== 2. CHRONOLOGICAL SPLIT STABILITY (1st Half 0..N//2 vs 2nd Half N//2..N) ===")
    shdr = f"{'Market':8s} | {'H1 Tr':>5s} {'H1 WR%':>7s} {'H1 AvgR':>8s} {'H1 PF':>6s} | {'H2 Tr':>5s} {'H2 WR%':>7s} {'H2 AvgR':>8s} {'H2 PF':>6s} | {'Flag':>8s}"
    print(shdr)
    print("-" * len(shdr))
    for r in results:
        h1, h2 = r["h1"], r["h2"]
        flag = ""
        if h1["n"] >= 5 and h2["n"] >= 5:
            if h1["pf"] < 1.0 or h2["pf"] < 1.0:
                flag = "LOW_PF"
            elif max(h1["pf"], h2["pf"]) / max(0.01, min(h1["pf"], h2["pf"])) >= 1.8:
                flag = "DRIFT"
        print(
            f"{r['market']:8s} | {h1['n']:5d} {h1['wr']:6.1f}% {h1['avg_r']:+7.2f}R {h1['pf']:6.2f} | "
            f"{h2['n']:5d} {h2['wr']:6.1f}% {h2['avg_r']:+7.2f}R {h2['pf']:6.2f} | {flag:>8s}"
        )
    gh1 = calc_trade_group_metrics(all_h1)
    gh2 = calc_trade_group_metrics(all_h2)
    print("-" * len(shdr))
    print(
        f"{'TOTAL':8s} | {gh1['n']:5d} {gh1['wr']:6.1f}% {gh1['avg_r']:+7.2f}R {gh1['pf']:6.2f} | "
        f"{gh2['n']:5d} {gh2['wr']:6.1f}% {gh2['avg_r']:+7.2f}R {gh2['pf']:6.2f} |"
    )


def print_breakdown(title: str, grouped: dict[str, list[dict[str, Any]]], total_n: int) -> None:
    print(f"\n--- {title} ---")
    print(f"{'Key':30s} {'Count':>5s} {'Share%':>7s} {'WR%':>7s} {'AvgR':>8s} {'PF':>7s}")
    rows = []
    for k, trs in grouped.items():
        m = calc_trade_group_metrics(trs)
        rows.append((k, m))
    rows.sort(key=lambda x: (-x[1]["n"], x[0]))
    for k, m in rows:
        sh = m["n"] / max(1, total_n) * 100.0
        print(f"{k[:30]:30s} {m['n']:5d} {sh:6.1f}% {m['wr']:6.1f}% {m['avg_r']:+7.2f}R {m['pf']:7.2f}")


def print_all_breakdowns(results: list[dict[str, Any]]) -> None:
    all_trades = [t for r in results for t in r["trades"]]
    total_n = len(all_trades)
    print("\n=== 3. STRUCTURAL BREAKDOWNS ===")

    by_setup: dict[str, list[dict[str, Any]]] = defaultdict(list)
    by_order: dict[str, list[dict[str, Any]]] = defaultdict(list)
    by_style: dict[str, list[dict[str, Any]]] = defaultdict(list)
    by_stop: dict[str, list[dict[str, Any]]] = defaultdict(list)
    by_target: dict[str, list[dict[str, Any]]] = defaultdict(list)
    by_mm: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for t in all_trades:
        by_setup[t["setup"]].append(t)
        by_order[t["orderStyle"]].append(t)
        by_style[t.get("tradeStyle", "UNKNOWN")].append(t)
        by_stop[classify_stop_type(t.get("stopBasis", ""))].append(t)
        by_target[clean_target_basis(t.get("targetBasis", ""))].append(t)
        mg = t.get("mmGuide")
        by_mm[mg.get("mmKind", "UNKNOWN") if mg else "NONE"].append(t)

    print_breakdown("By setup", by_setup, total_n)
    print_breakdown("By orderStyle", by_order, total_n)
    print_breakdown("By tradeStyle", by_style, total_n)
    print_breakdown("By stopType", by_stop, total_n)
    print_breakdown("By targetBasis", by_target, total_n)
    print_breakdown("By mmKind", by_mm, total_n)


def run_prefix_invariance_test(
    mod: ModuleType,
    bundles: dict[str, dict[str, Any]],
    full_ledgers: dict[str, dict[str, Any]],
) -> bool:
    print("\n=== 4. STRICT ZERO-LOOKAHEAD PREFIX-INVARIANCE TEST ===")
    all_passed = True

    for market_id in PREFIX_TEST_MARKETS:
        d_full = bundles[market_id]
        l_full = full_ledgers[market_id]
        for cutoff_t in PREFIX_CUTOFFS:
            d_slice = slice_bundle_prefix(d_full, cutoff_t)
            l_slice = invoke_engine(mod, d_slice, market_id)

            cutoff_entry = cutoff_t - 3
            full_pref = [t for t in l_full["trades"] if t["entryIdx"] <= cutoff_entry]
            slice_pref = [t for t in l_slice["trades"] if t["entryIdx"] <= cutoff_entry]

            trade_diffs: list[str] = []
            if len(full_pref) != len(slice_pref):
                trade_diffs.append(
                    f"Trade count mismatch (entryIdx <= {cutoff_entry}): full={len(full_pref)} vs slice={len(slice_pref)}"
                )
            for idx in range(min(len(full_pref), len(slice_pref))):
                tf = full_pref[idx]
                ts = slice_pref[idx]
                field_mismatches = []
                for fld in PREFIX_TRADE_FIELDS:
                    if tf.get(fld) != ts.get(fld):
                        field_mismatches.append(f"{fld}: full={tf.get(fld)!r} vs slice={ts.get(fld)!r}")
                if field_mismatches:
                    trade_diffs.append(
                        f"Trade[{idx}] (full id={tf.get('id')} sig={tf.get('signalIdx')} ent={tf.get('entryIdx')} vs "
                        f"slice id={ts.get('id')} sig={ts.get('signalIdx')} ent={ts.get('entryIdx')}): "
                        + "; ".join(field_mismatches)
                    )
            if len(full_pref) > len(slice_pref):
                extra = full_pref[len(slice_pref)]
                trade_diffs.append(
                    f"First extra trade in full: id={extra.get('id')} setup={extra.get('setup')} "
                    f"sig={extra.get('signalIdx')} ent={extra.get('entryIdx')}"
                )
            elif len(slice_pref) > len(full_pref):
                extra = slice_pref[len(full_pref)]
                trade_diffs.append(
                    f"First extra trade in slice: id={extra.get('id')} setup={extra.get('setup')} "
                    f"sig={extra.get('signalIdx')} ent={extra.get('entryIdx')}"
                )

            gap_diffs: list[str] = []
            if "gaps" in l_full or "gaps" in l_slice:
                def norm_gaps(gaps_list: list[dict[str, Any]]) -> list[tuple[Any, ...]]:
                    out = []
                    for g in gaps_list:
                        if g["createdIdx"] <= cutoff_t - 5:
                            ci = g.get("closedIdx")
                            bci = g.get("bodyClosedIdx")
                            if ci is not None and ci > cutoff_t - 1:
                                ci = None
                            if bci is not None and bci > cutoff_t - 1:
                                bci = None
                            out.append((g["createdIdx"], g["refIdx"], g["level"], g["bodyLevel"], g["side"], ci, bci))
                    return out

                gf = norm_gaps(l_full.get("gaps", []))
                gs = norm_gaps(l_slice.get("gaps", []))
                if gf != gs:
                    gap_diffs.append(f"master['gaps'] mismatch (createdIdx <= {cutoff_t - 5}): full={len(gf)} vs slice={len(gs)}")
                    for gi in range(min(len(gf), len(gs))):
                        if gf[gi] != gs[gi]:
                            gap_diffs.append(f"  First gap diff at [{gi}]: full={gf[gi]} vs slice={gs[gi]}")
                            break

            # Placement and skip decisions must survive a hard cutoff even if
            # the next candle eventually invalidates or never fills the order.
            full_bp = {idx: val for idx, val in l_full.get("barPlans", {}).items() if int(idx) < cutoff_t}
            if full_bp != l_slice.get("barPlans", {}):
                trade_diffs.append("Per-bar alternatives / rejections (barPlans) changed with future bars")
            def visible_plans(ledger):
                return [
                    {k: v for k, v in p.items() if k not in ("resolvedIdx", "filled") or p.get("resolvedIdx", cutoff_t) < cutoff_t}
                    for p in ledger.get("plans", []) if p["signalIdx"] < cutoff_t
                ]
            if visible_plans(l_full) != visible_plans(l_slice):
                trade_diffs.append("Order plan mismatch at signal time")
            if [s for s in l_full["skipped"] if s["signalIdx"] < cutoff_t] != l_slice["skipped"]:
                trade_diffs.append("Skip decision mismatch")
            for t_full, t_slice in zip(full_pref, slice_pref):
                if t_full["exitIdx"] < cutoff_t and t_full != t_slice:
                    trade_diffs.append(f"Closed review differs at #{t_full['exitIdx']}")
            passed = (not trade_diffs) and (not gap_diffs)
            status = "PASS" if passed else "FAIL"
            print(
                f"  [{status}] {market_id} T={cutoff_t} (entryIdx<={cutoff_entry}): "
                f"trades full={len(full_pref)} slice={len(slice_pref)} | diffs={len(trade_diffs)} | gap_diffs={len(gap_diffs)}"
            )
            if not passed:
                all_passed = False
                for msg in trade_diffs[:6]:
                    print(f"      DIFF: {msg}")
                if len(trade_diffs) > 6:
                    print(f"      ... ({len(trade_diffs) - 6} more trade diffs)")
                for msg in gap_diffs[:4]:
                    print(f"      GAP DIFF: {msg}")

    print(f"Prefix-Invariance Overall: {'PASS' if all_passed else 'FAIL'}")
    return all_passed


def run_mm_integrity_audit(
    bundles: dict[str, dict[str, Any]],
    full_ledgers: dict[str, dict[str, Any]],
) -> bool:
    print("\n=== 5. STRUCTURAL MM & CAUSAL INTEGRITY AUDIT ===")
    violations: list[str] = []
    same_bar_breaches: list[str] = []
    total_trades = 0
    mm_trades = 0
    spike_mm_cnt = 0
    mm_kind_cnt: Counter[str] = Counter()

    for market_id in CLASSIC_10:
        d = bundles[market_id]
        bars = d["bars"]
        h, l = bars["h"], bars["l"]
        digits = d["meta"]["digits"]
        step = 10.0 ** (-digits)
        tol = 2.0 * step + 1e-9

        for t in full_ledgers[market_id]["trades"]:
            total_trades += 1
            sig_i = t["signalIdx"]
            ent_i = t["entryIdx"]
            ex_i = t["exitIdx"]
            if not (0 <= sig_i <= ent_i <= ex_i < len(bars["t"])):
                violations.append(f"{market_id} #{t['id']}: invalid bar indices sig={sig_i} ent={ent_i} ex={ex_i}")

            if t["orderStyle"] in ("STOP", "LIMIT") and ex_i > ent_i:
                if (t["side"] > 0 and l[ent_i] <= t["stopPx"]) or (t["side"] < 0 and h[ent_i] >= t["stopPx"]):
                    same_bar_breaches.append(
                        f"{market_id} #{t['id']} ({t['orderStyle']}): stopPx={t['stopPx']} breached at entryIdx={ent_i} "
                        f"[l={l[ent_i]}, h={h[ent_i]}] but exitIdx={ex_i}"
                    )

            mg = t.get("mmGuide")
            if mg is None:
                continue
            mm_trades += 1
            mk = mg.get("mmKind", "UNKNOWN")
            mm_kind_cnt[mk] += 1
            if mk == "SPIKE_MM":
                spike_mm_cnt += 1

            known_idx = sig_i if t["orderStyle"] in ("STOP", "LIMIT") else ent_i
            max_anchor = max(mg["aIdx"], mg["bIdx"], mg["cIdx"])
            if max_anchor > known_idx:
                violations.append(
                    f"{market_id} #{t['id']}: MM causal leak max(a,b,c)={max_anchor} > known_idx={known_idx} ({t['orderStyle']})"
                )

            mode = mg.get("mode", "SYMMETRY_50_100")
            if mode == "LEG1_LEG2":
                expected_d = mg["cPx"] + (mg["bPx"] - mg["aPx"])
                ai_m, bi_m, ci_m = mg["aIdx"], mg["bIdx"], mg["cIdx"]
                if not (0 <= ai_m < bi_m < ci_m):
                    violations.append(
                        f"{market_id} #{t['id']} (LEG1_LEG2): invalid order a={ai_m}, b={bi_m}, c={ci_m}"
                    )
                elif t["side"] > 0:
                    if min(l[ai_m : bi_m + 1]) < mg["aPx"] - tol or max(h[ai_m : ci_m + 1]) > mg["bPx"] + tol:
                        violations.append(
                            f"{market_id} #{t['id']} (LEG1_LEG2 LONG): skipped true extreme in A#{ai_m}..B#{bi_m}..C#{ci_m}"
                        )
                else:
                    if max(h[ai_m : bi_m + 1]) > mg["aPx"] + tol or min(l[ai_m : ci_m + 1]) < mg["bPx"] - tol:
                        violations.append(
                            f"{market_id} #{t['id']} (LEG1_LEG2 SHORT): skipped true extreme in A#{ai_m}..B#{bi_m}..C#{ci_m}"
                        )
            else:
                expected_d = 2.0 * mg["bPx"] - mg["aPx"]
            if abs(mg["dPx"] - expected_d) > tol:
                violations.append(
                    f"{market_id} #{t['id']} ({mk} {mode}): dPx={mg['dPx']} != expected={expected_d:.{digits+1}f} (tol={tol:.6f})"
                )

            # Preserve the exact geometric projection while allowing only the
            # unique executable tick at or just inside that projection.
            adjustment = (mg["dPx"] - t["targetPx"]) * t["side"]
            if not -1e-8 <= adjustment < d["meta"]["tick"] - 1e-8:
                violations.append(f"{market_id} #{t['id']}: invalid MM tick adjustment {adjustment}")

    spike_of_mm = spike_mm_cnt / max(1, mm_trades) * 100.0
    spike_of_all = spike_mm_cnt / max(1, total_trades) * 100.0
    spike_flag = spike_of_mm > 30.0 or spike_of_all > 30.0

    print(f"  Trades audited: {total_trades} | With mmGuide: {mm_trades} ({mm_trades/max(1,total_trades)*100:.1f}%)")
    print(f"  MM breakdown: {dict(mm_kind_cnt)}")
    print(
        f"  SPIKE_MM share: {spike_mm_cnt}/{mm_trades} of MM ({spike_of_mm:.1f}%), "
        f"{spike_mm_cnt}/{total_trades} of all trades ({spike_of_all:.1f}%) "
        f"{'[WARN: >30%!]' if spike_flag else '[OK <=30%]'}"
    )
    print(f"  Uncaught same-bar STOP/LIMIT stop breaches: {len(same_bar_breaches)}")
    for msg in same_bar_breaches[:5]:
        print(f"    BREACH: {msg}")
    print(f"  MM Integrity violations: {len(violations)}")
    for msg in violations[:8]:
        print(f"    VIOLATION: {msg}")

    audit_ok = (len(violations) == 0) and (len(same_bar_breaches) == 0)
    print(f"MM Integrity Audit: {'PASS' if audit_ok else 'FAIL'} (SPIKE_MM>30%: {'FLAGGED' if spike_flag else 'NO'})")
    return audit_ok


def print_two_day_trace(d: dict[str, Any], ledger: dict[str, Any]) -> None:
    print("\n=== 6. 2-DAY INTRADAY VISUAL TRACE (spx_5m) ===")
    bars = d["bars"]
    ts = bars["t"]
    o, h, l, c, e20, reg, ai = bars["o"], bars["h"], bars["l"], bars["c"], bars["ema20"], bars["regime"], bars["alwaysIn"]
    digits = d["meta"]["digits"]
    is_rth = d["meta"]["isRth"]

    bars_by_day: dict[int, list[int]] = defaultdict(list)
    for i, t_sec in enumerate(ts):
        bars_by_day[trading_day_key(t_sec, is_rth)].append(i)

    trades_by_day: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for tr in ledger["trades"]:
        trades_by_day[trading_day_key(ts[tr["entryIdx"]], is_rth)].append(tr)

    full_days = [dk for dk, idxs in bars_by_day.items() if len(idxs) >= 40]
    chosen_days = sorted(
        full_days,
        key=lambda dk: (-len(trades_by_day.get(dk, [])), dk),
    )[:2]
    chosen_days.sort()

    for dk in chosen_days:
        idxs = bars_by_day[dk]
        day_trades = sorted(trades_by_day.get(dk, []), key=lambda x: x["entryIdx"])
        day_skips = [sk for sk in ledger.get("skipped", []) if trading_day_key(ts[sk["signalIdx"]], is_rth) == dk]
        day_dt = trading_day_info(ts[idxs[0]], is_rth)
        day_hi = max(h[i] for i in idxs)
        day_lo = min(l[i] for i in idxs)
        print(
            f"\n--- Day {day_dt.strftime('%Y-%m-%d')} (NY) | Bars #{idxs[0]}..#{idxs[-1]} ({len(idxs)} bars) | "
            f"Range {day_lo:.{digits}f}..{day_hi:.{digits}f} | Trades={len(day_trades)} ---"
        )
        for tr in day_trades:
            mg = tr.get("mmGuide")
            mm_str = (
                f"{mg.get('mmKind')}({mg.get('mode','SYM')} "
                f"A#{mg['aIdx']}={mg['aPx']:.{digits}f}->B#{mg['bIdx']}={mg['bPx']:.{digits}f}->"
                f"C#{mg['cIdx']}={mg['cPx']:.{digits}f}->D={mg['dPx']:.{digits}f})"
                if mg
                else "-"
            )
            t_sig = trading_day_info(ts[tr["signalIdx"]], is_rth).strftime("%H:%M")
            t_ent = trading_day_info(ts[tr["entryIdx"]], is_rth).strftime("%H:%M")
            dir_s = "LONG" if tr["side"] > 0 else "SHORT"
            react_s = "React=Y" if tr.get("targetReacted") else ("React=N" if tr["outcome"] == "TARGET_HIT" else "React=-")
            print(
                f"  T#{tr['id']:2d} {t_sig}->{t_ent} sig=#{tr['signalIdx']} ent=#{tr['entryIdx']} ex=#{tr['exitIdx']} | "
                f"{dir_s:5s} {tr['setup']:17s} {tr['orderStyle']:12s} {tr.get('tradeStyle',''):5s} | "
                f"E={tr['entryPx']:.{digits}f} S={tr['stopPx']:.{digits}f} T={tr['targetPx']:.{digits}f} X={tr['exitPx']:.{digits}f} | "
                f"R={tr['rMult']:+.2f} {tr['outcome']:12s} {react_s:7s} | MM={mm_str}"
            )

        bar_notes: dict[int, list[str]] = defaultdict(list)
        for tr in day_trades:
            dir_s = "L" if tr["side"] > 0 else "S"
            mg = tr.get("mmGuide")
            mm_short = (
                f" MM[{mg.get('mmKind')} A#{mg['aIdx']}({mg['aPx']:.{digits}f})->B#{mg['bIdx']}({mg['bPx']:.{digits}f})->C#{mg['cIdx']}({mg['cPx']:.{digits}f})->D({mg['dPx']:.{digits}f})]"
                if mg
                else ""
            )
            bar_notes[tr["signalIdx"]].append(
                f"SIG T#{tr['id']}({dir_s} {tr['setup']} {tr['orderStyle']} E={tr['entryPx']:.{digits}f} S={tr['stopPx']:.{digits}f} T={tr['targetPx']:.{digits}f}{mm_short})"
            )
            bar_notes[tr["entryIdx"]].append(
                f"ENTRY T#{tr['id']}@{tr['entryPx']:.{digits}f}(w={tr.get('waitBars', 0)})"
            )
            if tr.get("scaleOutEvent"):
                so = tr["scaleOutEvent"]
                bar_notes[so["idx"]].append(f"TP1 T#{tr['id']}@{so['price']:.{digits}f}(+{so['lockedR']:.2f}R,S->{so['newStopPx']:.{digits}f})")
            if tr.get("addOnEvent"):
                ao = tr["addOnEvent"]
                bar_notes[ao["idx"]].append(f"ADD T#{tr['id']}@{ao['price']:.{digits}f}(S->{ao['newStopPx']:.{digits}f})")
            if tr.get("trailEvent"):
                te = tr["trailEvent"]
                bar_notes[te["idx"]].append(f"TRAIL T#{tr['id']}(S->{te['newStopPx']:.{digits}f})")
            bar_notes[tr["exitIdx"]].append(
                f"EXIT T#{tr['id']} {tr['outcome']}@{tr['exitPx']:.{digits}f} R={tr['rMult']:+.2f}"
                + (" [REACTED]" if tr.get("targetReacted") else "")
            )
        for sk in day_skips:
            bar_notes[sk["signalIdx"]].append(f"SKIP({sk['setupLabel']}:{sk['reasonTag']})")

        print("  Bar-by-bar journal:")
        for idx in idxs:
            dt_str = trading_day_info(ts[idx], is_rth).strftime("%Y-%m-%d %H:%M")
            notes = " | ".join(bar_notes.get(idx, []))
            print(
                f"    {dt_str} #{idx:4d} O={o[idx]:.{digits}f} H={h[idx]:.{digits}f} L={l[idx]:.{digits}f} C={c[idx]:.{digits}f} "
                f"e20={e20[idx]:.{digits}f} reg={reg[idx]:2d} ai={ai[idx]:2d}"
                + (f" || {notes}" if notes else "")
            )


def verify_saved_ledgers(
    bundles: dict[str, dict[str, Any]],
    full_ledgers: dict[str, dict[str, Any]],
) -> bool:
    print("\n=== VERIFY AGAINST SAVED d['master'] ===")
    all_ok = True
    for market_id in CLASSIC_10:
        saved = bundles[market_id].get("master")
        gen = full_ledgers[market_id]
        if saved is None:
            print(f"  [FAIL] {market_id}: no saved d['master'] in JSON")
            all_ok = False
            continue
        same_stats = saved.get("stats") == gen.get("stats")
        same_trades = saved.get("trades") == gen.get("trades")
        same_skipped = saved.get("skipped") == gen.get("skipped")
        same_gaps = saved.get("gaps") == gen.get("gaps")
        same_fz = saved.get("focusZones") == gen.get("focusZones")
        ok = saved == gen
        if not ok:
            all_ok = False
        print(
            f"  [{'PASS' if ok else 'FAIL'}] {market_id:8s} | stats={same_stats} trades={same_trades} "
            f"({len(gen['trades'])}/{len(saved['trades'])}) skipped={same_skipped} gaps={same_gaps} fz={same_fz} plans={saved.get('plans') == gen.get('plans')} barPlans={saved.get('barPlans') == gen.get('barPlans')}"
        )
    return all_ok


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Brooks Master Mind engine across CLASSIC_10")
    parser.add_argument(
        "--module",
        default=DEFAULT_MODULE,
        help="Path to build_master_mind.py (default: scripts/build_master_mind.py)",
    )
    parser.add_argument(
        "--markets-dir",
        default=DEFAULT_MARKETS_DIR,
        help="Read-only path to public/data/markets",
    )
    parser.add_argument(
        "--verify-saved",
        action="store_true",
        help="Verify generated ledger matches saved d['master'] in JSON",
    )
    args = parser.parse_args()

    t0 = time.perf_counter()
    module_path = resolve_module_path(args.module)
    mod = load_module(module_path)
    mode_lbl = "generate_master_ledger" if hasattr(mod, "generate_master_ledger") else "in-memory baseline adapter"
    print(f"Loaded module: {module_path} ({mode_lbl})")

    bundles: dict[str, dict[str, Any]] = {}
    full_ledgers: dict[str, dict[str, Any]] = {}
    market_results: list[dict[str, Any]] = []

    for market_id in CLASSIC_10:
        path = os.path.join(args.markets_dir, f"{market_id}.json")
        with open(path, "r", encoding="utf-8") as f:
            d = json.load(f)
        bundles[market_id] = d
        ledger = invoke_engine(mod, d, market_id)
        full_ledgers[market_id] = ledger
        market_results.append(compute_market_metrics(market_id, d, ledger))

    print_per_market_and_splits(market_results)
    print_all_breakdowns(market_results)

    prefix_ok = run_prefix_invariance_test(mod, bundles, full_ledgers)
    mm_ok = run_mm_integrity_audit(bundles, full_ledgers)
    print_two_day_trace(bundles["spx_5m"], full_ledgers["spx_5m"])

    saved_ok = True
    if args.verify_saved:
        saved_ok = verify_saved_ledgers(bundles, full_ledgers)

    elapsed = time.perf_counter() - t0
    print(f"\nEvaluation finished in {elapsed:.2f}s | prefix_invariance={'PASS' if prefix_ok else 'FAIL'} | mm_audit={'PASS' if mm_ok else 'FAIL'}")

    if not (prefix_ok and mm_ok and saved_ok):
        sys.exit(1)


if __name__ == "__main__":
    main()
