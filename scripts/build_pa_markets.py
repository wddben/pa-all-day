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
from datetime import datetime, timedelta, timezone
from typing import Any


def trading_day_key(ts: int, is_rth: bool) -> int:
    """Compute DST-exact America/New_York trading day ordinal for RTH instruments, UTC day for 24h."""
    dt = datetime.fromtimestamp(ts, tz=timezone.utc)
    if not is_rth:
        return dt.toordinal()
    year = dt.year
    # US DST starts 2nd Sunday of March at 07:00 UTC (02:00 EST) and ends 1st Sunday of Nov at 06:00 UTC (02:00 EDT)
    mar1 = datetime(year, 3, 1, 7, 0, tzinfo=timezone.utc)
    dst_start = mar1 + timedelta(days=(6 - mar1.weekday()) % 7 + 7)
    nov1 = datetime(year, 11, 1, 6, 0, tzinfo=timezone.utc)
    dst_end = nov1 + timedelta(days=(6 - nov1.weekday()) % 7)
    offset_hours = 4 if dst_start <= dt < dst_end else 5
    return (dt - timedelta(hours=offset_hours)).toordinal()

PA_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RBLIND_DIR = os.path.join(PA_ROOT, "价格行为伴读工程", "site", "rblind")
KLINE_RAW_DIR = os.path.join(os.path.expanduser("~"), "kline-all-day", "data-raw")
OUT_DIR = os.path.join(PA_ROOT, "pa-all-day", "public", "data", "markets")

DAILY_20Y_CONFIGS = [
    ("spx_1d", "SPX", "标普期货 ES · 日线", "SPX 1D", "ES_F_1d_20y.csv", 2, 0.25, True, 1),
    ("xau_1d", "XAU", "黄金期货 GC · 日线", "黄金 1D", "GC_F_1d_20y.csv", 2, 0.1, False, 1),
    ("btc_1d", "BTC", "比特币 · 历史日线", "BTC 1D", "BTCUSDT_1d_20y.csv", 2, 0.01, False, 1),
    ("ndx_1d", "NDX", "纳指期货 NQ · 日线", "NDX 1D", "NQ_F_1d_20y.csv", 2, 0.25, True, 2),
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
    tr_streak = 0
    leg_hi: float | None = None
    h_cnt = 0
    h_in_pb = False
    h_armed = False
    pb_start_h: int | None = None
    leg_lo: float | None = None
    l_cnt = 0
    l_in_pb = False
    l_armed = False
    pb_start_l: int | None = None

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
    sh_list: list[tuple[int, float, str]] = []  # (barIdx, price, tag)
    sl_list: list[tuple[int, float, str]] = []  # (barIdx, price, tag)
    swept_sh: set[int] = set()
    swept_sl: set[int] = set()
    last_bsl_sweep_idx = -999
    last_ssl_sweep_idx = -999

    # Active causal trendlines + MTR prerequisite records
    active_bull_tl: dict[str, Any] | None = None
    active_bear_tl: dict[str, Any] | None = None
    last_bull_tl_break_idx = -999
    last_bull_tl_ext_hi = 0.0
    last_bull_tl_was_trend = False
    last_bear_tl_break_idx = -999
    last_bear_tl_ext_lo = 0.0
    last_bear_tl_was_trend = False

    # Active unmitigated FVGs (internal _retested stripped before return)
    open_fvgs: list[dict[str, Any]] = []
    fvg_retested: set[int] = set()

    # Day magnet tracking (intraday <= 60m only; DST-exact NY trading day for RTH)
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
    ) -> bool:
        nonlocal ev_id
        if confirm_idx < 30:
            return False
        prev_i = last_emit_kind.get(kind, -999)
        if confirm_idx - prev_i < cooldown:
            return False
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
        return True

    e20 = c[0]
    e200 = c[0]

    for i in range(n):
        oi, hi, li, ci = o[i], h[i], l[i], c[i]
        rng = max(1e-9, hi - li)
        body = abs(ci - oi)
        tr = rng if i == 0 else max(rng, abs(hi - c[i - 1]), abs(li - c[i - 1]))

        # Strictly prior outlier-immune baselines (bar i never dampens its own ratio; flash crashes can't poison med_r!)
        if i == 0:
            atr_prev = max(1e-9, tr)
            med_r = max(1e-9, rng)
            med_body = max(1e-9, body)
        else:
            atr_prev = max(1e-9, sum(tr_hist[max(0, i - 14) : i]) / min(14, i))
            med_r = max(1e-9, statistics.median(rng_hist[max(0, i - 20) : i]))
            med_body = max(1e-9, statistics.median(body_hist[max(0, i - 10) : i]))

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

        atr_val = max(1e-9, sum(tr_hist[max(0, i - 13) : i + 1]) / min(14, i + 1))
        atr[i] = round(atr_val, dp + 1)

        # Day magnet boundary (intraday only — skip 1D so we don't emit 5,000+ dead magnets!)
        if tf_min < 1440:
            day_key = trading_day_key(t[i], is_rth)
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

        # Unified Per-Bar Anatomy (Identical across Python, Renderer, paAnnotations, Sandbox)
        body_pct = body / rng
        close_pos = (ci - li) / rng
        up_tail = hi - max(oi, ci)
        dn_tail = min(oi, ci) - li
        up_tail_pct = up_tail / rng
        dn_tail_pct = dn_tail / rng

        is_bull = ci > oi
        is_bear = ci < oi
        is_doji = body_pct <= 0.25
        strong_bull = (
            is_bull
            and body_pct >= 0.55
            and close_pos >= 0.75
            and up_tail_pct <= 0.22
            and dn_tail_pct <= 0.28
            and body >= max(med_body, 0.58 * atr_prev)
        )
        strong_bear = (
            is_bear
            and body_pct >= 0.55
            and close_pos <= 0.25
            and dn_tail_pct <= 0.22
            and up_tail_pct <= 0.28
            and body >= max(med_body, 0.58 * atr_prev)
        )

        is_inside = i > 0 and hi <= h[i - 1] and li >= l[i - 1] and (hi < h[i - 1] or li > l[i - 1])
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
        hh20_prev2 = max(h[max(0, i - 21) : i - 1]) if i > 1 else hh20_prev
        ll20_prev2 = min(l[max(0, i - 21) : i - 1]) if i > 1 else ll20_prev
        hh10_prev = max(h[max(0, i - 10) : i]) if i > 0 else hi
        ll10_prev = min(l[max(0, i - 10) : i]) if i > 0 else li
        hh8 = max(h[max(0, i - 7) : i + 1])
        ll8 = min(l[max(0, i - 7) : i + 1])

        above_cnt20 = sum(above_e_hist[max(0, i - 19) : i + 1])
        above_cnt20_prev = sum(above_e_hist[max(0, i - 20) : i]) if i > 0 else 0
        cross_cnt20 = sum(cross_e_hist[max(0, i - 19) : i + 1])
        doji_cnt8 = sum(doji_hist[max(0, i - 7) : i + 1])
        bull3 = sum(sbull_hist[max(0, i - 2) : i + 1])
        bear3 = sum(sbear_hist[max(0, i - 2) : i + 1])
        bull5 = sum(sbull_hist[max(0, i - 4) : i + 1])
        bear5 = sum(sbear_hist[max(0, i - 4) : i + 1])
        ema_slope = (e20 - ema20[i - 5]) / med_r if i >= 5 else 0.0
        dist_e = (ci - e20) / atr_prev

        # Market Cycle (Trends Ch.1,3; Ranges Ch.22) — computed BEFORE always_in so Barbwire blocks false flips!
        ttr_now = (
            ready
            and (hh8 - ll8) <= 2.30 * med_r
            and doji_cnt8 >= 3
            and abs(ema_slope) <= 0.10
            and (cross_cnt20 >= 2 or abs(dist_e) <= 1.0)
        )
        barb_now = False
        if ready and i >= 2:
            r1 = max(1e-9, h[i - 1] - l[i - 1])
            r2 = max(1e-9, h[i - 2] - l[i - 2])
            span3 = max(hi, h[i - 1], h[i - 2]) - min(li, l[i - 1], l[i - 2])
            ov2 = max(0.0, min(h[i - 1], h[i - 2]) - max(l[i - 1], l[i - 2]))
            ov0 = max(0.0, min(h[i - 1], hi) - max(l[i - 1], li))
            bp1 = abs(c[i - 1] - o[i - 1]) / r1
            bp2 = abs(c[i - 2] - o[i - 2]) / r2
            any_doji = is_doji or doji_hist[i - 1] == 1 or doji_hist[i - 2] == 1
            weak_cnt = int(body_pct <= 0.45) + int(bp1 <= 0.45) + int(bp2 <= 0.45)
            no_escape = not (
                (strong_bull and ci > max(h[i - 1], h[i - 2]))
                or (strong_bear and ci < min(l[i - 1], l[i - 2]))
            )
            near_ema = (
                min(li, l[i - 1], l[i - 2]) <= e20 + 0.50 * med_r
                and max(hi, h[i - 1], h[i - 2]) >= e20 - 0.50 * med_r
                and abs(ema_slope) <= 0.14
            )
            barb_now = (
                span3 <= 2.20 * med_r
                and max(rng, r1, r2) <= 1.65 * med_r
                and (ov2 / max(r2, r1)) >= 0.45
                and (ov0 / max(r1, rng)) >= 0.45
                and any_doji
                and weak_cnt >= 2
                and no_escape
                and near_ema
            )
        barb_hist.append(1 if barb_now else 0)

        reg = 0
        if ttr_now or barb_now:
            reg = 9
        elif bull5 >= 3 and bear5 == 0 and ci > e20:
            reg = 3
        elif bear5 >= 3 and bull5 == 0 and ci < e20:
            reg = -3
        elif above_cnt20 >= 16 and ema_slope > 0.15 and cross_cnt20 <= 1:
            reg = 2
        elif above_cnt20 <= 4 and ema_slope < -0.15 and cross_cnt20 <= 1:
            reg = -2
        elif above_cnt20 >= 13 and ema_slope > 0.05 and cross_cnt20 <= 3:
            reg = 1
        elif above_cnt20 <= 7 and ema_slope < -0.05 and cross_cnt20 <= 3:
            reg = -1
        else:
            reg = 0
        regime[i] = reg

        # Breakout & Follow-Through flags (strictly causal)
        bo_up = ready and reg != 9 and strong_bull and body >= 0.75 * atr_prev and ci > hh20_prev + 0.08 * atr_prev
        bo_dn = ready and reg != 9 and strong_bear and body >= 0.75 * atr_prev and ci < ll20_prev - 0.08 * atr_prev
        bo_up_hist.append(1 if bo_up else 0)
        bo_dn_hist.append(1 if bo_dn else 0)
        newhi_hist.append(1 if (ready and hi > hh20_prev) else 0)
        newlo_hist.append(1 if (ready and li < ll20_prev) else 0)

        ft_ok_up = (
            ready
            and i >= 2
            and bo_up_hist[i - 1] == 1
            and is_bull
            and not is_doji
            and body_pct >= 0.30
            and close_pos >= 0.58
            and up_tail_pct <= 0.32
            and ci > c[i - 1]
            and ci > hh20_prev2
        )
        ft_ok_dn = (
            ready
            and i >= 2
            and bo_dn_hist[i - 1] == 1
            and is_bear
            and not is_doji
            and body_pct >= 0.30
            and close_pos <= 0.42
            and dn_tail_pct <= 0.32
            and ci < c[i - 1]
            and ci < ll20_prev2
        )

        # Always In State Machine (Reversals Ch.15) — with calibrated decay to 0 in long TRs!
        ai_prev = ai
        ai_flip = 0
        if reg in (0, 9):
            tr_streak += 1
        else:
            tr_streak = 0

        if ready and reg != 9:
            go_long = (
                (strong_bull and sbull_hist[i - 1] == 1 and ci > e20 and ci > c[i - 1] and (ci - o[i - 1]) >= 1.30 * atr_prev)
                or (is_bull and body_pct >= 0.55 and body >= 1.45 * atr_prev and close_pos >= 0.62 and ci > hh20_prev + 0.12 * atr_prev and ci > e20)
                or ft_ok_up
                or (reg in (2, 3) and ai != 1)
            )
            go_short = (
                (strong_bear and sbear_hist[i - 1] == 1 and ci < e20 and ci < c[i - 1] and (o[i - 1] - ci) >= 1.30 * atr_prev)
                or (is_bear and body_pct >= 0.55 and body >= 1.45 * atr_prev and close_pos <= 0.38 and ci < ll20_prev - 0.12 * atr_prev and ci < e20)
                or ft_ok_dn
                or (reg in (-2, -3) and ai != -1)
            )
            if go_long and not go_short and ai != 1:
                ai = 1
                ai_flip = 1
            elif go_short and not go_long and ai != -1:
                ai = -1
                ai_flip = -1
        if ai != 0 and tr_streak >= 10 and cross_cnt20 >= 3 and abs(ema_slope) <= 0.08:
            ai = 0
        always_in[i] = ai

        # Mechanical approximation. A lower high re-arms H, a higher low re-arms L.
        # A lower low alone on an outside bar cannot establish intrabar order.
        h_tag = 0
        l_tag = 0
        h_start, l_start = pb_start_h, pb_start_l
        if i > 0:
            # Bull pullback counting
            if ai == -1 or (ready and ci < ll20_prev):
                h_cnt = 0
                h_in_pb = False
                h_armed = False
                leg_hi = None
                pb_start_h = None
            else:
                if leg_hi is None:
                    leg_hi = hi
                if not h_in_pb and (hi < h[i - 1] or (hi == h[i - 1] and li < l[i - 1])):
                    h_in_pb = True
                    h_armed = True
                    pb_start_h = i
                elif h_in_pb:
                    if h_armed and hi > h[i - 1]:
                        h_cnt += 1
                        h_tag = h_cnt
                        h_armed = False
                    elif not h_armed and (hi < h[i - 1] or (hi == h[i - 1] and li < l[i - 1])):
                        h_armed = True
                if leg_hi is not None and hi > leg_hi:
                    prior_peak = leg_hi
                    leg_hi = hi
                    if h_tag == 0 or ci > prior_peak:
                        h_cnt = 0
                        h_in_pb = False
                        h_armed = False
                        pb_start_h = None

            # Bear pullback counting
            if ai == 1 or (ready and ci > hh20_prev):
                l_cnt = 0
                l_in_pb = False
                l_armed = False
                leg_lo = None
                pb_start_l = None
            else:
                if leg_lo is None:
                    leg_lo = li
                if not l_in_pb and (li > l[i - 1] or (li == l[i - 1] and hi > h[i - 1])):
                    l_in_pb = True
                    l_armed = True
                    pb_start_l = i
                elif l_in_pb:
                    if l_armed and li < l[i - 1]:
                        l_cnt += 1
                        l_tag = l_cnt
                        l_armed = False
                    elif not l_armed and (li > l[i - 1] or (li == l[i - 1] and hi > h[i - 1])):
                        l_armed = True
                if leg_lo is not None and li < leg_lo:
                    prior_trough = leg_lo
                    leg_lo = li
                    if l_tag == 0 or ci < prior_trough:
                        l_cnt = 0
                        l_in_pb = False
                        l_armed = False
                        pb_start_l = None

        h_count[i] = min(h_tag, 4) if h_tag > 0 else 0
        l_count[i] = min(l_tag, 4) if l_tag > 0 else 0

        # =====================================================================
        # EMIT STRICTLY CAUSAL EVENTS ACROSS ALL 6 REALMS (26 CONSENSUS RULES)
        # =====================================================================
        body_atr = round(body / atr_prev, 2)
        c_pos = round(close_pos, 2)
        e_dist = round(dist_e, 2)

        # ---- Realm 1: Bar Anatomy ----
        deep_barb = reg == 9 and i >= 2 and regime[i - 1] == 9 and regime[i - 2] == 9
        if ready and not deep_barb and ((is_ii and rng <= 0.95 * med_r) or (is_ioi and rng <= 1.05 * med_r)):
            lbl = "ii 突破模式" if is_ii else "ioi 突破模式"
            emit(
                i, i, "II_IOI_MODE", 0, 1, "signal-bars", hi, "above", lbl,
                cooldown=10, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )
        elif ready and reg != 9 and is_outside and rng >= 1.25 * med_r:
            # Strict color + close polarity: NEVER label a red candle 外包阳 or green candle 外包阴!
            if is_bull and not is_doji and close_pos >= 0.58:
                emit(
                    i, i, "OUTSIDE_BAR", 1, 1, "strength", li, "below", "外包阳",
                    cooldown=16, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif is_bear and not is_doji and close_pos <= 0.42:
                emit(
                    i, i, "OUTSIDE_BAR", -1, 1, "strength", hi, "above", "外包阴",
                    cooldown=16, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            else:
                emit(
                    i, i, "OUTSIDE_BAR", 0, 1, "strength", hi, "above", "双边外包K",
                    cooldown=16, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )

        # Reversal Bar (Canonical Brooks Hard Gates: color, close, rejection tail, prior leg, bounded location, no Barbwire!)
        if ready and i >= 2 and reg != 9:
            if is_bull and close_pos >= 0.62 and body_pct >= 0.16 and 0.75 * med_r <= rng <= 2.35 * med_r:
                has_rej = (dn_tail_pct >= 0.25 and up_tail_pct <= 0.22) or (
                    li <= min(l[i - 1], l[i - 2]) and ci > h[i - 1] and up_tail_pct <= 0.22
                )
                prior_leg = (
                    (hh10_prev - li) >= 1.8 * med_r
                    and c[i - 1] <= hh10_prev - 0.65 * med_r
                    and (li <= min(l[i - 1], l[i - 2]) or c[i - 1] < o[i - 1])
                )
                good_loc = (
                    li <= ll10_prev + 0.20 * med_r
                    or abs(li - ll20_prev) <= 0.30 * med_r
                    or (ai == 1 and abs(li - e20) <= 0.40 * atr_prev and c[i - 1] >= e20 - 0.50 * atr_prev)
                )
                reclaims = ci > c[i - 1] or ci >= 0.5 * (h[i - 1] + l[i - 1])
                counter_tight = reg in (-2, -3)
                allow_ct = not counter_tight or (i - last_bear_tl_break_idx <= 30)
                if has_rej and prior_leg and good_loc and reclaims and allow_ct:
                    emit(
                        i, i, "REVERSAL_BAR", 1, 1, "signal-bars", li, "below",
                        "逆势多头反转K(等二次)" if counter_tight else "多头反转K",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )
            elif is_bear and close_pos <= 0.38 and body_pct >= 0.16 and 0.75 * med_r <= rng <= 2.35 * med_r:
                has_rej = (up_tail_pct >= 0.25 and dn_tail_pct <= 0.22) or (
                    hi >= max(h[i - 1], h[i - 2]) and ci < l[i - 1] and dn_tail_pct <= 0.22
                )
                prior_leg = (
                    (hi - ll10_prev) >= 1.8 * med_r
                    and c[i - 1] >= ll10_prev + 0.65 * med_r
                    and (hi >= max(h[i - 1], h[i - 2]) or c[i - 1] > o[i - 1])
                )
                good_loc = (
                    hi >= hh10_prev - 0.20 * med_r
                    or abs(hi - hh20_prev) <= 0.30 * med_r
                    or (ai == -1 and abs(hi - e20) <= 0.40 * atr_prev and c[i - 1] <= e20 + 0.50 * atr_prev)
                )
                reclaims = ci < c[i - 1] or ci <= 0.5 * (h[i - 1] + l[i - 1])
                counter_tight = reg in (2, 3)
                allow_ct = not counter_tight or (i - last_bull_tl_break_idx <= 30)
                if has_rej and prior_leg and good_loc and reclaims and allow_ct:
                    emit(
                        i, i, "REVERSAL_BAR", -1, 1, "signal-bars", hi, "above",
                        "逆势空头反转K(等二次)" if counter_tight else "空头反转K",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )

            # 2-Bar Reversal (Trends Ch.6: comparable opposing strong bars + genuine prior leg + location)
            b1_rng = max(1e-9, h[i - 1] - l[i - 1])
            lo2 = min(li, l[i - 1])
            hi2 = max(hi, h[i - 1])
            if (
                sbear_hist[i - 1] == 1
                and b1_rng >= 0.80 * med_r
                and strong_bull
                and 0.65 * b1_rng <= rng <= 1.75 * b1_rng
                and abs(li - l[i - 1]) <= 0.50 * atr_prev
                and ci >= o[i - 1] - 0.15 * b1_rng
                and (hh10_prev - lo2) >= 1.6 * med_r
                and (lo2 <= ll10_prev + 0.35 * med_r or (ai == 1 and lo2 <= e20 + 0.35 * atr_prev))
            ):
                emit(
                    i, i, "TWO_BAR_REVERSAL", 1, 1, "signal-bars", lo2, "below", "两K反转↑",
                    cooldown=12, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif (
                sbull_hist[i - 1] == 1
                and b1_rng >= 0.80 * med_r
                and strong_bear
                and 0.65 * b1_rng <= rng <= 1.75 * b1_rng
                and abs(hi - h[i - 1]) <= 0.50 * atr_prev
                and ci <= o[i - 1] + 0.15 * b1_rng
                and (hi2 - ll10_prev) >= 1.6 * med_r
                and (hi2 >= hh10_prev - 0.35 * med_r or (ai == -1 and hi2 >= e20 - 0.35 * atr_prev))
            ):
                emit(
                    i, i, "TWO_BAR_REVERSAL", -1, 1, "signal-bars", hi2, "above", "两K反转↓",
                    cooldown=12, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )

        # Strong Trend Bar (clean body >= 60%, extreme close, minimal opposing tail, not Barbwire/giant climax)
        if (
            ready
            and reg != 9
            and strong_bull
            and body_pct >= 0.60
            and body >= max(1.20 * med_body, 1.05 * atr_prev)
            and close_pos >= 0.80
            and rng <= 2.35 * med_r
        ):
            emit(
                i, i, "STRONG_TREND_BAR", 1, 1, "strength", li, "below", "强多趋势K",
                cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )
        elif (
            ready
            and reg != 9
            and strong_bear
            and body_pct >= 0.60
            and body >= max(1.20 * med_body, 1.05 * atr_prev)
            and close_pos <= 0.20
            and rng <= 2.35 * med_r
        ):
            emit(
                i, i, "STRONG_TREND_BAR", -1, 1, "strength", hi, "above", "强空趋势K",
                cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )

        # ---- Realm 2: Always In & Market Cycle ----
        if ai_flip == 1:
            emit(
                i, i, "ALWAYS_IN_FLIP", 1, 2, "always-in", li, "below", "AI 翻多",
                cooldown=4, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                ictEquiv="ICT 位移看多 / MSS 候选",
            )
        elif ai_flip == -1:
            emit(
                i, i, "ALWAYS_IN_FLIP", -1, 2, "always-in", hi, "above", "AI 翻空",
                cooldown=4, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                ictEquiv="ICT 位移看空 / MSS 候选",
            )

        if ready and i >= 3 and bull3 == 3 and sbull_hist[i - 3] == 0:
            r1s = max(1e-9, h[i - 1] - l[i - 1])
            r2s = max(1e-9, h[i - 2] - l[i - 2])
            ov_a = max(0.0, min(hi, h[i - 1]) - max(li, l[i - 1])) / max(rng, r1s)
            ov_b = max(0.0, min(h[i - 1], h[i - 2]) - max(l[i - 1], l[i - 2])) / max(r1s, r2s)
            if (
                ci > c[i - 1] > c[i - 2]
                and (ci - o[i - 2]) >= 1.8 * atr_prev
                and ov_a <= 0.45
                and ov_b <= 0.45
                and ci > e20
                and ((c[i - 3] - ema20[i - 3]) / atr_prev) <= 2.3
            ):
                emit(
                    i, i, "SPIKE_LAUNCH", 1, 2, "spike-channel", hi, "above", "多头脉冲↑",
                    cooldown=12, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
        elif ready and i >= 3 and bear3 == 3 and sbear_hist[i - 3] == 0:
            r1s = max(1e-9, h[i - 1] - l[i - 1])
            r2s = max(1e-9, h[i - 2] - l[i - 2])
            ov_a = max(0.0, min(hi, h[i - 1]) - max(li, l[i - 1])) / max(rng, r1s)
            ov_b = max(0.0, min(h[i - 1], h[i - 2]) - max(l[i - 1], l[i - 2])) / max(r1s, r2s)
            if (
                ci < c[i - 1] < c[i - 2]
                and (o[i - 2] - ci) >= 1.8 * atr_prev
                and ov_a <= 0.45
                and ov_b <= 0.45
                and ci < e20
                and ((ema20[i - 3] - c[i - 3]) / atr_prev) <= 2.3
            ):
                emit(
                    i, i, "SPIKE_LAUNCH", -1, 2, "spike-channel", li, "below", "空头脉冲↓",
                    cooldown=12, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )

        # Micro-channel & first break (Trends Ch.16: real travel, non-barbwire, accurate bar count)
        prev_mc_up, prev_mc_dn = mc_up, mc_dn
        mc_up = mc_up + 1 if (i > 0 and li >= l[i - 1]) else 0
        mc_dn = mc_dn + 1 if (i > 0 and hi <= h[i - 1]) else 0
        if ready and mc_up == 0 and prev_mc_up >= 5 and regime[i - 1] != 9:
            mc_start = max(0, i - prev_mc_up - 1)
            travel = max(h[mc_start:i]) - l[mc_start]
            bull_closes = sum(1 for k in range(mc_start, i) if c[k] > o[k])
            violent_break = strong_bear and ci < min(l[i - 1], l[max(0, i - 2)])
            if travel >= 1.6 * atr_prev and c[i - 1] > c[mc_start] and bull_closes >= 3 and not violent_break:
                mc_len = prev_mc_up + 1
                emit(
                    i, i, "MICRO_CHANNEL_BREAK", 1, 2, "channels", li, "below", f"{mc_len}K微通道首破",
                    cooldown=10, count=mc_len, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
        if ready and mc_dn == 0 and prev_mc_dn >= 5 and regime[i - 1] != 9:
            mc_start = max(0, i - prev_mc_dn - 1)
            travel = h[mc_start] - min(l[mc_start:i])
            bear_closes = sum(1 for k in range(mc_start, i) if c[k] < o[k])
            violent_break = strong_bull and ci > max(h[i - 1], h[max(0, i - 2)])
            if travel >= 1.6 * atr_prev and c[i - 1] < c[mc_start] and bear_closes >= 3 and not violent_break:
                mc_len = prev_mc_dn + 1
                emit(
                    i, i, "MICRO_CHANNEL_BREAK", -1, 2, "channels", hi, "above", f"{mc_len}K微通道首破",
                    cooldown=10, count=mc_len, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )

        if ready and reg == 9 and (i == 0 or regime[i - 1] != 9):
            emit(
                i, i, "TIGHT_TR_BARBWIRE", 0, 2, "triangles", hi, "above",
                "铁丝网停手区" if barb_now else "紧密震荡区间",
                cooldown=20, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
            )

        # ---- Realm 3: Pullback Counts (Strict With-Trend & Constructive Trigger!) ----
        if ready and reg != 9:
            if h_tag == 1 and ai == 1 and reg in (2, 3) and is_bull and close_pos >= 0.55:
                emit(
                    i, i, "H1_L1_PB", 1, 3, "bar-count", li, "below", "H1 顺势回调",
                    cooldown=10, count=1, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif h_tag == 2 and ai == 1 and reg in (1, 2, 3):
                pb_s = h_start if h_start is not None else max(0, i - 8)
                pb_lo = min(l[pb_s : i + 1])
                pb_depth = (leg_hi - pb_lo) if leg_hi is not None else 0.0
                constructive = (is_bull and close_pos >= 0.52) or (c[i - 1] > o[i - 1] and close_pos >= 0.50)
                if pb_depth >= 0.85 * atr_prev and pb_lo <= e20 + 0.90 * med_r and constructive:
                    emit(
                        i, i, "H2_L2_PB", 1, 3, "pullbacks", li, "below", "H2 二段回调买",
                        cooldown=8, count=2, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )

            if l_tag == 1 and ai == -1 and reg in (-2, -3) and is_bear and close_pos <= 0.45:
                emit(
                    i, i, "H1_L1_PB", -1, 3, "bar-count", hi, "above", "L1 顺势反弹",
                    cooldown=10, count=1, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif l_tag == 2 and ai == -1 and reg in (-1, -2, -3):
                pb_s = l_start if l_start is not None else max(0, i - 8)
                pb_hi = max(h[pb_s : i + 1])
                pb_depth = (pb_hi - leg_lo) if leg_lo is not None else 0.0
                constructive = (is_bear and close_pos <= 0.48) or (c[i - 1] < o[i - 1] and close_pos <= 0.50)
                if pb_depth >= 0.85 * atr_prev and pb_hi >= e20 - 0.90 * med_r and constructive:
                    emit(
                        i, i, "H2_L2_PB", -1, 3, "pullbacks", hi, "above", "L2 二段反弹卖",
                        cooldown=8, count=2, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )

        # 20 Gap Bars & First EMA Gap Bar / MAG (Ranges Ch.13, 14)
        prev_up_run, prev_dn_run = up_run, dn_run
        up_run = up_run + 1 if li > e20 else 0
        dn_run = dn_run + 1 if hi < e20 else 0
        fully_below = hi < e20
        fully_above = li > e20

        if ready:
            if up_run == 0 and prev_up_run >= 20 and i >= 10 and e20 > ema20[i - 10]:
                if ci >= e20 - 0.40 * atr_prev and not (strong_bear and ci < e20 - 0.25 * atr_prev):
                    emit(
                        i, i, "TWENTY_GAP_BARS", 1, 3, "ema", li, "below", f"20GB({prev_up_run}K首碰)",
                        cooldown=12, count=prev_up_run, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )
            elif dn_run == 0 and prev_dn_run >= 20 and i >= 10 and e20 < ema20[i - 10]:
                if ci <= e20 + 0.40 * atr_prev and not (strong_bull and ci > e20 + 0.25 * atr_prev):
                    emit(
                        i, i, "TWENTY_GAP_BARS", -1, 3, "ema", hi, "above", f"20GB({prev_dn_run}K首碰)",
                        cooldown=12, count=prev_dn_run, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )

            # Reconciled MAG Polarity:
            # side=1 -> Bull-trend MAG (first bar completely below rising EMA20 after sustained bull trend)
            # side=-1 -> Bear-trend MAG (first bar completely above falling EMA20 after sustained bear trend)
            if fully_below and since_below >= 18 and i >= 20 and e20 > ema20[i - 20] and above_cnt20_prev >= 14 and ai == 1:
                emit(
                    i, i, "EMA_GAP_BAR", 1, 3, "ema", li, "below", "多头均线缺口K(MAG)",
                    cooldown=14, count=since_below, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
            elif fully_above and since_above >= 18 and i >= 20 and e20 < ema20[i - 20] and above_cnt20_prev <= 6 and ai == -1:
                emit(
                    i, i, "EMA_GAP_BAR", -1, 3, "ema", hi, "above", "空头均线缺口K(MAG)",
                    cooldown=14, count=since_above, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                )
        since_below = 0 if fully_below else since_below + 1
        since_above = 0 if fully_above else since_above + 1

        # Breakout & Follow-Through (Ranges Ch.2, 3, 5) — NO doji FT_OK, exact hh20_prev2 auxPrice!
        if ready and i >= 2:
            if bo_up_hist[i - 1] == 1:
                if ft_ok_up:
                    emit(
                        i, i, "BREAKOUT_FT_OK", 1, 3, "breakouts", hi, "above", "突破+跟进✓",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist, auxPrice=round(hh20_prev2, dp),
                    )
                elif is_bear or is_doji or close_pos < 0.45 or ci <= hh20_prev2 or ci < 0.5 * (h[i - 1] + l[i - 1]):
                    emit(
                        i, i, "BREAKOUT_FT_WEAK", -1, 3, "breakouts", hi, "above", "突破跟进差✗",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist, auxPrice=round(hh20_prev2, dp),
                    )
            if bo_dn_hist[i - 1] == 1:
                if ft_ok_dn:
                    emit(
                        i, i, "BREAKOUT_FT_OK", -1, 3, "breakouts", li, "below", "破位+跟进✓",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist, auxPrice=round(ll20_prev2, dp),
                    )
                elif is_bull or is_doji or close_pos > 0.55 or ci >= ll20_prev2 or ci > 0.5 * (h[i - 1] + l[i - 1]):
                    emit(
                        i, i, "BREAKOUT_FT_WEAK", 1, 3, "breakouts", li, "below", "破位跟进差✗",
                        cooldown=8, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist, auxPrice=round(ll20_prev2, dp),
                    )

            # Failed Breakout Trap (TR / Broad Channel / Late Climax; 2-bar & 1-bar rejection traps)
            trap_ctx = reg in (0, 1, -1) or abs(dist_e) >= 1.8
            if trap_ctx:
                bull_trap_2 = newhi_hist[i - 1] == 1 and ci < hh20_prev2 and ci < l[i - 1] and is_bear and close_pos <= 0.42
                bull_trap_1 = hi > hh20_prev and ci < hh20_prev and is_bear and up_tail_pct >= 0.35 and close_pos <= 0.35 and rng >= 1.0 * med_r
                bear_trap_2 = newlo_hist[i - 1] == 1 and ci > ll20_prev2 and ci > h[i - 1] and is_bull and close_pos >= 0.58
                bear_trap_1 = li < ll20_prev and ci > ll20_prev and is_bull and dn_tail_pct >= 0.35 and close_pos >= 0.65 and rng >= 1.0 * med_r
                if bull_trap_2 or bull_trap_1:
                    ref_lvl = hh20_prev2 if bull_trap_2 else hh20_prev
                    emit(
                        i, i, "FAILED_BREAKOUT_TRAP", -1, 4, "traps", hi, "above", "多头陷阱·失败突破",
                        cooldown=10, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        auxPrice=round(ref_lvl, dp), ictEquiv="ICT 扫买方流动性(BSL)后收回",
                    )
                elif bear_trap_2 or bear_trap_1:
                    ref_lvl = ll20_prev2 if bear_trap_2 else ll20_prev
                    emit(
                        i, i, "FAILED_BREAKOUT_TRAP", 1, 4, "traps", li, "below", "空头陷阱·失败突破",
                        cooldown=10, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        auxPrice=round(ref_lvl, dp), ictEquiv="ICT 扫卖方流动性(SSL)后收回",
                    )

        # ---- Causal FVG & Brooks Micro Measuring Gap (Anchored on displacement bar i-1, confirmed at i!) ----
        if ready and i >= 2:
            gap_th = 0.22 * atr_prev
            b1_body = abs(c[i - 1] - o[i - 1])
            b1_rng_g = max(1e-9, h[i - 1] - l[i - 1])
            b1_cpos = round((c[i - 1] - l[i - 1]) / b1_rng_g, 2)
            b1_batr = round(b1_body / atr_prev, 2)
            b1_edist = round((c[i - 1] - ema20[i - 1]) / atr_prev, 2)
            # Bullish FVG: bar i low > bar i-2 high
            if li - h[i - 2] >= gap_th and c[i - 1] > o[i - 1]:
                is_mg = sbull_hist[i - 1] == 1 and b1_body >= 0.85 * atr_prev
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
                if is_mg and reg in (1, 2, 3) and close_pos >= 0.35 and b1_edist <= 2.4:
                    emit(
                        i - 1, i, "MEASURING_GAP", 1, 3, "gaps", l[i - 1], "below", "多头测量缺口",
                        cooldown=14, bodyAtr=b1_batr, closePos=b1_cpos, emaDistAtr=b1_edist,
                        auxPrice=round(0.5 * (li + h[i - 2]), dp), ictEquiv="ICT 看涨位移 FVG",
                    )
            # Bearish FVG: bar i-2 low > bar i high
            elif l[i - 2] - hi >= gap_th and c[i - 1] < o[i - 1]:
                is_mg = sbear_hist[i - 1] == 1 and b1_body >= 0.85 * atr_prev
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
                if is_mg and reg in (-1, -2, -3) and close_pos <= 0.65 and b1_edist >= -2.4:
                    emit(
                        i - 1, i, "MEASURING_GAP", -1, 3, "gaps", h[i - 1], "above", "空头测量缺口",
                        cooldown=14, bodyAtr=b1_batr, closePos=b1_cpos, emaDistAtr=b1_edist,
                        auxPrice=round(0.5 * (l[i - 2] + hi), dp), ictEquiv="ICT 看跌位移 FVG",
                    )

        # Check FVG mitigation (body-close invalidation) & ICT FVG Retest (newest-first, displacement-only, CE 50% respect!)
        still_open: list[dict[str, Any]] = []
        retested_this_bar = False
        # First update mitigation status in chronological order
        for z in open_fvgs:
            if i <= z["confirmIdx"]:
                still_open.append(z)
                continue
            if i > z["endIdx"]:
                continue
            if z["side"] == 1 and ci < z["bottom"]:
                z["mitigatedIdx"] = i
                z["endIdx"] = i
                continue
            if z["side"] == -1 and ci > z["top"]:
                z["mitigatedIdx"] = i
                z["endIdx"] = i
                continue
            still_open.append(z)
        # Then check retest newest-first
        if ready and reg != 9:
            for z in reversed(still_open):
                if retested_this_bar or i <= z["confirmIdx"] or not z["isMeasuringGap"] or z["id"] in fvg_retested:
                    continue
                ce = 0.5 * (z["top"] + z["bottom"])
                if z["side"] == 1:
                    aligned = ai == 1 or reg not in (-2, -3)
                    if aligned and l[i - 1] > z["bottom"] and li <= z["top"] and ci >= ce and is_bull and not is_doji and close_pos >= 0.55:
                        fvg_retested.add(z["id"])
                        retested_this_bar = True
                        emit(
                            i, i, "ICT_FVG_RETEST", 1, 5, "gaps", li, "below", "ICT FVG 回踩(多)",
                            cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                            auxPrice=z["bottom"], ictEquiv="Brooks 突破后首次缺口回踩测试",
                        )
                else:
                    aligned = ai == -1 or reg not in (2, 3)
                    if aligned and h[i - 1] < z["top"] and hi >= z["bottom"] and ci <= ce and is_bear and not is_doji and close_pos <= 0.45:
                        fvg_retested.add(z["id"])
                        retested_this_bar = True
                        emit(
                            i, i, "ICT_FVG_RETEST", -1, 5, "gaps", hi, "above", "ICT FVG 回踩(空)",
                            cooldown=14, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                            auxPrice=z["top"], ictEquiv="Brooks 跌破后首次缺口回踩测试",
                        )
        open_fvgs = still_open[-12:]

        # ---- Climax Exhaustion (Trends Ch.2; Reversals Ch.4: actual large trend bar + mature trend!) ----
        if ci < e20:
            bull_climax = 0
        if ci > e20:
            bear_climax = 0
        if ready:
            if (
                is_bull
                and body_pct >= 0.55
                and close_pos >= 0.72
                and up_tail_pct <= 0.22
                and rng >= 2.25 * med_r
                and body >= 1.50 * atr_prev
                and dist_e >= 1.7
                and above_cnt20_prev >= 13
            ):
                nxt_cnt = bull_climax + 1
                if emit(
                    i, i, "CLIMAX_EXHAUSTION", 1, 4, "climax", hi, "above",
                    f"买入高潮#{nxt_cnt}" if nxt_cnt >= 2 else "买入高潮?",
                    cooldown=10, count=nxt_cnt, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                ):
                    bull_climax = nxt_cnt
            elif (
                is_bear
                and body_pct >= 0.55
                and close_pos <= 0.28
                and dn_tail_pct <= 0.22
                and rng >= 2.25 * med_r
                and body >= 1.50 * atr_prev
                and dist_e <= -1.7
                and above_cnt20_prev <= 7
            ):
                nxt_cnt = bear_climax + 1
                if emit(
                    i, i, "CLIMAX_EXHAUSTION", -1, 4, "climax", li, "below",
                    f"卖出高潮#{nxt_cnt}" if nxt_cnt >= 2 else "卖出高潮?",
                    cooldown=10, count=nxt_cnt, bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                ):
                    bear_climax = nxt_cnt

        # ---- Active Trendline Break check (Trends Ch.13; Reversals Ch.3: decisive break + MTR prerequisite) ----
        if active_bull_tl is not None and active_bull_tl.get("brokenIdx") is None:
            dx = active_bull_tl["x2"] - active_bull_tl["x1"]
            if dx > 0:
                proj = active_bull_tl["y1"] + (active_bull_tl["y2"] - active_bull_tl["y1"]) * ((i - active_bull_tl["x1"]) / dx)
                proj_prev = active_bull_tl["y1"] + (active_bull_tl["y2"] - active_bull_tl["y1"]) * ((i - 1 - active_bull_tl["x1"]) / dx)
                single_brk = is_bear and body_pct >= 0.45 and body >= 0.65 * atr_prev and close_pos <= 0.38 and ci < proj - 0.20 * atr_prev
                two_bar_brk = i >= 2 and is_bear and c[i - 1] < o[i - 1] and ci < proj and c[i - 1] < proj_prev and (o[i - 1] - ci) >= 1.1 * atr_prev
                if single_brk or two_bar_brk:
                    active_bull_tl["brokenIdx"] = i
                    active_bull_tl["endIdx"] = min(n - 1, i + 12)
                    last_bull_tl_break_idx = i
                    last_bull_tl_ext_hi = max(h[max(0, active_bull_tl["x1"]) : i + 1])
                    last_bull_tl_was_trend = above_cnt20_prev >= 12 or ai_prev == 1
                    emit(
                        i, i, "TRENDLINE_BREAK", -1, 4, "lines", ci, "above", "跌破多头趋势线",
                        cooldown=12, auxPrice=round(proj, dp), bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )
        if active_bear_tl is not None and active_bear_tl.get("brokenIdx") is None:
            dx = active_bear_tl["x2"] - active_bear_tl["x1"]
            if dx > 0:
                proj = active_bear_tl["y1"] + (active_bear_tl["y2"] - active_bear_tl["y1"]) * ((i - active_bear_tl["x1"]) / dx)
                proj_prev = active_bear_tl["y1"] + (active_bear_tl["y2"] - active_bear_tl["y1"]) * ((i - 1 - active_bear_tl["x1"]) / dx)
                single_brk = is_bull and body_pct >= 0.45 and body >= 0.65 * atr_prev and close_pos >= 0.62 and ci > proj + 0.20 * atr_prev
                two_bar_brk = i >= 2 and is_bull and c[i - 1] > o[i - 1] and ci > proj and c[i - 1] > proj_prev and (ci - o[i - 1]) >= 1.1 * atr_prev
                if single_brk or two_bar_brk:
                    active_bear_tl["brokenIdx"] = i
                    active_bear_tl["endIdx"] = min(n - 1, i + 12)
                    last_bear_tl_break_idx = i
                    last_bear_tl_ext_lo = min(l[max(0, active_bear_tl["x1"]) : i + 1])
                    last_bear_tl_was_trend = above_cnt20_prev <= 8 or ai_prev == -1
                    emit(
                        i, i, "TRENDLINE_BREAK", 1, 4, "lines", ci, "below", "突破空头趋势线",
                        cooldown=12, auxPrice=round(proj, dp), bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    )

        # ---- Strictly Causal Confirmed Swings (pivot at piv = i - lr, confirmed ONLY at i!) ----
        if i >= 2 * lr + 4:
            piv = i - lr
            dt_tol = 0.40 * atr_prev

            # Strict tie-break eliminates plateau duplicate swings!
            is_sh = (
                h[piv] > max(h[piv - lr : piv])
                and h[piv] >= max(h[piv + 1 : piv + lr + 1])
                and (not sh_list or piv - sh_list[-1][0] >= 4)
            )
            if is_sh:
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

                # Double Top (with span, neckline depth, no overshoot, still intact at confirm i!)
                if tag == "DT" and sh_list:
                    p1_i, p1, _ = sh_list[-1]
                    span_dt = piv - p1_i
                    if 6 <= span_dt <= 75 and ci <= max(p1, p_h):
                        neck_lo = min(l[p1_i + 1 : piv])
                        mid_hi = max(h[p1_i + 1 : piv])
                        if (min(p1, p_h) - neck_lo) >= 1.1 * atr_prev and mid_hi <= max(p1, p_h) + 0.30 * atr_prev:
                            dt_lbl = "双顶熊旗" if ai == -1 else "双顶确认"
                            emit(
                                piv, i, "DOUBLE_TOP_BOTTOM", -1, 4, "flags", p_h, "above", dt_lbl,
                                cooldown=12, auxBars=[p1_i, piv], auxPrice=round(p1, dp),
                                ictEquiv="ICT 相对等高点(EQH)流动性池",
                            )

                # Wedge Top (3 distinct ascending pushes, rising channel lows, genuine deceleration/convergence!)
                if len(sh_list) >= 2 and ci < p_h:
                    p1_i, p1, _ = sh_list[-2]
                    p2_i, p2, _ = sh_list[-1]
                    s12 = p2_i - p1_i
                    s23 = piv - p2_i
                    tot_s = piv - p1_i
                    if p_h > p2 > p1 and 4 <= s12 <= 35 and 4 <= s23 <= 35 and 10 <= tot_s <= 85:
                        lo12 = min(l[p1_i : p2_i + 1])
                        lo23 = min(l[p2_i : piv + 1])
                        decel = (p_h - p2) <= 0.90 * (p2 - p1) or ((p_h - p2) / s23) <= 0.85 * ((p2 - p1) / s12)
                        if lo23 > lo12 and (p1 - lo12) >= 0.70 * atr_prev and (p2 - lo23) >= 0.70 * atr_prev and decel:
                            emit(
                                piv, i, "WEDGE_THREE_PUSH", -1, 4, "wedges", p_h, "above", "楔形顶·三推",
                                cooldown=16, auxBars=[p1_i, p2_i, piv],
                                ictEquiv="ICT 三推扫流动性(Three Drives)",
                            )

                # MTR Top (STRICT causal order piv > tl_break_idx, prior bull trend, EMA penetration, LH/DT/slight-HH!)
                if (
                    last_bull_tl_was_trend
                    and last_bull_tl_break_idx > 0
                    and piv > last_bull_tl_break_idx
                    and (piv - last_bull_tl_break_idx) <= 35
                    and ci < p_h
                ):
                    pen_ema = min(l[last_bull_tl_break_idx : piv + 1]) <= ema20[last_bull_tl_break_idx] + 0.35 * atr_prev
                    valid_v2 = (
                        tag in ("LH", "DT")
                        or (tag == "HH" and 0 < (p_h - last_bull_tl_ext_hi) <= 1.0 * atr_prev)
                    )
                    near_ext = abs(p_h - last_bull_tl_ext_hi) <= 2.0 * atr_prev
                    has_bear_rev = c[piv] < o[piv] or (piv + 1 <= i and c[piv + 1] < o[piv + 1])
                    if pen_ema and valid_v2 and near_ext and has_bear_rev:
                        mtr_lbl = (
                            "MTR 顶部(二次投票)"
                            if tag == "LH"
                            else "MTR 双顶反转"
                            if tag == "DT"
                            else "MTR 假新高反转"
                        )
                        if emit(
                            piv, i, "MTR_SETUP", -1, 4, "reversals", p_h, "above", mtr_lbl,
                            cooldown=18, auxBars=[last_bull_tl_break_idx, piv],
                        ):
                            last_bull_tl_break_idx = -999

                # Valid Bear Trendline (dx >= 7, body integrity, NOT already broken at birth!) & Measured Move Down
                if sh_list and p_h < sh_list[-1][1]:
                    x1, y1, _ = sh_list[-1]
                    dx_tl = piv - x1
                    if 7 <= dx_tl <= 65:
                        slope_tl = (p_h - y1) / dx_tl
                        proj_birth = y1 + slope_tl * (i - x1)
                        clean_body = all(
                            c[k] <= (y1 + slope_tl * (k - x1)) + 0.30 * max(1e-9, atr[k])
                            for k in range(x1 + 1, piv)
                        )
                        if clean_body and ci <= proj_birth + 0.15 * atr_prev:
                            if active_bear_tl is not None and active_bear_tl["endIdx"] > i:
                                active_bear_tl["endIdx"] = i
                            tl_obj = {
                                "id": tl_id,
                                "x1": x1,
                                "y1": round(y1, dp),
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
                        a_i, a_px = sh_list[-1][0], sh_list[-1][1]
                        b_i, b_px = sl_list[-1][0], sl_list[-1][1]
                        leg1 = a_px - b_px
                        retr = (p_h - b_px) / max(1e-9, leg1)
                        if leg1 >= 1.5 * atr_prev and (b_i - a_i) >= 4 and (piv - b_i) >= 3 and 0.20 <= retr <= 0.80:
                            mm_target = round(p_h - leg1, dp)
                            measured_moves.append(
                                {
                                    "id": mm_id,
                                    "aIdx": a_i,
                                    "aPx": round(a_px, dp),
                                    "bIdx": b_i,
                                    "bPx": round(b_px, dp),
                                    "cIdx": piv,
                                    "cPx": round(p_h, dp),
                                    "targetPx": mm_target,
                                    "confirmIdx": i,
                                    "endIdx": min(n - 1, i + 36),
                                    "side": -1,
                                }
                            )
                            mm_id += 1

                sh_list.append((piv, p_h, tag))
                if len(sh_list) > 8:
                    sh_list.pop(0)

            is_sl = (
                l[piv] < min(l[piv - lr : piv])
                and l[piv] <= min(l[piv + 1 : piv + lr + 1])
                and (not sl_list or piv - sl_list[-1][0] >= 4)
            )
            if is_sl:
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

                # Double Bottom (span, neckline depth, no overshoot, intact at confirm i!)
                if tag == "DB" and sl_list:
                    q1_i, q1, _ = sl_list[-1]
                    span_db = piv - q1_i
                    if 6 <= span_db <= 75 and ci >= min(q1, p_l):
                        neck_hi = max(h[q1_i + 1 : piv])
                        mid_lo = min(l[q1_i + 1 : piv])
                        if (neck_hi - max(q1, p_l)) >= 1.1 * atr_prev and mid_lo >= min(q1, p_l) - 0.30 * atr_prev:
                            db_lbl = "双底牛旗" if ai == 1 else "双底确认"
                            emit(
                                piv, i, "DOUBLE_TOP_BOTTOM", 1, 4, "flags", p_l, "below", db_lbl,
                                cooldown=12, auxBars=[q1_i, piv], auxPrice=round(q1, dp),
                                ictEquiv="ICT 相对等低点(EQL)流动性池",
                            )

                # Wedge Bottom (3 distinct descending pushes, falling highs, genuine deceleration!)
                if len(sl_list) >= 2 and ci > p_l:
                    q1_i, q1, _ = sl_list[-2]
                    q2_i, q2, _ = sl_list[-1]
                    s12 = q2_i - q1_i
                    s23 = piv - q2_i
                    tot_s = piv - q1_i
                    if p_l < q2 < q1 and 4 <= s12 <= 35 and 4 <= s23 <= 35 and 10 <= tot_s <= 85:
                        hi12 = max(h[q1_i : q2_i + 1])
                        hi23 = max(h[q2_i : piv + 1])
                        decel = (q2 - p_l) <= 0.90 * (q1 - q2) or ((q2 - p_l) / s23) <= 0.85 * ((q1 - q2) / s12)
                        if hi23 < hi12 and (hi12 - q1) >= 0.70 * atr_prev and (hi23 - q2) >= 0.70 * atr_prev and decel:
                            emit(
                                piv, i, "WEDGE_THREE_PUSH", 1, 4, "wedges", p_l, "below", "楔形底·三推",
                                cooldown=16, auxBars=[q1_i, q2_i, piv],
                                ictEquiv="ICT 三推扫低流动性(Three Drives)",
                            )

                # MTR Bottom (STRICT causal order piv > tl_break_idx, prior bear trend, EMA penetration, HL/DB/slight-LL!)
                if (
                    last_bear_tl_was_trend
                    and last_bear_tl_break_idx > 0
                    and piv > last_bear_tl_break_idx
                    and (piv - last_bear_tl_break_idx) <= 35
                    and ci > p_l
                ):
                    pen_ema = max(h[last_bear_tl_break_idx : piv + 1]) >= ema20[last_bear_tl_break_idx] - 0.35 * atr_prev
                    valid_v2 = (
                        tag in ("HL", "DB")
                        or (tag == "LL" and 0 < (last_bear_tl_ext_lo - p_l) <= 1.0 * atr_prev)
                    )
                    near_ext = abs(p_l - last_bear_tl_ext_lo) <= 2.0 * atr_prev
                    has_bull_rev = c[piv] > o[piv] or (piv + 1 <= i and c[piv + 1] > o[piv + 1])
                    if pen_ema and valid_v2 and near_ext and has_bull_rev:
                        mtr_lbl = (
                            "MTR 底部(二次投票)"
                            if tag == "HL"
                            else "MTR 双底反转"
                            if tag == "DB"
                            else "MTR 假新低反转"
                        )
                        if emit(
                            piv, i, "MTR_SETUP", 1, 4, "reversals", p_l, "below", mtr_lbl,
                            cooldown=18, auxBars=[last_bear_tl_break_idx, piv],
                        ):
                            last_bear_tl_break_idx = -999

                # Valid Bull Trendline (dx >= 7, body integrity, NOT born broken!) & Measured Move Up
                if sl_list and p_l > sl_list[-1][1]:
                    x1, y1, _ = sl_list[-1]
                    dx_tl = piv - x1
                    if 7 <= dx_tl <= 65:
                        slope_tl = (p_l - y1) / dx_tl
                        proj_birth = y1 + slope_tl * (i - x1)
                        clean_body = all(
                            c[k] >= (y1 + slope_tl * (k - x1)) - 0.30 * max(1e-9, atr[k])
                            for k in range(x1 + 1, piv)
                        )
                        if clean_body and ci >= proj_birth - 0.15 * atr_prev:
                            if active_bull_tl is not None and active_bull_tl["endIdx"] > i:
                                active_bull_tl["endIdx"] = i
                            tl_obj = {
                                "id": tl_id,
                                "x1": x1,
                                "y1": round(y1, dp),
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
                        a_i, a_px = sl_list[-1][0], sl_list[-1][1]
                        b_i, b_px = sh_list[-1][0], sh_list[-1][1]
                        leg1 = b_px - a_px
                        retr = (b_px - p_l) / max(1e-9, leg1)
                        if leg1 >= 1.5 * atr_prev and (b_i - a_i) >= 4 and (piv - b_i) >= 3 and 0.20 <= retr <= 0.80:
                            mm_target = round(p_l + leg1, dp)
                            measured_moves.append(
                                {
                                    "id": mm_id,
                                    "aIdx": a_i,
                                    "aPx": round(a_px, dp),
                                    "bIdx": b_i,
                                    "bPx": round(b_px, dp),
                                    "cIdx": piv,
                                    "cPx": round(p_l, dp),
                                    "targetPx": mm_target,
                                    "confirmIdx": i,
                                    "endIdx": min(n - 1, i + 36),
                                    "side": 1,
                                }
                            )
                            mm_id += 1

                sl_list.append((piv, p_l, tag))
                if len(sl_list) > 8:
                    sl_list.pop(0)

        # ---- Realm 5: ICT Empirical Lens (Strictly Untaken Liquidity Sweep & True Reversal MSS!) ----
        if ready and sh_list:
            ref_hi_idx, ref_hi, _ = sh_list[-1]
            if (
                ref_hi_idx not in swept_sh
                and 4 <= i - ref_hi_idx <= 50
                and hi > ref_hi
            ):
                untaken = max(h[ref_hi_idx + 1 : i]) <= ref_hi
                swept_sh.add(ref_hi_idx)
                if untaken and ci < ref_hi and up_tail_pct >= 0.28 and close_pos <= 0.45 and (ci <= oi or up_tail_pct >= 0.42):
                    last_bsl_sweep_idx = i
                    emit(
                        i, i, "ICT_LIQUIDITY_SWEEP", -1, 5, "traps", hi, "above", "ICT 扫高流动性(BSL)",
                        cooldown=12, auxBars=[ref_hi_idx], auxPrice=round(ref_hi, dp),
                        bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        ictEquiv="Brooks 摆动高点失败突破（背景，非独立信号）",
                    )
        if ready and sl_list:
            ref_lo_idx, ref_lo, _ = sl_list[-1]
            if (
                ref_lo_idx not in swept_sl
                and 4 <= i - ref_lo_idx <= 50
                and li < ref_lo
            ):
                untaken = min(l[ref_lo_idx + 1 : i]) >= ref_lo
                swept_sl.add(ref_lo_idx)
                if untaken and ci > ref_lo and dn_tail_pct >= 0.28 and close_pos >= 0.55 and (ci >= oi or dn_tail_pct >= 0.42):
                    last_ssl_sweep_idx = i
                    emit(
                        i, i, "ICT_LIQUIDITY_SWEEP", 1, 5, "traps", li, "below", "ICT 扫低流动性(SSL)",
                        cooldown=12, auxBars=[ref_lo_idx], auxPrice=round(ref_lo, dp),
                        bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        ictEquiv="Brooks 摆动低点失败突破（背景，非独立信号）",
                    )

        # ICT Displacement + MSS (STRICT Reversal Shift — NEVER continuation BOS!)
        if ready and strong_bear and body >= 0.95 * atr_prev and sl_list:
            last_sl_i, last_sl, _ = sl_list[-1]
            if 3 <= i - last_sl_i <= 30 and ci < last_sl - 0.10 * atr_prev:
                untaken_close = min(c[last_sl_i + 1 : i]) >= last_sl
                prior_bullish = (
                    ai_prev != -1
                    or (i - last_bsl_sweep_idx <= 10)
                    or (len(sh_list) >= 2 and sh_list[-1][2] == "HH" and sl_list[-1][2] == "HL")
                )
                if untaken_close and prior_bullish:
                    emit(
                        i, i, "ICT_MSS_DISPLACEMENT", -1, 5, "reversals", ci, "above", "ICT 位移+看跌MSS",
                        cooldown=16, auxBars=[last_sl_i], auxPrice=round(last_sl, dp),
                        bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        ictEquiv="Brooks 强反转破波段低点 / Always In 翻空候选",
                    )
        elif ready and strong_bull and body >= 0.95 * atr_prev and sh_list:
            last_sh_i, last_sh, _ = sh_list[-1]
            if 3 <= i - last_sh_i <= 30 and ci > last_sh + 0.10 * atr_prev:
                untaken_close = max(c[last_sh_i + 1 : i]) <= last_sh
                prior_bearish = (
                    ai_prev != 1
                    or (i - last_ssl_sweep_idx <= 10)
                    or (len(sl_list) >= 2 and sl_list[-1][2] == "LL" and sh_list[-1][2] == "LH")
                )
                if untaken_close and prior_bearish:
                    emit(
                        i, i, "ICT_MSS_DISPLACEMENT", 1, 5, "reversals", ci, "below", "ICT 位移+看涨MSS",
                        cooldown=16, auxBars=[last_sh_i], auxPrice=round(last_sh, dp),
                        bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                        ictEquiv="Brooks 强反转破波段高点 / Always In 翻多候选",
                    )

        # ---- Realm 6: Opening / Prior Day Magnet Test (Intraday <= 60m, Actual Touch, 3-Way Reaction!) ----
        if ready and tf_min <= 60 and prev_day_hi is not None and prev_day_lo is not None:
            touched_pdh = (li <= prev_day_hi <= hi) or (i > cur_day_start and h[i - 1] < prev_day_hi and hi >= prev_day_hi)
            touched_pdl = (li <= prev_day_lo <= hi) or (i > cur_day_start and l[i - 1] > prev_day_lo and li <= prev_day_lo)
            if not tested_pdh_today and touched_pdh:
                tested_pdh_today = True
                if ci > prev_day_hi and is_bull and close_pos >= 0.58:
                    p_side, p_lbl = 1, "突破昨高磁力"
                elif ci < prev_day_hi and (is_bear or (up_tail_pct >= 0.30 and close_pos <= 0.45)):
                    p_side, p_lbl = -1, "昨高磁力受阻"
                else:
                    p_side, p_lbl = 0, "昨高磁力试探"
                emit(
                    i, i, "OPENING_MAGNET_TEST", p_side, 6, "opening", hi, "above", p_lbl,
                    cooldown=18, auxPrice=round(prev_day_hi, dp),
                    bodyAtr=body_atr, closePos=c_pos, emaDistAtr=e_dist,
                    ictEquiv="ICT PDH 前日买方流动性测试",
                )
            if not tested_pdl_today and touched_pdl:
                tested_pdl_today = True
                if ci < prev_day_lo and is_bear and close_pos <= 0.42:
                    p_side, p_lbl = -1, "跌破昨低磁力"
                elif ci > prev_day_lo and (is_bull or (dn_tail_pct >= 0.30 and close_pos >= 0.55)):
                    p_side, p_lbl = 1, "昨低磁力反弹"
                else:
                    p_side, p_lbl = 0, "昨低磁力试探"
                emit(
                    i, i, "OPENING_MAGNET_TEST", p_side, 6, "opening", li, "below", p_lbl,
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

    tl_orig = [
        {k: v for k, v in tl.items() if k not in ("endIdx", "brokenIdx")}
        for tl in res_orig["trendlines"]
        if tl["confirmIdx"] <= cut
    ]
    tl_mut = [
        {k: v for k, v in tl.items() if k not in ("endIdx", "brokenIdx")}
        for tl in res_mut["trendlines"]
        if tl["confirmIdx"] <= cut
    ]
    if tl_orig != tl_mut:
        raise AssertionError("ZERO-LOOKAHEAD FAILED in trendlines")

    mm_orig = [m for m in res_orig["measuredMoves"] if m["confirmIdx"] <= cut]
    mm_mut = [m for m in res_mut["measuredMoves"] if m["confirmIdx"] <= cut]
    if mm_orig != mm_mut:
        raise AssertionError("ZERO-LOOKAHEAD FAILED in measuredMoves")

    mag_orig = [
        {k: v for k, v in mg.items() if k != "endIdx"}
        for mg in res_orig["magnets"]
        if mg["startIdx"] <= cut
    ]
    mag_mut = [
        {k: v for k, v in mg.items() if k != "endIdx"}
        for mg in res_mut["magnets"]
        if mg["startIdx"] <= cut
    ]
    if mag_orig != mag_mut:
        raise AssertionError("ZERO-LOOKAHEAD FAILED in magnets")

    print(f"  [PASS] Zero-lookahead future-mutation verified (cut={cut}, {len(ev_orig)} causal events + overlays identical)")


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
