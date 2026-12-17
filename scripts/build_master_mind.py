#!/usr/bin/env python3
"""
PA All Day v7.0 (Hypothesis B) — Top Intraday Pro Dual-Order Engine
===================================================================
Educational simulation on historical OHLC, not a record of live fills:
  - Institutional Dual-Order Execution: LIMIT + Classic STOP + DIRECT_CLOSE
    * With-Trend LIMIT Pullbacks: EMA_BOUNCE, BO_PULLBACK, GAP_HOLD, MICRO_CH_PB, TWENTY_GB, H1_L1_SCALP
    * Trading Range / Structural Extreme LIMIT Fades: TR_EDGE_BLSHS, DB_DT_TEST
    * High-Conviction STOP & DIRECT_CLOSE: M2B_PB, M2S_PB, TWO_BAR_REV, II_BREAKOUT,
      WEDGE_REV, MTR_REVERSAL, DB_DT_TEST, BO_FOLLOW_THROUGH
  - Pure Structure-First 5-Mode Measured Move Engine (ZERO brute-force 54-pair search):
    LEG1_LEG2, GAP_MM, BOX_MM, DTDB_MM, SPIKE_MM
  - Real-Time Causal Reversal Detection (zero 4-bar pivot lag on Wedge 3rd Push, DB/DT, MTR)
  - Intraday Institutional Magnets (PDH, PDL, Day Open) + Front-Running (0.06–0.12 ATR)
  - Strict Conservative Fill & Intrabar Stop Check + Causal HL/LH Trailing + Premise Exit
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import math
import json
import os
from collections import Counter, defaultdict
from typing import Any

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARKETS_DIR = os.path.join(ROOT, "public", "data", "markets")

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

SETUP_LABELS: dict[str, str] = {
    "BO_PULLBACK": "突破回踩 · 守住前破位线",
    "EMA_BOUNCE": "强趋势 20 EMA 贴线回踩",
    "M2B_PB": "均线附近 H2 后等突破",
    "M2S_PB": "均线附近 L2 后等跌破",
    "H1_L1_SCALP": "双 K 脉冲 · 中点限价回调",
    "GAP_HOLD": "新鲜突破缺口防守 · 缺口接力",
    "BO_FOLLOW_THROUGH": "强突破好跟进 · 顺势接力",
    "MICRO_CH_PB": "微型通道首回调 · 惯性承接",
    "TWENTY_GB": "连续 20 根脱离均线后预挂单",
    "II_BREAKOUT": "ii / ioi 突破模式 · 脱离确认",
    "TR_EDGE_BLSHS": "震荡箱体外沿 · 高抛低吸",
    "TWO_BAR_REV": "顺势双 K / 强反转 · 关键位接力",
    "WEDGE_REV": "三推楔形竭尽 · 反向波段",
    "DB_DT_TEST": "双底 / 双顶二次测试",
    "MTR_REVERSAL": "主要趋势反转候选 · MTR",
}

DEFAULT_CONFIG: dict[str, Any] = {
    "enable_limit": True,
    "enable_stop": True,
    "enable_direct": True,
    "limit_expiry_intra": 1,        # 1 or 2 bars on <=15m intraday (R3a winner: PF=1.56, MinPF=1.25)
    "limit_expiry_swing": 1,        # 1 bar on 1h/1d
    "limit_stop_mode": "STRUCTURE", # "STRUCTURE" | "SWING" | "BO_ORIGIN"
    "front_run_atr": 0.08,          # 0.06 - 0.12 ATR front-run buffer
    "limit_fade_stop_atr": 0.95,    # protective stop distance beyond fade boundary
    "limit_pb_stop_atr": 1.65,      # structural cushion for limit pullbacks
    "scalp_min_r": 1.00,
    "swing_min_r": 1.15,
    "use_hl_lh_trail": True,
    "use_tp1_scale_out": False,
    "tp1_min_r": 1.35,
    "be_trig_r": 0.80,
    "be_lock_r": 0.14,
    "enable_premise_exit": True,
    "stale_bars_stop_intra": 7,
    "stale_bars_limit_intra": 9,
    "enable_be_rth_reentry": True,
    "cooldown_bars": 0,
    "max_hold_swing_intra": 17,
    "max_hold_scalp_intra": 12,
    "max_hold_swing_daily": 32,
    "max_hold_scalp_daily": 20,
}


def pick_variant(seed: str, variants: list[str]) -> str:
    h = int(hashlib.md5(seed.encode("utf-8")).hexdigest()[:8], 16)
    return variants[h % len(variants)]


def fmt_px(px: float, digits: int) -> str:
    return f"{px:.{digits}f}"


def trading_day_key(ts: int, is_rth: bool) -> int:
    dt = datetime.datetime.fromtimestamp(ts, tz=datetime.timezone.utc)
    if not is_rth:
        return dt.toordinal()
    year = dt.year
    mar1 = datetime.datetime(year, 3, 1, 7, 0, tzinfo=datetime.timezone.utc)
    dst_start = mar1 + datetime.timedelta(days=(6 - mar1.weekday()) % 7 + 7)
    nov1 = datetime.datetime(year, 11, 1, 6, 0, tzinfo=datetime.timezone.utc)
    dst_end = nov1 + datetime.timedelta(days=(6 - nov1.weekday()) % 7)
    offset_hours = 4 if dst_start <= dt < dst_end else 5
    return (dt - datetime.timedelta(hours=offset_hours)).toordinal()


def compute_causal_features(d: dict[str, Any], b: dict[str, list[Any]]) -> dict[str, Any]:
    """Single-pass strictly causal features for 0..n-1 (ZERO future array reads or filtering!)."""
    n = len(b["t"])
    t, o, h, l, c, e20, atr = b["t"], b["o"], b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    is_rth = bool(d["meta"].get("isRth", False))
    digits = int(d["meta"].get("digits", 2))

    hh15, ll15 = [0.0] * n, [0.0] * n
    hh20, ll20 = [0.0] * n, [0.0] * n
    hh25, ll25 = [0.0] * n, [0.0] * n
    hh50, ll50 = [0.0] * n, [0.0] * n
    med_rng10 = [0.0] * n
    ema_slope10 = [0.0] * n
    overlap8 = [0.0] * n
    above_ema12 = [0] * n
    below_ema12 = [0] * n
    bull_mc = [0] * n
    bear_mc = [0] * n
    up_run = [0] * n
    dn_run = [0] * n
    day_keys = [0] * n

    bo_up_level: list[float | None] = [None] * n
    bo_dn_level: list[float | None] = [None] * n
    bo_up_meta: list[tuple[int, float, float] | None] = [None] * n  # (bo_idx, bo_lv, origin_lo)
    bo_dn_meta: list[tuple[int, float, float] | None] = [None] * n  # (bo_idx, bo_lv, origin_hi)
    last_bo_up: tuple[int, float, float] | None = None
    last_bo_dn: tuple[int, float, float] | None = None

    gaps: list[dict[str, Any]] = []
    open_gaps_at: list[list[dict[str, Any]]] = [[] for _ in range(n)]
    active_gaps: list[dict[str, Any]] = []
    gap_id = 1

    local_sh: list[tuple[int, float]] = []
    local_sl: list[tuple[int, float]] = []

    # Causal pointers into d["swings"], d["fvgs"], d["measuredMoves"], d["magnets"], d["events"]
    swings_src = d.get("swings", [])
    sw_ptr = 0
    known_sw_hi_at: list[list[tuple[int, float, str]]] = [[] for _ in range(n)]
    known_sw_lo_at: list[list[tuple[int, float, str]]] = [[] for _ in range(n)]
    cur_sw_hi: list[tuple[int, float, str]] = []
    cur_sw_lo: list[tuple[int, float, str]] = []

    fvgs_src = d.get("fvgs", [])
    fvg_ptr = 0
    active_fvgs: list[dict[str, Any]] = []
    open_fvgs_at: list[list[dict[str, Any]]] = [[] for _ in range(n)]

    mm_src = d.get("measuredMoves", [])
    mm_ptr = 0
    active_mms: list[dict[str, Any]] = []
    active_mm_at: list[list[dict[str, Any]]] = [[] for _ in range(n)]

    mag_src = d.get("magnets", [])
    mag_ptr = 0
    cur_mag: dict[str, Any] | None = None
    magnet_at: list[dict[str, Any] | None] = [None] * n

    tr_box_at: list[dict[str, Any] | None] = [None] * n

    ev_by_bar: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for ev in d.get("events", []):
        ev_by_bar[ev["confirmIdx"]].append(ev)

    # Causal trendline breaks for real-time MTR detection
    last_bull_tl_brk: tuple[int, float] | None = None  # (brk_idx, prior_ext_hi)
    last_bear_tl_brk: tuple[int, float] | None = None  # (brk_idx, prior_ext_lo)
    tl_brk_up_at: list[tuple[int, float] | None] = [None] * n
    tl_brk_dn_at: list[tuple[int, float] | None] = [None] * n
    tl_src = d.get("trendlines", [])
    tl_ptr = 0
    active_bull_tl: dict[str, Any] | None = None
    active_bear_tl: dict[str, Any] | None = None

    for i in range(n):
        a = max(1e-9, atr[i])
        day_keys[i] = trading_day_key(t[i], is_rth)
        s10 = max(0, i - 9)
        s12 = max(0, i - 11)
        s15 = max(0, i - 14)
        s20 = max(0, i - 19)
        s25 = max(0, i - 24)
        s50 = max(0, i - 49)

        hh15[i] = max(h[s15 : i + 1])
        ll15[i] = min(l[s15 : i + 1])
        hh20[i] = max(h[s20 : i + 1])
        ll20[i] = min(l[s20 : i + 1])
        hh25[i] = max(h[s25 : i + 1])
        ll25[i] = min(l[s25 : i + 1])
        hh50[i] = max(h[s50 : i + 1])
        ll50[i] = min(l[s50 : i + 1])

        rngs10 = sorted(h[k] - l[k] for k in range(s10, i + 1))
        med_rng10[i] = max(1e-9, rngs10[len(rngs10) // 2])
        above_ema12[i] = sum(1 for k in range(s12, i + 1) if c[k] >= e20[k])
        below_ema12[i] = (i - s12 + 1) - above_ema12[i]

        if i >= 1:
            bull_mc[i] = (bull_mc[i - 1] + 1) if l[i] >= l[i - 1] - 0.04 * a else 0
            bear_mc[i] = (bear_mc[i - 1] + 1) if h[i] <= h[i - 1] + 0.04 * a else 0
            up_run[i] = (up_run[i - 1] + 1) if l[i] > e20[i] else 0
            dn_run[i] = (dn_run[i - 1] + 1) if h[i] < e20[i] else 0

        if i >= 10:
            ema_slope10[i] = (e20[i] - e20[i - 10]) / a

        if i >= 8:
            ovs = []
            for k in range(i - 7, i + 1):
                r1 = max(1e-9, h[k] - l[k])
                r0 = max(1e-9, h[k - 1] - l[k - 1])
                ovs.append(max(0.0, min(h[k], h[k - 1]) - max(l[k], l[k - 1])) / max(r1, r0))
            overlap8[i] = sum(ovs) / len(ovs)

        # Breakout levels (causal 15-bar breakout tracking)
        if i >= 16:
            prev_hh15 = max(h[i - 15 : i])
            prev_ll15 = min(l[i - 15 : i])
            rng_i = max(1e-9, h[i] - l[i])
            bp_i = abs(c[i] - o[i]) / rng_i
            if c[i] > o[i] and bp_i >= 0.45 and c[i] > prev_hh15 + 0.08 * a:
                orig_lo = min(l[max(0, i - 3) : i + 1])
                last_bo_up = (i, prev_hh15, orig_lo)
            if c[i] < o[i] and bp_i >= 0.45 and c[i] < prev_ll15 - 0.08 * a:
                orig_hi = max(h[max(0, i - 3) : i + 1])
                last_bo_dn = (i, prev_ll15, orig_hi)
        if last_bo_up and 1 <= i - last_bo_up[0] <= 18:
            if c[i] >= last_bo_up[2] - 0.15 * a:
                bo_up_level[i] = last_bo_up[1]
                bo_up_meta[i] = last_bo_up
        if last_bo_dn and 1 <= i - last_bo_dn[0] <= 18:
            if c[i] <= last_bo_dn[2] + 0.15 * a:
                bo_dn_level[i] = last_bo_dn[1]
                bo_dn_meta[i] = last_bo_dn

        # Advance causal d["swings"] strictly by confirmIdx <= i
        while sw_ptr < len(swings_src) and swings_src[sw_ptr]["confirmIdx"] <= i:
            sw = swings_src[sw_ptr]
            if sw["isHigh"]:
                cur_sw_hi.append((sw["barIdx"], sw["price"], sw["tag"]))
                if len(cur_sw_hi) > 10:
                    cur_sw_hi.pop(0)
            else:
                cur_sw_lo.append((sw["barIdx"], sw["price"], sw["tag"]))
                if len(cur_sw_lo) > 10:
                    cur_sw_lo.pop(0)
            sw_ptr += 1
        known_sw_hi_at[i] = list(cur_sw_hi)
        known_sw_lo_at[i] = list(cur_sw_lo)

        # Advance causal d["fvgs"] strictly by confirmIdx <= i, tracking mitigation causally on bars[0..i]
        still_fvgs: list[dict[str, Any]] = []
        for fz in active_fvgs:
            if i - fz["confirmIdx"] > 45:
                continue
            if fz["side"] == 1 and c[i] < fz["bottom"]:
                continue
            if fz["side"] == -1 and c[i] > fz["top"]:
                continue
            still_fvgs.append(fz)
        active_fvgs = still_fvgs
        while fvg_ptr < len(fvgs_src) and fvgs_src[fvg_ptr]["confirmIdx"] <= i:
            fz = fvgs_src[fvg_ptr]
            if i - fz["confirmIdx"] <= 45:
                # Copy only causal fields (ignore endIdx / mitigatedIdx which might differ at prefix boundaries)
                active_fvgs.append({
                    "id": fz["id"],
                    "startIdx": fz["startIdx"],
                    "confirmIdx": fz["confirmIdx"],
                    "top": fz["top"],
                    "bottom": fz["bottom"],
                    "side": fz["side"],
                    "isMeasuringGap": bool(fz.get("isMeasuringGap")),
                })
            fvg_ptr += 1
        open_fvgs_at[i] = list(active_fvgs[-6:])

        # Advance causal d["measuredMoves"] strictly by confirmIdx <= i
        still_mms: list[dict[str, Any]] = []
        for mm in active_mms:
            if i - mm["cIdx"] > 34:
                continue
            if mm["side"] == 1 and h[i] >= mm["targetPx"]:
                continue
            if mm["side"] == -1 and l[i] <= mm["targetPx"]:
                continue
            still_mms.append(mm)
        active_mms = still_mms
        while mm_ptr < len(mm_src) and mm_src[mm_ptr]["confirmIdx"] <= i:
            mm = mm_src[mm_ptr]
            if i - mm["cIdx"] <= 34:
                active_mms.append({
                    "aIdx": mm["aIdx"], "aPx": mm["aPx"],
                    "bIdx": mm["bIdx"], "bPx": mm["bPx"],
                    "cIdx": mm["cIdx"], "cPx": mm["cPx"],
                    "targetPx": mm["targetPx"], "side": mm["side"],
                    "confirmIdx": mm["confirmIdx"],
                })
            mm_ptr += 1
        active_mm_at[i] = list(active_mms[-4:])

        # Advance causal d["magnets"] strictly by startIdx <= i
        while mag_ptr < len(mag_src) and mag_src[mag_ptr]["startIdx"] <= i:
            cur_mag = mag_src[mag_ptr]
            mag_ptr += 1
        magnet_at[i] = cur_mag

        # Advance causal trendlines & trendline breaks strictly on bars 0..i
        while tl_ptr < len(tl_src) and tl_src[tl_ptr]["confirmIdx"] <= i:
            tl = tl_src[tl_ptr]
            if tl["side"] == 1:
                active_bull_tl = dict(tl)
            else:
                active_bear_tl = dict(tl)
            tl_ptr += 1
        for ev in ev_by_bar.get(i, []):
            if ev["kind"] == "TRENDLINE_BREAK":
                if ev["side"] == -1:
                    x_start = active_bull_tl["x1"] if active_bull_tl else max(0, i - 25)
                    ext_hi = max(h[max(0, x_start) : i + 1])
                    last_bull_tl_brk = (i, ext_hi)
                elif ev["side"] == 1:
                    x_start = active_bear_tl["x1"] if active_bear_tl else max(0, i - 25)
                    ext_lo = min(l[max(0, x_start) : i + 1])
                    last_bear_tl_brk = (i, ext_lo)
        # Also detect direct causal break of active trendline if event debounced
        if active_bull_tl is not None:
            dx = active_bull_tl["x2"] - active_bull_tl["x1"]
            if dx > 0 and i > active_bull_tl["confirmIdx"]:
                proj = active_bull_tl["y1"] + (active_bull_tl["y2"] - active_bull_tl["y1"]) * ((i - active_bull_tl["x1"]) / dx)
                if c[i] < o[i] and abs(c[i] - o[i]) >= 0.60 * a and c[i] < proj - 0.18 * a:
                    ext_hi = max(h[max(0, active_bull_tl["x1"]) : i + 1])
                    if not last_bull_tl_brk or i - last_bull_tl_brk[0] > 4:
                        last_bull_tl_brk = (i, ext_hi)
                    active_bull_tl = None
        if active_bear_tl is not None:
            dx = active_bear_tl["x2"] - active_bear_tl["x1"]
            if dx > 0 and i > active_bear_tl["confirmIdx"]:
                proj = active_bear_tl["y1"] + (active_bear_tl["y2"] - active_bear_tl["y1"]) * ((i - active_bear_tl["x1"]) / dx)
                if c[i] > o[i] and abs(c[i] - o[i]) >= 0.60 * a and c[i] > proj + 0.18 * a:
                    ext_lo = min(l[max(0, active_bear_tl["x1"]) : i + 1])
                    if not last_bear_tl_brk or i - last_bear_tl_brk[0] > 4:
                        last_bear_tl_brk = (i, ext_lo)
                    active_bear_tl = None

        if last_bull_tl_brk and 1 <= i - last_bull_tl_brk[0] <= 38:
            tl_brk_dn_at[i] = last_bull_tl_brk
        if last_bear_tl_brk and 1 <= i - last_bear_tl_brk[0] <= 38:
            tl_brk_up_at[i] = last_bear_tl_brk

        # Verified Trading Range Box strictly over [i-win .. i-1] (so bar i itself can test or break it!)
        if i >= 26:
            best_box = None
            for win_len in (24, 18):
                bs = i - win_len
                be = i  # excludes bar i
                b_hi = max(h[bs:be])
                b_lo = min(l[bs:be])
                b_h = b_hi - b_lo
                if not (1.75 * a <= b_h <= 7.50 * a):
                    continue
                crosses = sum(1 for k in range(bs + 1, be) if (c[k] >= e20[k]) != (c[k - 1] >= e20[k - 1]))
                abv = sum(1 for k in range(bs, be) if c[k] >= e20[k])
                mid_idx = bs + win_len // 2
                two_sided = (
                    (max(h[bs:mid_idx]) >= b_lo + 0.52 * b_h and min(l[mid_idx:be]) <= b_hi - 0.52 * b_h)
                    or (min(l[bs:mid_idx]) <= b_hi - 0.52 * b_h and max(h[mid_idx:be]) >= b_lo + 0.52 * b_h)
                )
                flat_e = abs(e20[be - 1] - e20[bs]) <= 0.55 * b_h
                if (crosses >= 2 or (0.28 * win_len <= abv <= 0.72 * win_len)) and flat_e and two_sided:
                    hi_idx = max(range(bs, be), key=lambda k: h[k])
                    lo_idx = min(range(bs, be), key=lambda k: l[k])
                    best_box = {
                        "start": bs, "end": be - 1,
                        "hi": b_hi, "lo": b_lo, "mid": 0.5 * (b_hi + b_lo),
                        "h": b_h, "hiIdx": hi_idx, "loIdx": lo_idx,
                    }
                    break
            tr_box_at[i] = best_box

        # Causal Breakout Gap Tracking (IMMUTABLE snapshots + ZERO future filtering!)
        still_active = []
        for g in active_gaps:
            age = i - g["createdIdx"]
            if g["side"] == 1:
                if g["closedIdx"] is None and l[i] <= g["level"]:
                    g["closedIdx"] = i
                if g["bodyClosedIdx"] is None and c[i] < g["bodyLevel"]:
                    g["bodyClosedIdx"] = i
            else:
                if g["closedIdx"] is None and h[i] >= g["level"]:
                    g["closedIdx"] = i
                if g["bodyClosedIdx"] is None and c[i] > g["bodyLevel"]:
                    g["bodyClosedIdx"] = i
            if age <= 65 and g["bodyClosedIdx"] is None:
                still_active.append(g)
        active_gaps = still_active

        if i >= 4:
            p = i - 2
            if h[p] >= h[p - 1] and h[p] >= h[p - 2] and h[p] > h[p + 1] and h[p] >= h[p + 2]:
                local_sh.append((p, h[p]))
                if len(local_sh) > 12:
                    local_sh.pop(0)
            if l[p] <= l[p - 1] and l[p] <= l[p - 2] and l[p] < l[p + 1] and l[p] <= l[p + 2]:
                local_sl.append((p, l[p]))
                if len(local_sl) > 12:
                    local_sl.pop(0)

        if i >= 12:
            rng = max(1e-9, h[i] - l[i])
            bp = abs(c[i] - o[i]) / rng
            if c[i] > o[i] and bp >= 0.48 and local_sh:
                prev_sh_idx, prev_sh_px = local_sh[-1]
                if 2 <= i - prev_sh_idx <= 28 and c[i] > prev_sh_px + 0.12 * a and o[i] <= prev_sh_px + 0.55 * a:
                    if not any(g["side"] == 1 and abs(g["level"] - prev_sh_px) < 0.50 * a for g in active_gaps):
                        g = {
                            "id": gap_id,
                            "createdIdx": i,
                            "refIdx": prev_sh_idx,
                            "level": round(prev_sh_px, digits),
                            "bodyLevel": round(max(o[prev_sh_idx], c[prev_sh_idx]), digits),
                            "side": 1,
                            "closedIdx": None,
                            "bodyClosedIdx": None,
                        }
                        gap_id += 1
                        gaps.append(g)
                        active_gaps.append(g)
            if c[i] < o[i] and bp >= 0.48 and local_sl:
                prev_sl_idx, prev_sl_px = local_sl[-1]
                if 2 <= i - prev_sl_idx <= 28 and c[i] < prev_sl_px - 0.12 * a and o[i] >= prev_sl_px - 0.55 * a:
                    if not any(g["side"] == -1 and abs(g["level"] - prev_sl_px) < 0.50 * a for g in active_gaps):
                        g = {
                            "id": gap_id,
                            "createdIdx": i,
                            "refIdx": prev_sl_idx,
                            "level": round(prev_sl_px, digits),
                            "bodyLevel": round(min(o[prev_sl_idx], c[prev_sl_idx]), digits),
                            "side": -1,
                            "closedIdx": None,
                            "bodyClosedIdx": None,
                        }
                        gap_id += 1
                        gaps.append(g)
                        active_gaps.append(g)

        open_gaps_at[i] = [dict(g) for g in active_gaps[-4:]]

    return {
        "hh15": hh15, "ll15": ll15,
        "hh20": hh20, "ll20": ll20,
        "hh25": hh25, "ll25": ll25,
        "hh50": hh50, "ll50": ll50,
        "med_rng10": med_rng10,
        "ema_slope10": ema_slope10,
        "overlap8": overlap8,
        "above_ema12": above_ema12,
        "below_ema12": below_ema12,
        "bull_mc": bull_mc,
        "bear_mc": bear_mc,
        "up_run": up_run,
        "dn_run": dn_run,
        "day_keys": day_keys,
        "bo_up_level": bo_up_level,
        "bo_dn_level": bo_dn_level,
        "bo_up_meta": bo_up_meta,
        "bo_dn_meta": bo_dn_meta,
        "gaps": gaps,
        "open_gaps_at": open_gaps_at,
        "known_sw_hi_at": known_sw_hi_at,
        "known_sw_lo_at": known_sw_lo_at,
        "open_fvgs_at": open_fvgs_at,
        "active_mm_at": active_mm_at,
        "magnet_at": magnet_at,
        "tr_box_at": tr_box_at,
        "tl_brk_up_at": tl_brk_up_at,
        "tl_brk_dn_at": tl_brk_dn_at,
        "ev_by_bar": ev_by_bar,
    }


def detect_realtime_wedge(
    i: int,
    side: int,
    b: dict[str, list[Any]],
    sw_hi: list[tuple[int, float, str]],
    sw_lo: list[tuple[int, float, str]],
    a_now: float,
) -> tuple[bool, int, float] | None:
    """Zero-lag Wedge 3rd Push detector at exact bar i using confirmed swings p1, p2 + live push 3."""
    h, l = b["h"], b["l"]
    if side < 0 and len(sw_hi) >= 2:
        p1_i, p1_px, _ = sw_hi[-2]
        p2_i, p2_px, _ = sw_hi[-1]
        s12 = p2_i - p1_i
        s23 = i - p2_i
        if p2_px > p1_px and 4 <= s12 <= 38 and 4 <= s23 <= 36 and i - p1_i <= 85:
            lo12 = min(l[p1_i : p2_i + 1])
            lo23 = min(l[p2_i : i + 1])
            push3_hi = max(h[p2_i + 1 : i + 1])
            recent_peak = max(h[max(p2_i + 1, i - 1) : i + 1])
            decel = (push3_hi - p2_px) <= 1.15 * (p2_px - p1_px)
            if (
                lo23 > lo12
                and (p1_px - lo12) >= 0.65 * a_now
                and (p2_px - lo23) >= 0.55 * a_now
                and push3_hi > p2_px
                and recent_peak >= push3_hi - 0.10 * a_now
                and decel
            ):
                return True, p1_i, lo23
    elif side > 0 and len(sw_lo) >= 2:
        q1_i, q1_px, _ = sw_lo[-2]
        q2_i, q2_px, _ = sw_lo[-1]
        s12 = q2_i - q1_i
        s23 = i - q2_i
        if q2_px < q1_px and 4 <= s12 <= 38 and 4 <= s23 <= 36 and i - q1_i <= 85:
            hi12 = max(h[q1_i : q2_i + 1])
            hi23 = max(h[q2_i : i + 1])
            push3_lo = min(l[q2_i : i + 1])
            recent_trough = min(l[max(q2_i + 1, i - 1) : i + 1])
            decel = (q2_px - push3_lo) <= 1.15 * (q1_px - q2_px)
            if (
                hi23 < hi12
                and (hi12 - q1_px) >= 0.65 * a_now
                and (hi23 - q2_px) >= 0.55 * a_now
                and push3_lo < q2_px
                and recent_trough <= push3_lo + 0.10 * a_now
                and decel
            ):
                return True, q1_i, hi23
    return None


def detect_realtime_db_dt(
    i: int,
    side: int,
    b: dict[str, list[Any]],
    sw_hi: list[tuple[int, float, str]],
    sw_lo: list[tuple[int, float, str]],
    a_now: float,
) -> tuple[int, float, int, float] | None:
    """Zero-lag Double Bottom / Double Top detector: returns (ext_idx, ext_px, neck_idx, neck_px)."""
    h, l = b["h"], b["l"]
    if side > 0 and sw_lo:
        for q_i, q_px, _ in reversed(sw_lo[-4:]):
            span = i - q_i
            if not (6 <= span <= 65):
                continue
            mid_lo = min(l[q_i + 1 : i])
            if mid_lo < q_px - 0.45 * a_now:
                continue
            neck_idx = max(range(q_i + 1, i), key=lambda k: h[k])
            neck_px = h[neck_idx]
            if (neck_px - q_px) >= 1.15 * a_now:
                return q_i, q_px, neck_idx, neck_px
    elif side < 0 and sw_hi:
        for p_i, p_px, _ in reversed(sw_hi[-4:]):
            span = i - p_i
            if not (6 <= span <= 65):
                continue
            mid_hi = max(h[p_i + 1 : i])
            if mid_hi > p_px + 0.45 * a_now:
                continue
            neck_idx = min(range(p_i + 1, i), key=lambda k: l[k])
            neck_px = l[neck_idx]
            if (p_px - neck_px) >= 1.15 * a_now:
                return p_i, p_px, neck_idx, neck_px
    return None


def find_structure_first_mm_guide(
    d: dict[str, Any],
    b: dict[str, list[Any]],
    feat: dict[str, Any],
    sig_idx: int,
    known_idx: int,
    side: int,
    planned_entry: float,
    risk: float,
    a_now: float,
    digits: int,
    min_r: float,
    max_r: float,
    setup: str,
    db_dt_info: tuple[int, float, int, float] | None = None,
) -> dict[str, Any] | None:
    """Strictly causal Structure-First 5-Mode Measured Move Engine (ZERO brute-force 54-pair search!).
    All anchor indices <= known_idx; dPx is NEVER mutated away from exact Leg1=Leg2 or 0-50-100% symmetry!
    """
    o, h, l, c = b["o"], b["h"], b["l"], b["c"]
    min_d = min_r * risk
    max_d = max_r * risk
    sw_hi = feat["known_sw_hi_at"][known_idx]
    sw_lo = feat["known_sw_lo_at"][known_idx]
    og = feat["open_gaps_at"][known_idx]
    fvgs = feat["open_fvgs_at"][known_idx]
    pre_mms = feat["active_mm_at"][known_idx]
    tr_box = feat["tr_box_at"][sig_idx]

    def check_target(d_px_raw: float) -> float | None:
        d_r = round(d_px_raw, digits)
        dist = (d_r - planned_entry) * side
        if min_d <= dist <= max_d:
            return d_r
        return None

    # 1) DTDB_MM: Verified Double Bottom / Double Top neckline projection (0% extreme -> 50% neckline -> 100%)
    if db_dt_info is not None and setup in ("DB_DT_TEST", "MTR_REVERSAL", "TR_EDGE_BLSHS", "TWO_BAR_REV"):
        ext_i, ext_px, neck_i, neck_px = db_dt_info
        if ext_i <= known_idx and neck_i <= known_idx:
            a_r = round(ext_px, digits)
            b_r = round(neck_px, digits)
            d_r = check_target(2.0 * b_r - a_r)
            if d_r is not None:
                return {
                    "aIdx": ext_i, "aPx": a_r,
                    "bIdx": neck_i, "bPx": b_r,
                    "cIdx": neck_i, "cPx": b_r,
                    "dPx": d_r,
                    "label": "双底双顶颈线 100% 等距" if setup == "DB_DT_TEST" else "结构颈线 50%→100% 等距",
                    "mode": "SYMMETRY_50_100",
                    "mmKind": "DTDB_MM",
                }

    if setup in ("DB_DT_TEST", "MTR_REVERSAL", "WEDGE_REV", "TWO_BAR_REV", "TR_EDGE_BLSHS"):
        if side > 0 and len(sw_lo) >= 2:
            q1_i, q1_px, _ = sw_lo[-2]
            q2_i, q2_px, _ = sw_lo[-1]
            if 6 <= q2_i - q1_i <= 70 and known_idx - q2_i <= 28 and abs(q2_px - q1_px) <= 0.45 * a_now:
                neck_i = max(range(q1_i + 1, q2_i), key=lambda k: h[k])
                neck_px = h[neck_i]
                bot_i = q1_i
                bot_px = min(q1_px, q2_px)
                if neck_px - bot_px >= 1.15 * a_now:
                    d_r = check_target(2.0 * round(neck_px, digits) - round(bot_px, digits))
                    if d_r is not None:
                        return {
                            "aIdx": bot_i, "aPx": round(bot_px, digits),
                            "bIdx": neck_i, "bPx": round(neck_px, digits),
                            "cIdx": neck_i, "cPx": round(neck_px, digits),
                            "dPx": d_r,
                            "label": "双底颈线 100% 等距",
                            "mode": "SYMMETRY_50_100",
                            "mmKind": "DTDB_MM",
                        }
        elif side < 0 and len(sw_hi) >= 2:
            p1_i, p1_px, _ = sw_hi[-2]
            p2_i, p2_px, _ = sw_hi[-1]
            if 6 <= p2_i - p1_i <= 70 and known_idx - p2_i <= 28 and abs(p2_px - p1_px) <= 0.45 * a_now:
                neck_i = min(range(p1_i + 1, p2_i), key=lambda k: l[k])
                neck_px = l[neck_i]
                top_i = p1_i
                top_px = max(p1_px, p2_px)
                if top_px - neck_px >= 1.15 * a_now:
                    d_r = check_target(2.0 * round(neck_px, digits) - round(top_px, digits))
                    if d_r is not None:
                        return {
                            "aIdx": top_i, "aPx": round(top_px, digits),
                            "bIdx": neck_i, "bPx": round(neck_px, digits),
                            "cIdx": neck_i, "cPx": round(neck_px, digits),
                            "dPx": d_r,
                            "label": "双顶颈线 100% 等距",
                            "mode": "SYMMETRY_50_100",
                            "mmKind": "DTDB_MM",
                        }

    # 2) GAP_MM: Unclosed causal breakout gap or FVG measuring gap (50% -> 100%)
    for g in reversed(og):
        if g["side"] != side or g["closedIdx"] is not None:
            continue
        g_idx = g["createdIdx"]
        if g_idx > known_idx or not (0 <= sig_idx - g_idx <= 26):
            continue
        mid_r = round(g["level"], digits)
        a_start = max(0, g_idx - 16)
        if side > 0:
            cand_sw = [s for s in sw_lo if a_start <= s[0] < g_idx]
            a_idx = cand_sw[-1][0] if cand_sw else min(range(a_start, g_idx + 1), key=lambda k: l[k])
            base_r = round(l[a_idx], digits)
        else:
            cand_sw = [s for s in sw_hi if a_start <= s[0] < g_idx]
            a_idx = cand_sw[-1][0] if cand_sw else max(range(a_start, g_idx + 1), key=lambda k: h[k])
            base_r = round(h[a_idx], digits)
        if abs(mid_r - base_r) >= 1.15 * a_now:
            d_r = check_target(2.0 * mid_r - base_r)
            if d_r is not None:
                return {
                    "aIdx": a_idx, "aPx": base_r,
                    "bIdx": g_idx, "bPx": mid_r,
                    "cIdx": g_idx, "cPx": mid_r,
                    "dPx": d_r,
                    "label": "测量缺口 50%→100% 等距",
                    "mode": "SYMMETRY_50_100",
                    "mmKind": "GAP_MM",
                }

    for fz in reversed(fvgs):
        if fz["side"] != side or not fz["isMeasuringGap"]:
            continue
        f_idx = fz["startIdx"] + 1
        if f_idx > known_idx or not (0 <= sig_idx - fz["confirmIdx"] <= 24):
            continue
        mid_r = round(0.5 * (fz["top"] + fz["bottom"]), digits)
        a_start = max(0, f_idx - 16)
        if side > 0:
            a_idx = min(range(a_start, f_idx + 1), key=lambda k: l[k])
            base_r = round(l[a_idx], digits)
        else:
            a_idx = max(range(a_start, f_idx + 1), key=lambda k: h[k])
            base_r = round(h[a_idx], digits)
        if abs(mid_r - base_r) >= 1.15 * a_now:
            d_r = check_target(2.0 * mid_r - base_r)
            if d_r is not None:
                return {
                    "aIdx": a_idx, "aPx": base_r,
                    "bIdx": f_idx, "bPx": mid_r,
                    "cIdx": f_idx, "cPx": mid_r,
                    "dPx": d_r,
                    "label": "位移缺口 50%→100% 等距",
                    "mode": "SYMMETRY_50_100",
                    "mmKind": "GAP_MM",
                }

    # 3) LEG1_LEG2: Precomputed d["measuredMoves"] OR Causal Swing A -> B + Pullback C (true extremes ONLY!)
    step_u = 10.0 ** (-digits)
    for mm in reversed(pre_mms):
        if mm["side"] != side or mm["confirmIdx"] > known_idx:
            continue
        ai_m, bi_m, ci_m = mm["aIdx"], mm["bIdx"], mm["cIdx"]
        if not (0 <= ai_m < bi_m < ci_m <= known_idx):
            continue
        a_r = round(mm["aPx"], digits)
        b_r = round(mm["bPx"], digits)
        c_r = round(mm["cPx"], digits)
        if side > 0:
            if min(l[ai_m : bi_m + 1]) < a_r - step_u or max(h[ai_m : ci_m + 1]) > b_r + step_u:
                continue
        else:
            if max(h[ai_m : bi_m + 1]) > a_r + step_u or min(l[ai_m : ci_m + 1]) < b_r - step_u:
                continue
        d_r = check_target(c_r + (b_r - a_r))
        if d_r is not None:
            return {
                "aIdx": ai_m, "aPx": a_r,
                "bIdx": bi_m, "bPx": b_r,
                "cIdx": ci_m, "cPx": c_r,
                "dPx": d_r,
                "label": "Leg 1 = Leg 2 等距推演",
                "mode": "LEG1_LEG2",
                "mmKind": "LEG1_LEG2",
            }

    if side > 0 and sw_lo and sw_hi:
        for b_i, b_px, _ in reversed(sw_hi[-4:]):
            if b_i >= known_idx:
                continue
            c_i = min(range(b_i + 1, known_idx + 1), key=lambda k: l[k])
            c_px = l[c_i]
            found_leg = None
            for a_i, a_px, _ in reversed(sw_lo):
                if a_i >= b_i or (b_i - a_i) < 3:
                    continue
                leg1 = b_px - a_px
                if leg1 < 1.40 * a_now:
                    continue
                if min(l[a_i : b_i + 1]) < a_px - 1e-6 or max(h[a_i : c_i + 1]) > b_px + 1e-6:
                    continue
                retr = (b_px - c_px) / max(1e-9, leg1)
                if 0.18 <= retr <= 0.82:
                    a_r, b_r, c_r = round(a_px, digits), round(b_px, digits), round(c_px, digits)
                    d_r = check_target(c_r + (b_r - a_r))
                    if d_r is not None:
                        found_leg = {
                            "aIdx": a_i, "aPx": a_r,
                            "bIdx": b_i, "bPx": b_r,
                            "cIdx": c_i, "cPx": c_r,
                            "dPx": d_r,
                            "label": "Leg 1 = Leg 2 等距推演",
                            "mode": "LEG1_LEG2",
                            "mmKind": "LEG1_LEG2",
                        }
                        break
            if found_leg is not None:
                return found_leg
    elif side < 0 and sw_hi and sw_lo:
        for b_i, b_px, _ in reversed(sw_lo[-4:]):
            if b_i >= known_idx:
                continue
            c_i = max(range(b_i + 1, known_idx + 1), key=lambda k: h[k])
            c_px = h[c_i]
            found_leg = None
            for a_i, a_px, _ in reversed(sw_hi):
                if a_i >= b_i or (b_i - a_i) < 3:
                    continue
                leg1 = a_px - b_px
                if leg1 < 1.40 * a_now:
                    continue
                if max(h[a_i : b_i + 1]) > a_px + 1e-6 or min(l[a_i : c_i + 1]) < b_px - 1e-6:
                    continue
                retr = (c_px - b_px) / max(1e-9, leg1)
                if 0.18 <= retr <= 0.82:
                    a_r, b_r, c_r = round(a_px, digits), round(b_px, digits), round(c_px, digits)
                    d_r = check_target(c_r + (b_r - a_r))
                    if d_r is not None:
                        found_leg = {
                            "aIdx": a_i, "aPx": a_r,
                            "bIdx": b_i, "bPx": b_r,
                            "cIdx": c_i, "cPx": c_r,
                            "dPx": d_r,
                            "label": "Leg 1 = Leg 2 等距推演",
                            "mode": "LEG1_LEG2",
                            "mmKind": "LEG1_LEG2",
                        }
                        break
            if found_leg is not None:
                return found_leg

    # 4) BOX_MM: Verified Trading Range Breakout 100% Height Displacement
    if tr_box is not None:
        if side > 0 and max(h[max(0, sig_idx - 4) : known_idx + 1]) > tr_box["hi"] + 0.04 * a_now and c[known_idx] >= tr_box["hi"] - 0.45 * a_now:
            a_r = round(tr_box["lo"], digits)
            b_r = round(tr_box["hi"], digits)
            d_r = check_target(2.0 * b_r - a_r)
            if d_r is not None:
                return {
                    "aIdx": tr_box["loIdx"], "aPx": a_r,
                    "bIdx": tr_box["hiIdx"], "bPx": b_r,
                    "cIdx": tr_box["hiIdx"], "cPx": b_r,
                    "dPx": d_r,
                    "label": "箱体高度 100% 等距位移",
                    "mode": "SYMMETRY_50_100",
                    "mmKind": "BOX_MM",
                }
        elif side < 0 and min(l[max(0, sig_idx - 4) : known_idx + 1]) < tr_box["lo"] - 0.04 * a_now and c[known_idx] <= tr_box["lo"] + 0.45 * a_now:
            a_r = round(tr_box["hi"], digits)
            b_r = round(tr_box["lo"], digits)
            d_r = check_target(2.0 * b_r - a_r)
            if d_r is not None:
                return {
                    "aIdx": tr_box["hiIdx"], "aPx": a_r,
                    "bIdx": tr_box["loIdx"], "bPx": b_r,
                    "cIdx": tr_box["loIdx"], "cPx": b_r,
                    "dPx": d_r,
                    "label": "箱体高度 100% 等距位移",
                    "mode": "SYMMETRY_50_100",
                    "mmKind": "BOX_MM",
                }

    # 5) SPIKE_MM: ONLY unmistakable 2-4 consecutive clean same-direction trend bars (>= 1.85 ATR body displacement)
    for b_idx in range(known_idx, max(3, sig_idx - 5) - 1, -1):
        for span_b in (2, 3, 1):
            a_idx = b_idx - span_b
            if a_idx < 0:
                continue
            bars_seg = range(a_idx, b_idx + 1)
            if side > 0:
                if not all(c[k] > o[k] and (c[k] - o[k]) >= 0.35 * max(1e-9, h[k] - l[k]) for k in bars_seg):
                    continue
                ovs = [
                    max(0.0, min(h[k], h[k - 1]) - max(l[k], l[k - 1])) / max(1e-9, max(h[k] - l[k], h[k - 1] - l[k - 1]))
                    for k in range(a_idx + 1, b_idx + 1)
                ]
                if ovs and sum(ovs) / len(ovs) > 0.45:
                    continue
                base_px = min(l[a_idx : b_idx + 1])
                mid_px = h[b_idx]
                if (c[b_idx] - o[a_idx]) >= 1.85 * a_now:
                    a_r, b_r = round(base_px, digits), round(mid_px, digits)
                    d_r = check_target(2.0 * b_r - a_r)
                    if d_r is not None:
                        return {
                            "aIdx": a_idx, "aPx": a_r,
                            "bIdx": b_idx, "bPx": b_r,
                            "cIdx": b_idx, "cPx": b_r,
                            "dPx": d_r,
                            "label": "强脉冲腿 100% 等距翻倍",
                            "mode": "SYMMETRY_50_100",
                            "mmKind": "SPIKE_MM",
                        }
            else:
                if not all(c[k] < o[k] and (o[k] - c[k]) >= 0.35 * max(1e-9, h[k] - l[k]) for k in bars_seg):
                    continue
                ovs = [
                    max(0.0, min(h[k], h[k - 1]) - max(l[k], l[k - 1])) / max(1e-9, max(h[k] - l[k], h[k - 1] - l[k - 1]))
                    for k in range(a_idx + 1, b_idx + 1)
                ]
                if ovs and sum(ovs) / len(ovs) > 0.45:
                    continue
                base_px = max(h[a_idx : b_idx + 1])
                mid_px = l[b_idx]
                if (o[a_idx] - c[b_idx]) >= 1.85 * a_now:
                    a_r, b_r = round(base_px, digits), round(mid_px, digits)
                    d_r = check_target(2.0 * b_r - a_r)
                    if d_r is not None:
                        return {
                            "aIdx": a_idx, "aPx": a_r,
                            "bIdx": b_idx, "bPx": b_r,
                            "cIdx": b_idx, "cPx": b_r,
                            "dPx": d_r,
                            "label": "强脉冲腿 100% 等距翻倍",
                            "mode": "SYMMETRY_50_100",
                            "mmKind": "SPIKE_MM",
                        }
    return None


def describe_target_reaction(
    b: dict[str, list[Any]],
    hit_idx: int,
    side: int,
    target_px: float,
    risk: float,
) -> tuple[bool, str]:
    """The exit card can describe only the wick on the closed target bar."""
    o, h, l, c = (b[k][hit_idx] for k in "ohlc")
    span = max(1e-9, h - l)
    if side > 0 and h - max(o, c) >= 0.22 * span and c <= target_px + 0.16 * risk:
        return True, "触及目标的 K 线留有明显上影"
    if side < 0 and min(o, c) - l >= 0.22 * span and c >= target_px - 0.16 * risk:
        return True, "触及目标的 K 线留有明显下影"
    return False, ""


def compute_focus_criteria(
    b: dict[str, list[Any]],
    s: int,
    i: int,
    kind: str,
    side: int = 0,
    gap_lv: float | None = None,
) -> list[str]:
    h, l, c, e20, atr = b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    win_bars = max(1, i - s + 1)
    above = sum(1 for k in range(s, i + 1) if c[k] >= e20[k])
    below = win_bars - above
    crosses = sum(1 for k in range(s + 1, i + 1) if (c[k] >= e20[k]) != (c[k - 1] >= e20[k - 1]))
    a_now = max(1e-9, atr[i])
    span_atr = (max(h[s : i + 1]) - min(l[s : i + 1])) / a_now

    ov_vals: list[float] = []
    for k in range(max(s + 1, i - 7), i + 1):
        r0 = max(1e-9, h[k] - l[k])
        r1 = max(1e-9, h[k - 1] - l[k - 1])
        ov_vals.append(max(0.0, min(h[k], h[k - 1]) - max(l[k], l[k - 1])) / max(r0, r1))
    ov_pct = int(round((sum(ov_vals) / max(1, len(ov_vals))) * 100))

    dom_bull = above >= below
    if kind == "BARBWIRE":
        return [f"左侧 {win_bars}K", f"均线旁重叠 {ov_pct}%", f"窄幅压缩 · 约 {span_atr:.1f} ATR"]
    if kind == "TREND_UP" or (kind == "TREND" and dom_bull):
        return [f"左侧 {win_bars}K", f"{above}/{win_bars} 站 20EMA 上", "突破缺口未补" if gap_lv is not None else f"穿均线 {crosses} 次"]
    if kind == "TREND_DOWN" or (kind == "TREND" and not dom_bull):
        return [f"左侧 {win_bars}K", f"{below}/{win_bars} 压 20EMA 下", "突破缺口未补" if gap_lv is not None else f"穿均线 {crosses} 次"]
    if kind == "CHANNEL_UP" or (kind == "CHANNEL" and dom_bull):
        return [f"左侧 {win_bars}K", f"{above}/{win_bars} 站 20EMA 上", f"穿线 {crosses} 次" + (" · 缺口未补" if gap_lv is not None else "")]
    if kind == "CHANNEL_DOWN" or (kind == "CHANNEL" and not dom_bull):
        return [f"左侧 {win_bars}K", f"{below}/{win_bars} 压 20EMA 下", f"穿线 {crosses} 次" + (" · 缺口未补" if gap_lv is not None else "")]
    if kind == "WEDGE":
        dist_e = abs(c[i] - e20[i]) / a_now
        return [f"左侧 {win_bars}K", f"穿线 {crosses} 次", f"偏离均线约 {dist_e:.1f} ATR"]
    return [f"左侧 {win_bars}K", f"反复穿 20EMA {crosses} 次", f"箱高约 {span_atr:.1f} ATR"]


def build_focus_zones(b: dict[str, list[Any]], feat: dict[str, Any], digits: int) -> list[dict[str, Any]]:
    n = len(b["t"])
    h, l, reg = b["h"], b["l"], b["regime"]
    zones: list[dict[str, Any]] = []
    zid = 1
    last_kind = None
    last_bar = 20

    for i in range(40, n):
        r = reg[i]
        kind = (
            "BARBWIRE" if r == 9 else
            "TREND_UP" if r == 3 else
            "TREND_DOWN" if r == -3 else
            "CHANNEL_UP" if r in (1, 2) else
            "CHANNEL_DOWN" if r in (-1, -2) else
            "RANGE"
        )
        if kind == last_kind and i - last_bar < 46:
            continue
        if i - last_bar < 16:
            continue

        win = 15 if kind in ("TREND_UP", "TREND_DOWN") else (11 if kind == "BARBWIRE" else 20)
        s = max(0, i - win)
        hi_px = round(max(h[s : i + 1]), digits)
        lo_px = round(min(l[s : i + 1]), digits)
        og = feat["open_gaps_at"][i]
        open_same = [
            g for g in og
            if g["closedIdx"] is None
            and ((kind in ("TREND_UP", "CHANNEL_UP") and g["side"] == 1) or (kind in ("TREND_DOWN", "CHANNEL_DOWN") and g["side"] == -1))
        ]
        gap_lv = open_same[-1]["level"] if open_same else None
        gap_idx = open_same[-1]["createdIdx"] if open_same else None

        seed = f"fz_{i}_{kind}"
        if kind == "TREND_UP":
            label = "多头脉冲推进区"
            note = pick_variant(seed, [
                f"看左边这十来根：阳线实体推离 20 EMA，回调很浅。" + (f"下方 {fmt_px(gap_lv, digits)} 突破缺口还敞开着，多头控盘稳健。" if gap_lv else "这种时候别猜顶，耐心等关键位挂 Limit 或浅回踩信号。"),
                "买盘愿意在相对高位继续接力，空头连两根像样的阴线都凑不齐。此刻只留顺多思路。",
            ])
        elif kind == "TREND_DOWN":
            label = "空头脉冲下推区"
            note = pick_variant(seed, [
                f"看左边这一段急跌：阴线实体扎实，反抽很弱。" + (f"上方 {fmt_px(gap_lv, digits)} 缺口一直没补上，卖盘没有松手。" if gap_lv else "顺着这股劲儿，只等反弹靠均线或破位线挂空。"),
                "单边下推阶段，第一次反向阳线大概率只是空头短线落袋，耐心等顺空位承接。",
            ])
        elif kind == "CHANNEL_UP":
            label = "左侧多头通道"
            note = pick_variant(seed, [
                f"价格沿着 20 EMA 稳步抬高高低点（{fmt_px(lo_px, digits)}–{fmt_px(hi_px, digits)}）。通道里追高容易挨回踩，等靠拢均线或前突破点再做顺多。",
                "典型的进二退一上涨通道，把视线留在 20 EMA 与前高回踩位，等待 H1/H2 或限价接多。",
            ])
        elif kind == "CHANNEL_DOWN":
            label = "左侧空头通道"
            note = pick_variant(seed, [
                f"高点一次比一次低，价格压在 20 EMA 下方（{fmt_px(lo_px, digits)}–{fmt_px(hi_px, digits)}）。别在底沿追空，等反抽靠均线再找顺空机会。",
                "持续压制的下跌通道，多头反弹往往走不远就受阻，把注意力留在上沿与均线一带。",
            ])
        elif kind == "BARBWIRE":
            label = "铁丝网重叠停手区"
            note = pick_variant(seed, [
                "几根小实体和十字星挤在 20 EMA 旁边互相重叠。铁丝网里空仓就是最稳的交易，等走出脱离实体再看。",
            ])
        else:
            label = "左侧震荡箱体"
            note = pick_variant(seed, [
                f"把左侧框起来看：{fmt_px(lo_px, digits)} 到 {fmt_px(hi_px, digits)} 之间反复穿均线。箱体中间三分之一空仓，只在极外沿做高抛低吸。",
            ])

        zones.append({
            "id": zid,
            "startIdx": s,
            "endIdx": i,
            "activeUntilIdx": min(n - 1, i + 36),
            "highPx": hi_px,
            "lowPx": lo_px,
            "kind": kind,
            "label": label,
            "note": note,
            "criteria": compute_focus_criteria(b, s, i, kind, 1 if kind.endswith("_UP") else (-1 if kind.endswith("_DOWN") else 0), gap_lv),
            **({"gapLevel": gap_lv, "gapIdx": gap_idx} if gap_lv is not None else {}),
        })
        zid += 1
        last_kind = kind
        last_bar = i

    return zones


def compose_plan_rationale(
    market: str,
    signal_idx: int,
    setup: str,
    side: int,
    order_style: str,
    planned_entry: float,
    stop_px: float,
    wait_bars: int,
    lim_desc: str,
    gap_anchor: Any,
    digits: int,
) -> tuple[str, list[str]]:
    """Build strictly causal pre-fill plan rationale and 3-tag summary as of signalIdx."""
    opp_zh = "空头" if side > 0 else "多头"
    self_zh = "多头" if side > 0 else "空头"
    plan_px = fmt_px(planned_entry, digits)
    st_px = fmt_px(stop_px, digits)
    seed = f"jb2_{market}_{signal_idx}_{setup}"

    if order_style == "LIMIT":
        act_zh = "限价挂多" if side > 0 else "限价挂空"
        if setup in ("TR_EDGE_BLSHS", "DB_DT_TEST"):
            stalk_note = pick_variant(seed + "_s", [
                f"盘面运行在震荡边界附近，追单容易买高卖低。我提前在{lim_desc}（{plan_px} 附近）放一张{act_zh}单（Limit），等价格回碰极值外沿自己来接我，止损放在外侧缓冲位 {st_px}。",
                f"成熟震荡边界最讲究点位赔率。我在{lim_desc}预设 {plan_px} {act_zh}，不追中间段；若次根如期扫到就接一手回归中轴/前极值，没给到就放弃。",
            ])
        else:
            stalk_note = pick_variant(seed + "_s", [
                f"左侧{self_zh}势头稳健，这根 K 线刚有浅停顿。我在{lim_desc}（{plan_px} 一带）放一张顺势{act_zh}单（Limit），希望次根回靠关键承接位直接成交，不必等高价追单。",
                f"强趋势里等完美反转棒有时会踏空，或者信号 K 太宽拉坏盈亏比。我直接在{lim_desc}挂好 {plan_px} {act_zh}单，把结构止损留在 {st_px}，让市场回踩来找我。",
            ])
    elif order_style == "DIRECT_CLOSE":
        stalk_note = pick_variant(seed + "_s", [
            f"前一根刚破位，紧跟着这根继续收出干净的{self_zh}实体，说明资金不是虚晃一枪。这种时候不必等深回踩，直接按收盘表态顺势切入。",
            f"连续实体离开旧区，{opp_zh}防守单已经陷入被动。收盘稳稳压在极值端，顺势入场，止损设在结构外。",
        ])
    elif order_style == "WAIT_CONFIRM":
        stalk_note = pick_variant(seed + "_s", [
            f"这里有结构苗头，不过左侧{opp_zh}余力还在。先多看 {wait_bars} 根实体确认，再决定是否进场。",
        ])
    else:
        trig_word = "高点上方" if side > 0 else "低点下方"
        stalk_note = pick_variant(seed + "_s", [
            f"这根信号 K 在关键位置收得干脆。我在它{trig_word}放一张 Stop 触发单，下一根顺势越过就带我进场，不越过就算了。",
            f"左侧结构已经铺垫好，这里给出紧凑有力的信号 K。把 Stop 触发单挂在{trig_word}，让价格自己确认动能。",
        ])

    reasons_map: dict[str, list[str]] = {
        "BO_PULLBACK": ["有效突破前极值", "回踩破位线承接", "结构止损 + 关键价位"],
        "EMA_BOUNCE": ["顺 20 EMA 趋势推进", "贴线回踩限价/信号", "结构止损 + 关键价位"],
        "M2B_PB": ["顺均线二段回调", "强信号 K 确认", "1R 初始风险 + 等距/前高"],
        "M2S_PB": ["顺均线二段反抽", "强信号 K 确认", "1R 初始风险 + 等距/前低"],
        "H1_L1_SCALP": ["双 K 同向推进", "脉冲中点预挂限价单", "结构止损 + 结构目标"],
        "GAP_HOLD": ["未补突破缺口支撑/阻力", "缺口线承接测试", "结构止损 + 测量缺口目标"],
        "BO_FOLLOW_THROUGH": ["强实体突破极值", "次根饱满跟进确认", "初始风险按 1R 计"],
        "MICRO_CH_PB": ["3+ 根微型通道强惯性", "首回调限价/信号收回", "结构止损 + 前极值/等距"],
        "TWENTY_GB": ["至少 20 根脱离 20 EMA", "提前挂单等回靠", "结构止损 + 前极值"],
        "II_BREAKOUT": ["连续内包压缩蓄势", "越过信号棒极值触发", "压缩区外止损 + 等距目标"],
        "TR_EDGE_BLSHS": ["成熟箱体/日内极值边界", "限价/拒斥高抛低吸", "边界外止损 + 中轴/对侧"],
        "TWO_BAR_REV": ["关键结构位强反包", "反转信号套牢对手", "1R 初始风险 + 关键价位"],
        "WEDGE_REV": ["实时三推楔形衰竭", "动能递减反转表态", "结构止损 + 远端磁力位"],
        "DB_DT_TEST": ["实时双底/双顶二次测试", "前极值限价/拒斥承接", "极值外止损 + 颈线/等距"],
        "MTR_REVERSAL": ["趋势线被突破", "原极值附近再测试", "结构止损 + 波段目标"],
    }
    reasons = list(reasons_map[setup])
    if gap_anchor and setup not in ("GAP_HOLD",):
        reasons[1] = "叠合未补突破缺口承接" if side > 0 else "叠合未补突破缺口压制"
    return stalk_note, reasons


def compose_trade_journal(cand: dict[str, Any], digits: int) -> tuple[str, str, str, list[str]]:
    """Calm, grounded Al Brooks voice (100% CONTENT_CHARTER compliant, including LIMIT stalking!)."""
    setup = cand["setup"]
    side = cand["side"]
    is_swing = cand["tradeStyle"] == "SWING"
    dir_zh = "多" if side > 0 else "空"
    en_px = fmt_px(cand["entryPx"], digits)
    st_px = fmt_px(cand["stopPx"], digits)
    tg_px = fmt_px(cand["targetPx"], digits)
    ex_px = fmt_px(cand["exitPx"], digits)
    wait_b = cand["waitBars"]
    order_style = cand["orderStyle"]
    gap_anchor = cand.get("gapAnchor")
    lim_desc = cand.get("limitLevelDesc", "关键结构位")

    # 1 & 4. Strictly causal pre-fill plan rationale & reasons
    stalk_note, reasons = compose_plan_rationale(
        cand["market"],
        cand["signalIdx"],
        setup,
        side,
        order_style,
        cand.get("plannedEntry", cand["entryPx"]),
        cand["stopPx"],
        wait_b,
        lim_desc,
        gap_anchor,
        digits,
    )

    # 2. Entry Note
    stop_desc = cand.get("stopShortDesc", "结构止损")
    if cand.get("tp1Px") is not None:
        plan_tail = f"先在 {fmt_px(cand['tp1Px'], digits)} 平半仓，余仓止损移至保本位，第二目标 {tg_px}"
    elif not is_swing:
        plan_tail = f"短线目标 {tg_px}，到价全部平仓"
    else:
        plan_tail = f"波段目标 {tg_px}"

    ord_phrase = "限价单回踩成交于" if order_style == "LIMIT" else ("收盘直接切入" if order_style == "DIRECT_CLOSE" else "突破触发进场")
    setup_entry_map: dict[str, str] = {
        "BO_PULLBACK": f"突破前极值后首次回踩破位线附近，{ord_phrase} {en_px} 做{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
        "EMA_BOUNCE": f"强趋势贴着 20 EMA 推进，价格回靠均线承接带，{ord_phrase} {en_px} 顺势做{dir_zh}，{stop_desc}放 {st_px}，{plan_tail}。",
        "M2B_PB": f"均线附近已出现 H2，再等价格突破该根高点，在 {en_px} 触发顺势做多，{stop_desc}放 {st_px}，{plan_tail}。",
        "M2S_PB": f"均线附近已出现 L2，再等价格跌破该根低点，在 {en_px} 触发顺势空单，{stop_desc}放 {st_px}，{plan_tail}。",
        "H1_L1_SCALP": f"两根同向脉冲后等价格回测中点，{ord_phrase} {en_px} 顺势接力做{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
        "GAP_HOLD": f"新鲜未补突破缺口发挥承接作用，{ord_phrase} {en_px} 顺势做{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
        "BO_FOLLOW_THROUGH": f"突破后面紧跟扎实同向实体，{ord_phrase} {en_px} 做{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
        "MICRO_CH_PB": f"连续单边微型通道首次短暂刺破，{ord_phrase} {en_px} 顺势接{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
        "TWENTY_GB": f"连续至少 20 根脱离 20 EMA 后，在均线附近等回测，{ord_phrase} {en_px} 接{dir_zh}，{stop_desc}放 {st_px}，{plan_tail}。",
        "II_BREAKOUT": f"连续内包压缩蓄势后触发边界突破，在 {en_px} 顺势跟{dir_zh}，{stop_desc}守压缩外沿 {st_px}，{plan_tail}。",
        "TR_EDGE_BLSHS": f"成熟震荡区间外沿/日内关键边界迎来测试，{ord_phrase} {en_px} 逆边做{dir_zh}（BLSHS），{stop_desc}留缓冲在 {st_px}，{plan_tail}。",
        "TWO_BAR_REV": f"关键结构位走出干脆反向信号，观察后续能否脱离原区间，{ord_phrase} {en_px} 做{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
        "WEDGE_REV": f"同向三推楔形动能逐步衰竭，极值处现反向表态，在 {en_px} 介入反向波段，{stop_desc}守 {st_px}，{plan_tail}。",
        "DB_DT_TEST": f"前关键极值二次测试守住边界，{ord_phrase} {en_px} 做{dir_zh}，{stop_desc}放 {st_px}，{plan_tail}。",
        "MTR_REVERSAL": f"趋势线被突破后价格回测旧极值，出现反转候选（MTR），仍可能回到区间，在 {en_px} 做{dir_zh}，{stop_desc}放 {st_px}，{plan_tail}。",
    }
    entry_note = setup_entry_map[setup]

    # 3. Review Note
    out = cand["outcome"]
    r_val = cand["r"]
    r_str = f"{r_val:+.2f}R"
    has_so = bool(cand.get("scaleOutEvent"))
    react_desc = cand.get("targetReactDesc", "")
    if has_so and out == "TARGET_HIT":
        review_note = (
            f"第一目标平半仓，余仓止损移至保本位，随后触及第二目标 {ex_px}，两段合计 {r_str}"
            + (f"，且{react_desc}。" if react_desc else "。")
        )
    elif has_so and out in ("TRAIL_WIN", "BE"):
        review_note = f"第一目标平半仓，余仓触及移动止损 {ex_px}，合计 {r_str}。"
    elif out == "TARGET_HIT":
        if react_desc:
            review_note = f"触及预设目标价 {ex_px}（{r_str}），并且{react_desc}。影线只描述这根的价格反应。"
        else:
            review_note = f"触及目标后在 {ex_px} 平仓（{r_str}）。"
    elif out == "TRAIL_WIN":
        review_note = f"随行情向有利方向移动止损，价格回撤时在 {ex_px} 止损离场（{r_str}）。"
    elif out == "PREMISE_EXIT":
        review_note = f"连续两根反向实体 K 线使入场逻辑失效，在 {ex_px} 提前离场（{r_str}）。"
    elif out == "STOP_LOSS":
        if cand.get("sameBarStop"):
            review_note = f"入场当根触及止损，按模拟规则在 {ex_px} 离场（{r_str}）。"
        else:
            review_note = f"触发预设结构止损 {ex_px}（{r_str}）。按实际离场价计算，跳空时损失可能超过初始风险。"
    elif out == "BE":
        review_note = f"触发调整后的止损，在 {ex_px} 离场（{r_str}）。接近保本，未计交易成本。"
    else:
        review_note = f"持仓期或回放结束，按收盘价 {ex_px} 平仓（{r_str}）。"

    return stalk_note, entry_note, review_note, reasons


def compose_entry_basis_and_reason(
    b: dict[str, list[Any]],
    feat: dict[str, Any],
    i: int,
    entry_idx: int,
    side: int,
    setup: str,
    order_style: str,
    entry_px: float,
    lim_desc: str,
    digits: int,
) -> tuple[str, str]:
    o, h, l, c, e20 = b["o"], b["h"], b["l"], b["c"], b["ema20"]
    rng = max(1e-9, h[i] - l[i])
    bp = int(round(abs(c[i] - o[i]) / rng * 100))
    cp = int(round((c[i] - l[i]) / rng * 100))
    en_str = fmt_px(entry_px, digits)
    e20_str = fmt_px(e20[i], digits)

    if order_style == "LIMIT":
        basis = f"计划 · {lim_desc} 限价挂单 (Limit)"
        reason = f"第 #{i} 根收盘时背景清晰，在{lim_desc}预设限价{'买' if side > 0 else '卖'}单，于 #{entry_idx} 价格回踩 {en_str} 自动成交（20EMA={e20_str}）。"
    elif order_style == "DIRECT_CLOSE":
        basis = "计划 · 强突破好跟进直进"
        reason = f"#{i} 收出实体 {bp}%、收盘全幅 {cp}% 的饱满同向跟进 K，于 #{entry_idx} 收盘 {en_str} 顺势直接切入。"
    else:
        basis = f"计划 · {SETUP_LABELS[setup].split('·')[0].strip()} Stop 触发"
        reason = f"#{i} 在关键结构处收出信号 K（实体 {bp}%、收盘 {cp}%），于其{'高点上方' if side > 0 else '低点下方'}挂 Stop 单，#{entry_idx} 在 {en_str} 触发。"
    return basis, reason


def build_skipped_note(
    i: int,
    side: int,
    setup: str,
    price: float,
    reason_tag: str,
    detail_hint: str,
    sid: int,
    digits: int,
) -> dict[str, Any]:
    dir_zh = "多" if side > 0 else "空"
    seed = f"skc_{i}_{setup}_{reason_tag}"
    hesitate = pick_variant(seed + "_h", [
        f"此处（{fmt_px(price, digits)}）原本看似有{dir_zh}头轮廓，但{detail_hint}。按照纯裸 K 纪律，决定不伸手。",
        f"观察到潜在{dir_zh}向结构，然而{detail_hint}。交易者方程不过关的位置宁可放过。",
    ])
    passed = pick_variant(seed + "_p", [
        "继续稳坐空仓，不为模棱两可的结构浪费风险额度。干净符合赔率的机会天天都有。",
        "按住手就是正期望的一部分，把专注力留给边界清晰的高胜率/高赔率结构。",
    ])
    return {
        "id": sid,
        "signalIdx": i,
        "resolvedIdx": i + 2,
        "side": side,
        "setupLabel": SETUP_LABELS[setup],
        "price": round(price, digits),
        "reasonTag": reason_tag,
        "hesitateNote": hesitate,
        "passNote": passed,
    }


def _count_close_rotations(
    h: list[float],
    l: list[float],
    c: list[float],
    start: int,
    end: int,
) -> int:
    """Count full high-low-high or low-high-low close rotations inside [start, end)."""
    hi = max(h[start:end])
    lo = min(l[start:end])
    width = max(hi - lo, 1e-10)
    side = 0
    turns = 0
    for price in c[start:end]:
        loc = (price - lo) / width
        tag = 1 if loc >= 0.68 else (-1 if loc <= 0.32 else 0)
        if tag:
            if side != 0 and tag != side:
                turns += 1
            side = tag
    return turns


def compute_causal_discretion_gates(
    b: dict[str, list[Any]],
    events: list[dict[str, Any]],
    tf_min: int,
) -> list[tuple[int, int]]:
    """Strictly causal per-bar (locked_breakout_dir, confirmed_box_len) gates.
    Uses only bars and events confirmed up to bar i; never serialized into market JSON.
    """
    t = b["t"]
    o, h, l, c = b["o"], b["h"], b["l"], b["c"]
    ema, atr, ai = b["ema20"], b["atr"], b["alwaysIn"]
    n = len(c)
    ft_by_bar = {int(e["confirmIdx"]): int(e["side"]) for e in events if e.get("kind") == "BREAKOUT_FT_OK"}

    memory = 0.0
    thesis = 0
    origin = 0
    level = 0.0
    peak = 0.0
    gates: list[tuple[int, int]] = []

    for i in range(n):
        price = c[i]
        a = max(float(atr[i]), 1e-10)
        prev = max(0, i - 1)
        fresh_session = tf_min < 1440 and i > 0 and (t[i] - t[prev]) != tf_min * 60
        if fresh_session:
            memory *= 0.45
            thesis = 0

        p = max(0, i - 6)
        speed = (price - c[p]) / a
        path = sum(abs(c[k] - c[k - 1]) for k in range(p + 1, i + 1))
        efficiency = abs(price - c[p]) / max(path, 1e-10)
        slope = (ema[i] - ema[max(0, i - 10)]) / a
        bar_rng = max(h[i] - l[i], 1e-10)
        body = (price - o[i]) / bar_rng
        close_loc = 2.0 * (price - l[i]) / bar_rng - 1.0
        win_hi = max(h[max(0, i - 10) : i]) if i > 0 else h[i]
        win_lo = min(l[max(0, i - 10) : i]) if i > 0 else l[i]

        shock = ft_by_bar.get(i, 0)
        if not shock and i >= 10 and abs(body) >= 0.60 and abs(price - o[i]) >= 0.85 * a:
            if price > win_hi and close_loc > 0.50:
                shock = 1
            elif price < win_lo and close_loc < -0.50:
                shock = -1

        test = 0
        if thesis:
            beyond = (price - level) * thesis / a
            if beyond < -0.10:
                test = -2
                memory *= 0.30
                thesis = 0
            elif (price - peak) * thesis > 0.08 * a:
                peak = price
                test = 2
            elif (price - peak) * thesis < -0.80 * a or (i - origin >= 3 and beyond < 0.50):
                test = -1
            else:
                test = 1
            if i - origin >= 10:
                thesis = 0

        if shock and (shock != thesis or i - origin >= 4):
            origin = i
            thesis = shock
            peak = price
            start_ref = max(0, i - 1 if i in ft_by_bar else i)
            if start_ref > 0:
                boundary = max(h[max(0, start_ref - 10) : start_ref]) if shock > 0 else min(l[max(0, start_ref - 10) : start_ref])
            else:
                boundary = price
            level = min(boundary, price) if shock > 0 else max(boundary, price)

        fast = max(-1.0, min(1.0, speed / 2.5)) * efficiency
        slow = max(-1.0, min(1.0, slope / 1.5))
        strength = 0.37 * fast + 0.23 * slow + 0.17 * ai[i] + 0.13 * body + 0.10 * close_loc
        memory = 0.73 * memory + 0.27 * strength
        if shock:
            memory = shock * max(0.53, shock * memory)
        if test == -1 and shock == 0:
            memory *= 0.82
        pressure = max(-1.0, min(1.0, memory + 0.13 * thesis))

        locked = thesis if thesis and test != -2 and (i - origin <= 4 or thesis * pressure >= 0.38) else 0
        if shock:
            locked = shock

        confirmed_box = 0
        if i >= 24 and not locked and abs(pressure) < 0.36 and abs(slope) < 1.25:
            for win in (24, 18):
                s_idx = i - win
                width = max(h[s_idx:i]) - min(l[s_idx:i])
                if 1.75 * a <= width <= 7.5 * a and _count_close_rotations(h, l, c, s_idx, i) >= 2 and win_lo <= price <= win_hi:
                    confirmed_box = win
                    break

        gates.append((locked, confirmed_box))

    return gates


def check_discretion_gate(
    locked: int,
    confirmed_box: int,
    side: int,
    setup: str,
    order_style: str,
) -> tuple[str, str] | None:
    """Explicit structural veto reasons for counter-breakout fades and unconfirmed ranges."""
    if setup == "TR_EDGE_BLSHS" and not confirmed_box:
        return (
            "区间未经收盘折返确认",
            "前 18–24 根尚未形成收盘价在上下沿至少两次折返的成熟箱体，不把单边停顿误当箱体边界",
        )
    if locked == -side and (order_style == "LIMIT" or setup == "TR_EDGE_BLSHS"):
        return (
            "逆强突破等待",
            "反向强突破锚点仍在有效主导期内，等待收回突破位或二次测试，不提前逆势挂单",
        )
    return None


def generate_master_ledger(
    d: dict[str, Any],
    market_id: str,
    config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Pure in-memory strictly chronological bar-by-bar PA Dual-Order Master Ledger generator.
    Signals are recorded separately from later fills and cancellations.
    """
    cfg = {**DEFAULT_CONFIG, **(config or {})}
    b = d["bars"]
    digits = int(d["meta"]["digits"])
    tf_min = int(d["meta"]["tfMinutes"])
    tick = float(d["meta"].get("tick", 0.0))
    is_rth = bool(d["meta"].get("isRth", False))
    n = len(b["t"])
    if n < 50:
        return {"version": 1, "stats": {"totalTrades": 0, "wins": 0, "losses": 0, "winRatePct": 0.0, "avgR": 0.0, "profitFactor": 0.0, "skippedCount": 0, "waitConfirmCount": 0}, "trades": [], "skipped": [], "focusZones": [], "gaps": []}

    is_intra = tf_min <= 15
    is_swing_tf = not is_intra

    feat = compute_causal_features(d, b)
    discretion_gates = compute_causal_discretion_gates(b, d.get("events", []), tf_min)
    o, h, l, c, e20, e200, atr = b["o"], b["h"], b["l"], b["c"], b["ema20"], b["ema200"], b["atr"]
    reg, ai = b["regime"], b["alwaysIn"]
    hc, lc = b["hCount"], b["lCount"]
    day_keys = feat["day_keys"]

    enable_limit = bool(cfg["enable_limit"])
    enable_stop = bool(cfg["enable_stop"])
    enable_direct = bool(cfg["enable_direct"])
    lim_exp = int(cfg["limit_expiry_intra"] if is_intra else cfg["limit_expiry_swing"])
    lim_stop_mode = str(cfg["limit_stop_mode"])
    fr_atr = float(cfg["front_run_atr"])
    fade_stop_atr = float(cfg["limit_fade_stop_atr"])
    pb_stop_atr = float(cfg["limit_pb_stop_atr"])
    scalp_min_r = float(cfg["scalp_min_r"])
    swing_min_r = float(cfg["swing_min_r"])
    use_hl_lh = bool(cfg["use_hl_lh_trail"])
    use_tp1 = bool(cfg["use_tp1_scale_out"])
    tp1_min_r = float(cfg["tp1_min_r"])
    be_trig_r = float(cfg["be_trig_r"]) if cfg.get("be_trig_r") is not None else None
    be_lock_r = float(cfg.get("be_lock_r", 0.14))
    enable_prem = bool(cfg["enable_premise_exit"])
    stale_stop_intra = int(cfg["stale_bars_stop_intra"]) if cfg.get("stale_bars_stop_intra") is not None else None
    stale_lim_intra = int(cfg["stale_bars_limit_intra"]) if cfg.get("stale_bars_limit_intra") is not None else None
    enable_be_rth_reentry = bool(cfg.get("enable_be_rth_reentry", True))
    cooldown_bars = int(cfg["cooldown_bars"])
    max_hold_swing = int(cfg["max_hold_swing_intra"] if is_intra else cfg["max_hold_swing_daily"])
    max_hold_scalp = int(cfg["max_hold_scalp_intra"] if is_intra else cfg["max_hold_scalp_daily"])

    step_u = 10.0 ** (-digits)
    tick = max(tick, step_u)

    def grid(px: float, direction: int) -> float:
        # Round outwards for protective stops, inwards for targets and limits.
        units = px / tick
        return round((math.ceil(units - 1e-7) if direction > 0 else math.floor(units + 1e-7)) * tick, digits)

    plans: list[dict[str, Any]] = []
    bar_plans: dict[str, dict[str, Any]] = {}

    trades_out: list[dict[str, Any]] = []
    skipped_raw: list[dict[str, Any]] = []
    last_skip_bar = -999

    def add_causal_skip(bar_i: int, s_side: int, s_setup: str, px: float, rtag: str, hint: str) -> None:
        nonlocal last_skip_bar
        if bar_i - last_skip_bar < 30:
            return
        skipped_raw.append(build_skipped_note(bar_i, s_side, s_setup, px, rtag, hint, len(skipped_raw) + 1, digits))
        last_skip_bar = bar_i

    pending_order: dict[str, Any] | None = None
    active_positions: list[dict[str, Any]] = []
    last_exit_idx = 35

    def finalize_trade(pos_or_cand: dict[str, Any], ex_idx: int, ex_px: float, r_mult: float, outcome: str, same_bar_stop: bool = False) -> None:
        nonlocal last_exit_idx
        if ex_idx > last_exit_idx:
            last_exit_idx = ex_idx
        cand = dict(pos_or_cand)
        cand["exitIdx"] = ex_idx
        cand["exitPx"] = round(ex_px, digits)
        cand["r"] = round(r_mult, 2)
        cand["outcome"] = outcome
        cand["sameBarStop"] = same_bar_stop

        target_reacted = False
        target_react_desc = ""
        if outcome == "TARGET_HIT":
            target_reacted, target_react_desc = describe_target_reaction(b, ex_idx, cand["side"], cand["targetPx"], cand["risk"])
        cand["targetReacted"] = target_reacted
        cand["targetReactDesc"] = target_react_desc

        has_so = bool(cand.get("scaleOutEvent"))
        if has_so and outcome == "TARGET_HIT":
            exit_basis = "分批止盈 · 第一目标平半仓，第二目标平余仓"
        elif has_so and outcome in ("TRAIL_WIN", "BE"):
            exit_basis = "分批离场 · 第一目标平半仓，余仓触及保本止损"
        elif outcome == "TARGET_HIT":
            exit_basis = "计划平仓 · 目标棒出现反向影线" if target_reacted else "计划平仓 · 抵达预设结构目标"
        elif outcome == "TRAIL_WIN":
            exit_basis = "计划平仓 · 触发移动止损"
        elif outcome == "BE":
            exit_basis = "触发止损 · 接近保本"
        elif outcome == "STOP_LOSS":
            exit_basis = "计划止损 · 进场当根反扫预设结构线" if same_bar_stop else "计划止损 · 触及预设结构线"
        elif outcome == "PREMISE_EXIT":
            exit_basis = "入场逻辑失效 · 连续反向实体打破结构，提前平仓"
        else:
            exit_basis = "持仓期或回放结束 · 按收盘价平仓"

        entry_basis, entry_reason = compose_entry_basis_and_reason(
            b, feat, cand["signalIdx"], cand["entryIdx"], cand["side"], cand["setup"],
            cand["orderStyle"], cand["entryPx"], cand.get("limitLevelDesc", "关键结构位"), digits,
        )
        cand["entryBasis"] = entry_basis
        cand["entryReason"] = entry_reason
        cand["exitBasis"] = exit_basis

        stalk_note, entry_note, review_note, reasons = compose_trade_journal(cand, digits)
        setup_lbl = (
            "双底二次测试" if cand["setup"] == "DB_DT_TEST" and cand["side"] > 0
            else "双顶二次测试" if cand["setup"] == "DB_DT_TEST" and cand["side"] < 0
            else SETUP_LABELS[cand["setup"]]
        )

        tr_obj: dict[str, Any] = {
            "id": len(trades_out) + 1,
            "setup": cand["setup"],
            "setupLabel": setup_lbl,
            "tradeStyle": cand["tradeStyle"],
            "side": cand["side"],
            "orderStyle": cand["orderStyle"],
            "waitBars": cand["waitBars"],
            "signalIdx": cand["signalIdx"],
            "entryIdx": cand["entryIdx"],
            "exitIdx": cand["exitIdx"],
            "entryPx": cand["entryPx"],
            "stopPx": cand["stopPx"],
            "targetPx": cand["targetPx"],
            "exitPx": cand["exitPx"],
            "rMult": cand["r"],
            "outcome": cand["outcome"],
            "focusRange": cand["focusRange"],
            "stalkNote": stalk_note,
            "entryNote": entry_note,
            "reviewNote": review_note,
            "reasons": reasons,
            "entryBasis": cand["entryBasis"],
            "entryReason": cand["entryReason"],
            "stopBasis": cand["stopBasis"],
            "stopReason": cand["stopReason"],
            "targetBasis": cand["targetBasis"],
            "targetReason": cand["targetReason"],
            "exitBasis": cand["exitBasis"],
        }
        if target_reacted:
            tr_obj["targetReacted"] = True
        if cand.get("_ambiguous"):
            tr_obj["ambiguous"] = True
        if cand.get("gapAnchor"):
            tr_obj["gapAnchor"] = cand["gapAnchor"]
        if cand.get("trailEvent"):
            tr_obj["trailEvent"] = cand["trailEvent"]
        if cand.get("midHoldEvent"):
            tr_obj["midHoldEvent"] = cand["midHoldEvent"]
        if cand.get("tp1Px") is not None:
            tr_obj["tp1Px"] = cand["tp1Px"]
        if cand.get("tp1Basis"):
            tr_obj["tp1Basis"] = cand["tp1Basis"]
        if cand.get("mmGuide"):
            tr_obj["mmGuide"] = cand["mmGuide"]
        if cand.get("scaleOutEvent"):
            tr_obj["scaleOutEvent"] = cand["scaleOutEvent"]
        trades_out.append(tr_obj)

    def format_mm_reason(mg: dict[str, Any], side_v: int, tgt_v: float, r_mult_v: float) -> str:
        mk = mg.get("mmKind")
        if mk == "LEG1_LEG2":
            return (
                f"结构等距推演：第一段（#{mg['aIdx']} {fmt_px(mg['aPx'], digits)} → #{mg['bIdx']} {fmt_px(mg['bPx'], digits)}）"
                f"从回调点 #{mg['cIdx']}（{fmt_px(mg['cPx'], digits)}）100% 投射至 {fmt_px(tgt_v, digits)}（约 {r_mult_v:.1f}R）。"
            )
        if mk == "DTDB_MM":
            return (
                f"双底/双顶颈线对称：以极值 #{mg['aIdx']}（{fmt_px(mg['aPx'], digits)}）至颈线 #{mg['bIdx']}（{fmt_px(mg['bPx'], digits)}）"
                f"翻倍投射至 {fmt_px(tgt_v, digits)}（约 {r_mult_v:.1f}R）。"
            )
        if mk == "GAP_MM":
            return (
                f"以起动基底 #{mg['aIdx']}（{fmt_px(mg['aPx'], digits)}）为 0%、未补测量缺口 #{mg['bIdx']}（{fmt_px(mg['bPx'], digits)}）为 50%，"
                f"100% 等距目标落在 {fmt_px(tgt_v, digits)}（约 {r_mult_v:.1f}R）。"
            )
        if mk == "BOX_MM":
            lo_s = fmt_px(min(mg["aPx"], mg["bPx"]), digits)
            hi_s = fmt_px(max(mg["aPx"], mg["bPx"]), digits)
            return f"箱体（{lo_s}–{hi_s}）有效突破后按 100% 箱高垂直位移，目标磁力位落在 {fmt_px(tgt_v, digits)}（约 {r_mult_v:.1f}R）。"
        return (
            f"强脉冲腿（#{mg['aIdx']} {fmt_px(mg['aPx'], digits)} → #{mg['bIdx']} {fmt_px(mg['bPx'], digits)}）"
            f"100% 等距翻倍投射至 {fmt_px(tgt_v, digits)}（约 {r_mult_v:.1f}R）。"
        )

    def resolve_target_and_mm(
        bar_i: int,
        known_idx: int,
        side: int,
        planned_entry: float,
        risk: float,
        a_now: float,
        setup: str,
        trade_style: str,
        custom_target: float | None,
        custom_basis: str | None,
        db_dt_info: tuple[int, float, int, float] | None,
    ) -> tuple[float, str, str, dict[str, Any] | None, float | None, str | None] | None:
        is_swing = trade_style == "SWING"
        min_r = swing_min_r if is_swing else scalp_min_r
        max_r = 2.55 if is_swing else 1.95
        fr = fr_atr * a_now

        og = feat["open_gaps_at"][known_idx]
        mag = feat["magnet_at"][known_idx]
        prior_hi20 = feat["hh20"][bar_i]
        prior_lo20 = feat["ll20"][bar_i]
        prior_hi50 = feat["hh50"][bar_i]
        prior_lo50 = feat["ll50"][bar_i]

        mm_cand = find_structure_first_mm_guide(
            d, b, feat, bar_i, known_idx, side, planned_entry, risk, a_now, digits,
            min_r=min_r, max_r=max_r, setup=setup, db_dt_info=db_dt_info,
        )

        target_px: float | None = None
        target_basis = ""
        target_reason = ""
        used_mm: dict[str, Any] | None = None

        if setup == "TR_EDGE_BLSHS" and custom_target is not None:
            ct_r = round(custom_target, digits)
            r_ct = ((ct_r - planned_entry) * side) / risk
            if min_r <= r_ct <= 2.40:
                target_px = ct_r
                target_basis = custom_basis or "计划 · 震荡箱体结构边界"
                target_reason = f"震荡结构边界回归目标 {fmt_px(ct_r, digits)}（约 {r_ct:.1f}R），计划在区间内止盈。"

        if target_px is None and mm_cand is not None:
            target_px = mm_cand["dPx"]
            used_mm = mm_cand
            target_basis = f"计划 · {mm_cand['label']}"
            target_reason = format_mm_reason(mm_cand, side, target_px, ((target_px - planned_entry) * side) / risk)

        if target_px is None and custom_target is not None:
            ct_r = round(custom_target, digits)
            r_ct = ((ct_r - planned_entry) * side) / risk
            if min_r <= r_ct <= 2.40:
                target_px = ct_r
                target_basis = custom_basis or "计划 · 震荡箱体对侧边界"
                target_reason = f"指向结构核心磁力位 {fmt_px(ct_r, digits)}（约 {r_ct:.1f}R）。"

        if target_px is None and mag is not None and is_intra:
            m_cands: list[tuple[float, str]] = (
                [(round(mag["pdh"] - fr, digits), "前日高点 PDH 磁力位"), (round(mag["dayOpen"] - fr, digits), "今日开盘价磁力位")]
                if side > 0
                else [(round(mag["pdl"] + fr, digits), "前日低点 PDL 磁力位"), (round(mag["dayOpen"] + fr, digits), "今日开盘价磁力位")]
            )
            for m_px, m_lbl in m_cands:
                m_r = ((m_px - planned_entry) * side) / risk
                if min_r <= m_r <= max_r:
                    target_px = m_px
                    target_basis = f"计划 · {m_lbl}"
                    target_reason = f"磁力位 {fmt_px(m_px, digits)}（略抢跑 {fr_atr:.2f}ATR，约 {m_r:.1f}R）是日内机构重点测试线。"
                    break

        if target_px is None:
            ref_ext = (prior_hi50 if setup in ("MTR_REVERSAL", "WEDGE_REV", "DB_DT_TEST") else prior_hi20) if side > 0 else (prior_lo50 if setup in ("MTR_REVERSAL", "WEDGE_REV", "DB_DT_TEST") else prior_lo20)
            sw_ext = round((ref_ext - fr) if side > 0 else (ref_ext + fr), digits)
            r_sw = ((sw_ext - planned_entry) * side) / risk
            if min_r <= r_sw <= max_r:
                target_px = sw_ext
                target_basis = "计划 · 重测前波段极值"
                target_reason = f"顺着左侧波段极值内沿看向 {fmt_px(sw_ext, digits)}（约 {r_sw:.1f}R）结构位置。"

        if target_px is None:
            return None

        executable = grid(target_px, -side)
        if executable != target_px:
            target_reason += f" 按报价步长向内取至 {fmt_px(executable, digits)}。"
        target_px = executable
        actual_r = ((target_px - planned_entry) * side) / risk
        if actual_r < min_r - 1e-9:
            return None

        tp1_px: float | None = None
        tp1_basis: str | None = None
        if use_tp1 and actual_r >= tp1_min_r:
            tp1_px = round(planned_entry + side * 1.00 * risk, digits)
            if ((target_px - tp1_px) * side) >= 0.22 * risk:
                tp1_basis = "1.0R 第一锁利位"
            else:
                tp1_px = None

        return target_px, target_basis, target_reason, used_mm, tp1_px, tp1_basis

    # =========================================================================
    # STRICTLY CHRONOLOGICAL BAR-BY-BAR STATE MACHINE (bars 42 .. n - 1)
    # =========================================================================
    for i in range(42, n):
        a = max(1e-9, atr[i])
        tick_buf = max(tick, 0.05 * a)

        # ---------------------------------------------------------------------
        # PHASE A: Resolve Pending Order (LIMIT or STOP) on bar i
        # ---------------------------------------------------------------------
        if pending_order is not None:
            po = pending_order
            sig_i = po["signalIdx"]
            if is_rth and is_intra and day_keys[i] != day_keys[sig_i]:
                pending_order = None
            else:
                p_side = po["side"]
                p_style = po["orderStyle"]
                p_stop = po["stopPx"]
                p_target = po["targetPx"]
                filled = False
                fill_px = po["plannedEntry"]
                # Orders are conditional on an opening price inside the risk/target
                # interval. A resting exchange limit would have different gap risk.
                invalid_open = (o[i] - p_stop) * p_side <= 0 or (o[i] - p_target) * p_side >= 0
                if p_style == "LIMIT":
                    origin = po.get("originFloor" if p_side > 0 else "originCeil")
                    invalid_open |= origin is not None and (o[i] - origin) * p_side <= 0
                    filled = (l[i] <= fill_px if p_side > 0 else h[i] >= fill_px)
                    if (o[i] - fill_px) * p_side < 0:
                        fill_px = o[i]
                elif p_style == "STOP":
                    filled = (h[i] >= fill_px if p_side > 0 else l[i] <= fill_px)
                    if (o[i] - fill_px) * p_side > 0:
                        fill_px = o[i]
                if invalid_open:
                    pending_order = None
                    filled = False

                if filled:
                    pending_order = None
                    po["entryIdx"] = i
                    po["entryPx"] = fill_px
                    po["waitBars"] = min(2, i - sig_i) if p_style == "LIMIT" else 0
                    eff_risk = max(step_u, abs(fill_px - p_stop))
                    po["risk"] = eff_risk

                    adverse = l[i] if p_side > 0 else h[i]
                    favorable = h[i] if p_side > 0 else l[i]
                    hit_stop = (adverse - p_stop) * p_side <= 0
                    hit_target = (favorable - p_target) * p_side >= 0
                    at_open = fill_px == o[i]
                    po["_ambiguous"] = bool(
                        (hit_stop and hit_target)
                        or (not at_open and p_style == "STOP" and hit_stop and (c[i] - p_stop) * p_side > 0)
                        or (not at_open and p_style == "LIMIT" and hit_target and (c[i] - p_target) * p_side < 0)
                    )

                    if (p_side > 0 and l[i] <= p_stop) or (p_side < 0 and h[i] >= p_stop):
                        finalize_trade(po, i, p_stop, -1.0, "STOP_LOSS", same_bar_stop=True)
                    elif (p_side > 0 and c[i] >= p_target) or (p_side < 0 and c[i] <= p_target):
                        r_hit = ((p_target - fill_px) * p_side) / eff_risk
                        finalize_trade(po, i, p_target, r_hit, "TARGET_HIT")
                    else:
                        active_positions.append({
                            **po,
                            "curStop": p_stop,
                            "tranches": [{"size": 1.0, "entry": fill_px}],
                            "realizedR": 0.0,
                            "scaledOut": False,
                            "beMoved": False,
                            "peakR": 0.0,
                            "peakEx": h[i] if p_side > 0 else l[i],
                            "pbExtreme": None,
                            "inPb": False,
                            "trailEvent": None,
                            "midHoldEvent": None,
                            "scaleOutEvent": None,
                            "maxHold": max_hold_swing if po["tradeStyle"] == "SWING" else max_hold_scalp,
                        })
                else:
                    if pending_order is None or i >= po["validUntil"]:
                        pending_order = None
                    else:
                        tgt_touched = (p_side > 0 and h[i] >= p_target) or (p_side < 0 and l[i] <= p_target)
                        stop_broken = (p_side > 0 and c[i] < p_stop) or (p_side < 0 and c[i] > p_stop)
                        b_rng = max(1e-9, h[i] - l[i])
                        b_bp = abs(c[i] - o[i]) / b_rng
                        b_cp = (c[i] - l[i]) / b_rng
                        opp_strong = (
                            (p_side > 0 and c[i] < o[i] and b_bp >= 0.55 and b_cp <= 0.25)
                            or (p_side < 0 and c[i] > o[i] and b_bp >= 0.55 and b_cp >= 0.75)
                        )
                        chased_away = abs(c[i] - po["plannedEntry"]) > 2.20 * a
                        if tgt_touched or stop_broken or (p_style == "LIMIT" and (chased_away or opp_strong)):
                            pending_order = None

        # ---------------------------------------------------------------------
        # Store resolution separately from information available at placement.
        if pending_order is None and plans and "resolvedIdx" not in plans[-1]:
            plans[-1]["resolvedIdx"] = i
            plans[-1]["filled"] = po.get("entryIdx") == i

        # PHASE B: Manage Active Position(s) on bar i
        # ---------------------------------------------------------------------
        surviving_positions: list[dict[str, Any]] = []
        for pos in active_positions:
            p_side = pos["side"]
            e_idx = pos["entryIdx"]
            if e_idx == i:
                # Entry bar already checked stop/target conservatively in Phase A; never trail/BE/TP1 on fill bar!
                surviving_positions.append(pos)
                continue
            e_px = pos["entryPx"]
            risk = pos["risk"]
            cur_stop = pos["curStop"]
            p_target = pos["targetPx"]
            last_limit = e_idx + pos["maxHold"]

            def calc_total_r(px_val: float, _pos: dict[str, Any] = pos, _side: int = p_side, _risk: float = risk) -> float:
                open_r = sum(tr["size"] * (((px_val - tr["entry"]) * _side) / _risk) for tr in _pos["tranches"])
                return _pos["realizedR"] + open_r

            # Opening prints precede intrabar extremes. Protective stops can slip.
            if (o[i] - p_target) * p_side >= 0:
                finalize_trade(pos, i, o[i], calc_total_r(o[i]), "TARGET_HIT")
                continue
            if (o[i] - cur_stop) * p_side > 0 and l[i] <= min(cur_stop, p_target) and h[i] >= max(cur_stop, p_target):
                pos["_ambiguous"] = True
            # 1. Stop first if both levels trade and sequence is unknown.
            if (p_side > 0 and l[i] <= cur_stop) or (p_side < 0 and h[i] >= cur_stop):
                stop_fill = o[i] if (o[i] - cur_stop) * p_side < 0 else cur_stop
                r_val = calc_total_r(stop_fill)
                out = "TRAIL_WIN" if r_val > 0.10 else ("BE" if r_val >= -0.08 else "STOP_LOSS")
                finalize_trade(pos, i, stop_fill, r_val, out)
                continue

            # 2. Target Hit Check
            if (p_side > 0 and h[i] >= p_target) or (p_side < 0 and l[i] <= p_target):
                r_val = calc_total_r(p_target)
                finalize_trade(pos, i, p_target, r_val, "TARGET_HIT")
                continue

            # 3. Planned TP1 Scale-Out (50% @ 1.0R -> lock +0.14R BE stop)
            tp1_px = pos.get("tp1Px")
            if use_tp1 and tp1_px is not None and not pos["scaledOut"] and i < last_limit:
                if (p_side > 0 and h[i] >= tp1_px) or (p_side < 0 and l[i] <= tp1_px):
                    close_sz = 0.5
                    locked_r = close_sz * (((tp1_px - e_px) * p_side) / risk)
                    pos["realizedR"] += locked_r
                    pos["tranches"][0]["size"] -= close_sz
                    if p_side > 0:
                        be_c = round(max(cur_stop, e_px + be_lock_r * risk), digits)
                    else:
                        be_c = round(min(cur_stop, e_px - be_lock_r * risk), digits)
                    pos["curStop"] = be_c
                    pos["scaledOut"] = True
                    pos["beMoved"] = True
                    tb = pos.get("tp1Basis") or "第一结构目标"
                    pos["scaleOutEvent"] = {
                        "idx": i,
                        "price": round(tp1_px, digits),
                        "pct": 50,
                        "closeSize": close_sz,
                        "lockedR": round(locked_r, 2),
                        "newStopPx": be_c,
                        "basis": f"计划分批 · 先平 50% 锁利（{tb}）",
                        "note": f"触及第一目标 {fmt_px(tp1_px, digits)}（{tb}），平半仓实现 +{locked_r:.2f}R，余仓止损调整至 {fmt_px(be_c, digits)}。",
                    }
                    surviving_positions.append(pos)
                    continue

            cur_r_base = ((c[i] - e_px) * p_side) / risk
            bar_peak_r = ((h[i] - e_px) / risk) if p_side > 0 else ((e_px - l[i]) / risk)
            if bar_peak_r > pos["peakR"]:
                pos["peakR"] = bar_peak_r

            # 4. Break-Even + Profit Lock when MFE hits be_trig_r (0.80R -> +0.14R)
            if be_trig_r is not None and not pos["scaledOut"]:
                if (p_side > 0 and h[i] >= e_px + be_trig_r * risk) or (p_side < 0 and l[i] <= e_px - be_trig_r * risk):
                    moved = False
                    if p_side > 0 and cur_stop < e_px:
                        new_be = grid(e_px + be_lock_r * risk, -1)
                        cur_stop = max(cur_stop, new_be)
                        moved = True
                    elif p_side < 0 and cur_stop > e_px:
                        new_be = grid(e_px - be_lock_r * risk, 1)
                        cur_stop = min(cur_stop, new_be)
                        moved = True
                    if moved and (c[i] - cur_stop) * p_side > 0:
                        pos["curStop"] = cur_stop
                        if not pos["beMoved"]:
                            pos["beMovedBar"] = i
                        pos["beMoved"] = True
                        if pos["trailEvent"] is None:
                            pos["trailEvent"] = {
                                "idx": i,
                                "newStopPx": cur_stop,
                                "note": f"浮盈达到 +{be_trig_r:.2f}R，将止损调整至 {fmt_px(cur_stop, digits)}。",
                            }

            # 5. Mid-Hold Patience Note
            if pos["midHoldEvent"] is None and not pos["scaledOut"] and e_idx + 2 <= i <= e_idx + 6 and -0.65 <= cur_r_base <= -0.18:
                pos["midHoldEvent"] = {
                    "idx": i,
                    "note": pick_variant(f"mhb_{e_idx}_{i}", [
                        "价格回撤，尚未触及结构止损。继续观察入场逻辑是否成立。",
                        "没有立刻拉开空间，允许正常回测节奏，不凭情绪提前乱动计划。",
                    ]),
                }

            # 6. Post-TP1 Causal HL / LH Structural Trailing Stop
            if use_hl_lh and pos["scaledOut"]:
                if p_side > 0:
                    if l[i] < l[i - 1] or c[i] < o[i]:
                        pos["inPb"] = True
                        pos["pbExtreme"] = l[i] if pos["pbExtreme"] is None else min(pos["pbExtreme"], l[i])
                    elif pos["inPb"] and c[i] > o[i] and h[i] > pos["peakEx"]:
                        if pos["pbExtreme"] is not None:
                            new_st = round(max(cur_stop, pos["pbExtreme"] - 0.12 * a), digits)
                            if new_st > cur_stop + 0.05 * risk and new_st < c[i] - 0.12 * a:
                                pos["curStop"] = new_st
                                pos["beMoved"] = True
                                pos["trailEvent"] = {
                                    "idx": i,
                                    "newStopPx": new_st,
                                    "note": f"回调低点抬高（HL），余仓止损上移至 {fmt_px(new_st, digits)}。",
                                }
                        pos["inPb"] = False
                        pos["pbExtreme"] = None
                    if h[i] > pos["peakEx"]:
                        pos["peakEx"] = h[i]
                else:
                    if h[i] > h[i - 1] or c[i] > o[i]:
                        pos["inPb"] = True
                        pos["pbExtreme"] = h[i] if pos["pbExtreme"] is None else max(pos["pbExtreme"], h[i])
                    elif pos["inPb"] and c[i] < o[i] and l[i] < pos["peakEx"]:
                        if pos["pbExtreme"] is not None:
                            new_st = round(min(cur_stop, pos["pbExtreme"] + 0.12 * a), digits)
                            if new_st < cur_stop - 0.05 * risk and new_st > c[i] + 0.12 * a:
                                pos["curStop"] = new_st
                                pos["beMoved"] = True
                                pos["trailEvent"] = {
                                    "idx": i,
                                    "newStopPx": new_st,
                                    "note": f"反弹高点降低（LH），余仓止损下移至 {fmt_px(new_st, digits)}。",
                                }
                        pos["inPb"] = False
                        pos["pbExtreme"] = None
                    if l[i] < pos["peakEx"]:
                        pos["peakEx"] = l[i]

            # 7. Premise Invalidation Exit (2 strong consecutive opposing trend bars while <= -0.45R)
            if enable_prem and not pos["scaledOut"] and i >= e_idx + 2:
                r0 = max(1e-9, h[i] - l[i])
                r1 = max(1e-9, h[i - 1] - l[i - 1])
                if p_side > 0:
                    if (
                        c[i] < o[i] and c[i - 1] < o[i - 1]
                        and (o[i] - c[i]) / r0 >= 0.58 and (o[i - 1] - c[i - 1]) / r1 >= 0.50
                        and cur_r_base <= -0.45
                    ):
                        r_val = calc_total_r(c[i])
                        finalize_trade(pos, i, c[i], r_val, "PREMISE_EXIT")
                        continue
                else:
                    if (
                        c[i] > o[i] and c[i - 1] > o[i - 1]
                        and (c[i] - o[i]) / r0 >= 0.58 and (c[i - 1] - o[i - 1]) / r1 >= 0.50
                        and cur_r_base <= -0.45
                    ):
                        r_val = calc_total_r(c[i])
                        finalize_trade(pos, i, c[i], r_val, "PREMISE_EXIT")
                        continue

            # 8. Intraday Stale-Momentum Exit (frees capital & preserves expectancy!)
            stale_th = None if not is_intra else (stale_lim_intra if pos["orderStyle"] == "LIMIT" else stale_stop_intra)
            if stale_th is not None and not pos["scaledOut"] and (i - e_idx) >= stale_th:
                if cur_r_base < 0.22:
                    r_val = calc_total_r(c[i])
                    finalize_trade(pos, i, c[i], r_val, "TIME_EXIT")
                    continue

            # 9. Time Exit (or end of series)
            if i >= last_limit:
                r_val = calc_total_r(c[i])
                finalize_trade(pos, i, c[i], r_val, "TIME_EXIT")
                continue

            surviving_positions.append(pos)

        active_positions = surviving_positions

        # Check whether we can evaluate a new causal setup at bar i close
        can_eval_new = False
        if pending_order is None:
            if not active_positions:
                can_eval_new = (i >= last_exit_idx + cooldown_bars)
            elif (
                enable_be_rth_reentry and is_rth and is_intra
                and len(active_positions) == 1
                and active_positions[0]["beMoved"]
                and active_positions[0].get("beMovedBar", i) < i
                and active_positions[0]["entryIdx"] < i
            ):
                can_eval_new = True

        # ---------------------------------------------------------------------
        # PHASE C: Evaluate All Causal Dual-Order Candidates at bar i close
        # ---------------------------------------------------------------------
        if reg[i] == 9:
            if can_eval_new and i >= 1 and reg[i - 1] != 9:
                add_causal_skip(i, 1 if ai[i] >= 0 else -1, "TR_EDGE_BLSHS", c[i], "铁丝网区间观望", "均线旁窄幅多根重叠，处于铁丝网停手区")
            continue

        rng = max(1e-9, h[i] - l[i])
        bp = abs(c[i] - o[i]) / rng
        cp = (c[i] - l[i]) / rng
        is_bull = c[i] > o[i]
        is_bear = c[i] < o[i]
        dist_e = (c[i] - e20[i]) / a
        e200_slp = (e200[i] - e200[max(0, i - 25)]) / a
        strong_macro_bull = is_swing_tf or (
            e20[i] > e200[i] + 0.45 * a and c[i] > e200[i] + 0.60 * a and e200_slp > 0.38
        )

        evs = feat["ev_by_bar"].get(i, [])
        ek = {e["kind"]: e for e in evs}
        og = feat["open_gaps_at"][i]
        sw_hi = feat["known_sw_hi_at"][i]
        sw_lo = feat["known_sw_lo_at"][i]
        tr_box = feat["tr_box_at"][i]
        mag = feat["magnet_at"][i]
        fr = fr_atr * a

        tr_lim_box = float(cfg.get("tr_limit_min_box_atr", 2.4))
        add_out_rev = bool(cfg.get("add_outside_rev", True))
        add_ii_bo = bool(cfg.get("add_ii_bo", True))
        locked_bo, confirmed_box = discretion_gates[i]

        strong_sig_now = (is_swing_tf or "H2_L2_PB" in ek) and (
            (bp >= 0.65 and ((ai[i] == 1 and cp >= 0.80) or (ai[i] == -1 and cp <= 0.20)))
            or "H2_L2_PB" in ek
        )
        no_bull_knife = not (reg[i] in (-1, -2) and feat["ema_slope10"][i] < -0.16 and dist_e < -1.00)
        no_bear_knife = not (reg[i] in (1, 2) and feat["ema_slope10"][i] > 0.16 and dist_e > 1.00)

        valid_candidates: list[dict[str, Any]] = []
        seen_cand_keys: set[tuple[Any, ...]] = set()
        rejected_items: list[dict[str, Any]] = []
        seen_reject_keys: set[tuple[Any, ...]] = set()

        def record_rejection(r_setup: str, r_side: int, r_px: float, reason: str, detail: str) -> None:
            r_label = (
                "双底二次测试" if r_setup == "DB_DT_TEST" and r_side > 0
                else "双顶二次测试" if r_setup == "DB_DT_TEST" and r_side < 0
                else SETUP_LABELS[r_setup]
            )
            rkey = (r_setup, r_side, reason)
            if rkey not in seen_reject_keys:
                seen_reject_keys.add(rkey)
                rejected_items.append({
                    "setup": r_setup,
                    "label": r_label,
                    "side": r_side,
                    "price": r_px,
                    "reason": reason,
                    "detail": detail,
                })

        def propose(
            c_setup: str,
            c_side: int,
            c_order_style: str,
            c_trade_style: str,
            c_focus_kind: str,
            *,
            planned_entry: float = 0.0,
            lim_desc: str = "",
            custom_target: float | None = None,
            custom_basis: str | None = None,
            gap_anchor: dict[str, Any] | None = None,
            db_dt_info: tuple[int, float, int, float] | None = None,
            bo_origin_stop: float | None = None,
            explicit_stop_px: float | None = None,
            explicit_stop_basis: str | None = None,
            explicit_stop_desc: str | None = None,
            min_risk_atr: float = 0.72,
            max_risk_atr: float = 2.40,
            custom_valid_bars: int | None = None,
            origin_floor: float | None = None,
            origin_ceil: float | None = None,
        ) -> None:
            gate_veto = check_discretion_gate(locked_bo, confirmed_box, c_side, c_setup, c_order_style)
            if gate_veto is not None:
                record_rejection(c_setup, c_side, c[i], gate_veto[0], gate_veto[1])
                return

            trig_px = 0.0
            if c_order_style == "STOP":
                trig_px = grid((h[i] if c_side > 0 else l[i]) + c_side * max(tick, 0.02 * a), c_side)
                resolved_entry = trig_px
            elif c_order_style == "LIMIT":
                resolved_entry = grid(planned_entry, -c_side)
            else:
                resolved_entry = round(c[i], digits)

            stop_px = 0.0
            stop_basis = ""
            stop_reason = ""
            stop_short_desc = ""

            if explicit_stop_px is not None:
                stop_px = grid(explicit_stop_px, -c_side)
                stop_basis = explicit_stop_basis or "计划 · 结构极值外止损"
                stop_short_desc = explicit_stop_desc or "结构极值止损"
                stop_reason = f"止损设在关键结构外侧的 {fmt_px(stop_px, digits)}。若入场逻辑提前失效，按离场规则处理。"
                if c_order_style == "STOP":
                    r_chk = (resolved_entry - stop_px) * c_side
                    if not (min_risk_atr * a <= r_chk <= max_risk_atr * a):
                        record_rejection(c_setup, c_side, resolved_entry, "止损距离不适", "结构止损过宽或过窄，超出该形态可承受的风险区间")
                        return
            elif c_order_style == "LIMIT":
                sw_start = max(0, i - 8)
                bo_start = max(0, i - 4)
                if c_side > 0:
                    sw_idx = min(range(sw_start, i + 1), key=lambda k: l[k])
                    sw_stop = round(l[sw_idx] - tick_buf, digits)
                    bo4_stop = round(min(l[bo_start : i + 1]) - 0.25 * a, digits)
                    if lim_stop_mode == "SWING" and 0.65 * a <= resolved_entry - sw_stop <= 2.40 * a:
                        stop_px = sw_stop
                        stop_basis = "计划 · 左侧结构低点外"
                        stop_short_desc = "结构低点止损"
                    elif lim_stop_mode == "BO_ORIGIN" and 0.60 * a <= resolved_entry - bo4_stop <= 2.25 * a:
                        stop_px = bo4_stop
                        stop_basis = "计划 · 脉冲起点低点外"
                        stop_short_desc = "脉冲起点止损"
                    elif bo_origin_stop is not None and 0.55 * a <= resolved_entry - bo_origin_stop <= 3.60 * a:
                        stop_px = round(bo_origin_stop, digits)
                        stop_basis = "计划 · 突破结构止损"
                        stop_short_desc = "突破结构止损"
                    else:
                        stop_px = round(resolved_entry - pb_stop_atr * a, digits)
                        stop_basis = "计划 · 限价结构止损"
                        stop_short_desc = "结构止损"
                else:
                    sw_idx = max(range(sw_start, i + 1), key=lambda k: h[k])
                    sw_stop = round(h[sw_idx] + tick_buf, digits)
                    bo4_stop = round(max(h[bo_start : i + 1]) + 0.25 * a, digits)
                    if lim_stop_mode == "SWING" and 0.65 * a <= sw_stop - resolved_entry <= 2.40 * a:
                        stop_px = sw_stop
                        stop_basis = "计划 · 左侧结构高点外"
                        stop_short_desc = "结构高点止损"
                    elif lim_stop_mode == "BO_ORIGIN" and 0.60 * a <= bo4_stop - resolved_entry <= 2.25 * a:
                        stop_px = bo4_stop
                        stop_basis = "计划 · 脉冲起点高点外"
                        stop_short_desc = "脉冲起点止损"
                    elif bo_origin_stop is not None and 0.55 * a <= bo_origin_stop - resolved_entry <= 3.60 * a:
                        stop_px = round(bo_origin_stop, digits)
                        stop_basis = "计划 · 突破结构止损"
                        stop_short_desc = "突破结构止损"
                    else:
                        stop_px = round(resolved_entry + pb_stop_atr * a, digits)
                        stop_basis = "计划 · 限价结构止损"
                        stop_short_desc = "结构止损"
                stop_px = grid(stop_px, -c_side)
                stop_reason = f"限价单成交后，止损设在 {fmt_px(stop_px, digits)}。"

            planned_risk = round((resolved_entry - stop_px) * c_side, digits)
            if planned_risk < max(step_u, 0.45 * a):
                record_rejection(c_setup, c_side, resolved_entry, "止损距离过窄", "止损落在正常噪音波动范围内，极易被扫出")
                return

            tgt_res = resolve_target_and_mm(
                i, i, c_side, resolved_entry, planned_risk, a, c_setup, c_trade_style,
                custom_target, custom_basis, db_dt_info,
            )
            if tgt_res is None:
                record_rejection(
                    c_setup, c_side, resolved_entry, "盈亏比不足放弃",
                    "到目标价的盈亏比不足，或途中已有日内" + ("阻力位" if c_side > 0 else "支撑位"),
                )
                return

            target_px, target_basis, target_reason, used_mm, tp1_px, tp1_basis = tgt_res
            if tp1_px is not None:
                target_reason = f"{target_reason[:-1]}；结构空间充裕，先在 {fmt_px(tp1_px, digits)}（{tp1_basis}）平半仓，余仓保护价同步上移，第二目标 {fmt_px(target_px, digits)}。"

            cand_key = (c_setup, c_side, c_order_style, resolved_entry, stop_px, target_px)
            if cand_key in seen_cand_keys:
                return
            seen_cand_keys.add(cand_key)

            f_start = max(0, i - (20 if c_focus_kind == "RANGE" else 16))
            focus_range = {
                "startIdx": f_start,
                "endIdx": i,
                "highPx": round(max(h[f_start : i + 1]), digits),
                "lowPx": round(min(l[f_start : i + 1]), digits),
                "kind": c_focus_kind,
                "label": {
                    "TREND": "左侧推进参考段",
                    "CHANNEL": "左侧通道参考段",
                    "RANGE": "左侧震荡箱体",
                    "WEDGE": "左侧楔形/反转段",
                }[c_focus_kind],
                "criteria": compute_focus_criteria(b, f_start, i, c_focus_kind, c_side, gap_anchor["price"] if gap_anchor else None),
            }

            val_bars = custom_valid_bars if custom_valid_bars is not None else (lim_exp if c_order_style == "LIMIT" else 1)
            valid_candidates.append({
                "market": market_id,
                "signalIdx": i,
                "setup": c_setup,
                "tradeStyle": c_trade_style,
                "side": c_side,
                "orderStyle": c_order_style,
                "plannedEntry": resolved_entry,
                "trigPx": trig_px,
                "stopPx": stop_px,
                "targetPx": target_px,
                "risk": planned_risk,
                "tp1Px": tp1_px,
                "tp1Basis": tp1_basis,
                "mmGuide": used_mm,
                "gapAnchor": gap_anchor,
                "focusRange": focus_range,
                "stopBasis": stop_basis,
                "stopReason": stop_reason,
                "stopShortDesc": stop_short_desc,
                "targetBasis": target_basis,
                "targetReason": target_reason,
                "limitLevelDesc": lim_desc,
                "validUntil": i + val_bars,
                "originFloor": origin_floor,
                "originCeil": origin_ceil,
            })

        # -----------------------------------------------------------------
        # 1. BREAKOUT FOLLOW-THROUGH (DIRECT_CLOSE)
        # -----------------------------------------------------------------
        if enable_direct and "BREAKOUT_FT_OK" in ek:
            ev = ek["BREAKOUT_FT_OK"]
            if ev["side"] == 1 and is_bull and bp >= 0.48 and cp >= 0.72 and dist_e <= 2.30 and (is_intra or c[i] > e200[i] - 0.50 * a):
                st = round(min(l[i], l[i - 1]) - 0.35 * a, digits)
                if 0.72 * a <= c[i] - st <= 2.80 * a:
                    propose(
                        "BO_FOLLOW_THROUGH", 1, "DIRECT_CLOSE", "SWING", "TREND",
                        planned_entry=round(c[i], digits),
                        explicit_stop_px=st,
                        explicit_stop_basis="计划 · 跟进组合极值低点外",
                        explicit_stop_desc="跟进低点止损",
                    )
            elif ev["side"] == -1 and is_bear and bp >= 0.48 and cp <= 0.28 and dist_e >= -2.30 and (is_intra or c[i] < e200[i] + 0.50 * a):
                st = round(max(h[i], h[i - 1]) + 0.35 * a, digits)
                if 0.72 * a <= st - c[i] <= 2.80 * a:
                    propose(
                        "BO_FOLLOW_THROUGH", -1, "DIRECT_CLOSE", "SWING", "TREND",
                        planned_entry=round(c[i], digits),
                        explicit_stop_px=st,
                        explicit_stop_basis="计划 · 跟进组合极值高点外",
                        explicit_stop_desc="跟进高点止损",
                    )

        # -----------------------------------------------------------------
        # 2. H1_L1_SCALP LIMIT (50% Pullback of Fresh 2-Bar Strong Impulse Spike)
        # -----------------------------------------------------------------
        if enable_limit:
            if ai[i] == 1 and is_bull and c[i - 1] > o[i - 1] and (c[i] - o[i - 1]) >= 1.50 * a and dist_e <= 2.35 and (not is_intra or reg[i] in (1, 2, 3)):
                sp_lo = min(l[i], l[i - 1])
                mid50 = 0.5 * (sp_lo + h[i])
                if mid50 < c[i] - 0.10 * a:
                    pe = round(mid50, digits)
                    propose(
                        "H1_L1_SCALP", 1, "LIMIT", "SWING", "TREND",
                        planned_entry=pe,
                        lim_desc=f"双K强脉冲 50% 回踩位 {fmt_px(mid50, digits)}",
                        bo_origin_stop=min(sp_lo - 0.25 * a, pe - pb_stop_atr * 0.91 * a),
                        origin_floor=sp_lo,
                    )
            elif ai[i] == -1 and is_bear and c[i - 1] < o[i - 1] and (o[i - 1] - c[i]) >= 1.55 * a and dist_e >= -2.35 and c[i] < e200[i] + (0.40 * a if is_intra else 0.0) and (not is_intra or reg[i] in (-1, -2, -3)):
                sp_hi = max(h[i], h[i - 1])
                mid50 = 0.5 * (sp_hi + l[i])
                if mid50 > c[i] + 0.10 * a:
                    pe = round(mid50, digits)
                    propose(
                        "H1_L1_SCALP", -1, "LIMIT", "SWING", "TREND",
                        planned_entry=pe,
                        lim_desc=f"双K强脉冲 50% 反抽位 {fmt_px(mid50, digits)}",
                        bo_origin_stop=max(sp_hi + 0.25 * a, pe + pb_stop_atr * 0.91 * a),
                        origin_ceil=sp_hi,
                    )

        # -----------------------------------------------------------------
        # 3. WITH-TREND LIMIT PULLBACKS (GAP_HOLD, BO_PULLBACK, MICRO_CH_PB, TWENTY_GB, EMA_BOUNCE)
        # -----------------------------------------------------------------
        if enable_limit:
            bg = next((g for g in reversed(og) if g["side"] == 1 and g["closedIdx"] is None and i - g["createdIdx"] <= 8), None)
            if bg and strong_macro_bull and ai[i] == 1 and reg[i] in (2, 3) and feat["ema_slope10"][i] > 0.12 and not (is_bear and bp >= 0.55):
                lim_cand = round(bg["level"] + fr, digits)
                if lim_cand < c[i] and c[i] - lim_cand <= 1.25 * a and not (strong_sig_now and c[i] - lim_cand > 0.45 * a):
                    gi = bg["createdIdx"]
                    ol = min(l[max(0, gi - 3) : gi + 1])
                    propose(
                        "GAP_HOLD", 1, "LIMIT", "SWING", "TREND",
                        planned_entry=lim_cand,
                        lim_desc=f"未补突破缺口 {fmt_px(bg['level'], digits)}",
                        gap_anchor={"idx": gi, "price": bg["level"]},
                        bo_origin_stop=min(ol - 0.25 * a, lim_cand - pb_stop_atr * a),
                        origin_floor=ol,
                    )
            sg = next((g for g in reversed(og) if g["side"] == -1 and g["closedIdx"] is None and i - g["createdIdx"] <= 9), None)
            if sg and is_intra and ai[i] == -1 and reg[i] in (-2, -3) and feat["ema_slope10"][i] < -0.16 and feat["below_ema12"][i] >= 7 and (is_rth or e200_slp < -0.05) and not (is_bull and bp >= 0.55):
                lim_cand = round(sg["level"] - fr, digits)
                if lim_cand > c[i] and lim_cand - c[i] <= 1.25 * a and not (strong_sig_now and lim_cand - c[i] > 0.45 * a):
                    gi = sg["createdIdx"]
                    oh = max(h[max(0, gi - 3) : gi + 1])
                    propose(
                        "GAP_HOLD", -1, "LIMIT", "SWING", "TREND",
                        planned_entry=lim_cand,
                        lim_desc=f"未补跌破缺口 {fmt_px(sg['level'], digits)}",
                        gap_anchor={"idx": gi, "price": sg["level"]},
                        bo_origin_stop=max(oh + 0.25 * a, lim_cand + pb_stop_atr * a),
                        origin_ceil=oh,
                    )

            if strong_macro_bull and feat["bo_up_meta"][i] is not None and ai[i] == 1 and reg[i] in (2, 3) and feat["ema_slope10"][i] > 0.14:
                bi, lv, ol = feat["bo_up_meta"][i]
                if (c[bi] - lv) >= 0.30 * a and (c[bi] - o[bi]) >= 0.85 * a and i - bi <= 4 and lv < c[i] and c[i] - lv <= 1.20 * a:
                    lim_cand = round(lv + fr, digits)
                    if not (strong_sig_now and c[i] - lim_cand > 0.45 * a):
                        propose(
                            "BO_PULLBACK", 1, "LIMIT", "SWING", "TREND",
                            planned_entry=lim_cand,
                            lim_desc=f"前有效突破位 {fmt_px(lv, digits)}",
                            bo_origin_stop=min(ol - 0.20 * a, lim_cand - pb_stop_atr * a),
                            origin_floor=ol,
                        )
            elif is_intra and feat["bo_dn_meta"][i] is not None and ai[i] == -1 and reg[i] in (-2, -3) and feat["ema_slope10"][i] < -0.14 and not (is_bull and bp >= 0.55):
                bi, lv, oh = feat["bo_dn_meta"][i]
                if (lv - c[bi]) >= 0.28 * a and (o[bi] - c[bi]) >= 0.80 * a and i - bi <= 6 and lv > c[i] and lv - c[i] <= 1.25 * a:
                    lim_cand = round(lv - fr, digits)
                    if not (strong_sig_now and lim_cand - c[i] > 0.45 * a):
                        propose(
                            "BO_PULLBACK", -1, "LIMIT", "SWING", "TREND",
                            planned_entry=lim_cand,
                            lim_desc=f"前有效跌破位 {fmt_px(lv, digits)}",
                            bo_origin_stop=max(oh + 0.25 * a, lim_cand + pb_stop_atr * a),
                            origin_ceil=oh,
                        )

            if is_swing_tf and feat["bull_mc"][i] >= 3 and ai[i] == 1 and reg[i] in (2, 3) and dist_e <= 2.20 and not (is_bear and bp >= 0.55):
                lim_cand = round(l[i] + 0.04 * a, digits)
                if lim_cand < c[i] and 0.28 * a <= c[i] - lim_cand <= 1.25 * a:
                    st = round(min(l[max(0, i - 4) : i + 1]) - 0.50 * a, digits)
                    if lim_cand - st >= 0.80 * a:
                        propose(
                            "MICRO_CH_PB", 1, "LIMIT", "SCALP", "TREND",
                            planned_entry=lim_cand,
                            lim_desc=f"紧密多头微通道前低 {fmt_px(l[i], digits)}",
                            bo_origin_stop=st,
                            origin_floor=lim_cand - 1.40 * a,
                            custom_valid_bars=1,
                        )

            if feat["up_run"][i] >= 20 and feat["ema_slope10"][i] > 0.14 and not (is_bear and bp >= 0.55):
                lim_cand = round(e20[i] + fr, digits)
                if lim_cand < c[i] and c[i] - lim_cand <= 1.00 * a:
                    propose(
                        "TWENTY_GB", 1, "LIMIT", "SCALP", "TREND",
                        planned_entry=lim_cand,
                        lim_desc=f"20GB 上升均线 {fmt_px(e20[i], digits)}",
                        bo_origin_stop=lim_cand - (pb_stop_atr + 0.10) * a,
                        origin_floor=lim_cand - 1.40 * a,
                    )
            elif feat["dn_run"][i] >= 20 and feat["ema_slope10"][i] < -0.14 and not (is_bull and bp >= 0.55):
                lim_cand = round(e20[i] - fr, digits)
                if lim_cand > c[i] and lim_cand - c[i] <= 1.00 * a:
                    propose(
                        "TWENTY_GB", -1, "LIMIT", "SCALP", "TREND",
                        planned_entry=lim_cand,
                        lim_desc=f"20GB 下降均线 {fmt_px(e20[i], digits)}",
                        bo_origin_stop=lim_cand + (pb_stop_atr + 0.10) * a,
                        origin_ceil=lim_cand + 1.40 * a,
                    )

            h1_stop_ready = is_intra and is_bull and bp >= 0.44 and cp >= 0.70 and l[i] <= e20[i] + 1.15 * a and (l[i] < l[i - 1] or c[i - 1] < o[i - 1])
            if (not h1_stop_ready) and strong_macro_bull and ai[i] == 1 and reg[i] in ((1, 2, 3) if is_intra else (2, 3)) and feat["above_ema12"][i] >= (9 if reg[i] == 1 else 7) and feat["ema_slope10"][i] > (0.20 if reg[i] == 1 else 0.16) and not (is_bear and bp >= 0.55):
                lim_cand = round(e20[i] + max(fr, 0.10 * a), digits)
                if 0.08 * a <= c[i] - lim_cand <= 0.90 * a and (is_bull or bp < 0.42):
                    propose(
                        "EMA_BOUNCE", 1, "LIMIT", "SCALP", "CHANNEL",
                        planned_entry=lim_cand,
                        lim_desc=f"20 EMA 承接位 {fmt_px(e20[i], digits)}",
                        bo_origin_stop=lim_cand - (pb_stop_atr + 0.20) * a,
                        origin_floor=lim_cand - 1.50 * a,
                    )
            elif ai[i] == -1 and reg[i] in ((-1, -2, -3) if is_intra else (-2, -3)) and feat["below_ema12"][i] >= (8 if reg[i] == -1 else 7) and feat["ema_slope10"][i] < (-0.20 if reg[i] == -1 else -0.16) and (is_intra or c[i] < e200[i]) and not (is_bull and bp >= 0.55):
                lim_cand = round(e20[i] - max(fr, 0.10 * a), digits)
                if 0.08 * a <= lim_cand - c[i] <= 0.90 * a and (is_bear or bp < 0.42):
                    propose(
                        "EMA_BOUNCE", -1, "LIMIT", "SCALP", "CHANNEL",
                        planned_entry=lim_cand,
                        lim_desc=f"20 EMA 压制位 {fmt_px(e20[i], digits)}",
                        bo_origin_stop=lim_cand + (pb_stop_atr + 0.20) * a,
                        origin_ceil=lim_cand + 1.50 * a,
                    )

        # -----------------------------------------------------------------
        # 4. TRAP / TWO-BAR REVERSAL 50% LIMIT (Strictly intraday <= 15m)
        # -----------------------------------------------------------------
        if enable_limit and is_intra and ("FAILED_BREAKOUT_TRAP" in ek or "TWO_BAR_REVERSAL" in ek) and rng >= 0.80 * a:
            ev = ek.get("FAILED_BREAKOUT_TRAP") or ek["TWO_BAR_REVERSAL"]
            is_t = ("FAILED_BREAKOUT_TRAP" in ek) and (reg[i] == 0)
            rev_stop_better = (
                (("REVERSAL_BAR" in ek) and bp >= 0.55 and ((ev["side"] == 1 and cp >= 0.80) or (ev["side"] == -1 and cp <= 0.20)))
                or (bp >= 0.68 and ((ev["side"] == 1 and cp >= 0.85) or (ev["side"] == -1 and cp <= 0.15)))
            )
            if not rev_stop_better and ev["side"] == 1 and is_bull and bp >= 0.42 and cp >= 0.65 and reg[i] not in (-2, -3):
                lim_cand = round(0.5 * (h[i] + l[i]), digits)
                st = round(min(l[i], l[i - 1]) - 0.25 * a, digits)
                if 0.65 * a <= lim_cand - st <= 2.30 * a:
                    propose(
                        "TR_EDGE_BLSHS" if is_t else "TWO_BAR_REV", 1, "LIMIT",
                        "SWING" if reg[i] != 0 else "SCALP",
                        "RANGE" if is_t else "CHANNEL",
                        planned_entry=lim_cand,
                        lim_desc=f"陷阱/双K反转 50% 回踩位 {fmt_px(lim_cand, digits)}",
                        explicit_stop_px=st,
                        explicit_stop_basis="计划 · 信号组合极值外",
                        explicit_stop_desc="反转结构低点止损",
                        origin_floor=st,
                    )
            elif not rev_stop_better and ev["side"] == -1 and is_bear and bp >= 0.42 and cp <= 0.35 and reg[i] not in (2, 3):
                lim_cand = round(0.5 * (h[i] + l[i]), digits)
                st = round(max(h[i], h[i - 1]) + 0.25 * a, digits)
                if 0.65 * a <= st - lim_cand <= 2.30 * a:
                    propose(
                        "TR_EDGE_BLSHS" if is_t else "TWO_BAR_REV", -1, "LIMIT",
                        "SWING" if reg[i] != 0 else "SCALP",
                        "RANGE" if is_t else "CHANNEL",
                        planned_entry=lim_cand,
                        lim_desc=f"陷阱/双K反转 50% 反抽位 {fmt_px(lim_cand, digits)}",
                        explicit_stop_px=st,
                        explicit_stop_basis="计划 · 信号组合极值外",
                        explicit_stop_desc="反转结构高点止损",
                        origin_ceil=st,
                    )

        # -----------------------------------------------------------------
        # 5. TRADING RANGE BLSHS LIMIT (Wide Flat Intraday Box -> Midpoint)
        # -----------------------------------------------------------------
        mid_box_skip = False
        if is_intra and tr_box is not None and reg[i] == 0:
            span = tr_box["h"]
            pos_r = (c[i] - tr_box["lo"]) / max(1e-9, span)
            if enable_limit and span >= (1.95 if is_rth else tr_lim_box) * a and abs(feat["ema_slope10"][i]) < (0.12 if is_rth else 0.08) and feat["overlap8"][i] >= (0.38 if is_rth else 0.44):
                mid_px = tr_box["mid"]
                if tr_box["hi"] - fr > c[i] >= mid_px and not (is_bull and bp >= 0.60):
                    propose(
                        "TR_EDGE_BLSHS", -1, "LIMIT", "SCALP", "RANGE",
                        planned_entry=round(tr_box["hi"] - fr, digits),
                        lim_desc=f"震荡箱体上沿 {fmt_px(tr_box['hi'], digits)}",
                        explicit_stop_px=round(tr_box["hi"] + fade_stop_atr * a, digits),
                        explicit_stop_basis="计划 · 箱体上沿扫损缓冲",
                        explicit_stop_desc="上沿外止损",
                        origin_ceil=tr_box["hi"] + 0.50 * a,
                        custom_target=mid_px,
                        custom_basis="计划 · 震荡箱体中轴",
                        custom_valid_bars=1,
                    )
                elif tr_box["lo"] + fr < c[i] <= mid_px and not (is_bear and bp >= 0.60):
                    propose(
                        "TR_EDGE_BLSHS", 1, "LIMIT", "SCALP", "RANGE",
                        planned_entry=round(tr_box["lo"] + fr, digits),
                        lim_desc=f"震荡箱体下沿 {fmt_px(tr_box['lo'], digits)}",
                        explicit_stop_px=round(tr_box["lo"] - fade_stop_atr * a, digits),
                        explicit_stop_basis="计划 · 箱体下沿扫损缓冲",
                        explicit_stop_desc="下沿外止损",
                        origin_floor=tr_box["lo"] - 0.50 * a,
                        custom_target=mid_px,
                        custom_basis="计划 · 震荡箱体中轴",
                        custom_valid_bars=1,
                    )
            if 0.35 <= pos_r <= 0.65 and (is_bull or is_bear):
                mid_box_skip = True

        # -----------------------------------------------------------------
        # 6. WEDGE_REV STOP (Zero-Lag Real-Time 3rd Push)
        # -----------------------------------------------------------------
        if enable_stop:
            w_bear = detect_realtime_wedge(i, -1, b, sw_hi, sw_lo, a)
            w_bull = detect_realtime_wedge(i, 1, b, sw_hi, sw_lo, a)
            if w_bear and is_bear and bp >= 0.34 and cp <= 0.40 and (is_intra or c[i] < e200[i] + 1.00 * a):
                propose(
                    "WEDGE_REV", -1, "STOP", "SWING", "WEDGE",
                    explicit_stop_px=round(max(h[max(0, i - 4) : i + 1]) + 0.25 * a, digits),
                    explicit_stop_basis="计划 · 楔形三推高点外",
                    explicit_stop_desc="楔形高点止损",
                    max_risk_atr=2.50,
                )
            elif w_bull and is_swing_tf and is_bull and bp >= 0.34 and cp >= 0.60:
                propose(
                    "WEDGE_REV", 1, "STOP", "SWING", "WEDGE",
                    explicit_stop_px=round(min(l[max(0, i - 4) : i + 1]) - 0.25 * a, digits),
                    explicit_stop_basis="计划 · 楔形三推低点外",
                    explicit_stop_desc="楔形低点止损",
                    max_risk_atr=2.50,
                )

        # -----------------------------------------------------------------
        # 7. TWO_BAR_REV STOP (REVERSAL_BAR + Intraday Outside Reversal Bar, with no-knife guard)
        # -----------------------------------------------------------------
        if enable_stop and "REVERSAL_BAR" in ek:
            ev = ek["REVERSAL_BAR"]
            if ev["side"] == -1 and no_bear_knife and is_bear and bp >= 0.42 and cp <= 0.32 and reg[i] not in (2, 3) and (is_intra or c[i] < e200[i] - 0.20 * a or (e200_slp < 0.05 and reg[i] <= 0)):
                propose(
                    "TWO_BAR_REV", -1, "STOP", "SWING", "CHANNEL",
                    explicit_stop_px=round(max(h[i], h[i - 1]) + 0.25 * a, digits),
                    explicit_stop_basis="计划 · 双K反转高点外",
                    explicit_stop_desc="反转高点止损",
                    max_risk_atr=2.30,
                )
            elif ev["side"] == 1 and no_bull_knife and is_bull and bp >= 0.40 and cp >= 0.66 and (reg[i] >= 0 if is_intra else reg[i] not in (-2, -3)):
                propose(
                    "TWO_BAR_REV", 1, "STOP", "SWING", "CHANNEL",
                    explicit_stop_px=round(min(l[i], l[i - 1]) - 0.25 * a, digits),
                    explicit_stop_basis="计划 · 双K反转低点外",
                    explicit_stop_desc="反转低点止损",
                )
        if enable_stop and add_out_rev and is_intra and h[i] > h[i - 1] + 0.04 * a and l[i] < l[i - 1] - 0.04 * a:
            if is_bull and no_bull_knife and bp >= 0.55 and cp >= 0.75 and reg[i] >= 0:
                propose(
                    "TWO_BAR_REV", 1, "STOP", "SWING", "CHANNEL",
                    explicit_stop_px=round(l[i] - 0.25 * a, digits),
                    explicit_stop_basis="计划 · 外包反转低点外",
                    explicit_stop_desc="外包低点止损",
                    max_risk_atr=2.30,
                )
            elif is_bear and no_bear_knife and bp >= 0.55 and cp <= 0.25 and reg[i] <= 0:
                propose(
                    "TWO_BAR_REV", -1, "STOP", "SWING", "CHANNEL",
                    explicit_stop_px=round(h[i] + 0.25 * a, digits),
                    explicit_stop_basis="计划 · 外包反转高点外",
                    explicit_stop_desc="外包高点止损",
                    max_risk_atr=2.30,
                )

        # -----------------------------------------------------------------
        # 8. M2B / M2S / H1 EMA_BOUNCE STOP
        # -----------------------------------------------------------------
        if enable_stop:
            if ai[i] == 1 and (reg[i] in (2, 3) or (reg[i] == 1 and hc[i] == 2)) and feat["above_ema12"][i] >= (5 if is_intra else 1) and feat["ema_slope10"][i] > 0.08 and l[i] <= e20[i] + 0.85 * a and is_bull and bp >= 0.36 and cp >= 0.65:
                propose(
                    "M2B_PB" if hc[i] == 2 else "EMA_BOUNCE", 1, "STOP", "SWING", "CHANNEL",
                    explicit_stop_px=round(min(l[max(0, i - 6) : i + 1]) - 0.25 * a, digits),
                    explicit_stop_basis="计划 · 均线附近回调低点外",
                    explicit_stop_desc="波段回调低点止损",
                )
            elif ai[i] == -1 and reg[i] in (-1, -2, -3) and lc[i] == 2 and feat["ema_slope10"][i] < -0.10 and feat["below_ema12"][i] >= 6 and (is_intra or c[i] < e200[i] + 0.30 * a) and h[i] >= e20[i] - 0.85 * a and is_bear and bp >= 0.36 and cp <= 0.34:
                propose(
                    "M2S_PB", -1, "STOP", "SWING", "CHANNEL",
                    explicit_stop_px=round(max(h[max(0, i - 6) : i + 1]) + 0.25 * a, digits),
                    explicit_stop_basis="计划 · 均线附近反抽高点外",
                    explicit_stop_desc="波段反抽高点止损",
                )

            if is_intra:
                abv_req = 4 if is_rth else 5
                if ai[i] == 1 and reg[i] in (1, 2, 3) and feat["above_ema12"][i] >= abv_req and feat["ema_slope10"][i] > 0.10 and is_bull and bp >= 0.44 and cp >= 0.70 and l[i] <= e20[i] + 1.15 * a and (l[i] < l[i - 1] or c[i - 1] < o[i - 1]):
                    propose(
                        "EMA_BOUNCE", 1, "STOP", "SWING", "CHANNEL",
                        explicit_stop_px=round(min(l[i], l[i - 1]) - 0.30 * a, digits),
                        explicit_stop_basis="计划 · 回调信号低点外",
                        explicit_stop_desc="回调低点止损",
                        max_risk_atr=2.30,
                    )

        # -----------------------------------------------------------------
        # 9. TR_EDGE_BLSHS STOP (Wide Intraday Trading Range Edge Rejection)
        # -----------------------------------------------------------------
        if enable_stop and is_intra and tr_box is not None and tr_box["h"] >= 2.0 * a and reg[i] == 0 and (is_rth or feat["overlap8"][i] >= 0.40):
            if h[i] >= tr_box["hi"] - 0.12 * a and c[i] < tr_box["hi"] and is_bear and bp >= 0.38 and cp <= 0.38 and (l[i] - tr_box["lo"]) >= 1.10 * rng:
                propose(
                    "TR_EDGE_BLSHS", -1, "STOP", "SCALP", "RANGE",
                    explicit_stop_px=round(h[i] + 0.25 * a, digits),
                    explicit_stop_basis="计划 · 箱体假突破信号高点外",
                    explicit_stop_desc="信号高点止损",
                    custom_target=tr_box["mid"],
                    custom_basis="计划 · 震荡箱体中轴",
                    max_risk_atr=2.30,
                )
            elif l[i] <= tr_box["lo"] + 0.12 * a and c[i] > tr_box["lo"] and is_bull and bp >= 0.38 and cp >= 0.62 and (tr_box["hi"] - h[i]) >= 1.10 * rng:
                propose(
                    "TR_EDGE_BLSHS", 1, "STOP", "SCALP", "RANGE",
                    explicit_stop_px=round(l[i] - 0.25 * a, digits),
                    explicit_stop_basis="计划 · 箱体假跌破信号低点外",
                    explicit_stop_desc="信号低点止损",
                    custom_target=tr_box["mid"],
                    custom_basis="计划 · 震荡箱体中轴",
                    max_risk_atr=2.30,
                )

        # 9b. RTH Intraday Magnet PDH/PDL Failed-Breakout Rejection (strictly flat overlapping TR fade)
        if enable_stop and is_rth and is_intra and mag is not None and reg[i] == 0 and abs(feat["ema_slope10"][i]) < 0.09 and feat["overlap8"][i] >= 0.42:
            if h[i] > mag["pdh"] and c[i] < mag["pdh"] and is_bear and bp >= 0.44 and cp <= 0.30:
                propose(
                    "TR_EDGE_BLSHS", -1, "STOP", "SCALP", "RANGE",
                    explicit_stop_px=round(h[i] + 0.25 * a, digits),
                    explicit_stop_basis="计划 · 昨高假突破信号高点外",
                    explicit_stop_desc="昨高假突破止损",
                    custom_target=mag["dayOpen"] + fr,
                    custom_basis="计划 · 今日开盘价磁力位",
                    max_risk_atr=2.30,
                )
            elif l[i] < mag["pdl"] and c[i] > mag["pdl"] and is_bull and bp >= 0.44 and cp >= 0.70:
                propose(
                    "TR_EDGE_BLSHS", 1, "STOP", "SCALP", "RANGE",
                    explicit_stop_px=round(l[i] - 0.25 * a, digits),
                    explicit_stop_basis="计划 · 昨低假跌破信号低点外",
                    explicit_stop_desc="昨低假突破止损",
                    custom_target=mag["dayOpen"] - fr,
                    custom_basis="计划 · 今日开盘价磁力位",
                    max_risk_atr=2.30,
                )

        # -----------------------------------------------------------------
        # 10. REAL-TIME MTR_REVERSAL + DB_DT_TEST + II_BREAKOUT STOP
        # -----------------------------------------------------------------
        if enable_stop:
            dn_brk = feat["tl_brk_dn_at"][i]
            up_brk = feat["tl_brk_up_at"][i]
            if is_bull and up_brk is not None and 4 <= i - up_brk[0] <= 34 and reg[i] not in (-2, -3) and (is_swing_tf or is_rth or abs(e200_slp) >= 0.25) and ((not is_intra) or c[i] >= e20[i] - 0.10 * a):
                brk_i, ext_lo = up_brk
                if feat["below_ema12"][brk_i] >= 9 and max(h[brk_i : i + 1]) >= e20[brk_i] - 0.30 * a and ext_lo - 0.60 * a <= l[i] <= ext_lo + 1.30 * a and is_bull and bp >= 0.42 and cp >= 0.68:
                    propose(
                        "MTR_REVERSAL", 1, "STOP", "SWING", "WEDGE",
                        explicit_stop_px=round(min(l[max(0, i - 4) : i + 1]) - 0.25 * a, digits),
                        explicit_stop_basis="计划 · MTR 左低结构外",
                        explicit_stop_desc="MTR 结构低点止损",
                    )
            elif is_bear and dn_brk is not None and 4 <= i - dn_brk[0] <= 34 and reg[i] not in (2, 3) and (is_swing_tf or is_rth or abs(e200_slp) >= 0.25) and ((not is_intra) or c[i] <= e20[i] + 0.10 * a):
                brk_i, ext_hi = dn_brk
                if feat["above_ema12"][brk_i] >= 9 and min(l[brk_i : i + 1]) <= e20[brk_i] + 0.30 * a and ext_hi - 1.30 * a <= h[i] <= ext_hi + 0.60 * a and is_bear and bp >= 0.42 and cp <= 0.32:
                    propose(
                        "MTR_REVERSAL", -1, "STOP", "SWING", "WEDGE",
                        explicit_stop_px=round(max(h[max(0, i - 4) : i + 1]) + 0.25 * a, digits),
                        explicit_stop_basis="计划 · MTR 左高结构外",
                        explicit_stop_desc="MTR 结构高点止损",
                    )

            if tf_min != 60:
                db_i = None
                dt_i = None
                if is_bull and bp >= 0.44 and cp >= 0.70 and reg[i] in (0, 1, 2):
                    for q1_i, q1_px, _ in reversed(sw_lo[-3:]):
                        if 6 <= i - q1_i <= 65 and -0.25 * a <= l[i] - q1_px <= 0.25 * a and c[i] >= q1_px:
                            nk_i = max(range(q1_i + 1, i), key=lambda k: h[k])
                            nk_px = h[nk_i]
                            if (nk_px - max(q1_px, l[i])) >= 1.35 * a and min(l[q1_i + 1 : i]) >= min(q1_px, l[i]) - 0.15 * a:
                                db_i = (q1_i, min(q1_px, l[i]), nk_i, nk_px)
                                break
                elif is_bear and bp >= 0.44 and cp <= 0.30 and reg[i] in (0, -1, -2):
                    for p1_i, p1_px, _ in reversed(sw_hi[-3:]):
                        if 6 <= i - p1_i <= 65 and -0.25 * a <= h[i] - p1_px <= 0.25 * a and c[i] <= p1_px:
                            nk_i = min(range(p1_i + 1, i), key=lambda k: l[k])
                            nk_px = l[nk_i]
                            if (min(p1_px, h[i]) - nk_px) >= 1.35 * a and max(h[p1_i + 1 : i]) <= max(p1_px, h[i]) + 0.15 * a:
                                dt_i = (p1_i, max(p1_px, h[i]), nk_i, nk_px)
                                break
                if db_i:
                    propose(
                        "DB_DT_TEST", 1, "STOP", "SCALP", "RANGE" if reg[i] == 0 else "CHANNEL",
                        explicit_stop_px=round(min(l[max(0, i - 4) : i + 1]) - 0.25 * a, digits),
                        explicit_stop_basis="计划 · 双底测试极值外",
                        explicit_stop_desc="双底结构止损",
                        db_dt_info=db_i,
                        custom_target=db_i[3] - fr,
                        custom_basis="计划 · 双底颈线前抢",
                        max_risk_atr=2.30,
                    )
                elif dt_i:
                    propose(
                        "DB_DT_TEST", -1, "STOP", "SCALP", "RANGE" if reg[i] == 0 else "CHANNEL",
                        explicit_stop_px=round(max(h[max(0, i - 4) : i + 1]) + 0.25 * a, digits),
                        explicit_stop_basis="计划 · 双顶测试极值外",
                        explicit_stop_desc="双顶结构止损",
                        db_dt_info=dt_i,
                        custom_target=dt_i[3] + fr,
                        custom_basis="计划 · 双顶颈线前抢",
                        max_risk_atr=2.30,
                    )

            if add_ii_bo and h[i] <= h[i - 1] + 0.03 * a and l[i] >= l[i - 1] - 0.03 * a and h[i - 1] <= h[i - 2] + 0.05 * a and l[i - 1] >= l[i - 2] - 0.05 * a:
                if ai[i] == 1 and reg[i] >= 1 and feat["above_ema12"][i] >= 5 and feat["ema_slope10"][i] > 0.12:
                    propose(
                        "II_BREAKOUT", 1, "STOP", "SWING", "CHANNEL",
                        explicit_stop_px=round(min(l[i], l[i - 1]) - 0.25 * a, digits),
                        explicit_stop_basis="计划 · 双孕线低点外",
                        explicit_stop_desc="双孕线低点止损",
                        max_risk_atr=2.10,
                    )
                elif ai[i] == -1 and reg[i] <= -1 and feat["below_ema12"][i] >= 5 and feat["ema_slope10"][i] < -0.12 and (is_intra or c[i] < e200[i]):
                    propose(
                        "II_BREAKOUT", -1, "STOP", "SWING", "CHANNEL",
                        explicit_stop_px=round(max(h[i], h[i - 1]) + 0.25 * a, digits),
                        explicit_stop_basis="计划 · 双孕线高点外",
                        explicit_stop_desc="双孕线高点止损",
                        max_risk_atr=2.10,
                    )

        # Record concise causal per-bar alternatives/rejections for cinema observation
        winner = valid_candidates[0] if (can_eval_new and valid_candidates) else None
        should_store_bar_plan = (
            (winner is not None and (len(valid_candidates) >= 2 or len(rejected_items) >= 1))
            or (can_eval_new and winner is None and len(rejected_items) >= 1)
            or (not can_eval_new and len(valid_candidates) >= 1)
        )
        if should_store_bar_plan:
            plan_items: list[dict[str, Any]] = []
            for idx_c, cand in enumerate(valid_candidates[:3]):
                c_setup = cand["setup"]
                c_side = cand["side"]
                c_label = (
                    "双底二次测试" if c_setup == "DB_DT_TEST" and c_side > 0
                    else "双顶二次测试" if c_setup == "DB_DT_TEST" and c_side < 0
                    else SETUP_LABELS[c_setup]
                )
                rr_val = round(abs((cand["targetPx"] - cand["plannedEntry"]) / max(step_u, cand["risk"])), 2)
                plan_items.append({
                    "label": c_label,
                    "side": c_side,
                    "style": cand["orderStyle"],
                    "horizon": cand["tradeStyle"],
                    "entry": cand["plannedEntry"],
                    "stop": cand["stopPx"],
                    "target": cand["targetPx"],
                    "rr": rr_val,
                    "status": "SELECTED" if (winner is not None and idx_c == 0) else "ALT",
                })
            bar_plans[str(i)] = {
                "blocked": not can_eval_new,
                "items": plan_items,
                "rejected": [
                    {
                        "label": r["label"],
                        "side": r["side"],
                        "reason": r["reason"],
                        "detail": r["detail"],
                    }
                    for r in rejected_items[:3]
                ],
            }

        if not can_eval_new:
            continue

        if winner is None:
            if rejected_items:
                top_rej = rejected_items[0]
                add_causal_skip(i, top_rej["side"], top_rej["setup"], top_rej["price"], top_rej["reason"], top_rej["detail"])
            elif mid_box_skip:
                add_causal_skip(i, 1 if is_bull else -1, "TR_EDGE_BLSHS", c[i], "箱体中段按住手", "处于震荡箱体中间三分之一位置，没有盈亏比优势")
            elif bp < 0.25:
                if reg[i] in (1, 2, 3) and ai[i] == 1 and abs(l[i] - e20[i]) <= 0.55 * a:
                    add_causal_skip(i, 1, "EMA_BOUNCE", c[i], "弱信号十字星按住手", "回踩均线处仅收出弱小十字星，实体不足，暂不进场")
                elif reg[i] in (-1, -2, -3) and ai[i] == -1 and abs(h[i] - e20[i]) <= 0.55 * a:
                    add_causal_skip(i, -1, "EMA_BOUNCE", c[i], "弱信号十字星按住手", "反抽均线处仅收出弱小十字星，空头表态不够扎实")
            continue

        order_obj = winner
        setup = order_obj["setup"]
        side = order_obj["side"]
        order_style = order_obj["orderStyle"]
        trade_style = order_obj["tradeStyle"]
        planned_entry = order_obj["plannedEntry"]
        stop_px = order_obj["stopPx"]
        target_px = order_obj["targetPx"]
        val_bars = order_obj["validUntil"] - i
        lim_desc = order_obj["limitLevelDesc"]
        gap_anchor = order_obj["gapAnchor"]

        # Capture the observable plan before resolving any subsequent candle.
        if order_style != "DIRECT_CLOSE":
            plan_stalk_note, plan_reasons = compose_plan_rationale(
                market_id,
                i,
                setup,
                side,
                order_style,
                planned_entry,
                stop_px,
                val_bars,
                lim_desc,
                gap_anchor,
                digits,
            )
            plans.append({
                "signalIdx": i, "validUntil": i + val_bars, "setup": setup,
                "setupLabel": SETUP_LABELS[setup], "side": side, "orderStyle": order_style,
                "plannedEntry": planned_entry, "stopPx": stop_px, "targetPx": target_px,
                "stalkNote": plan_stalk_note, "reasons": plan_reasons,
            })
        if order_style == "DIRECT_CLOSE":
            order_obj["entryIdx"] = i
            order_obj["entryPx"] = planned_entry
            order_obj["waitBars"] = 0
            active_positions.append({
                **order_obj,
                "curStop": stop_px,
                "tranches": [{"size": 1.0, "entry": planned_entry}],
                "realizedR": 0.0,
                "scaledOut": False,
                "beMoved": False,
                "peakR": 0.0,
                "peakEx": h[i] if side > 0 else l[i],
                "pbExtreme": None,
                "inPb": False,
                "trailEvent": None,
                "midHoldEvent": None,
                "scaleOutEvent": None,
                "maxHold": max_hold_swing if trade_style == "SWING" else max_hold_scalp,
            })
        else:
            pending_order = order_obj

    # Force-close any leftover active positions cleanly at final bar and sort chronologically
    for rem_pos in active_positions:
        rm_r = sum(tr["size"] * (((c[n - 1] - tr["entry"]) * rem_pos["side"]) / rem_pos["risk"]) for tr in rem_pos["tranches"]) + rem_pos["realizedR"]
        finalize_trade(rem_pos, n - 1, c[n - 1], rm_r, "TIME_EXIT")
    active_positions.clear()

    trades_out.sort(key=lambda tr: (tr["signalIdx"], tr["entryIdx"]))
    for tidx, tr in enumerate(trades_out, start=1):
        tr["id"] = tidx

    # Strictly causal skipped notes (NO overlap with actual trades, fixed prefix-invariant spacing)
    skipped_out: list[dict[str, Any]] = []
    for sk in skipped_raw:
        if any(t["entryIdx"] <= sk["signalIdx"] <= t["exitIdx"] + 2 for t in trades_out) or any(p["signalIdx"] == sk["signalIdx"] for p in plans):
            continue
        sk_copy = dict(sk)
        sk_copy["id"] = len(skipped_out) + 1
        skipped_out.append(sk_copy)

    # Strictly causal breakout gaps (NEVER filtered by future closedIdx/bodyClosedIdx; fixed step=15 for 100% prefix invariance!)
    all_gaps = feat["gaps"]
    gap_min_step = 15
    spread_gaps: list[dict[str, Any]] = []
    last_g_idx = -999
    for g in all_gaps:
        if g["createdIdx"] - last_g_idx >= gap_min_step:
            spread_gaps.append(g)
            last_g_idx = g["createdIdx"]

    focus_zones = build_focus_zones(b, feat, digits)

    wins = sum(1 for t in trades_out if t["rMult"] > 0.10)
    losses = len(trades_out) - wins
    wr = round(wins / max(1, len(trades_out)) * 100, 1)
    avg_r = round(sum(t["rMult"] for t in trades_out) / max(1, len(trades_out)), 2)
    gp = sum(t["rMult"] for t in trades_out if t["rMult"] > 0)
    gl = abs(sum(t["rMult"] for t in trades_out if t["rMult"] < 0))
    pf = round(gp / max(0.01, gl), 2)
    wait_cnt = sum(1 for t in trades_out if t["waitBars"] > 0)
    scalp_cnt = sum(1 for t in trades_out if t["tradeStyle"] == "SCALP")
    swing_cnt = len(trades_out) - scalp_cnt
    scale_out_cnt = sum(1 for t in trades_out if t.get("scaleOutEvent"))

    return {
        "version": 1,
        "stats": {
            "totalTrades": len(trades_out),
            "wins": wins,
            "losses": losses,
            "winRatePct": wr,
            "avgR": avg_r,
            "profitFactor": pf,
            "skippedCount": len(skipped_out),
            "waitConfirmCount": wait_cnt,
            "scalpCount": scalp_cnt,
            "swingCount": swing_cnt,
            "scaleOutCount": scale_out_cnt,
            "addOnCount": 0,
        },
        "plans": plans,
        "barPlans": bar_plans,
        "trades": trades_out,
        "skipped": skipped_out,
        "focusZones": focus_zones,
        "gaps": spread_gaps,
    }


def build_master_for_bundle(market_id: str, dry_run: bool = False) -> tuple[dict[str, Any], int, float]:
    path = os.path.join(MARKETS_DIR, f"{market_id}.json")
    with open(path, "r", encoding="utf-8") as f:
        d = json.load(f)
    ledger = generate_master_ledger(d, market_id)
    if not dry_run:
        d["master"] = ledger
        with open(path, "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, separators=(",", ":"))
    b = d["bars"]
    days = len(set(datetime.datetime.fromtimestamp(t, datetime.timezone.utc).date() for t in b["t"]))
    trades_out = ledger["trades"]
    gaps_b = [trades_out[k]["signalIdx"] - trades_out[k - 1]["exitIdx"] for k in range(1, len(trades_out))]
    avg_wait = sum(gaps_b) / max(1, len(gaps_b))
    return ledger, days, avg_wait


def main() -> None:
    parser = argparse.ArgumentParser(description="Build PA Master Mind Dual-Order Ledger")
    parser.add_argument("--dry-run", action="store_true", help="Run in-memory without writing market JSON files")
    args = parser.parse_args()

    tot_trades = 0
    tot_wins = 0
    tot_gp = 0.0
    tot_gl = 0.0
    tot_th = 0
    tot_tr = 0
    order_dist: Counter[str] = Counter()
    mm_dist: Counter[str] = Counter()
    setup_dist: Counter[str] = Counter()

    for mid in CLASSIC_10:
        ledger, days, avg_wait = build_master_for_bundle(mid, dry_run=args.dry_run)
        st = ledger["stats"]
        tot_trades += st["totalTrades"]
        tot_wins += st["wins"]
        for t in ledger["trades"]:
            setup_dist[t["setup"]] += 1
            order_dist[t["orderStyle"]] += 1
            if t["rMult"] > 0:
                tot_gp += t["rMult"]
            elif t["rMult"] < 0:
                tot_gl += abs(t["rMult"])
            if t["outcome"] == "TARGET_HIT":
                tot_th += 1
                if t.get("targetReacted"):
                    tot_tr += 1
            if t.get("mmGuide"):
                mm_dist[t["mmGuide"].get("mmKind", "OTHER")] += 1
        per_day = st["totalTrades"] / max(1, days)
        cadence_str = f"{per_day:.2f}/天" if not mid.endswith("_1d") else f"{st['totalTrades']/20.0:.1f}/年"
        print(
            f"{mid:8s} | trades={st['totalTrades']:3d} ({cadence_str:7s} gap={avg_wait:4.1f}K) "
            f"| W={st['wins']:3d} L={st['losses']:3d} WR={st['winRatePct']:5.1f}% PF={st['profitFactor']:4.2f} AvgR={st['avgR']:+.2f}R "
            f"| Scalp={st['scalpCount']:3d} Swing={st['swingCount']:3d}"
        )

    tot_pf = tot_gp / max(0.01, tot_gl)
    print(
        f"\nGRAND TOTAL: {tot_trades} causal trades | WR={tot_wins/max(1,tot_trades)*100:.1f}% "
        f"| PF={tot_pf:.2f} | TargetReact={tot_tr}/{tot_th} ({tot_tr/max(1,tot_th)*100:.1f}%)"
    )
    print(f"Order Styles: {dict(order_dist)}")
    print(f"MM Kinds: {dict(mm_dist)}")
    print("Setups:", dict(setup_dist.most_common()))


if __name__ == "__main__":
    main()
