#!/usr/bin/env python3
"""
PA All Day — Strictly Causal Al Brooks PA + ICT Real-Market Pipeline
-------------------------------------------------------------------
Reads real 5m OHLC directly from `价格行为伴读工程/site/rblind/` (100% read-only),
synthesizes 5m / 15m / 1H / 4H series across 5 flagship instruments (20 bundles),
runs a strictly causal (ZERO look-ahead!) Al Brooks PA + ICT empirical event engine,
verifies zero future-leakage via mutation testing, and outputs compact static JSONs
to `pa-all-day/public/data/markets/<id>.json`.
"""

from __future__ import annotations

import json
import math
import os
import re
import statistics
import sys
from datetime import datetime, timezone
from typing import Any

PA_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RBLIND_DIR = os.path.join(PA_ROOT, "价格行为伴读工程", "site", "rblind")
KLINE_RAW_DIR = os.path.join(os.path.expanduser("~"), "kline-all-day", "data-raw")
OUT_DIR = os.path.join(PA_ROOT, "pa-all-day", "public", "data", "markets")

DAILY_20Y_CONFIGS = [
    ("spx_1d", "SPX", "标普 500 · 20年日线", "SPX 1D", "ES_F_1d_20y.csv", 2, 0.25, True, 1),
    ("xau_1d", "XAU", "现货黄金 · 20年日线", "黄金 1D", "GC_F_1d_20y.csv", 2, 0.1, False, 1),
    ("btc_1d", "BTC", "比特币 · 历史日线", "BTC 1D", "BTCUSDT_1d_20y.csv", 2, 1.0, False, 1),
    ("ndx_1d", "NDX", "纳指 100 · 20年日线", "NDX 1D", "NQ_F_1d_20y.csv", 2, 0.25, True, 2),
]

B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
B64_INV = {ch: idx for idx, ch in enumerate(B64_ALPHABET)}

SYMBOL_CONFIGS = [
    ("SPX", "标普 500", "SPX", True, {5: 1, 15: 2, 60: 3, 240: 4}),
    ("XAU", "现货黄金", "黄金", False, {5: 2, 15: 1, 60: 2, 240: 3}),
    ("BTC", "比特币", "BTC", False, {5: 3, 15: 1, 60: 2, 240: 3}),
    ("ETH", "以太坊", "ETH", False, {5: 3, 15: 2, 60: 3, 240: 4}),
    ("NDX", "纳指 100", "NDX", True, {5: 4, 15: 3, 60: 4, 240: 5}),
    ("EUR", "欧元/美元", "EUR", False, {5: 5, 15: 4, 60: 5, 240: 6}),
    ("GBP", "英镑/美元", "GBP", False, {5: 5, 15: 4, 60: 5, 240: 6}),
    ("JPY", "美元/日元", "JPY", False, {5: 4, 15: 3, 60: 4, 240: 5}),
]

TF_LIMITS = {
    5: ("5m", 3600),
    15: ("15m", 3400),
    60: ("1H", 3200),
    240: ("4H", 2400),
}


def decode_rblind_js(symbol: str) -> dict[str, Any]:
    path = os.path.join(RBLIND_DIR, f"{symbol}.js")
    raw = open(path, "r", encoding="utf-8").read()
    m_t0 = re.search(r"t0:(\d+)", raw)
    m_o0 = re.search(r"o0:(-?\d+)", raw)
    m_tick = re.search(r"tick:([0-9.eE+-]+)", raw)
    m_n = re.search(r"n:(\d+)", raw)
    m_s = re.search(r's:"([^"]+)"', raw)
    if not (m_t0 and m_o0 and m_tick and m_n and m_s):
        raise ValueError(f"Cannot parse rblind JS for {symbol}")

    t0 = int(m_t0.group(1))
    o0 = int(m_o0.group(1))
    tick = float(m_tick.group(1))
    n = int(m_n.group(1))
    s = m_s.group(1)

    t_min: list[int] = [0] * n
    o_i: list[int] = [0] * n
    h_i: list[int] = [0] * n
    l_i: list[int] = [0] * n
    c_i: list[int] = [0] * n

    p = 0
    t = t0
    c = o0
    inv = B64_INV

    def rd() -> int:
        nonlocal p
        v = 0
        m = 1
        while True:
            x = inv[s[p]]
            p += 1
            v += (x & 31) * m
            m <<= 5
            if not (x & 32):
                return v

    for i in range(n):
        t += rd() + 1
        d_op = rd()
        op = c + (-(d_op + 1) // 2 if (d_op & 1) else (d_op // 2))
        d_cl = rd()
        cl = op + (-(d_cl + 1) // 2 if (d_cl & 1) else (d_cl // 2))
        hi = max(op, cl) + rd()
        lo = min(op, cl) - rd()
        t_min[i] = t * 5
        o_i[i] = op
        h_i[i] = hi
        l_i[i] = lo
        c_i[i] = cl
        c = cl

    return {"tick": tick, "n": n, "t_min": t_min, "o": o_i, "h": h_i, "l": l_i, "c": c_i}


def aggregate_tf(base: dict[str, Any], tf_min: int, is_rth: bool, dp: int) -> dict[str, list[Any]]:
    tick = base["tick"]
    t_min = base["t_min"]
    o_i = base["o"]
    h_i = base["h"]
    l_i = base["l"]
    c_i = base["c"]
    n = base["n"]

    if tf_min == 5:
        t_out = [m * 60 for m in t_min]
        o_out = [round(v * tick, dp) for v in o_i]
        h_out = [round(v * tick, dp) for v in h_i]
        l_out = [round(v * tick, dp) for v in l_i]
        c_out = [round(v * tick, dp) for v in c_i]
        return {"t": t_out, "o": o_out, "h": h_out, "l": l_out, "c": c_out}

    off = 30 if is_rth else 0
    t_out, o_out, h_out, l_out, c_out = [], [], [], [], []
    cur_key = None
    for i in range(n):
        kk = (t_min[i] - off) // tf_min
        if kk != cur_key:
            cur_key = kk
            t_out.append((kk * tf_min + off) * 60)
            o_out.append(round(o_i[i] * tick, dp))
            h_out.append(round(h_i[i] * tick, dp))
            l_out.append(round(l_i[i] * tick, dp))
            c_out.append(round(c_i[i] * tick, dp))
        else:
            hi = round(h_i[i] * tick, dp)
            lo = round(l_i[i] * tick, dp)
            if hi > h_out[-1]:
                h_out[-1] = hi
            if lo < l_out[-1]:
                l_out[-1] = lo
            c_out[-1] = round(c_i[i] * tick, dp)

    return {"t": t_out, "o": o_out, "h": h_out, "l": l_out, "c": c_out}


def run_causal_pa_engine(
    bars: dict[str, list[Any]],
    dp: int,
    is_rth: bool,
    tf_min: int,
) -> dict[str, Any]:
    """
    Strictly causal single-pass bar-by-bar PA + ICT analyzer.
    INVARIANT: Any output with confirmIdx <= i depends ONLY on bars[0..i].
    """
    t = bars["t"]
    o = bars["o"]
    h = bars["h"]
    l = bars["l"]
    c = bars["c"]
    n = len(t)

    ema20 = [0.0] * n
    ema200 = [0.0] * n
    atr = [0.0] * n
    bar_kind = [0] * n
    always_in = [0] * n
    regime = [0] * n
    h_count = [0] * n
    l_count = [0] * n

    events: list[dict[str, Any]] = []
    swings: list[dict[str, Any]] = []
    fvgs: list[dict[str, Any]] = []
    trendlines: list[dict[str, Any]] = []
    measured_moves: list[dict[str, Any]] = []
    magnets: list[dict[str, Any]] = []

    k20 = 2.0 / 21.0
    k200 = 2.0 / 201.0

    # Causal rolling histories
    tr_hist: list[float] = []
    rng_hist: list[float] = []
    body_hist: list[float] = []
    sbull_hist: list[int] = []
    sbear_hist: list[int] = []
    doji_hist: list[int] = []
    above_e_hist: list[int] = []
    cross_e_hist: list[int] = []
    inside_hist: list[int] = []
    outside_hist: list[int] = []
    bo_up_hist: list[int] = []
    bo_dn_hist: list[int] = []
    newhi_hist: list[int] = []
    newlo_hist: list[int] = []
    barb_hist: list[int] = []

    # Persistent causal state machines
    ai = 0
    leg_hi = None
    h_cnt = 0
    h_in_pb = False
    h_armed = False
    leg_lo = None
    l_cnt = 0
    l_in_pb = False
    l_armed = False

    up_run = 0
    dn_run = 0
    since_below = 0
    since_above = 0
    mc_up = 0
    mc_dn = 0
    bull_climax = 0
    bear_climax = 0

    # Swing / pattern state (strictly confirmed at pivot + lr)
    lr = 4
    sh_list: list[tuple[int, float]] = []  # recent confirmed swing highs (barIdx, price)
    sl_list: list[tuple[int, float]] = []  # recent confirmed swing lows (barIdx, price)

    # Active causal trendlines
    active_bull_tl: dict[str, Any] | None = None
    active_bear_tl: dict[str, Any] | None = None
    last_bull_tl_break_idx = -999
    last_bear_tl_break_idx = -999

    # Active unmitigated FVGs
    open_fvgs: list[dict[str, Any]] = []

    # Day magnet tracking (UTC day / NY offset for RTH)
    cur_day_key: int | None = None
    cur_day_start = 0
    cur_day_hi = -1e18
    cur_day_lo = 1e18
    cur_day_open = 0.0
    prev_day_hi: float | None = None
    prev_day_lo: float | None = None
    day_magnet_idx = -1
    tested_pdh_today = False
    tested_pdl_today = False

    # Debounce counters per event kind so real charts stay clean and cinema-worthy
    last_emit_kind: dict[str, int] = {}
    ev_id = 1
    fvg_id = 1
    tl_id = 1
    mm_id = 1

    def emit(
        bar_idx: int,
        confirm_idx: int,
        kind: str,
        side: int,
        realm: int,
        core_id: str,
        price: float,
        anchor: str,
        short_label: str,
        cooldown: int = 4,
        **extra: Any,
    ) -> None:
        nonlocal ev_id
        if confirm_idx < 30:
            return
        prev_i = last_emit_kind.get(kind, -999)
        if confirm_idx - prev_i < cooldown:
            return
        last_emit_kind[kind] = confirm_idx
        item: dict[str, Any] = {
            "id": ev_id,
            "barIdx": bar_idx,
            "confirmIdx": confirm_idx,
            "kind": kind,
            "side": side,
            "realm": realm,
            "coreId": core_id,
            "price": round(price, dp),
            "anchor": anchor,
            "shortLabel": short_label,
        }
        for k, v in extra.items():
            if v is not None:
                item[k] = v
        events.append(item)
        ev_id += 1

    e20 = c[0]
    e200 = c[0]

    for i in range(n):
        oi, hi, li, ci = o[i], h[i], l[i], c[i]
        rng = max(1e-9, hi - li)
        body = abs(ci - oi)
        tr = rng if i == 0 else max(rng, abs(hi - c[i - 1]), abs(li - c[i - 1]))
        tr_hist.append(tr)
        rng_hist.append(rng)
        body_hist.append(body)

        if i == 0:
            e20 = ci
            e200 = ci
        else:
            e20 = e20 + k20 * (ci - e20)
            e200 = e200 + k200 * (ci - e200)
        ema20[i] = round(e20, dp)
        ema200[i] = round(e200, dp)

        atr_val = sum(tr_hist[max(0, i - 13) : i + 1]) / min(14, i + 1)
        atr_val = max(1e-9, atr_val)
        atr[i] = round(atr_val, dp + 1)
        avg_r = sum(rng_hist[max(0, i - 19) : i + 1]) / min(20, i + 1)
        avg_r = max(1e-9, avg_r)

        # Day magnet boundary (NY UTC-5 approx for RTH, UTC day for 24h)
        day_key = (t[i] - (5 * 3600 if is_rth else 0)) // 86400
        if cur_day_key is None:
            cur_day_key = day_key
            cur_day_start = i
            cur_day_hi = hi
            cur_day_lo = li
            cur_day_open = oi
        elif day_key != cur_day_key:
            if day_magnet_idx >= 0:
                magnets[day_magnet_idx]["endIdx"] = i - 1
            prev_day_hi = cur_day_hi
            prev_day_lo = cur_day_lo
            cur_day_key = day_key
            cur_day_start = i
            cur_day_hi = hi
            cur_day_lo = li
            cur_day_open = oi
            tested_pdh_today = False
            tested_pdl_today = False
            if prev_day_hi is not None and prev_day_lo is not None:
                magnets.append(
                    {
                        "startIdx": i,
                        "endIdx": n - 1,
                        "pdh": round(prev_day_hi, dp),
                        "pdl": round(prev_day_lo, dp),
                        "dayOpen": round(cur_day_open, dp),
                    }
                )
                day_magnet_idx = len(magnets) - 1
        else:
            if hi > cur_day_hi:
                cur_day_hi = hi
            if li < cur_day_lo:
                cur_day_lo = li

        # Bar anatomy (Brooks Trends Ch.2, 6, 7)
        mid = 0.5 * (hi + li)
        close_pos = (ci - li) / rng
        up_tail = hi - max(oi, ci)
        dn_tail = min(oi, ci) - li
        med_slice = body_hist[max(0, i - 10) : i]
        med_body = statistics.median(med_slice) if med_slice else body

        is_bull = ci > oi
        is_bear = ci < oi
        is_doji = body <= 0.30 * rng
        strong_bull = is_bull and not is_doji and body >= max(med_body, 0.55 * atr_val) and close_pos >= 0.74
        strong_bear = is_bear and not is_doji and body >= max(med_body, 0.55 * atr_val) and close_pos <= 0.26

        is_inside = i > 0 and hi <= h[i - 1] and li >= l[i - 1]
        is_outside = i > 0 and hi > h[i - 1] and li < l[i - 1]
        is_ii = is_inside and i > 1 and inside_hist[i - 1] == 1
        is_ioi = is_inside and i > 2 and outside_hist[i - 1] == 1 and inside_hist[i - 2] == 1

        sbull_hist.append(1 if strong_bull else 0)
        sbear_hist.append(1 if strong_bear else 0)
        doji_hist.append(1 if is_doji else 0)
        inside_hist.append(1 if is_inside else 0)
        outside_hist.append(1 if is_outside else 0)

        if is_ii:
            bar_kind[i] = 4
        elif is_ioi:
            bar_kind[i] = 5
        elif is_outside:
            bar_kind[i] = 6
        elif is_inside:
            bar_kind[i] = 3
        elif strong_bull:
            bar_kind[i] = 1
        elif strong_bear:
            bar_kind[i] = -1
        elif is_doji:
            bar_kind[i] = 2
        else:
            bar_kind[i] = 0

        # EMA relations
        above_e = 1 if ci > e20 else 0
        above_e_hist.append(above_e)
        cross_e_hist.append(1 if (i > 0 and above_e != above_e_hist[i - 1]) else 0)

        ready = i >= 26
        hh20_prev = max(h[max(0, i - 20) : i]) if i > 0 else hi
        ll20_prev = min(l[max(0, i - 20) : i]) if i > 0 else li
        hh10_prev = max(h[max(0, i - 10) : i]) if i > 0 else hi
        ll10_prev = min(l[max(0, i - 10) : i]) if i > 0 else li
        hh8 = max(h[max(0, i - 7) : i + 1])
        ll8 = min(l[max(0, i - 7) : i + 1])

        above_cnt20 = sum(above_e_hist[max(0, i - 19) : i + 1])
        cross_cnt20 = sum(cross_e_hist[max(0, i - 19) : i + 1])
        doji_cnt8 = sum(doji_hist[max(0, i - 7) : i + 1])
        bull3 = sum(sbull_hist[max(0, i - 2) : i + 1])
        bear3 = sum(sbear_hist[max(0, i - 2) : i + 1])
        bull5 = sum(sbull_hist[max(0, i - 4) : i + 1])
        bear5 = sum(sbear_hist[max(0, i - 4) : i + 1])
        ema_slope = (e20 - ema20[i - 5]) / avg_r if i >= 5 else 0.0
        dist_e = (ci - e20) / avg_r

        # Breakout & Always In (Reversals Ch.15)
        bo_up = ready and strong_bull and ci > hh20_prev
        bo_dn = ready and strong_bear and ci < ll20_prev
        bo_up_hist.append(1 if bo_up else 0)
        bo_dn_hist.append(1 if bo_dn else 0)
        newhi_hist.append(1 if (ready and hi > hh20_prev) else 0)
        newlo_hist.append(1 if (ready and li < ll20_prev) else 0)

        ai_flip = 0
        if ready:
            go_long = (strong_bull and sbull_hist[i - 1] == 1 and ci > e20) or bo_up
            go_short = (strong_bear and sbear_hist[i - 1] == 1 and ci < e20) or bo_dn
            if go_long and ai != 1:
                ai = 1
                ai_flip = 1
            elif go_short and ai != -1:
                ai = -1
                ai_flip = -1
        always_in[i] = ai

        # Market Cycle (Trends Ch.1,3; Ranges Ch.22)
        ttr_now = ready and (hh8 - ll8) <= 2.45 * avg_r and doji_cnt8 >= 3
        barb_now = False
        if ready and i >= 2:
            r1 = h[i - 1] - l[i - 1]
            ov2 = min(h[i - 1], h[i - 2]) - max(l[i - 1], l[i - 2])
            ov0 = min(h[i - 1], hi) - max(l[i - 1], li)
            any_doji = is_doji or doji_hist[i - 1] == 1 or doji_hist[i - 2] == 1
            big_bars = (rng + r1 + (h[i - 2] - l[i - 2])) / 3.0 >= avg_r
            barb_now = r1 > 0 and ov2 >= 0.5 * r1 and ov0 >= 0.5 * r1 and any_doji and big_bars
        barb_hist.append(1 if barb_now else 0)

        reg = 0
        if ttr_now or barb_now:
            reg = 9
        elif bull5 >= 3 and bear5 == 0 and ci > e20:
            reg = 3
        elif bear5 >= 3 and bull5 == 0 and ci < e20:
            reg = -3
        elif above_cnt20 >= 16 and ema_slope > 0.16 and cross_cnt20 <= 1:
            reg = 2
        elif above_cnt20 <= 4 and ema_slope < -0.16 and cross_cnt20 <= 1:
            reg = -2
        elif above_cnt20 >= 13 and ema_slope > 0.06 and cross_cnt20 <= 3:
            reg = 1
        elif above_cnt20 <= 7 and ema_slope < -0.06 and cross_cnt20 <= 3:
            reg = -1
        else:
            reg = 0
        regime[i] = reg

        # H1-H4 / L1-L4 Bar Counting (Ranges Ch.17)
        h_tag = 0
        l_tag = 0
        if i > 0:
            if leg_hi is None:
                leg_hi = hi
            if leg_lo is None:
                leg_lo = li
            if not h_in_pb and hi < h[i - 1]:
                h_in_pb = True
                h_armed = True
            if h_in_pb:
                if h_armed and hi > h[i - 1]:
                    h_cnt += 1
                    h_tag = h_cnt
                    h_armed = False
                elif not h_armed and li < l[i - 1]:
                    h_armed = True
            if hi > leg_hi or (ready and li < ll20_prev):
                leg_hi = hi
                h_cnt = 0
                h_in_pb = False
                h_armed = False

            if not l_in_pb and li > l[i - 1]:
                l_in_pb = True
                l_armed = True
            if l_in_pb:
                if l_armed and li < l[i - 1]:
                    l_cnt += 1
                    l_tag = l_cnt
                    l_armed = False
                elif not l_armed and hi > h[i - 1]:
                    l_armed = True
            if li < leg_lo or (ready and hi > hh20_prev):
                leg_lo = li
                l_cnt = 0
                l_in_pb = False
                l_armed = False

        h_count[i] = min(h_tag, 4) if h_tag > 0 else 0
        l_count[i] = min(l_tag, 4) if l_tag > 0 else 0

        # =====================================================================
        # EMIT STRICTLY CAUSAL EVENTS ACROSS ALL 6 REALMS
        # =====================================================================
        body_atr = round(body / atr_val, 2)
        c_pos = round(close_pos, 2)
        e_dist = round(dist_e, 2)

        # ---- Realm 1: Bar Anatomy ----
        if ready and (is_ii or is_ioi):
            lbl = "ii 突破模式" if is_ii else "ioi 突破模式"
            emit(
                i, i, "II_IOI_MODE", 0, 1, "signal-bars", hi, "above", lbl,
                cooldown=10, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )
        elif ready and is_outside and rng >= 1.25 * avg_r:
            side_o = 1 if ci >= mid else -1
            emit(
                i, i, "OUTSIDE_BAR", side_o, 1, "strength", hi if side_o < 0 else li,
                "above" if side_o < 0 else "below",
                "外包阳" if side_o > 0 else "外包阴",
                cooldown=16, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )

        # Reversal Bar transparent anatomy detection (no opaque 5/7 score!)
        if ready and i >= 2:
            if is_bull or ci > mid:
                s1 = (hh10_prev - li) >= 2.0 * avg_r
                s2 = li <= ll10_prev or abs(li - ll20_prev) <= 0.3 * avg_r or (ai == 1 and li <= e20 + 0.25 * avg_r)
                s3 = is_bull and close_pos >= 0.55
                s4 = dn_tail >= 0.25 * rng and up_tail <= 0.22 * rng
                s5 = mid <= l[i - 1]
                s6 = ci > max(c[i - 1], c[i - 2])
                s7 = rng >= 0.8 * avg_r and not (is_doji and rng > 1.5 * avg_r)
                sc = sum([s1, s2, s3, s4, s5, s6, s7])
                if s1 and s2 and sc >= 5:
                    emit(
                        i, i, "REVERSAL_BAR", 1, 1, "signal-bars", li, "below", "多头反转K",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )
            if is_bear or ci < mid:
                t1 = (hi - ll10_prev) >= 2.0 * avg_r
                t2 = hi >= hh10_prev or abs(hi - hh20_prev) <= 0.3 * avg_r or (ai == -1 and hi >= e20 - 0.25 * avg_r)
                t3 = is_bear and close_pos <= 0.45
                t4 = up_tail >= 0.25 * rng and dn_tail <= 0.22 * rng
                t5 = mid >= h[i - 1]
                t6 = ci < min(c[i - 1], c[i - 2])
                t7 = rng >= 0.8 * avg_r and not (is_doji and rng > 1.5 * avg_r)
                tc = sum([t1, t2, t3, t4, t5, t6, t7])
                if t1 and t2 and tc >= 5:
                    emit(
                        i, i, "REVERSAL_BAR", -1, 1, "signal-bars", hi, "above", "空头反转K",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )

            # 2-Bar Reversal (Trends Ch.6)
            b1_rng = max(1e-9, h[i - 1] - l[i - 1])
            if sbear_hist[i - 1] == 1 and strong_bull and ci >= o[i - 1] and rng >= 0.7 * b1_rng and li <= ll10_prev + 0.3 * avg_r:
                emit(
                    i, i, "TWO_BAR_REVERSAL", 1, 1, "signal-bars", li, "below", "两K反转↑",
                    cooldown=12, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif sbull_hist[i - 1] == 1 and strong_bear and ci <= o[i - 1] and rng >= 0.7 * b1_rng and hi >= hh10_prev - 0.3 * avg_r:
                emit(
                    i, i, "TWO_BAR_REVERSAL", -1, 1, "signal-bars", hi, "above", "两K反转↓",
                    cooldown=12, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )

        if ready and strong_bull and body >= 1.15 * atr_val and close_pos >= 0.82:
            emit(
                i, i, "STRONG_TREND_BAR", 1, 1, "strength", li, "below", "强多趋势K",
                cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )
        elif ready and strong_bear and body >= 1.15 * atr_val and close_pos <= 0.18:
            emit(
                i, i, "STRONG_TREND_BAR", -1, 1, "strength", hi, "above", "强空趋势K",
                cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )

        # ---- Realm 2: Always In & Market Cycle ----
        if ai_flip == 1:
            emit(
                i, i, "ALWAYS_IN_FLIP", 1, 2, "always-in", li, "below", "AI 翻多",
                cooldown=6, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                ictEquiv="ICT 位移看多 / MSS 候选",
            )
        elif ai_flip == -1:
            emit(
                i, i, "ALWAYS_IN_FLIP", -1, 2, "always-in", hi, "above", "AI 翻空",
                cooldown=6, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                ictEquiv="ICT 位移看空 / MSS 候选",
            )

        if ready and bull3 == 3 and (i < 3 or sbull_hist[i - 3] == 0):
            emit(
                i, i, "SPIKE_LAUNCH", 1, 2, "spike-channel", hi, "above", "多头脉冲↑",
                cooldown=12, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )
        elif ready and bear3 == 3 and (i < 3 or sbear_hist[i - 3] == 0):
            emit(
                i, i, "SPIKE_LAUNCH", -1, 2, "spike-channel", li, "below", "空头脉冲↓",
                cooldown=12, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )

        # Micro-channel & first break (Trends Ch.16)
        prev_mc_up, prev_mc_dn = mc_up, mc_dn
        mc_up = mc_up + 1 if (i > 0 and li >= l[i - 1]) else 0
        mc_dn = mc_dn + 1 if (i > 0 and hi <= h[i - 1]) else 0
        if ready and mc_up == 0 and prev_mc_up >= 5:
            emit(
                i, i, "MICRO_CHANNEL_BREAK", 1, 2, "channels", li, "below", f"{prev_mc_up}K微通道首破",
                cooldown=10, count=prev_mc_up, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )
        elif ready and mc_dn == 0 and prev_mc_dn >= 5:
            emit(
                i, i, "MICRO_CHANNEL_BREAK", -1, 2, "channels", hi, "above", f"{prev_mc_dn}K微通道首破",
                cooldown=10, count=prev_mc_dn, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )

        if ready and reg == 9 and (i == 0 or regime[i - 1] != 9):
            emit(
                i, i, "TIGHT_TR_BARBWIRE", 0, 2, "triangles", hi, "above",
                "铁丝网停手区" if barb_now else "紧密震荡区间",
                cooldown=20, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )

        # ---- Realm 3: Pullback Counts, 20GB, MAG, Breakout & Gaps ----
        if ready and reg != 9:
            if h_tag == 1 and ai == 1 and reg in (2, 3):
                emit(
                    i, i, "H1_L1_PB", 1, 3, "bar-count", li, "below", "H1 顺势回调",
                    cooldown=10, count=1, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif h_tag == 2 and (ai == 1 or ci < e20):
                emit(
                    i, i, "H2_L2_PB", 1, 3, "pullbacks", li, "below", "H2 二段回调买",
                    cooldown=8, count=2, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            if l_tag == 1 and ai == -1 and reg in (-2, -3):
                emit(
                    i, i, "H1_L1_PB", -1, 3, "bar-count", hi, "above", "L1 顺势反弹",
                    cooldown=10, count=1, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif l_tag == 2 and (ai == -1 or ci > e20):
                emit(
                    i, i, "H2_L2_PB", -1, 3, "pullbacks", hi, "above", "L2 二段反弹卖",
                    cooldown=8, count=2, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )

        # 20 Gap Bars & First EMA Gap Bar (Ranges Ch.13, 14)
        prev_up_run, prev_dn_run = up_run, dn_run
        up_run = up_run + 1 if li > e20 else 0
        dn_run = dn_run + 1 if hi < e20 else 0
        fully_below = hi < e20
        fully_above = li > e20

        if ready:
            if up_run == 0 and prev_up_run >= 18:
                emit(
                    i, i, "TWENTY_GAP_BARS", 1, 3, "ema", li, "below", f"20GB({prev_up_run}K首碰)",
                    cooldown=12, count=prev_up_run, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif dn_run == 0 and prev_dn_run >= 18:
                emit(
                    i, i, "TWENTY_GAP_BARS", -1, 3, "ema", hi, "above", f"20GB({prev_dn_run}K首碰)",
                    cooldown=12, count=prev_dn_run, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )

            if fully_below and since_below >= 18 and i >= 20 and e20 > ema20[i - 20]:
                emit(
                    i, i, "EMA_GAP_BAR", 1, 3, "ema", li, "below", "均线缺口K(MAG)",
                    cooldown=14, count=since_below, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif fully_above and since_above >= 18 and i >= 20 and e20 < ema20[i - 20]:
                emit(
                    i, i, "EMA_GAP_BAR", -1, 3, "ema", hi, "above", "均线缺口K(MAG)",
                    cooldown=14, count=since_above, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
        since_below = 0 if fully_below else since_below + 1
        since_above = 0 if fully_above else since_above + 1

        # Breakout & Follow-Through (Ranges Ch.2, 3, 5)
        if ready and i >= 2:
            if bo_up_hist[i - 1] == 1:
                if is_bull and ci > c[i - 1]:
                    emit(
                        i, i, "BREAKOUT_FT_OK", 1, 3, "breakouts", hi, "above", "突破+跟进✓",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist, auxPrice=round(hh20_prev, dp),
                    )
                elif is_bear or ci < 0.5 * (h[i - 1] + l[i - 1]):
                    emit(
                        i, i, "BREAKOUT_FT_WEAK", -1, 3, "breakouts", hi, "above", "突破跟进差✗",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist, auxPrice=round(hh20_prev, dp),
                    )
            if bo_dn_hist[i - 1] == 1:
                if is_bear and ci < c[i - 1]:
                    emit(
                        i, i, "BREAKOUT_FT_OK", -1, 3, "breakouts", li, "below", "破位+跟进✓",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist, auxPrice=round(ll20_prev, dp),
                    )
                elif is_bull or ci > 0.5 * (h[i - 1] + l[i - 1]):
                    emit(
                        i, i, "BREAKOUT_FT_WEAK", 1, 3, "breakouts", li, "below", "破位跟进差✗",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist, auxPrice=round(ll20_prev, dp),
                    )

            # Failed Breakout Trap
            hh20_prev2 = max(h[max(0, i - 21) : i - 1])
            ll20_prev2 = min(l[max(0, i - 21) : i - 1])
            if newhi_hist[i - 1] == 1 and ci < hh20_prev2 and ci < l[i - 1]:
                emit(
                    i, i, "FAILED_BREAKOUT_TRAP", -1, 4, "traps", hi, "above", "多头陷阱·失败突破",
                    cooldown=10, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    auxPrice=round(hh20_prev2, dp), ictEquiv="ICT 扫买方流动性(BSL)后收回",
                )
            elif newlo_hist[i - 1] == 1 and ci > ll20_prev2 and ci > h[i - 1]:
                emit(
                    i, i, "FAILED_BREAKOUT_TRAP", 1, 4, "traps", li, "below", "空头陷阱·失败突破",
                    cooldown=10, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    auxPrice=round(ll20_prev2, dp), ictEquiv="ICT 扫卖方流动性(SSL)后收回",
                )

        # ---- Causal FVG & Brooks Micro Measuring Gap (Ranges Ch.6 + ICT ict-03) ----
        if ready and i >= 2:
            gap_th = 0.22 * atr_val
            # Bullish FVG: bar i low > bar i-2 high, bar i-1 is strong bull displacement
            if li - h[i - 2] >= gap_th and c[i - 1] > o[i - 1]:
                is_mg = (c[i - 1] - o[i - 1]) >= 0.85 * atr_val
                z = {
                    "id": fvg_id,
                    "startIdx": i - 2,
                    "confirmIdx": i,
                    "endIdx": min(n - 1, i + 45),
                    "top": round(li, dp),
                    "bottom": round(h[i - 2], dp),
                    "side": 1,
                    "isMeasuringGap": is_mg,
                }
                fvg_id += 1
                fvgs.append(z)
                open_fvgs.append(z)
                if is_mg and ai == 1:
                    emit(
                        i, i, "MEASURING_GAP", 1, 3, "gaps", li, "below", "多头测量缺口",
                        cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        ictEquiv="ICT 看涨位移 FVG",
                    )
            # Bearish FVG: bar i-2 low > bar i high, bar i-1 is strong bear displacement
            elif l[i - 2] - hi >= gap_th and c[i - 1] < o[i - 1]:
                is_mg = (o[i - 1] - c[i - 1]) >= 0.85 * atr_val
                z = {
                    "id": fvg_id,
                    "startIdx": i - 2,
                    "confirmIdx": i,
                    "endIdx": min(n - 1, i + 45),
                    "top": round(l[i - 2], dp),
                    "bottom": round(hi, dp),
                    "side": -1,
                    "isMeasuringGap": is_mg,
                }
                fvg_id += 1
                fvgs.append(z)
                open_fvgs.append(z)
                if is_mg and ai == -1:
                    emit(
                        i, i, "MEASURING_GAP", -1, 3, "gaps", hi, "above", "空头测量缺口",
                        cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        ictEquiv="ICT 看跌位移 FVG",
                    )

        # Check FVG mitigation & ICT FVG Retest (strictly causal)
        still_open: list[dict[str, Any]] = []
        retested_this_bar = False
        for z in open_fvgs:
            if i <= z["confirmIdx"]:
                still_open.append(z)
                continue
            if i > z["endIdx"]:
                continue
            if z["side"] == 1:
                if li <= z["bottom"]:
                    z["mitigatedIdx"] = i
                    z["endIdx"] = i
                    continue
                if not retested_this_bar and li <= z["top"] and ci > z["bottom"] and is_bull:
                    retested_this_bar = True
                    emit(
                        i, i, "ICT_FVG_RETEST", 1, 5, "gaps", li, "below", "ICT FVG 回踩(多)",
                        cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        auxPrice=z["bottom"], ictEquiv="Brooks 突破后首次缺口回踩测试",
                    )
            else:
                if hi >= z["top"]:
                    z["mitigatedIdx"] = i
                    z["endIdx"] = i
                    continue
                if not retested_this_bar and hi >= z["bottom"] and ci < z["top"] and is_bear:
                    retested_this_bar = True
                    emit(
                        i, i, "ICT_FVG_RETEST", -1, 5, "gaps", hi, "above", "ICT FVG 回踩(空)",
                        cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        auxPrice=z["top"], ictEquiv="Brooks 跌破后首次缺口回踩测试",
                    )
            still_open.append(z)
        open_fvgs = still_open[-12:]

        # ---- Climax Exhaustion (Trends Ch.2; Reversals Ch.4) ----
        if ci < e20:
            bull_climax = 0
        if ci > e20:
            bear_climax = 0
        if ready:
            if is_bull and rng >= 2.35 * avg_r and dist_e > 1.5:
                bull_climax += 1
                emit(
                    i, i, "CLIMAX_EXHAUSTION", 1, 4, "climax", hi, "above",
                    f"买入高潮#{bull_climax}" if bull_climax >= 2 else "买入高潮?",
                    cooldown=10, count=bull_climax, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif is_bear and rng >= 2.35 * avg_r and dist_e < -1.5:
                bear_climax += 1
                emit(
                    i, i, "CLIMAX_EXHAUSTION", -1, 4, "climax", li, "below",
                    f"卖出高潮#{bear_climax}" if bear_climax >= 2 else "卖出高潮?",
                    cooldown=10, count=bear_climax, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )

        # ---- Active Trendline Break check (Trends Ch.13; Reversals Ch.3) ----
        if active_bull_tl is not None and active_bull_tl.get("brokenIdx") is None:
            dx = active_bull_tl["x2"] - active_bull_tl["x1"]
            if dx > 0:
                proj = active_bull_tl["y1"] + (active_bull_tl["y2"] - active_bull_tl["y1"]) * ((i - active_bull_tl["x1"]) / dx)
                if ci < proj - 0.15 * atr_val and is_bear:
                    active_bull_tl["brokenIdx"] = i
                    active_bull_tl["endIdx"] = min(n - 1, i + 12)
                    last_bull_tl_break_idx = i
                    emit(
                        i, i, "TRENDLINE_BREAK", -1, 4, "lines", ci, "above", "跌破多头趋势线",
                        cooldown=12, auxPrice=round(proj, dp), bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )
        if active_bear_tl is not None and active_bear_tl.get("brokenIdx") is None:
            dx = active_bear_tl["x2"] - active_bear_tl["x1"]
            if dx > 0:
                proj = active_bear_tl["y1"] + (active_bear_tl["y2"] - active_bear_tl["y1"]) * ((i - active_bear_tl["x1"]) / dx)
                if ci > proj + 0.15 * atr_val and is_bull:
                    active_bear_tl["brokenIdx"] = i
                    active_bear_tl["endIdx"] = min(n - 1, i + 12)
                    last_bear_tl_break_idx = i
                    emit(
                        i, i, "TRENDLINE_BREAK", 1, 4, "lines", ci, "below", "突破空头趋势线",
                        cooldown=12, auxPrice=round(proj, dp), bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )

        # ---- Strictly Causal Confirmed Swings (pivot at piv = i - lr, confirmed ONLY at i!) ----
        if i >= 2 * lr + 4:
            piv = i - lr
            win_h = max(h[piv - lr : piv + lr + 1])
            win_l = min(l[piv - lr : piv + lr + 1])
            dt_tol = 0.35 * avg_r

            if h[piv] >= win_h and (not sh_list or piv - sh_list[-1][0] >= 3):
                p_h = h[piv]
                if not sh_list:
                    tag = "HH"
                elif abs(p_h - sh_list[-1][1]) <= dt_tol:
                    tag = "DT"
                elif p_h > sh_list[-1][1]:
                    tag = "HH"
                else:
                    tag = "LH"
                swings.append({"barIdx": piv, "confirmIdx": i, "price": round(p_h, dp), "isHigh": True, "tag": tag})

                if tag == "DT":
                    emit(
                        piv, i, "DOUBLE_TOP_BOTTOM", -1, 4, "flags", p_h, "above", "双顶确认",
                        cooldown=12, auxBars=[sh_list[-1][0], piv], auxPrice=round(sh_list[-1][1], dp),
                        ictEquiv="ICT 相对等高点(EQH)流动性池",
                    )
                # Wedge Top (3 ascending highs with decelerating 3rd push)
                if len(sh_list) >= 2:
                    p1_i, p1 = sh_list[-2]
                    p2_i, p2 = sh_list[-1]
                    if p_h > p2 > p1 and (p_h - p2) <= (p2 - p1) * 1.25:
                        emit(
                            piv, i, "WEDGE_THREE_PUSH", -1, 4, "wedges", p_h, "above", "楔形顶·三推",
                            cooldown=16, auxBars=[p1_i, p2_i, piv],
                            ictEquiv="ICT 三推扫流动性(Three Drives)",
                        )
                # MTR Top (2 votes: prior bull TL break within 35 bars + lower high / double top test failing)
                if i - last_bull_tl_break_idx <= 35 and tag in ("LH", "DT"):
                    emit(
                        piv, i, "MTR_SETUP", -1, 4, "reversals", p_h, "above",
                        "MTR 顶部(二次投票)" if tag == "LH" else "MTR 双顶反转",
                        cooldown=18, auxBars=[last_bull_tl_break_idx, piv],
                    )
                # Bear Trendline & Measured Move Down
                if sh_list and p_h < sh_list[-1][1]:
                    if active_bear_tl is not None and active_bear_tl["endIdx"] > i:
                        active_bear_tl["endIdx"] = i
                    tl_obj = {
                        "id": tl_id,
                        "x1": sh_list[-1][0],
                        "y1": round(sh_list[-1][1], dp),
                        "x2": piv,
                        "y2": round(p_h, dp),
                        "confirmIdx": i,
                        "endIdx": min(n - 1, i + 45),
                        "side": -1,
                    }
                    tl_id += 1
                    trendlines.append(tl_obj)
                    active_bear_tl = tl_obj
                    if sl_list and sh_list[-1][0] < sl_list[-1][0] < piv and p_h > sl_list[-1][1]:
                        mm_target = round(p_h - (sh_list[-1][1] - sl_list[-1][1]), dp)
                        measured_moves.append(
                            {
                                "id": mm_id,
                                "aIdx": sh_list[-1][0],
                                "aPx": round(sh_list[-1][1], dp),
                                "bIdx": sl_list[-1][0],
                                "bPx": round(sl_list[-1][1], dp),
                                "cIdx": piv,
                                "cPx": round(p_h, dp),
                                "targetPx": mm_target,
                                "confirmIdx": i,
                                "endIdx": min(n - 1, i + 36),
                                "side": -1,
                            }
                        )
                        mm_id += 1

                sh_list.append((piv, p_h))
                if len(sh_list) > 8:
                    sh_list.pop(0)

            if l[piv] <= win_l and (not sl_list or piv - sl_list[-1][0] >= 3):
                p_l = l[piv]
                if not sl_list:
                    tag = "LL"
                elif abs(p_l - sl_list[-1][1]) <= dt_tol:
                    tag = "DB"
                elif p_l > sl_list[-1][1]:
                    tag = "HL"
                else:
                    tag = "LL"
                swings.append({"barIdx": piv, "confirmIdx": i, "price": round(p_l, dp), "isHigh": False, "tag": tag})

                if tag == "DB":
                    emit(
                        piv, i, "DOUBLE_TOP_BOTTOM", 1, 4, "flags", p_l, "below", "双底确认",
                        cooldown=12, auxBars=[sl_list[-1][0], piv], auxPrice=round(sl_list[-1][1], dp),
                        ictEquiv="ICT 相对等低点(EQL)流动性池",
                    )
                if len(sl_list) >= 2:
                    q1_i, q1 = sl_list[-2]
                    q2_i, q2 = sl_list[-1]
                    if p_l < q2 < q1 and (q2 - p_l) <= (q1 - q2) * 1.25:
                        emit(
                            piv, i, "WEDGE_THREE_PUSH", 1, 4, "wedges", p_l, "below", "楔形底·三推",
                            cooldown=16, auxBars=[q1_i, q2_i, piv],
                            ictEquiv="ICT 三推扫低流动性(Three Drives)",
                        )
                if i - last_bear_tl_break_idx <= 35 and tag in ("HL", "DB"):
                    emit(
                        piv, i, "MTR_SETUP", 1, 4, "reversals", p_l, "below",
                        "MTR 底部(二次投票)" if tag == "HL" else "MTR 双底反转",
                        cooldown=18, auxBars=[last_bear_tl_break_idx, piv],
                    )
                if sl_list and p_l > sl_list[-1][1]:
                    if active_bull_tl is not None and active_bull_tl["endIdx"] > i:
                        active_bull_tl["endIdx"] = i
                    tl_obj = {
                        "id": tl_id,
                        "x1": sl_list[-1][0],
                        "y1": round(sl_list[-1][1], dp),
                        "x2": piv,
                        "y2": round(p_l, dp),
                        "confirmIdx": i,
                        "endIdx": min(n - 1, i + 45),
                        "side": 1,
                    }
                    tl_id += 1
                    trendlines.append(tl_obj)
                    active_bull_tl = tl_obj
                    if sh_list and sl_list[-1][0] < sh_list[-1][0] < piv and p_l < sh_list[-1][1]:
                        mm_target = round(p_l + (sh_list[-1][1] - sl_list[-1][1]), dp)
                        measured_moves.append(
                            {
                                "id": mm_id,
                                "aIdx": sl_list[-1][0],
                                "aPx": round(sl_list[-1][1], dp),
                                "bIdx": sh_list[-1][0],
                                "bPx": round(sh_list[-1][1], dp),
                                "cIdx": piv,
                                "cPx": round(p_l, dp),
                                "targetPx": mm_target,
                                "confirmIdx": i,
                                "endIdx": min(n - 1, i + 36),
                                "side": 1,
                            }
                        )
                        mm_id += 1

                sl_list.append((piv, p_l))
                if len(sl_list) > 8:
                    sl_list.pop(0)

        # ---- Realm 5: ICT Empirical Lens (Liquidity Sweep & MSS Displacement) ----
        if ready and sh_list:
            ref_hi_idx, ref_hi = sh_list[-1]
            if 2 <= i - ref_hi_idx <= 45 and hi > ref_hi and ci < ref_hi and up_tail >= 0.25 * rng:
                emit(
                    i, i, "ICT_LIQUIDITY_SWEEP", -1, 5, "traps", hi, "above", "ICT 扫高流动性(BSL)",
                    cooldown=12, auxBars=[ref_hi_idx], auxPrice=round(ref_hi, dp),
                    bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    ictEquiv="Brooks 摆动高点失败突破（背景，非独立信号）",
                )
        if ready and sl_list:
            ref_lo_idx, ref_lo = sl_list[-1]
            if 2 <= i - ref_lo_idx <= 45 and li < ref_lo and ci > ref_lo and dn_tail >= 0.25 * rng:
                emit(
                    i, i, "ICT_LIQUIDITY_SWEEP", 1, 5, "traps", li, "below", "ICT 扫低流动性(SSL)",
                    cooldown=12, auxBars=[ref_lo_idx], auxPrice=round(ref_lo, dp),
                    bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    ictEquiv="Brooks 摆动低点失败突破（背景，非独立信号）",
                )

        # ICT Displacement + MSS: strong trend bar breaking recent confirmed opposite swing
        if ready and strong_bear and body >= 1.0 * atr_val and sl_list:
            last_sl_i, last_sl = sl_list[-1]
            if 2 <= i - last_sl_i <= 25 and ci < last_sl and c[i - 1] >= last_sl:
                emit(
                    i, i, "ICT_MSS_DISPLACEMENT", -1, 5, "reversals", ci, "above", "ICT 位移+看跌MSS",
                    cooldown=16, auxBars=[last_sl_i], auxPrice=round(last_sl, dp),
                    bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    ictEquiv="Brooks 强反转破波段低点 / Always In 翻空候选",
                )
        elif ready and strong_bull and body >= 1.0 * atr_val and sh_list:
            last_sh_i, last_sh = sh_list[-1]
            if 2 <= i - last_sh_i <= 25 and ci > last_sh and c[i - 1] <= last_sh:
                emit(
                    i, i, "ICT_MSS_DISPLACEMENT", 1, 5, "reversals", ci, "below", "ICT 位移+看涨MSS",
                    cooldown=16, auxBars=[last_sh_i], auxPrice=round(last_sh, dp),
                    bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    ictEquiv="Brooks 强反转破波段高点 / Always In 翻多候选",
                )

        # ---- Realm 6: Opening / Prior Day Magnet Test (Reversals Ch.18-19) ----
        if ready and tf_min <= 60 and prev_day_hi is not None and prev_day_lo is not None:
            if not tested_pdh_today and hi >= prev_day_hi:
                tested_pdh_today = True
                rej = ci < prev_day_hi
                emit(
                    i, i, "OPENING_MAGNET_TEST", -1 if rej else 1, 6, "opening", hi, "above",
                    "昨高磁力受阻" if rej else "突破昨高磁力",
                    cooldown=18, auxPrice=round(prev_day_hi, dp),
                    bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    ictEquiv="ICT PDH 前日买方流动性测试",
                )
            elif not tested_pdl_today and li <= prev_day_lo:
                tested_pdl_today = True
                rej = ci > prev_day_lo
                emit(
                    i, i, "OPENING_MAGNET_TEST", 1 if rej else -1, 6, "opening", li, "below",
                    "昨低磁力反弹" if rej else "跌破昨低磁力",
                    cooldown=18, auxPrice=round(prev_day_lo, dp),
                    bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    ictEquiv="ICT PDL 前日卖方流动性测试",
                )

    # Index events by coreId for instant Targeted Weakness Replay
    events_by_core: dict[str, list[int]] = {}
    for idx, ev in enumerate(events):
        events_by_core.setdefault(ev["coreId"], []).append(idx)

    return {
        "bars": {
            "t": t,
            "o": o,
            "h": h,
            "l": l,
            "c": c,
            "ema20": ema20,
            "ema200": ema200,
            "atr": atr,
            "barKind": bar_kind,
            "alwaysIn": always_in,
            "regime": regime,
            "hCount": h_count,
            "lCount": l_count,
        },
        "events": events,
        "swings": swings,
        "fvgs": fvgs,
        "trendlines": trendlines,
        "measuredMoves": measured_moves,
        "magnets": magnets,
        "eventsByCore": events_by_core,
    }


def verify_zero_lookahead(bars: dict[str, list[Any]], dp: int, is_rth: bool, tf_min: int) -> None:
    """Hard gate: mutating bars > cut MUST produce bit-for-bit identical causal outputs <= cut."""
    cut = min(900, len(bars["t"]) - 200)
    res_orig = run_causal_pa_engine(bars, dp, is_rth, tf_min)

    mut = {k: list(v) for k, v in bars.items()}
    for j in range(cut + 1, len(mut["t"])):
        mut["o"][j] = round(mut["o"][j] * 1.45 + 123.4, dp)
        mut["h"][j] = round(mut["h"][j] * 1.65 + 250.0, dp)
        mut["l"][j] = round(mut["l"][j] * 0.55, dp)
        mut["c"][j] = round(mut["c"][j] * 1.35 + 88.8, dp)
    res_mut = run_causal_pa_engine(mut, dp, is_rth, tf_min)

    for arr_key in ("ema20", "ema200", "atr", "barKind", "alwaysIn", "regime", "hCount", "lCount"):
        if res_orig["bars"][arr_key][: cut + 1] != res_mut["bars"][arr_key][: cut + 1]:
            raise AssertionError(f"ZERO-LOOKAHEAD FAILED in bars.{arr_key}")

    ev_orig = [e for e in res_orig["events"] if e["confirmIdx"] <= cut]
    ev_mut = [e for e in res_mut["events"] if e["confirmIdx"] <= cut]
    if ev_orig != ev_mut:
        raise AssertionError(f"ZERO-LOOKAHEAD FAILED in events: orig={len(ev_orig)} mut={len(ev_mut)}")

    sw_orig = [s for s in res_orig["swings"] if s["confirmIdx"] <= cut]
    sw_mut = [s for s in res_mut["swings"] if s["confirmIdx"] <= cut]
    if sw_orig != sw_mut:
        raise AssertionError("ZERO-LOOKAHEAD FAILED in swings")

    fvg_orig = [
        {k: v for k, v in f.items() if k not in ("endIdx", "mitigatedIdx")}
        for f in res_orig["fvgs"]
        if f["confirmIdx"] <= cut
    ]
    fvg_mut = [
        {k: v for k, v in f.items() if k not in ("endIdx", "mitigatedIdx")}
        for f in res_mut["fvgs"]
        if f["confirmIdx"] <= cut
    ]
    if fvg_orig != fvg_mut:
        raise AssertionError("ZERO-LOOKAHEAD FAILED in fvgs")

    print(f"  [PASS] Zero-lookahead future-mutation verified (cut={cut}, {len(ev_orig)} causal events identical)")


def load_daily_csv(csv_path: str, dp: int) -> dict[str, list[Any]]:
    import csv

    t_out: list[int] = []
    o_out: list[float] = []
    h_out: list[float] = []
    l_out: list[float] = []
    c_out: list[float] = []
    seen_ts: set[int] = set()
    with open(csv_path, "r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            raw_ts = (row.get("timestamp") or "").strip()
            if not raw_ts:
                continue
            dt = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
            ts = int(dt.timestamp())
            if ts in seen_ts:
                continue
            try:
                ov = round(float(row["open"]), dp)
                hv = round(float(row["high"]), dp)
                lv = round(float(row["low"]), dp)
                cv = round(float(row["close"]), dp)
            except (ValueError, TypeError, KeyError):
                continue
            if hv < max(ov, cv):
                hv = max(ov, cv)
            if lv > min(ov, cv):
                lv = min(ov, cv)
            if hv <= 0 or lv <= 0:
                continue
            seen_ts.add(ts)
            t_out.append(ts)
            o_out.append(ov)
            h_out.append(hv)
            l_out.append(lv)
            c_out.append(cv)
    return {"t": t_out, "o": o_out, "h": h_out, "l": l_out, "c": c_out}


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    meta_all = json.load(open(os.path.join(RBLIND_DIR, "meta.json"), encoding="utf-8"))

    total_bars_all = 0
    total_events_all = 0
    total_bytes = 0
    total_bundles = 0
    all_kinds_seen: set[str] = set()
    zero_leak_checked = False

    for sym, zh_name, short_sym, is_rth, realm_map in SYMBOL_CONFIGS:
        m = meta_all[sym]
        dp = int(m["dp"])
        tick = float(m["tick"])
        print(f"Decoding {sym} ({zh_name}) ...")
        base = decode_rblind_js(sym)

        for tf_min, (tf_label, max_bars) in TF_LIMITS.items():
            full_bars = aggregate_tf(base, tf_min, is_rth, dp)
            if len(full_bars["t"]) > max_bars:
                sliced = {k: v[-max_bars:] for k, v in full_bars.items()}
            else:
                sliced = full_bars

            if not zero_leak_checked and sym == "SPX" and tf_min == 5:
                verify_zero_lookahead(sliced, dp, is_rth, tf_min)
                zero_leak_checked = True

            computed = run_causal_pa_engine(sliced, dp, is_rth, tf_min)
            bundle_id = f"{sym.lower()}_{tf_label.lower()}"
            ict_cnt = sum(1 for e in computed["events"] if e["realm"] == 5 or e.get("ictEquiv"))
            for e in computed["events"]:
                all_kinds_seen.add(e["kind"])

            bundle = {
                "schemaVersion": 2,
                "meta": {
                    "id": bundle_id,
                    "symbol": sym,
                    "displayName": f"{zh_name} · {tf_label}",
                    "shortLabel": f"{short_sym} {tf_label}",
                    "timeframe": tf_label,
                    "tfMinutes": tf_min,
                    "digits": dp,
                    "tick": tick,
                    "isRth": is_rth,
                    "totalBars": len(sliced["t"]),
                    "warmupEndIdx": 200 if len(sliced["t"]) > 240 else 40,
                    "firstTime": sliced["t"][0],
                    "lastTime": sliced["t"][-1],
                    "eventCount": len(computed["events"]),
                    "ictEventCount": ict_cnt,
                    "minRealm": realm_map[tf_min],
                },
                **computed,
            }

            out_path = os.path.join(OUT_DIR, f"{bundle_id}.json")
            raw_json = json.dumps(bundle, ensure_ascii=False, separators=(",", ":"))
            with open(out_path, "w", encoding="utf-8") as f:
                f.write(raw_json)

            sz = len(raw_json.encode("utf-8"))
            total_bytes += sz
            total_bars_all += len(sliced["t"])
            total_events_all += len(computed["events"])
            total_bundles += 1
            print(
                f"  -> {bundle_id:9s} | {len(sliced['t']):4d} bars | {len(computed['events']):4d} PA events | "
                f"{len(computed['fvgs']):3d} FVGs | {sz / 1024:6.1f} KB"
            )

    # 20-Year Daily Historic Chronicles (read-only from kline-all-day/data-raw)
    if os.path.isdir(KLINE_RAW_DIR):
        for bundle_id, sym, display_name, short_label, csv_name, dp, tick, is_rth, min_realm in DAILY_20Y_CONFIGS:
            csv_path = os.path.join(KLINE_RAW_DIR, csv_name)
            if not os.path.isfile(csv_path):
                print(f"  [SKIP] {csv_path} not found")
                continue
            print(f"Loading 20Y Daily Chronicle {bundle_id} ({csv_name}) ...")
            sliced = load_daily_csv(csv_path, dp)
            if bundle_id == "spx_1d":
                verify_zero_lookahead(sliced, dp, is_rth, 1440)
            computed = run_causal_pa_engine(sliced, dp, is_rth, 1440)
            ict_cnt = sum(1 for e in computed["events"] if e["realm"] == 5 or e.get("ictEquiv"))
            for e in computed["events"]:
                all_kinds_seen.add(e["kind"])

            bundle = {
                "schemaVersion": 2,
                "meta": {
                    "id": bundle_id,
                    "symbol": sym,
                    "displayName": display_name,
                    "shortLabel": short_label,
                    "timeframe": "1D",
                    "tfMinutes": 1440,
                    "digits": dp,
                    "tick": tick,
                    "isRth": is_rth,
                    "totalBars": len(sliced["t"]),
                    "warmupEndIdx": 200 if len(sliced["t"]) > 240 else 40,
                    "firstTime": sliced["t"][0],
                    "lastTime": sliced["t"][-1],
                    "eventCount": len(computed["events"]),
                    "ictEventCount": ict_cnt,
                    "minRealm": min_realm,
                },
                **computed,
            }
            out_path = os.path.join(OUT_DIR, f"{bundle_id}.json")
            raw_json = json.dumps(bundle, ensure_ascii=False, separators=(",", ":"))
            with open(out_path, "w", encoding="utf-8") as f:
                f.write(raw_json)

            sz = len(raw_json.encode("utf-8"))
            total_bytes += sz
            total_bars_all += len(sliced["t"])
            total_events_all += len(computed["events"])
            total_bundles += 1
            print(
                f"  -> {bundle_id:9s} | {len(sliced['t']):4d} bars | {len(computed['events']):4d} PA events | "
                f"{len(computed['fvgs']):3d} FVGs | {sz / 1024:6.1f} KB"
            )

    print(
        f"\nDONE! {total_bundles} PA market bundles generated: {total_bars_all:,} real bars, "
        f"{total_events_all:,} strictly causal PA+ICT events, {len(all_kinds_seen)} distinct event kinds, "
        f"total raw size {total_bytes / (1024 * 1024):.2f} MB."
    )


if __name__ == "__main__":
    main()
