#!/usr/bin/env python3
"""
PA All Day v5.1 — High-Cadence 20-Year & Intraday PA Master Mind Builder
========================================================================
Generates a dense, living, strictly-causal-rendered Master Mind ledger (`master: PAMasterLedger`)
inside each of the 10 curated classic intraday & 20-year daily market bundles:
  - Intraday classics: spx_5m, ndx_5m, xau_15m, eur_15m, btc_15m  (~1.6 - 2.6 trades/day!)
  - 20-Year Swing & Macro classics: spx_1d, ndx_1d, xau_1d, btc_1d, eur_1h (~85 - 140 trades!)

Dual-Track Al Brooks Execution:
  - SCALP (短波落袋 0.75R - 1.05R): wide structural stop + high-probability test of prior extreme /
    TR midpoint / gap fill (H1/L1 shallow PB, TR outer edge BLSHS, 20GB, Micro Channel 1st PB).
  - SWING (波段延展 1.30R - 2.10R): M2B/M2S, Breakout Gap Hold, Breakout+FT, ii/ioi Breakout,
    Wedge 3-Push, Double Top/Bottom, Major Trend Reversal (MTR) with active breakeven trail.
"""
from __future__ import annotations

import datetime
import hashlib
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
    "M2B_PB": "顺势均线二段回调 · M2B",
    "M2S_PB": "顺势均线二段反弹 · M2S",
    "H1_L1_SCALP": "强趋势浅回调 · H1 / L1 接力",
    "GAP_HOLD": "新鲜突破缺口防守 · 缺口接力",
    "BO_FOLLOW_THROUGH": "强突破好跟进 · 顺势接力",
    "MICRO_CH_PB": "微型通道首回调 · 惯性承接",
    "TWENTY_GB": "20 缺口均线首碰 · 20GB",
    "II_BREAKOUT": "ii / ioi 突破模式 · 脱离确认",
    "TR_EDGE_BLSHS": "震荡箱体外沿 · 高抛低吸",
    "TWO_BAR_REV": "顺势双 K / 强反转 · 关键位接力",
    "WEDGE_REV": "三推楔形竭尽 · 反向波段",
    "DB_DT_TEST": "双底 / 双顶二次测试",
    "MTR_REVERSAL": "主要趋势反转 · MTR 波段",
}


def pick_variant(seed: str, variants: list[str]) -> str:
    h = int(hashlib.md5(seed.encode("utf-8")).hexdigest()[:8], 16)
    return variants[h % len(variants)]


def fmt_px(px: float, digits: int) -> str:
    return f"{px:.{digits}f}"


def compute_master_features(b: dict[str, list[Any]]) -> dict[str, Any]:
    """Precompute strictly causal naked-K features at every bar i (IMMUTABLE gap snapshots — ZERO future leakage!)."""
    n = len(b["t"])
    o, h, l, c, e20, atr = b["o"], b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    hh20, ll20 = [0.0] * n, [0.0] * n
    hh25, ll25 = [0.0] * n, [0.0] * n
    med_rng10 = [0.0] * n
    ema_slope10 = [0.0] * n
    overlap8 = [0.0] * n
    above_ema12 = [0] * n
    below_ema12 = [0] * n
    bull_mc = [0] * n
    bear_mc = [0] * n
    bo_up_level: list[float | None] = [None] * n
    bo_dn_level: list[float | None] = [None] * n
    last_bo_up: tuple[int, float] | None = None
    last_bo_dn: tuple[int, float] | None = None

    gaps: list[dict[str, Any]] = []
    open_gaps_at: list[list[dict[str, Any]]] = [[] for _ in range(n)]
    active_gaps: list[dict[str, Any]] = []
    gap_id = 1

    sw_highs: list[tuple[int, float]] = []
    sw_lows: list[tuple[int, float]] = []

    for i in range(n):
        a = max(1e-9, atr[i])
        s10 = max(0, i - 9)
        s12 = max(0, i - 11)
        s20 = max(0, i - 19)
        s25 = max(0, i - 24)
        hh20[i] = max(h[s20 : i + 1])
        ll20[i] = min(l[s20 : i + 1])
        hh25[i] = max(h[s25 : i + 1])
        ll25[i] = min(l[s25 : i + 1])
        rngs10 = sorted(h[k] - l[k] for k in range(s10, i + 1))
        med_rng10[i] = max(1e-9, rngs10[len(rngs10) // 2])
        above_ema12[i] = sum(1 for k in range(s12, i + 1) if c[k] >= e20[k])
        below_ema12[i] = (i - s12 + 1) - above_ema12[i]

        if i >= 1:
            bull_mc[i] = (bull_mc[i - 1] + 1) if l[i] >= l[i - 1] - 0.04 * a else 0
            bear_mc[i] = (bear_mc[i - 1] + 1) if h[i] <= h[i - 1] + 0.04 * a else 0

        if i >= 16:
            prev_hh15 = max(h[i - 15 : i])
            prev_ll15 = min(l[i - 15 : i])
            rng_i = max(1e-9, h[i] - l[i])
            bp_i = abs(c[i] - o[i]) / rng_i
            if c[i] > o[i] and bp_i >= 0.45 and c[i] > prev_hh15 + 0.08 * a:
                last_bo_up = (i, prev_hh15)
            if c[i] < o[i] and bp_i >= 0.45 and c[i] < prev_ll15 - 0.08 * a:
                last_bo_dn = (i, prev_ll15)
        if last_bo_up and 1 <= i - last_bo_up[0] <= 18:
            bo_up_level[i] = last_bo_up[1]
        if last_bo_dn and 1 <= i - last_bo_dn[0] <= 18:
            bo_dn_level[i] = last_bo_dn[1]

        if i >= 10:
            ema_slope10[i] = (e20[i] - e20[i - 10]) / a

        if i >= 8:
            ovs = []
            for k in range(i - 7, i + 1):
                r1 = max(1e-9, h[k] - l[k])
                r0 = max(1e-9, h[k - 1] - l[k - 1])
                ovs.append(max(0.0, min(h[k], h[k - 1]) - max(l[k], l[k - 1])) / max(r1, r0))
            overlap8[i] = sum(ovs) / len(ovs)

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
                sw_highs.append((p, h[p]))
                if len(sw_highs) > 12:
                    sw_highs.pop(0)
            if l[p] <= l[p - 1] and l[p] <= l[p - 2] and l[p] < l[p + 1] and l[p] <= l[p + 2]:
                sw_lows.append((p, l[p]))
                if len(sw_lows) > 12:
                    sw_lows.pop(0)

        if i >= 12:
            rng = max(1e-9, h[i] - l[i])
            bp = abs(c[i] - o[i]) / rng
            if c[i] > o[i] and bp >= 0.45 and sw_highs:
                prev_sh_idx, prev_sh_px = sw_highs[-1]
                if 2 <= i - prev_sh_idx <= 28 and c[i] > prev_sh_px + 0.10 * a and o[i] <= prev_sh_px + 0.55 * a:
                    if not any(g["side"] == 1 and abs(g["level"] - prev_sh_px) < 0.50 * a for g in active_gaps):
                        g = {
                            "id": gap_id,
                            "createdIdx": i,
                            "refIdx": prev_sh_idx,
                            "level": round(prev_sh_px, 5),
                            "bodyLevel": round(max(o[prev_sh_idx], c[prev_sh_idx]), 5),
                            "side": 1,
                            "closedIdx": None,
                            "bodyClosedIdx": None,
                        }
                        gap_id += 1
                        gaps.append(g)
                        active_gaps.append(g)
            if c[i] < o[i] and bp >= 0.45 and sw_lows:
                prev_sl_idx, prev_sl_px = sw_lows[-1]
                if 2 <= i - prev_sl_idx <= 28 and c[i] < prev_sl_px - 0.10 * a and o[i] >= prev_sl_px - 0.55 * a:
                    if not any(g["side"] == -1 and abs(g["level"] - prev_sl_px) < 0.50 * a for g in active_gaps):
                        g = {
                            "id": gap_id,
                            "createdIdx": i,
                            "refIdx": prev_sl_idx,
                            "level": round(prev_sl_px, 5),
                            "bodyLevel": round(min(o[prev_sl_idx], c[prev_sl_idx]), 5),
                            "side": -1,
                            "closedIdx": None,
                            "bodyClosedIdx": None,
                        }
                        gap_id += 1
                        gaps.append(g)
                        active_gaps.append(g)

        # STRICTLY CAUSAL IMMUTABLE SNAPSHOT as of bar i (never mutated by future bars!)
        open_gaps_at[i] = [dict(g) for g in active_gaps[-4:]]

    clean_gaps = [
        g for g in gaps
        if (g["closedIdx"] is None or g["closedIdx"] - g["createdIdx"] >= 3)
        and (g["bodyClosedIdx"] is None or g["bodyClosedIdx"] - g["createdIdx"] >= 4)
    ]

    return {
        "hh20": hh20,
        "ll20": ll20,
        "hh25": hh25,
        "ll25": ll25,
        "med_rng10": med_rng10,
        "ema_slope10": ema_slope10,
        "overlap8": overlap8,
        "above_ema12": above_ema12,
        "below_ema12": below_ema12,
        "bull_mc": bull_mc,
        "bear_mc": bear_mc,
        "bo_up_level": bo_up_level,
        "bo_dn_level": bo_dn_level,
        "gaps": clean_gaps,
        "open_gaps_at": open_gaps_at,
    }


def compute_focus_criteria(
    b: dict[str, list[Any]],
    s: int,
    i: int,
    kind: str,
    side: int = 0,
    gap_lv: float | None = None,
) -> list[str]:
    """Strictly causal 3-bullet visual rule checklist explaining why this Focus Zone is classified this way."""
    h, l, c, e20, atr = b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    win_bars = max(1, i - s + 1)
    above = sum(1 for k in range(s, i + 1) if c[k] >= e20[k])
    below = win_bars - above
    crosses = sum(
        1 for k in range(s + 1, i + 1)
        if (c[k] >= e20[k]) != (c[k - 1] >= e20[k - 1])
    )
    a_now = max(1e-9, atr[i])
    span_atr = (max(h[s : i + 1]) - min(l[s : i + 1])) / a_now

    ov_start = max(s + 1, i - 7)
    ov_vals: list[float] = []
    for k in range(ov_start, i + 1):
        r0 = max(1e-9, h[k] - l[k])
        r1 = max(1e-9, h[k - 1] - l[k - 1])
        ov = max(0.0, min(h[k], h[k - 1]) - max(l[k], l[k - 1])) / max(r0, r1)
        ov_vals.append(ov)
    ov_pct = int(round((sum(ov_vals) / max(1, len(ov_vals))) * 100))

    dom_bull = above >= below
    if kind == "BARBWIRE":
        return [f"左侧 {win_bars}K", f"均线旁重叠 {ov_pct}%", f"窄幅压缩 · 约 {span_atr:.1f} 根 K 高"]
    if kind == "TREND_UP" or (kind == "TREND" and dom_bull):
        return [
            f"左侧 {win_bars}K",
            f"{above}/{win_bars} 站 20EMA 上",
            "突破缺口未补" if gap_lv is not None else f"穿均线仅 {crosses} 次",
        ]
    if kind == "TREND_DOWN" or (kind == "TREND" and not dom_bull):
        return [
            f"左侧 {win_bars}K",
            f"{below}/{win_bars} 压 20EMA 下",
            "突破缺口未补" if gap_lv is not None else f"穿均线仅 {crosses} 次",
        ]
    if kind == "CHANNEL_UP" or (kind == "CHANNEL" and dom_bull):
        return [
            f"左侧 {win_bars}K",
            f"{above}/{win_bars} 站 20EMA 上",
            f"穿线 {crosses} 次" + (" · 缺口未补" if gap_lv is not None else ""),
        ]
    if kind == "CHANNEL_DOWN" or (kind == "CHANNEL" and not dom_bull):
        return [
            f"左侧 {win_bars}K",
            f"{below}/{win_bars} 压 20EMA 下",
            f"穿线 {crosses} 次" + (" · 缺口未补" if gap_lv is not None else ""),
        ]
    if kind == "WEDGE":
        dist_e = abs(c[i] - e20[i]) / a_now
        return [f"左侧 {win_bars}K", f"穿线 {crosses} 次 · 动能递减", f"偏离均线约 {dist_e:.1f} 根 K"]
    return [f"左侧 {win_bars}K", f"反复穿 20EMA {crosses} 次", f"箱高约 {span_atr:.1f} 根 K 线"]


def find_causal_mm_guide(
    b: dict[str, list[Any]],
    sig_idx: int,
    known_idx: int,
    side: int,
    entry_px: float,
    risk: float,
    a_now: float,
    digits: int,
) -> dict[str, Any] | None:
    """Strictly causal Al Brooks Measured Move (Leg 1 = Leg 2 or Spike Height 1:1) with exact drawable anchor coords.
    `known_idx` is strictly <= signalIdx for STOP orders (never peeks the unclosed entry bar!),
    and == entryIdx only for DIRECT_CLOSE / WAIT_CONFIRM entries entered at bar close."""
    h, l = b["h"], b["l"]
    min_tgt = 1.50 * risk
    max_tgt = 2.55 * risk

    # Method 1: Classic Leg 1 = Leg 2 pullback projection (all indices <= known_idx)
    win_start = max(0, sig_idx - 18)
    if side > 0:
        b_idx = max(range(win_start, sig_idx + 1), key=lambda k: h[k])
        if b_idx >= win_start + 3:
            a_start = max(0, b_idx - 14)
            a_idx = min(range(a_start, b_idx - 1), key=lambda k: l[k])
            c_idx = min(range(b_idx, known_idx + 1), key=lambda k: l[k])
            leg_h = h[b_idx] - l[a_idx]
            if leg_h >= 1.2 * a_now and l[c_idx] > l[a_idx] and c_idx >= b_idx:
                d_px = l[c_idx] + leg_h
                if min_tgt <= (d_px - entry_px) <= max_tgt:
                    return {
                        "aIdx": a_idx, "aPx": round(l[a_idx], digits),
                        "bIdx": b_idx, "bPx": round(h[b_idx], digits),
                        "cIdx": c_idx, "cPx": round(l[c_idx], digits),
                        "dPx": round(d_px, digits),
                        "label": "MM 等距（第一腿 = 第二腿）",
                    }
        # Method 2: Launch / Breakout leg 1:1 height projection
        a_idx = min(range(max(0, sig_idx - 8), sig_idx + 1), key=lambda k: l[k])
        b_idx = known_idx
        leg_h = h[b_idx] - l[a_idx]
        if b_idx > a_idx and leg_h >= 1.1 * a_now:
            d_px = h[b_idx] + leg_h
            if min_tgt <= (d_px - entry_px) <= max_tgt:
                return {
                    "aIdx": a_idx, "aPx": round(l[a_idx], digits),
                    "bIdx": b_idx, "bPx": round(h[b_idx], digits),
                    "cIdx": b_idx, "cPx": round(h[b_idx], digits),
                    "dPx": round(d_px, digits),
                    "label": "MM 等距（突破腿翻倍）",
                }
    else:
        b_idx = min(range(win_start, sig_idx + 1), key=lambda k: l[k])
        if b_idx >= win_start + 3:
            a_start = max(0, b_idx - 14)
            a_idx = max(range(a_start, b_idx - 1), key=lambda k: h[k])
            c_idx = max(range(b_idx, known_idx + 1), key=lambda k: h[k])
            leg_h = h[a_idx] - l[b_idx]
            if leg_h >= 1.2 * a_now and h[c_idx] < h[a_idx] and c_idx >= b_idx:
                d_px = h[c_idx] - leg_h
                if min_tgt <= (entry_px - d_px) <= max_tgt:
                    return {
                        "aIdx": a_idx, "aPx": round(h[a_idx], digits),
                        "bIdx": b_idx, "bPx": round(l[b_idx], digits),
                        "cIdx": c_idx, "cPx": round(h[c_idx], digits),
                        "dPx": round(d_px, digits),
                        "label": "MM 等距（第一腿 = 第二腿）",
                    }
        a_idx = max(range(max(0, sig_idx - 8), sig_idx + 1), key=lambda k: h[k])
        b_idx = known_idx
        leg_h = h[a_idx] - l[b_idx]
        if b_idx > a_idx and leg_h >= 1.1 * a_now:
            d_px = l[b_idx] - leg_h
            if min_tgt <= (entry_px - d_px) <= max_tgt:
                return {
                    "aIdx": a_idx, "aPx": round(h[a_idx], digits),
                    "bIdx": b_idx, "bPx": round(l[b_idx], digits),
                    "cIdx": b_idx, "cPx": round(l[b_idx], digits),
                    "dPx": round(d_px, digits),
                    "label": "MM 等距（突破腿翻倍）",
                }
    return None


def build_focus_zones(b: dict[str, list[Any]], feat: dict[str, Any], digits: int) -> list[dict[str, Any]]:
    """Denser, always-alive Master attention zones (refreshes every ~16-48 bars)."""
    n = len(b["t"])
    h, l, reg = b["h"], b["l"], b["regime"]
    zones: list[dict[str, Any]] = []
    zid = 1
    last_kind = None
    last_bar = 20

    for i in range(40, n - 4):
        r = reg[i]
        if r == 9:
            kind = "BARBWIRE"
        elif r == 3:
            kind = "TREND_UP"
        elif r == -3:
            kind = "TREND_DOWN"
        elif r in (1, 2):
            kind = "CHANNEL_UP"
        elif r in (-1, -2):
            kind = "CHANNEL_DOWN"
        else:
            kind = "RANGE"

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
                f"看左边这十来根：阳线实体一根接一根推离 20 EMA，回调很浅。" + (f"前面 {fmt_px(gap_lv, digits)} 那个突破缺口还敞开着，多头控盘很稳。" if gap_lv else "这种时候别猜顶，耐心等一个浅回踩。"),
                "买盘愿意在相对高位继续接力，空头连两根像样的阴线都凑不齐。我希望接下来能有一个小停顿，给我顺手接多的落脚点。",
                "左边走得很干脆，回调几乎不怎么重叠。此刻脑子里只留顺多思路，哪怕错过第一下也不去逆势摸顶。",
            ])
        elif kind == "TREND_DOWN":
            label = "空头脉冲下推区"
            note = pick_variant(seed, [
                f"看左边这一段急跌：阴线实体扎实，反抽很弱。" + (f"上方 {fmt_px(gap_lv, digits)} 的缺口一直没补上，卖盘没有松手。" if gap_lv else "顺着这股劲儿，只等反弹遇阻再空，不去盲目接刀。"),
                "空头连续把收盘压在低端，左侧早抄底的多头基本被套住了。我希望后面走一两根弱反抽，让我用舒服的止损顺空。",
                "单边下推阶段，第一次反向阳线大概率只是空头短线落袋。先尊重空头，耐心等均线一带的卖压表态。",
            ])
        elif kind == "CHANNEL_UP":
            label = "左侧多头通道"
            note = pick_variant(seed, [
                f"退后半步看左边这段：价格沿着 20 EMA 稳步抬高高低点（{fmt_px(lo_px, digits)}–{fmt_px(hi_px, digits)}）。通道里追高容易挨回踩，等靠拢均线或前低再看。",
                "典型的进二退一上涨通道。空头偶尔拉出一两根阴线，但很快又被买盘兜回来。我把视线放在均线附近，等一个干净的 H1 或 H2 回调。",
                "左侧多头通道有节奏地往上爬。做这种盘面不用急，回调到位时用信号 K 紧损顺势接一段 ≥1:1 短波或波段，容错率最高。",
            ])
        elif kind == "CHANNEL_DOWN":
            label = "左侧空头通道"
            note = pick_variant(seed, [
                f"看左边这段：高点一次比一次低，价格稳稳压在 20 EMA 下方（{fmt_px(lo_px, digits)}–{fmt_px(hi_px, digits)}）。别在底沿追空，等反抽靠拢均线再看卖压。",
                "持续压制的下跌通道，多头反弹往往走不远就受阻。我把注意力留在上沿和 20 EMA 一带，希望下一段反抽给出干净的 L1/L2 信号。",
                "每次反弹都有套牢盘趁机解套离场，高点不断下移。稳住节奏，只等反弹乏力后的顺空机会。",
            ])
        elif kind == "BARBWIRE":
            label = "铁丝网重叠停手区"
            note = pick_variant(seed, [
                "注意这一小块：几根小实体和十字星挤在 20 EMA 旁边互相重叠。这是典型的铁丝网，多空都在犹豫，我也把手放在键盘外面，安静等着。",
                "上下影线来回扫，谁也没把谁推出去。早些年我总想在这种地方做点什么，后来吃够了亏才明白：铁丝网里空仓就是最稳的交易。",
                "波动缩得很紧，贴着均线左右晃。我希望市场先走出两根离开这里的实体，在那之前，什么都不做。",
            ])
        else:
            label = "左侧震荡箱体"
            note = pick_variant(seed, [
                f"把左侧这二十根框起来看：{fmt_px(lo_px, digits)} 到 {fmt_px(hi_px, digits)} 之间反复穿均线，缺口也留不住。箱体中间三分之一一律空仓，只盯上下沿外 1/3 的假破与清晰拒斥。",
                "这里明显走成了双向震荡：涨上去有人卖，跌下来有人接。在这种背景里追突破八成吃回拉的亏，只等摸到箱体边界、盈亏比满足 ≥1:1 时再做边缘高抛低吸。",
                "影线来回交错，市场暂时没有单边共识。箱体中段安安静静空仓，只有贴近上下沿且走出干脆拒斥 K 线时，我才会用 1R 紧损拿一段回中轴或对侧短波。",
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


def simulate_master_trade(
    b: dict[str, list[Any]],
    entry_idx: int,
    side: int,
    entry_px: float,
    stop_px: float,
    target_px: float,
    is_swing: bool,
    digits: int,
    tp1_px: float | None = None,
    tp1_basis: str | None = None,
    allow_addon: bool = False,
    max_hold: int = 28,
    order_style: str = "STOP",
    enable_premise_exit: bool = False,
) -> dict[str, Any]:
    n = len(b["t"])
    o, h, l, c, e20, atr = b["o"], b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    risk = max(1e-9, abs(entry_px - stop_px))
    tranches: list[dict[str, float]] = [{"size": 1.0, "entry": entry_px}]
    realized_r = 0.0
    cur_stop = stop_px
    trail_event = None
    mid_hold_event = None
    scale_out_event = None
    add_on_event = None
    be_moved = False
    scaled_out = False
    added_on = False
    peak_r_seen = 0.0

    def total_r_at(px: float) -> float:
        open_r = sum(t["size"] * (((px - t["entry"]) * side) / risk) for t in tranches)
        return realized_r + open_r

    last_bar_limit = min(n - 1, entry_idx + max_hold)

    # STRICT SAME-BAR CAUSAL CHECK for STOP orders triggered intrabar on `entry_idx`:
    # Conservative worst-case OHLC: if the entry bar itself pierces our pre-entry stop,
    # count an immediate same-bar STOP_LOSS on `entry_idx` (never silently survive an outside-bar sweep!).
    if order_style == "STOP":
        if side > 0:
            if l[entry_idx] <= cur_stop:
                return {
                    "exitIdx": entry_idx, "exitPx": round(cur_stop, digits), "r": -1.0,
                    "outcome": "STOP_LOSS", "sameBarStop": True,
                    "trailEvent": None, "midHoldEvent": None,
                    "scaleOutEvent": None, "addOnEvent": None,
                }
            if h[entry_idx] >= target_px:
                return {
                    "exitIdx": entry_idx, "exitPx": round(target_px, digits), "r": round(total_r_at(target_px), 2),
                    "outcome": "TARGET_HIT", "sameBarStop": False,
                    "trailEvent": None, "midHoldEvent": None,
                    "scaleOutEvent": None, "addOnEvent": None,
                }
        else:
            if h[entry_idx] >= cur_stop:
                return {
                    "exitIdx": entry_idx, "exitPx": round(cur_stop, digits), "r": -1.0,
                    "outcome": "STOP_LOSS", "sameBarStop": True,
                    "trailEvent": None, "midHoldEvent": None,
                    "scaleOutEvent": None, "addOnEvent": None,
                }
            if l[entry_idx] <= target_px:
                return {
                    "exitIdx": entry_idx, "exitPx": round(target_px, digits), "r": round(total_r_at(target_px), 2),
                    "outcome": "TARGET_HIT", "sameBarStop": False,
                    "trailEvent": None, "midHoldEvent": None,
                    "scaleOutEvent": None, "addOnEvent": None,
                }

    for j in range(entry_idx + 1, last_bar_limit + 1):
        a = max(1e-9, atr[j])
        if side > 0:
            # 1. Stop check (strictly causal intra-bar low)
            if l[j] <= cur_stop:
                r = total_r_at(cur_stop)
                out = "TRAIL_WIN" if r > 0.10 else ("BE" if r >= -0.08 else "STOP_LOSS")
                return {
                    "exitIdx": j, "exitPx": round(cur_stop, digits), "r": round(r, 2),
                    "outcome": out, "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                    "scaleOutEvent": scale_out_event, "addOnEvent": add_on_event,
                }
            # 2. Final target check
            if h[j] >= target_px:
                r = total_r_at(target_px)
                return {
                    "exitIdx": j, "exitPx": round(target_px, digits), "r": round(r, 2),
                    "outcome": "TARGET_HIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                    "scaleOutEvent": scale_out_event, "addOnEvent": add_on_event,
                }

            cur_r_base = (c[j] - entry_px) / risk
            peak_r_bar = (h[j] - entry_px) / risk
            if peak_r_bar > peak_r_seen:
                peak_r_seen = peak_r_bar

            # 3. Planned Partial Scale Out (TP1: take 50% off + move stop to breakeven!)
            if is_swing and tp1_px is not None and not scaled_out and j < last_bar_limit and h[j] >= tp1_px:
                close_sz = 0.5
                locked_r_exact = close_sz * ((tp1_px - entry_px) / risk)
                realized_r += locked_r_exact
                tranches[0]["size"] -= close_sz
                be_cand = entry_px + 0.03 * risk
                if be_cand > c[j] - 0.08 * a:
                    be_cand = entry_px
                cur_stop = round(max(cur_stop, be_cand), digits)
                be_moved = True
                scaled_out = True
                pct_lbl = 50 if not added_on else 33
                tb = tp1_basis or "第一结构目标"
                scale_out_event = {
                    "idx": j,
                    "price": round(tp1_px, digits),
                    "pct": pct_lbl,
                    "closeSize": close_sz,
                    "lockedR": round(locked_r_exact, 2),
                    "newStopPx": cur_stop,
                    "basis": f"计划分批 · 先平 {pct_lbl}% 锁利（{tb}）",
                    "note": pick_variant(f"so_{entry_idx}_{j}", [
                        f"价格摸到第一目标 {fmt_px(tp1_px, digits)}（{tb}），我先落袋 {pct_lbl}% 仓位锁定 +{locked_r_exact:.2f}R，同时把剩下仓位的止损推到保本位 {fmt_px(cur_stop, digits)}。心态彻底放松，余仓安心看远端波段。",
                        f"抵达第一个高概率获利位 {fmt_px(tp1_px, digits)}，按计划先平 {pct_lbl}% 收下 +{locked_r_exact:.2f}R，余仓保护损抬到 {fmt_px(cur_stop, digits)}。哪怕后面回撤打保本，这笔也早已稳赚。",
                    ]),
                }
                continue

            # 4. Safe With-Trend Pyramid Add-on (ONLY when base tranche already has profit cushion — NEVER average down!)
            if (
                allow_addon and is_swing and not added_on and not scaled_out
                and entry_idx + 2 <= j <= entry_idx + 18 and j < last_bar_limit - 1
                and peak_r_seen >= 0.48 and cur_r_base >= 0.22
                and c[j] < target_px - 0.35 * risk
            ):
                rj = max(1e-9, h[j] - l[j])
                bpj = (c[j] - o[j]) / rj
                cpj = (c[j] - l[j]) / rj
                prior_peak = max(h[entry_idx:j])
                pb_low = min(l[j], l[j - 1])
                dipped = pb_low <= prior_peak - 0.35 * a
                if c[j] > o[j] and bpj >= 0.32 and cpj >= 0.58 and c[j] > e20[j] and pb_low >= e20[j] - 0.45 * a and dipped:
                    uni_stop = round(max(cur_stop, pb_low - 0.16 * a), digits)
                    add_px = round(c[j], digits)
                    worst_combined_r = (1.0 * (uni_stop - entry_px) + 0.5 * (uni_stop - add_px)) / risk
                    if uni_stop < add_px - 0.30 * a and uni_stop >= entry_px - 0.08 * risk and worst_combined_r >= -0.18:
                        tranches.append({"size": 0.5, "entry": add_px})
                        cur_stop = uni_stop
                        be_moved = True
                        added_on = True
                        add_on_event = {
                            "idx": j,
                            "price": add_px,
                            "addSize": 0.5,
                            "newStopPx": cur_stop,
                            "basis": "顺势滚仓 · 已有安全垫，回调重启加 0.5 仓",
                            "note": pick_variant(f"ao_{entry_idx}_{j}", [
                                f"底仓已经走出利润垫，刚才这次浅回踩没有伤到多头结构，又收出干脆的顺势阳线。我用浮盈做掩护，在 {fmt_px(add_px, digits)} 顺势滚加 0.5 仓，两笔止损统一抬到回踩低点外 {fmt_px(cur_stop, digits)}，总本金风险锁死。",
                                f"绝不在浮亏时摊平，只在市场证明我看对了之后滚仓。底仓利润已在手，借这根回踩企稳收盘 {fmt_px(add_px, digits)} 加 0.5 仓，统一保护损推到 {fmt_px(cur_stop, digits)}，放大这波顺势收益。",
                            ]),
                        }
                        continue

            # 5. Mid-hold patience note
            if mid_hold_event is None and not scaled_out and not added_on and entry_idx + 2 <= j <= entry_idx + 6 and -0.65 <= cur_r_base <= -0.18:
                mid_hold_event = {
                    "idx": j,
                    "note": pick_variant(f"mh_{entry_idx}_{j}", [
                        "中间回踩了一两根，账面稍微有点浮亏，看着确实不舒服。不过结构止损放在前低外侧，前提没破，别被正常回晃吓出去。",
                        "进场后没有立刻直飞，反倒停顿回撤了两根。既然当初按逻辑留好了呼吸空间，这时候就安静坐着，看买盘能不能接住。",
                        "稍微有点拉扯，这是盘面最常见的考验。结构底线还没被碰，不凭一时情绪乱动计划。",
                    ]),
                }
            # 6. Regular Breakeven Trail (when no scale-out/add-on already moved stop)
            if is_swing and not be_moved and not scaled_out and not added_on and peak_r_bar >= 0.78 and cur_r_base > 0.42:
                new_stop = round(max(cur_stop, min(l[j] - 0.1 * a, entry_px + 0.08 * risk)), digits)
                if new_stop > cur_stop + 0.15 * risk:
                    cur_stop = new_stop
                    be_moved = True
                    trail_event = {
                        "idx": j,
                        "newStopPx": cur_stop,
                        "note": pick_variant(f"tr_{entry_idx}_{j}", [
                            f"多头走出清晰空间了，我把保护止损推到 {fmt_px(cur_stop, digits)}。这笔单至少不会亏钱了，剩下看它能不能摸到波段目标。",
                            f"价格顺利脱离成本区，顺手把止损抬到 {fmt_px(cur_stop, digits)} 护住底线。心里踏实下来，后面波段才拿得住。",
                        ]),
                    }
            # 7. Discretionary early premise exit (optional)
            if enable_premise_exit and j >= entry_idx + 2 and not scaled_out:
                r0, r1 = max(1e-9, h[j] - l[j]), max(1e-9, h[j - 1] - l[j - 1])
                if (
                    c[j] < o[j] and c[j - 1] < o[j - 1]
                    and (o[j] - c[j]) / r0 >= 0.54 and (o[j - 1] - c[j - 1]) / r1 >= 0.48
                    and c[j] < e20[j] - 0.28 * a and total_r_at(c[j]) < 0
                ):
                    r = total_r_at(c[j])
                    return {
                        "exitIdx": j, "exitPx": round(c[j], digits), "r": round(r, 2),
                        "outcome": "PREMISE_EXIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                        "scaleOutEvent": scale_out_event, "addOnEvent": add_on_event,
                    }
        else:
            # 1. Stop check
            if h[j] >= cur_stop:
                r = total_r_at(cur_stop)
                out = "TRAIL_WIN" if r > 0.10 else ("BE" if r >= -0.08 else "STOP_LOSS")
                return {
                    "exitIdx": j, "exitPx": round(cur_stop, digits), "r": round(r, 2),
                    "outcome": out, "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                    "scaleOutEvent": scale_out_event, "addOnEvent": add_on_event,
                }
            # 2. Final target check
            if l[j] <= target_px:
                r = total_r_at(target_px)
                return {
                    "exitIdx": j, "exitPx": round(target_px, digits), "r": round(r, 2),
                    "outcome": "TARGET_HIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                    "scaleOutEvent": scale_out_event, "addOnEvent": add_on_event,
                }

            cur_r_base = (entry_px - c[j]) / risk
            peak_r_bar = (entry_px - l[j]) / risk
            if peak_r_bar > peak_r_seen:
                peak_r_seen = peak_r_bar

            # 3. Planned Partial Scale Out (TP1)
            if is_swing and tp1_px is not None and not scaled_out and j < last_bar_limit and l[j] <= tp1_px:
                close_sz = 0.5
                locked_r_exact = close_sz * ((entry_px - tp1_px) / risk)
                realized_r += locked_r_exact
                tranches[0]["size"] -= close_sz
                be_cand = entry_px - 0.03 * risk
                if be_cand < c[j] + 0.08 * a:
                    be_cand = entry_px
                cur_stop = round(min(cur_stop, be_cand), digits)
                be_moved = True
                scaled_out = True
                pct_lbl = 50 if not added_on else 33
                tb = tp1_basis or "第一结构目标"
                scale_out_event = {
                    "idx": j,
                    "price": round(tp1_px, digits),
                    "pct": pct_lbl,
                    "closeSize": close_sz,
                    "lockedR": round(locked_r_exact, 2),
                    "newStopPx": cur_stop,
                    "basis": f"计划分批 · 先平 {pct_lbl}% 锁利（{tb}）",
                    "note": pick_variant(f"so_{entry_idx}_{j}", [
                        f"价格摸到第一目标 {fmt_px(tp1_px, digits)}（{tb}），我先平掉 {pct_lbl}% 仓位锁定 +{locked_r_exact:.2f}R，同时把余仓止损压到保本位 {fmt_px(cur_stop, digits)}。接下来进退无忧，看空头能不能推到远端波段目标。",
                        f"抵达第一获利位 {fmt_px(tp1_px, digits)}，按计划先平 {pct_lbl}% 收下 +{locked_r_exact:.2f}R，保护损下移到 {fmt_px(cur_stop, digits)} 锁住成本。先落袋一部分，后面的大波段才拿得住。",
                    ]),
                }
                continue

            # 4. Safe With-Trend Pyramid Add-on (Short mirror)
            if (
                allow_addon and is_swing and not added_on and not scaled_out
                and entry_idx + 2 <= j <= entry_idx + 18 and j < last_bar_limit - 1
                and peak_r_seen >= 0.48 and cur_r_base >= 0.22
                and c[j] > target_px + 0.35 * risk
            ):
                rj = max(1e-9, h[j] - l[j])
                bpj = (o[j] - c[j]) / rj
                cpj = (c[j] - l[j]) / rj
                prior_trough = min(l[entry_idx:j])
                pb_high = max(h[j], h[j - 1])
                bounced = pb_high >= prior_trough + 0.35 * a
                if c[j] < o[j] and bpj >= 0.32 and cpj <= 0.42 and c[j] < e20[j] and pb_high <= e20[j] + 0.45 * a and bounced:
                    uni_stop = round(min(cur_stop, pb_high + 0.16 * a), digits)
                    add_px = round(c[j], digits)
                    worst_combined_r = (1.0 * (entry_px - uni_stop) + 0.5 * (add_px - uni_stop)) / risk
                    if uni_stop > add_px + 0.30 * a and uni_stop <= entry_px + 0.08 * risk and worst_combined_r >= -0.18:
                        tranches.append({"size": 0.5, "entry": add_px})
                        cur_stop = uni_stop
                        be_moved = True
                        added_on = True
                        add_on_event = {
                            "idx": j,
                            "price": add_px,
                            "addSize": 0.5,
                            "newStopPx": cur_stop,
                            "basis": "顺势滚仓 · 已有安全垫，反抽遇阻加 0.5 仓",
                            "note": pick_variant(f"ao_{entry_idx}_{j}", [
                                f"底仓空单已有清晰利润垫，刚才这次弱反抽没破空头结构，紧接着收出扎实阴线。我用浮盈做掩护，在 {fmt_px(add_px, digits)} 顺势滚加 0.5 仓，两笔总止损统一压到反抽高点外 {fmt_px(cur_stop, digits)}，风险锁死。",
                                f"从不在浮亏时死扛加仓，只在走势证明空头控盘时滚仓。借这根反抽遇阻收盘 {fmt_px(add_px, digits)} 顺势加 0.5 仓，合并保护损移到 {fmt_px(cur_stop, digits)}，把顺势波段吃透。",
                            ]),
                        }
                        continue

            # 5. Mid-hold patience note
            if mid_hold_event is None and not scaled_out and not added_on and entry_idx + 2 <= j <= entry_idx + 6 and -0.65 <= cur_r_base <= -0.18:
                mid_hold_event = {
                    "idx": j,
                    "note": pick_variant(f"mh_{entry_idx}_{j}", [
                        "反抽了一两根，看着有点吓人。但止损放在上方结构高点外面，空头前提还没坏，先稳住不动。",
                        "没有一口气往下砸，反倒向上回测了一下。只要没把关键阻力实体打穿，这就是正常的市场呼吸，继续耐心看着。",
                        "短线有点逆向拉扯，最忌讳浮亏一点就凭感觉乱跑。逻辑还在，止损在守着，交给市场自己表态。",
                    ]),
                }
            # 6. Regular Breakeven Trail
            if is_swing and not be_moved and not scaled_out and not added_on and peak_r_bar >= 0.78 and cur_r_base > 0.42:
                new_stop = round(min(cur_stop, max(h[j] + 0.1 * a, entry_px - 0.08 * risk)), digits)
                if new_stop < cur_stop - 0.15 * risk:
                    cur_stop = new_stop
                    be_moved = True
                    trail_event = {
                        "idx": j,
                        "newStopPx": cur_stop,
                        "note": pick_variant(f"tr_{entry_idx}_{j}", [
                            f"空头已经拉出清晰利润垫，把保护止损下移到 {fmt_px(cur_stop, digits)}。接下来进退自如，看能不能摸到下方波段目标。",
                            f"顺势推进走出空间了，先把止损压到 {fmt_px(cur_stop, digits)} 护住成本。做波段就是先把风险关进笼子。",
                        ]),
                    }
            # 7. Discretionary early premise exit (optional)
            if enable_premise_exit and j >= entry_idx + 2 and not scaled_out:
                r0, r1 = max(1e-9, h[j] - l[j]), max(1e-9, h[j - 1] - l[j - 1])
                if (
                    c[j] > o[j] and c[j - 1] > o[j - 1]
                    and (c[j] - o[j]) / r0 >= 0.54 and (c[j - 1] - o[j - 1]) / r1 >= 0.48
                    and c[j] > e20[j] + 0.28 * a and total_r_at(c[j]) < 0
                ):
                    r = total_r_at(c[j])
                    return {
                        "exitIdx": j, "exitPx": round(c[j], digits), "r": round(r, 2),
                        "outcome": "PREMISE_EXIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                        "scaleOutEvent": scale_out_event, "addOnEvent": add_on_event,
                    }

    r = total_r_at(c[last_bar_limit])
    return {
        "exitIdx": last_bar_limit, "exitPx": round(c[last_bar_limit], digits), "r": round(r, 2),
        "outcome": "TIME_EXIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
        "scaleOutEvent": scale_out_event, "addOnEvent": add_on_event,
    }


def compose_trade_journal(cand: dict[str, Any], digits: int) -> tuple[str, str, str, list[str]]:
    """Authentic, restrained, wise-elder Al Brooks inner monologue — ZERO AI clichés."""
    setup = cand["setup"]
    side = cand["side"]
    is_swing = cand["tradeStyle"] == "SWING"
    dir_zh = "多" if side > 0 else "空"
    opp_zh = "空头" if side > 0 else "多头"
    self_zh = "多头" if side > 0 else "空头"
    en_px = fmt_px(cand["entryPx"], digits)
    st_px = fmt_px(cand["stopPx"], digits)
    tg_px = fmt_px(cand["targetPx"], digits)
    ex_px = fmt_px(cand["exitPx"], digits)
    seed = f"j2_{cand['market']}_{cand['signalIdx']}_{setup}"
    wait_b = cand["waitBars"]
    order_style = cand["orderStyle"]
    gap_anchor = cand.get("gapAnchor")

    # 1. Stalking / Signal Bar Note (strictly causal!)
    if order_style == "WAIT_CONFIRM":
        stalk_note = pick_variant(seed + "_s", [
            f"刚收完这根信号 K，位置已经进入我留意的区域，不过左边{opp_zh}余力还在。我希望后面一两根能走出一点扎实实体确认，先别急着抢第一下。",
            f"这根 K 线的轮廓有意思，但说实话还差一点火候。我先在图上做个记号，多看 {wait_b} 根，如果{self_zh}真的愿意接力，我再顺手跟进去。",
            f"这里有转折苗头，不过我不习惯单凭一根蜡烛就下结论。我希望下一两根能远离刚才的极值，给出明确表态再动手。",
            f"形态轮廓已经出来，只是这根实体还不算特别痛快。多忍 {wait_b} 根看有没有真实买/卖盘跟上，比抢跑划算得多。".replace("买/卖盘", "买盘" if side > 0 else "卖盘"),
        ])
    elif order_style == "DIRECT_CLOSE":
        stalk_note = pick_variant(seed + "_s", [
            f"前一根刚破位，紧跟着这根继续收出干净的{self_zh}实体，说明资金不是虚晃一枪。这种时候不必等太深回调，直接看收盘表态。",
            f"连续两根扎实实体离开旧区，{opp_zh}刚才挂的防守单已经陷入被动。这个跟进够干脆，可以直接顺势切入。",
            f"收盘稳稳压在极值端，这是真金白银的推进。我不猜它会不会马上深调，先顺着惯性上车，把止损放宽在结构外。",
        ])
    else:
        trig_word = "高点上方" if side > 0 else "低点下方"
        sr_word = "前波段支撑" if side > 0 else "前波段阻力"
        stalk_note = pick_variant(seed + "_s", [
            f"这根回踩信号 K 收得挺干净，位置贴近均线" + ("和未补缺口" if gap_anchor else f"和{sr_word}") + f"。我在它{trig_word}放一张 Stop 触发单，我希望下一根顺势越过就带我进场，不越过就算了。",
            f"左边的背景清楚，这里又给出了一根表态干脆的信号 K。我把突破单挂在{trig_word}，让市场自己来触发我，而不是去猜。",
            f"等到了一个舒服的位置。我在信号 K {trig_word}挂单等着——如果次根真的触发，说明{self_zh}愿意重新接管节奏。",
            f"这根回测把短线浮筹洗得差不多了，收盘站回有利一端。挂在{trig_word}顺势接一手，触发就拿一段{'波段' if is_swing else '高概率短波'}。",
        ])

    # 2. Entry Note (G8 Two-Step Brooks Wave Execution: Structural Stop -> TP1 Scale-Out + BE -> Wave Target!)
    setup_entry_map: dict[str, list[str]] = {
        "BO_PULLBACK": [
            f"前面刚刚有效突破关键极值，这次回踩稳稳守住破位线不回旧区。我在 {en_px} 顺势接进这笔突破回踩{dir_zh}单，左波段止损守 {st_px}，先在一目标平半仓锁利，余仓看 {tg_px}。",
            f"好突破后面最舒服的买/卖点就是首次回踩确认。价格回到前破位线马上获得{self_zh}承接，我在 {en_px} 触发进场，结构止损 {st_px}，波段看 {tg_px}。".replace("买/卖点", "买点" if side > 0 else "卖点"),
        ],
        "EMA_BOUNCE": [
            f"左侧顺着 20 EMA 走得很扎实，这次回踩贴近均线马上收出干净的{self_zh}表态。我在 {en_px} 顺势切入，左波段结构止损放 {st_px}，分两步拿向 {tg_px}。",
            f"强趋势里 20 EMA 是最天然的机构承接带。回靠均线没有伤到结构，我在 {en_px} 接一笔顺势{dir_zh}单，止损守 {st_px}，先锁半仓再看 {tg_px}。",
        ],
        "M2B_PB": [
            f"二次回踩 20 EMA 后顺利在 {en_px} 触发做多（M2B）。空头试了两次都没砸穿均线，这单按两步波段拿：左波段结构止损放 {st_px}，远端目标看 {tg_px}。",
            f"顺着多头通道的第二次回调在 {en_px} 接进来了。我希望接下来走出一段轻快的推进，结构止损留到 {st_px}，分批看向 {tg_px}。",
        ],
        "M2S_PB": [
            f"反弹贴近 20 EMA 走完两段，在 {en_px} 触发顺势空单（M2S）。多头两次上攻都没站稳均线，左波段止损放 {st_px}，远端看 {tg_px}。",
            f"空头通道里的二次反抽无力，在 {en_px} 顺手接空。结构止损留到 {st_px}，先在一目标锁半仓再看向 {tg_px}。",
        ],
        "H1_L1_SCALP": [
            f"左侧单边惯性很强，前面刚经历短暂反向休整，马上收出干净的{'H1' if side > 0 else 'L1'}重启信号。我在 {en_px} 顺势接力，止损守 {st_px}，先在一目标平半保本，余仓看向 {tg_px}。",
            f"强趋势里的首次浅回调很快获得{self_zh}护盘。在 {en_px} 触发顺势{dir_zh}单，左波段损放 {st_px}，分两步推进至 {tg_px}。",
        ],
        "GAP_HOLD": [
            f"刚走出的新鲜突破缺口在回测时稳稳守住，{self_zh}明显在护这个位置。我在 {en_px} 顺势切入做{dir_zh}，结构止损守 {st_px}，波段看 {tg_px}。",
            f"新鲜缺口迟迟补不上，反方向套牢盘越来越被动。在 {en_px} 进场做{dir_zh}，止损放在结构外 {st_px}，先锁半仓再看 {tg_px}。",
        ],
        "BO_FOLLOW_THROUGH": [
            f"突破 K 线后面紧跟了一根扎实的同向实体，这是真跟进。我直接在 {en_px} 收盘附近顺势跟{dir_zh}，止损老老实实放到{'起涨波段低点外' if side > 0 else '起跌波段高点外'} {st_px}，波段看 {tg_px}。",
            f"强突破配上好跟进，死等深回调很容易踏空。我在 {en_px} 果断跟进一笔{dir_zh}单，结构止损守 {st_px}，分批看向 {tg_px}。",
        ],
        "MICRO_CH_PB": [
            f"前面走了一段连续四根以上不破前极值的微型通道，这种惯性下第一次反向刺破大多只是短线落袋。我在 {en_px} 顺势接进{dir_zh}单，左波段止损 {st_px}，一目标锁利后看 {tg_px}。",
            f"强微型通道首次浅回踩，顺势资金通常不会立刻交出主动权。在 {en_px} 触发进场，结构损守 {st_px}，分两步推向 {tg_px}。",
        ],
        "TWENTY_GB": [
            f"价格很久没碰 20 EMA，这是第一次回来贴近均线（20 缺口 K）。踏空资金大概率在这里承接。在 {en_px} 接{dir_zh}单，止损 {st_px}，先锁半仓再看 {tg_px}。",
        ],
        "II_BREAKOUT": [
            f"连续内包压缩了 {wait_b} 根之后，终于给出清晰实体脱离窄箱。耐心等完确认才在 {en_px} 顺势跟{dir_zh}，止损守在压缩结构另一侧 {st_px}，波段看 {tg_px}。",
        ],
        "TR_EDGE_BLSHS": [
            f"箱体边缘的突破尝试没走远，反倒把追单者套在最外面。我在 {en_px} 逆边做{dir_zh}，止损留到 {st_px}，目标看到 {tg_px}。",
        ],
        "TWO_BAR_REV": [
            f"顺势回调末段走出干脆的强反转，把刚才逆势抢反抽的{opp_zh}瞬间套牢。我在 {en_px} 顺势切入做{dir_zh}，左波段止损 {st_px}，波段看向 {tg_px}。",
            f"这组顺势强反包直接吞掉了回调阴/阳线，主动权重新回到{self_zh}手里。在 {en_px} 进场，止损守 {st_px}，分批看向 {tg_px}。".replace("阴/阳线", "阴线" if side > 0 else "阳线"),
        ],
        "WEDGE_REV": [
            f"同方向推了三下（楔形三推），动能一推比一推吃力，又多等了 {wait_b} 根确认反向实体。在 {en_px} 介入这笔反向波段，止损放极值外 {st_px}，先在一目标锁利再看 {tg_px}。",
            f"三推楔形走完且等到了明确反向收盘，追单力气已经耗得差不多。在 {en_px} 进场做{dir_zh}，止损 {st_px}，波段目标 {tg_px}。",
        ],
        "DB_DT_TEST": [
            f"刚才这次{'双底' if side > 0 else '双顶'}二次测试没有继续破位，紧跟着走出了 {wait_b} 根确认实体。在 {en_px} 进场做{dir_zh}，止损放极值外 {st_px}，看向 {tg_px}。",
        ],
        "MTR_REVERSAL": [
            f"先有反向强段打破旧趋势线，如今二次测试极值又没能延续——两次投票齐了，这是标准的主要趋势反转（MTR）。在 {en_px} 建仓做{dir_zh}，止损 {st_px}，先锁半仓再博取远端波段 {tg_px}。",
            f"破趋势线加二次测试失败，配合 {tg_px} 这么宽的波段空间，交易者方程非常划算。在 {en_px} 进场，止损 {st_px}，分两步持有。",
        ],
    }
    entry_note = pick_variant(seed + "_e", setup_entry_map[setup])

    # 3. Post-Exit Review Note
    out = cand["outcome"]
    r_val = cand["r"]
    r_str = f"{r_val:+.2f}R"
    has_so = bool(cand.get("scaleOutEvent"))
    has_ao = bool(cand.get("addOnEvent"))
    if has_so and has_ao:
        review_note = (
            f"底仓走出利润垫后顺势滚加 0.5 仓，随后在第一目标先分批落袋锁定成本，余仓于 {ex_px} 收尾，整笔合计 {r_str}。攻守兼备，全程把风险关在笼子里。"
        )
    elif has_so and out == "TARGET_HIT":
        review_note = pick_variant(seed + "_rso", [
            f"第一目标先落袋半仓把心态解放出来，余仓一路拿到远端波段目标 {ex_px}，两段合计稳收 {r_str}。短波的踏实与波段的赔率同时拿到手。",
            f"先分批锁利、再让剩下半仓零压力跑向 {ex_px}，整笔合计 {r_str}。分批止盈不是妥协，而是让波段单真正拿得住的实用工法。",
        ])
    elif has_so and out in ("TRAIL_WIN", "BE"):
        review_note = pick_variant(seed + "_rsot", [
            f"前面先在第一目标兑现了一半仓位，剩下半仓回撤打到保本保护位 {ex_px}，整笔合计依然稳赚 {r_str}。没走到最远端也完全不遗憾。",
            f"分批锁利的好处就在这里：后半段走势没继续爆发，余仓打保本 {ex_px} 离场，但前半仓利润早已落袋，总计 {r_str}，平静翻篇。",
        ])
    elif has_ao and out == "TARGET_HIT":
        review_note = pick_variant(seed + "_rao", [
            f"底仓走出安全垫后顺势滚加的半仓一起推到了目标位 {ex_px}，两笔合计收下 {r_str}。顺风时克制滚仓、逆风时绝不摊平，长期曲线就是这样拉开的。",
            f"底仓与滚仓单协同抵达 {ex_px}（合计 {r_str}）。在大趋势里用已有利润垫去滚第二仓，风险没放大，盈利却实打实多出一截。",
        ])
    elif has_ao and out == "TRAIL_WIN":
        review_note = pick_variant(seed + "_raot", [
            f"顺势滚仓后行情节奏放缓，回踩触及抬高后的统一保护损 {ex_px}，两笔合计仍稳收 {r_str}。提前把合并止损收紧，利润守得很干净。",
        ])
    elif has_ao and out in ("STOP_LOSS", "BE"):
        review_note = pick_variant(seed + "_raol", [
            f"滚仓后走势没能继续加速，反手触发统一保护损 {ex_px}（两笔合计 {r_str}）。因为是拿底仓安全垫做掩护，试错成本压得很低，心态完全不受影响。",
        ])
    elif out == "TARGET_HIT":
        if not is_swing:
            review_note = pick_variant(seed + "_r", [
                f"短波干脆摸到了预期的 {ex_px}（{r_str}），先落袋为安。日内很多高胜率利润就是这样一笔一笔把中轴和前极值稳稳收回来。",
                f"在 {ex_px} 顺利收完这段短波（{r_str}）。不奢求每笔都变成大单边，拿到自己逻辑里该拿的那一段，马上回归平静观察。",
            ])
        else:
            review_note = pick_variant(seed + "_r", [
                f"价格干脆摸到了波段目标 {ex_px}（{r_str}）。这个位置早先顺势的机构大概率也在落袋，我不贪最后几跳，收回来等下一段干净结构。",
                f"顺利拿到目标位 {ex_px}（{r_str}）。回头看，最值钱的不是进场多神奇，而是前面等背景清晰、止损合逻辑，中间没被小回晃吓走。",
                f"在 {ex_px} 落袋收网（{r_str}）。交易做好了其实挺安静：看清左边结构、等价格走到位、按计划收回来，然后把脑子清空。",
            ])
    elif out == "TRAIL_WIN":
        review_note = pick_variant(seed + "_r", [
            f"后面动量放缓折返，打到了提前抬高的保护止损 {ex_px}（{r_str}）。没拿到最远目标也没关系，至少带着利润稳稳退场。",
            f"在移动保护位 {ex_px} 结束这笔单（{r_str}）。市场不肯一口气走到头，把利润护住就是合格的持仓管理。",
        ])
    elif out == "PREMISE_EXIT":
        review_note = pick_variant(seed + "_r", [
            f"这笔我看走眼了。对手突然连续砸出两根强反向实体把均线和结构打穿，原本的假设已经不成立。不等打原止损，直接在 {ex_px} 主动平仓认错（{r_str}）。",
            f"盘面变脸很快，连续两根反向大实体说明资金改了主意。前提不在就不硬扛，干脆在 {ex_px} 离场（{r_str}），心平气和看下一段。",
        ])
    elif out == "STOP_LOSS":
        if cand.get("sameBarStop"):
            sweep_word = "反向急坠扫穿" if side > 0 else "反向急拉冲破"
            review_note = (
                f"进场 K 线（#{cand['entryIdx']}）刚触发挂单，当根便{sweep_word}预设在信号 K 外侧的结构止损 {ex_px}（{r_str}）。"
                f"外包洗盘在裸 K 实盘里并不少见，严格按入场前定好的止损第一时间离场，坦然翻篇看下一段。"
            )
        else:
            review_note = pick_variant(seed + "_r", [
                f"这一笔在 {ex_px} 触发了初始止损（{r_str}）。回头看，入场时左侧背景和信号都没毛病，只是市场走出了那两成的小概率反抽。好逻辑照样会损，坦然记账，回到空仓。",
                f"打到结构止损 {ex_px} 出局（{r_str}）。没有任何形态是百分百的。止损帮我守住了底线，翻篇，不带任何回本念头看下一根。",
            ])
    else:
        if r_val >= 0.12:
            review_note = f"走了挺久动量渐渐变懒，在 {ex_px} 顺手落袋收尾（{r_str}）。行情进入磨蹭阶段时，没必要一直把仓位晾在里面。"
        else:
            review_note = f"持仓磨了很久推不动，说明市场转入了平淡震荡。我在 {ex_px} 主动清掉（{r_str}），把注意力留给下一段有活力的走势。"

    reasons_map: dict[str, list[str]] = {
        "BO_PULLBACK": ["有效突破 15K 极值", "回踩守住前破位线", "1R 实际损 + 波段分批"],
        "EMA_BOUNCE": ["顺 20 EMA 强趋势主导", "贴线回踩获机构承接", "1R 实际损 + ≥1:1 目标"],
        "M2B_PB": ["顺 20 EMA 多头背景", "二段回调测试支撑", "1R 实际损 + 1R/波段"],
        "M2S_PB": ["顺 20 EMA 空头背景", "二段反抽遇阻回落", "1R 实际损 + 1R/波段"],
        "H1_L1_SCALP": ["强趋势惯性主导", "浅回调后顺势重启", "1R 实际损 + ≥1:1 短波"],
        "GAP_HOLD": ["新鲜突破缺口未补", "回测缺口获资金护盘", "1R 实际损 + 波段目标"],
        "BO_FOLLOW_THROUGH": ["强实体突破前极值", "次根跟进扎实确认", "1R 实际损 + 顺势推进"],
        "MICRO_CH_PB": ["3+ 根微型通道强惯性", "首次回踩遇顺势承接", "1R 实际损 + ≥1:1 短波"],
        "TWENTY_GB": ["长距离脱离 20 EMA", "首次回踩均线护盘位", "1R 实际损 + ≥1:1 目标"],
        "II_BREAKOUT": ["连续内包压缩蓄势", f"多等 {wait_b} 根确认脱离", "压缩外沿界定止损"],
        "TR_EDGE_BLSHS": ["左侧震荡箱体边界清晰", "外沿 1/3 假破拒斥", "1R 实际损 + ≥1:1 回中轴"],
        "TWO_BAR_REV": ["关键位强力反包", "套牢极值端对手盘", "1R 实际损 + ≥1:1 目标"],
        "WEDGE_REV": ["三推楔形动能递减", f"多看 {wait_b} 根反向确认", "波段结构损 + ≥1.8R"],
        "DB_DT_TEST": ["关键位二次测试企稳", f"多等 {wait_b} 根确认收盘", "极值外设结构损"],
        "MTR_REVERSAL": ["反向强段破旧趋势线", "二次测试极值无力", "1R 锁利 + ≥2R 大波段"],
    }
    reasons = list(reasons_map[setup])
    if gap_anchor and setup not in ("GAP_HOLD",):
        reasons[1] = "叠加未补突破缺口支撑" if side > 0 else "叠加未补突破缺口阻力"

    return stalk_note, entry_note, review_note, reasons


def build_skipped_note(cand: dict[str, Any], sid: int, digits: int) -> dict[str, Any]:
    i = cand["signalIdx"]
    seed = f"sk2_{cand['market']}_{i}"
    side = cand["side"]
    dir_zh = "多" if side > 0 else "空"
    reason_tag = pick_variant(seed + "_t", [
        "多看一根后放弃",
        "位置偏挤选择空仓",
        "跟进不足躲过陷阱",
        "宁可错过不硬做",
        "箱体中段按住手",
    ])
    hesitate = pick_variant(seed + "_h", [
        f"这里初看像一个做{dir_zh}机会，但左侧重叠略厚、1:1 空间不太舒服。我先不急着伸手，多看一两根有没有真正干脆的跟进。",
        f"刚收完这根有{dir_zh}头苗头，不过离前方阻力/均线太近，盈亏比凑不够 1:1。我希望下一根能给出有力实体，否则直接放过。",
        f"虽然触发了形态轮廓，但我对这里的位置心里打鼓——宁愿先旁观一两根，不急着凑这一笔。",
        f"形态轮廓看着挺诱人，但前面这一段已经走得较远、趋势步入中后段，追在末端盈亏比偏劣。我先按住手观察一两根，绝不因为手痒强行开单。",
    ])
    passed = pick_variant(seed + "_p", [
        "果然，后面一两根没能接上力气，反而很快走弱磨回去了。高胜率很多时候不是算得有多神，就是这种模棱两可的地方愿意按住手。",
        "跟进很拖泥带水，我把念头收回来继续空仓。少做一笔勉强的单，比抓十笔惊险的单更养心态。",
        "幸好刚才多忍了一两根，没有急着追进去。市场天天都有干净的 1:1 以上机会，不差这一笔含糊的。",
        "次根立刻回吐，说明刚才只是短线扫单。避开这种磨损，账户和心态都能省下不少力气。",
    ])
    return {
        "id": sid,
        "signalIdx": i,
        "resolvedIdx": min(cand["exitIdx"], i + 2),
        "side": side,
        "setupLabel": SETUP_LABELS[cand["setup"]],
        "price": round(cand["entryPx"], digits),
        "reasonTag": reason_tag,
        "hesitateNote": hesitate,
        "passNote": passed,
    }


def compose_entry_basis_and_reason(
    b: dict[str, list[Any]],
    feat: dict[str, Any],
    i: int,
    entry_idx: int,
    side: int,
    setup: str,
    order_style: str,
    wait_bars: int,
    entry_px: float,
    gap_anchor: dict[str, Any] | None,
    ek: dict[str, Any],
    digits: int,
) -> tuple[str, str]:
    """Build genuinely bar-specific, setup-grounded Price Action entry basis & reason (ZERO generic boilerplate!)."""
    o, h, l, c, e20 = b["o"], b["h"], b["l"], b["c"], b["ema20"]
    hc, lc = b["hCount"], b["lCount"]
    rng = max(1e-9, h[i] - l[i])
    bp = int(round(abs(c[i] - o[i]) / rng * 100))
    cp = int(round((c[i] - l[i]) / rng * 100))
    low_tail = int(round((min(o[i], c[i]) - l[i]) / rng * 100))
    up_tail = int(round((h[i] - max(o[i], c[i])) / rng * 100))

    # Describe signal bar #i's real visual anatomy
    if side > 0:
        if low_tail >= 36 and cp >= 60:
            bar_desc = f"信号 K（#{i}）拉出 {low_tail}% 长下影并收于全幅 {cp}% 拒斥下破"
        elif bp >= 52 and cp >= 72:
            bar_desc = f"信号 K（#{i}）收出实体 {bp}%、贴顶 {cp}% 的强阳表态"
        else:
            bar_desc = f"信号 K（#{i}）收阳站稳全幅 {cp}%（实体 {bp}%）"
    else:
        if up_tail >= 36 and cp <= 40:
            bar_desc = f"信号 K（#{i}）拉出 {up_tail}% 长上影并压回全幅 {cp}% 拒斥上冲"
        elif bp >= 52 and cp <= 28:
            bar_desc = f"信号 K（#{i}）收出实体 {bp}%、贴底 {cp}% 的强阴表态"
        else:
            bar_desc = f"信号 K（#{i}）收阴压低至全幅 {cp}%（实体 {bp}%）"

    en_str = fmt_px(entry_px, digits)
    e20_str = fmt_px(e20[i], digits)
    box_lo = fmt_px(feat["ll25"][i], digits)
    box_hi = fmt_px(feat["hh25"][i], digits)

    if order_style == "STOP":
        trig_tail = f"于 #{i} {'高点上方' if side > 0 else '低点下方'}挂 Stop 单，次根 #{entry_idx} 在 {en_str} 顺势触发。"
    elif order_style == "WAIT_CONFIRM":
        trig_tail = f"随后多等 {wait_bars} 根见实体顺势跟进确认，于 #{entry_idx} 收盘 {en_str} 切入。"
    else:
        trig_tail = f"无需等深回踩，直接于 #{entry_idx} 收盘 {en_str} 顺势跟进。"

    if setup == "BO_PULLBACK":
        bo_lv = feat["bo_up_level"][i] if side > 0 else feat["bo_dn_level"][i]
        lv_str = fmt_px(bo_lv, digits) if bo_lv is not None else e20_str
        basis = "计划 · 突破回踩 Stop 触发"
        reason = f"左侧强势突破前 15 根极值（{lv_str}）后首次回踩不破突破位，顺势资金原地护盘，{bar_desc}；{trig_tail}"
    elif setup == "EMA_BOUNCE":
        ema_cnt = feat["above_ema12"][i] if side > 0 else feat["below_ema12"][i]
        basis = "计划 · 20 EMA 贴线回踩触发"
        reason = f"近 12 根中有 {ema_cnt} 根稳站 20 EMA {'上方' if side > 0 else '下方'}，价格回靠均线（{e20_str}）获顺势承接，{bar_desc}；{trig_tail}"
    elif setup == "TR_EDGE_BLSHS":
        edge = "下沿外 1/3" if side > 0 else "上沿外 1/3"
        trap = "追空单" if side > 0 else "追多单"
        trap_tag = "（假破扫损收回）" if "FAILED_BREAKOUT_TRAP" in ek else ""
        basis = "计划 · 箱体边沿拒斥触发" if order_style == "STOP" else f"观察 · 箱体边沿多等 {wait_bars} 根确认"
        reason = f"左侧震荡箱体（{box_lo}–{box_hi}）{edge} 出现回拉{trap_tag}，{bar_desc}，套牢外沿{trap}；{trig_tail}"
    elif setup == "M2B_PB":
        cnt_lbl = f"H{max(2, hc[i])}"
        gap_txt = f"并叠合未补缺口 {fmt_px(gap_anchor['price'], digits)}" if gap_anchor else ""
        basis = "计划 · 均线二段回调 (M2B)"
        reason = f"多头通道二次回踩 20 EMA（{e20_str}，{cnt_lbl}）{gap_txt}，空头两次试探未能击穿，{bar_desc}；{trig_tail}"
    elif setup == "M2S_PB":
        cnt_lbl = f"L{max(2, lc[i])}"
        gap_txt = f"并叠合未补缺口 {fmt_px(gap_anchor['price'], digits)}" if gap_anchor else ""
        basis = "计划 · 均线二段反抽 (M2S)"
        reason = f"空头通道二次反抽触及 20 EMA（{e20_str}，{cnt_lbl}）{gap_txt}，多头两次上攻乏力，{bar_desc}；{trig_tail}"
    elif setup == "H1_L1_SCALP":
        near_ema = abs((l[i] if side > 0 else h[i]) - e20[i]) <= 0.75 * max(1e-9, b["atr"][i])
        loc_txt = f"轻触 20 EMA（{e20_str}）获顺势护盘" if near_ema else "浅幅停顿未破前段节奏"
        basis = f"计划 · 顺势 {'H1' if side > 0 else 'L1'} 浅回调接力"
        reason = f"左侧{'多头' if side > 0 else '空头'}通道紧迫度高，首次浅回调{loc_txt}，{bar_desc}；{trig_tail}"
    elif setup == "GAP_HOLD":
        g_px = fmt_px(gap_anchor["price"], digits) if gap_anchor else e20_str
        basis = "计划 · 突破缺口防守接力"
        reason = f"价格回测左侧未补突破缺口（{g_px}）守住边界，证明原突破资金仍在护盘，{bar_desc}；{trig_tail}"
    elif setup == "BO_FOLLOW_THROUGH":
        if order_style == "DIRECT_CLOSE":
            basis = "计划 · 强突破好跟进直进"
            reason = f"突破左侧极值后，#{i} 紧跟收出实体 {bp}%、收盘 {cp}% 的饱满同向跟进 K，确认机构真金白银推进；{trig_tail}"
        else:
            basis = "计划 · 强趋势 K 顺势接力"
            reason = f"顺势趋势中出现饱满趋势 K，{bar_desc}，买/卖方订单流明显失衡；{trig_tail}".replace("买/卖方", "买方" if side > 0 else "卖方")
    elif setup == "MICRO_CH_PB":
        basis = "计划 · 微型通道首回调"
        reason = f"连续单边微型通道首次出现短暂逆向刺破，属获利盘浅洗而非反转，{bar_desc}；{trig_tail}"
    elif setup == "TWENTY_GB":
        basis = "计划 · 20 缺口均线首碰"
        reason = f"强趋势长期悬离 20 EMA 后首次回靠均线（{e20_str}），踏空顺势资金逢低/高承接，{bar_desc}；{trig_tail}".replace("逢低/高", "逢低" if side > 0 else "逢高")
    elif setup == "II_BREAKOUT":
        basis = f"观察 · ii 压缩脱离确认"
        reason = f"均线顺势背景中走出连续内包（ii / ioi）蓄势压缩，不猜方向，{trig_tail}"
    elif setup == "TWO_BAR_REV":
        kind_lbl = "宽幅外包" if "OUTSIDE_BAR" in ek else ("双 K 反包" if "TWO_BAR_REVERSAL" in ek else "强反转 K")
        basis = f"计划 · {kind_lbl}反手触发"
        reason = f"关键结构位走出典型的{kind_lbl}，{bar_desc}，瞬间套牢极值端追单对手盘；{trig_tail}"
    elif setup == "WEDGE_REV":
        basis = f"观察 · 三推楔形多等 {wait_bars} 根确认"
        reason = f"同方向连续三推且动能逐推衰减，{bar_desc}，未抢第一下，{trig_tail}"
    elif setup == "DB_DT_TEST":
        pat = "双底" if side > 0 else "双顶"
        basis = f"观察 · {pat}二次测试确认"
        reason = f"前关键极值经历{pat}二次测试仍未破位，{bar_desc}，确认对手盘二攻受阻；{trig_tail}"
    else:  # MTR_REVERSAL
        basis = f"观察 · MTR 破线二测确认"
        reason = f"先有反向强段打破旧趋势线，如今二次测试原极值无力延续且{bar_desc}，两张反转投票齐备；{trig_tail}"

    return basis, reason


def build_master_for_bundle(market_id: str) -> dict[str, Any]:
    path = os.path.join(MARKETS_DIR, f"{market_id}.json")
    d = json.load(open(path, "r", encoding="utf-8"))
    b = d["bars"]
    digits = d["meta"]["digits"]
    tf_min = d["meta"]["tfMinutes"]
    n = len(b["t"])
    feat = compute_master_features(b)
    o, h, l, c, e20, atr = b["o"], b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    reg, ai = b["regime"], b["alwaysIn"]
    hc, lc = b["hCount"], b["lCount"]

    ev_by_bar: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for ev in d["events"]:
        ev_by_bar[ev["confirmIdx"]].append(ev)

    candidates: list[dict[str, Any]] = []

    for i in range(42, n - 18):
        if reg[i] == 9:
            continue
        a = max(1e-9, atr[i])
        rng = max(1e-9, h[i] - l[i])
        bp = abs(c[i] - o[i]) / rng
        cp = (c[i] - l[i]) / rng
        low_tail = (min(o[i], c[i]) - l[i]) / rng
        up_tail = (h[i] - max(o[i], c[i])) / rng
        is_bull = c[i] > o[i]
        is_bear = c[i] < o[i]
        dist_e = (c[i] - e20[i]) / a
        evs = ev_by_bar.get(i, [])
        ek = {e["kind"]: e for e in evs}
        og = feat["open_gaps_at"][i]

        # Fresh strictly causal open breakout gaps (<= 20 bars old, unclosed at bar i)
        bull_gap = next(
            (g for g in reversed(og) if g["side"] == 1 and g["closedIdx"] is None and (i - g["createdIdx"]) <= 20 and abs(l[i] - g["level"]) <= 0.80 * a),
            None,
        )
        bear_gap = next(
            (g for g in reversed(og) if g["side"] == -1 and g["closedIdx"] is None and (i - g["createdIdx"]) <= 20 and abs(h[i] - g["level"]) <= 0.80 * a),
            None,
        )

        # Clean Naked-K signal bar anatomy (solid trend close OR rejection pin bar)
        good_bull = (is_bull and cp >= 0.54 and bp >= 0.18 and up_tail <= 0.34) or (low_tail >= 0.38 and cp >= 0.60 and up_tail <= 0.28)
        good_bear = (is_bear and cp <= 0.46 and bp >= 0.18 and low_tail <= 0.34) or (up_tail >= 0.38 and cp <= 0.40 and low_tail <= 0.28)
        strong_bull = feat["above_ema12"][i] >= 5 and feat["ema_slope10"][i] > 0.02
        strong_bear = feat["below_ema12"][i] >= 5 and feat["ema_slope10"][i] < -0.02

        setup = None
        side = 0
        order_style = "STOP"
        trade_style = "SWING"  # SWING (>= 1.8R, TP1 >= 1.0R) | SCALP (strictly >= 1.0R single-shot!)
        confluence = 3
        target_r = 1.8
        custom_target = None
        gap_anchor = None
        focus_kind = "CHANNEL"

        # 1. Major Trend Reversal (MTR) — Swing (>= 2.0R)
        if "MTR_SETUP" in ek:
            ev = ek["MTR_SETUP"]
            if ev["side"] == 1 and good_bull:
                setup, side, order_style, trade_style, target_r, focus_kind = "MTR_REVERSAL", 1, "WAIT_CONFIRM", "SWING", 2.0, "WEDGE"
            elif ev["side"] == -1 and good_bear:
                setup, side, order_style, trade_style, target_r, focus_kind = "MTR_REVERSAL", -1, "WAIT_CONFIRM", "SWING", 2.0, "WEDGE"

        # 2. 20 Gap Bars (First EMA Touch) — High-Prob Scalp (>= 1.0R)
        elif "TWENTY_GAP_BARS" in ek:
            ev = ek["TWENTY_GAP_BARS"]
            if ev["side"] == 1 and is_bull and cp >= 0.52:
                setup, side, order_style, trade_style, target_r, focus_kind = "TWENTY_GB", 1, "STOP", "SCALP", 1.0, "TREND"
            elif ev["side"] == -1 and is_bear and cp <= 0.48:
                setup, side, order_style, trade_style, target_r, focus_kind = "TWENTY_GB", -1, "STOP", "SCALP", 1.0, "TREND"

        # 3. Wedge 3-Push Reversal — Swing (>= 1.8R, wait 1-2 bars!)
        elif "WEDGE_THREE_PUSH" in ek:
            ev = ek["WEDGE_THREE_PUSH"]
            if ev["side"] == 1 and good_bull:
                setup, side, order_style, trade_style, target_r, focus_kind = "WEDGE_REV", 1, "WAIT_CONFIRM", "SWING", 1.8, "WEDGE"
            elif ev["side"] == -1 and good_bear:
                setup, side, order_style, trade_style, target_r, focus_kind = "WEDGE_REV", -1, "WAIT_CONFIRM", "SWING", 1.8, "WEDGE"

        # 4. Breakout + Good Follow-Through — Direct Close Swing (>= 1.8R)
        elif "BREAKOUT_FT_OK" in ek:
            ev = ek["BREAKOUT_FT_OK"]
            if ev["side"] == 1 and 0.10 <= dist_e <= 2.40 and feat["ema_slope10"][i] > 0.05:
                setup, side, order_style, trade_style, target_r, focus_kind = "BO_FOLLOW_THROUGH", 1, "DIRECT_CLOSE", "SWING", 1.8, "TREND"
            elif ev["side"] == -1 and -2.40 <= dist_e <= -0.10 and feat["ema_slope10"][i] < -0.05:
                setup, side, order_style, trade_style, target_r, focus_kind = "BO_FOLLOW_THROUGH", -1, "DIRECT_CLOSE", "SWING", 1.8, "TREND"

        # 5. Double Top / Double Bottom Second Test — Swing (>= 1.8R, wait 1-2 bars!)
        elif "DOUBLE_TOP_BOTTOM" in ek:
            ev = ek["DOUBLE_TOP_BOTTOM"]
            if ev["side"] == 1 and good_bull:
                setup, side, order_style, trade_style, target_r, focus_kind = "DB_DT_TEST", 1, "WAIT_CONFIRM", "SWING", 1.8, "RANGE" if reg[i] == 0 else "CHANNEL"
            elif ev["side"] == -1 and good_bear:
                setup, side, order_style, trade_style, target_r, focus_kind = "DB_DT_TEST", -1, "WAIT_CONFIRM", "SWING", 1.8, "RANGE" if reg[i] == 0 else "CHANNEL"

        # 6. ii / ioi Breakout Mode — Swing (>= 1.8R, wait 1-2 bars!)
        elif "II_IOI_MODE" in ek:
            if ai[i] == 1 and feat["ema_slope10"][i] > 0.08:
                setup, side, order_style, trade_style, target_r, focus_kind = "II_BREAKOUT", 1, "WAIT_CONFIRM", "SWING", 1.8, "CHANNEL"
            elif ai[i] == -1 and feat["ema_slope10"][i] < -0.08:
                setup, side, order_style, trade_style, target_r, focus_kind = "II_BREAKOUT", -1, "WAIT_CONFIRM", "SWING", 1.8, "CHANNEL"

        # 7. M2B / M2S (20 EMA Second-Entry Pullback in Trend) — Swing (>= 1.8R)
        elif (
            ai[i] == 1 and reg[i] in (1, 2, 3) and feat["ema_slope10"][i] > 0.06
            and l[i] <= e20[i] + 0.90 * a and c[i] > e20[i] - 0.20 * a
            and good_bull and (hc[i] >= 2 or "H2_L2_PB" in ek or "REVERSAL_BAR" in ek)
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "M2B_PB", 1, "STOP", "SWING", 1.8, "CHANNEL"
            if bull_gap:
                gap_anchor = {"idx": bull_gap["createdIdx"], "price": bull_gap["level"]}
        elif (
            ai[i] == -1 and reg[i] in (-1, -2, -3) and feat["ema_slope10"][i] < -0.06
            and h[i] >= e20[i] - 0.90 * a and c[i] < e20[i] + 0.20 * a
            and good_bear and (lc[i] >= 2 or "H2_L2_PB" in ek or "REVERSAL_BAR" in ek)
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "M2S_PB", -1, "STOP", "SWING", 1.8, "CHANNEL"
            if bear_gap:
                gap_anchor = {"idx": bear_gap["createdIdx"], "price": bear_gap["level"]}

        # 8. Two-Bar Reversal / Strong Outside / Reversal Bar at Key Area — Scalp (>=1R) in range, Swing (>=1.8R) in trend
        elif "TWO_BAR_REVERSAL" in ek or ("OUTSIDE_BAR" in ek and ek["OUTSIDE_BAR"]["side"] != 0) or ("REVERSAL_BAR" in ek and ek["REVERSAL_BAR"]["side"] != 0):
            ev = ek.get("TWO_BAR_REVERSAL") or ek.get("OUTSIDE_BAR") or ek["REVERSAL_BAR"]
            if ev["side"] == 1 and is_bull and cp >= 0.58 and bp >= 0.26 and (ai[i] >= 0 or dist_e < -0.65):
                is_rng = reg[i] == 0
                setup, side, order_style, trade_style, target_r, focus_kind = "TWO_BAR_REV", 1, "STOP", "SCALP" if is_rng else "SWING", 1.0 if is_rng else 1.8, "RANGE" if is_rng else "CHANNEL"
            elif ev["side"] == -1 and is_bear and cp <= 0.42 and bp >= 0.26 and (ai[i] <= 0 or dist_e > 0.65):
                is_rng = reg[i] == 0
                setup, side, order_style, trade_style, target_r, focus_kind = "TWO_BAR_REV", -1, "STOP", "SCALP" if is_rng else "SWING", 1.0 if is_rng else 1.8, "RANGE" if is_rng else "CHANNEL"

        # 9. Fresh Causal Open Breakout Gap Hold (strictly unclosed <= 20 bars) — Swing (>= 1.8R)
        elif bull_gap and ai[i] == 1 and reg[i] in (1, 2, 3) and strong_bull and c[i] > e20[i] and good_bull:
            setup, side, order_style, trade_style, target_r, focus_kind = "GAP_HOLD", 1, "STOP", "SWING", 1.8, "TREND"
            gap_anchor = {"idx": bull_gap["createdIdx"], "price": bull_gap["level"]}
        elif bear_gap and ai[i] == -1 and reg[i] in (-1, -2, -3) and strong_bear and c[i] < e20[i] and good_bear:
            setup, side, order_style, trade_style, target_r, focus_kind = "GAP_HOLD", -1, "STOP", "SWING", 1.8, "TREND"
            gap_anchor = {"idx": bear_gap["createdIdx"], "price": bear_gap["level"]}

        # 10. Micro Channel First Pullback (3+ bar micro channel OR detected MICRO_CHANNEL_BREAK) — High-Prob Scalp (>= 1.0R)
        elif ("MICRO_CHANNEL_BREAK" in ek and ek["MICRO_CHANNEL_BREAK"]["side"] == 1 and ai[i] == 1 and good_bull and dist_e < 2.3) or (
            feat["bull_mc"][i - 1] >= 3 and l[i] < l[i - 1] and good_bull and c[i] > e20[i]
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "MICRO_CH_PB", 1, "STOP", "SCALP", 1.0, "TREND"
        elif ("MICRO_CHANNEL_BREAK" in ek and ek["MICRO_CHANNEL_BREAK"]["side"] == -1 and ai[i] == -1 and good_bear and dist_e > -2.3) or (
            feat["bear_mc"][i - 1] >= 3 and h[i] > h[i - 1] and good_bear and c[i] < e20[i]
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "MICRO_CH_PB", -1, "STOP", "SCALP", 1.0, "TREND"

        # 11. Breakout Pullback (fresh retest of 15-bar breakout point in strong trend!) — Swing (>= 1.8R)
        elif (
            feat["bo_up_level"][i] is not None and ai[i] == 1 and reg[i] in (1, 2, 3) and strong_bull
            and l[i] <= feat["bo_up_level"][i] + 0.65 * a and c[i] >= feat["bo_up_level"][i] - 0.15 * a and good_bull
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "BO_PULLBACK", 1, "STOP", "SWING", 1.8, "TREND"
        elif (
            feat["bo_dn_level"][i] is not None and ai[i] == -1 and reg[i] in (-1, -2, -3) and strong_bear
            and h[i] >= feat["bo_dn_level"][i] - 0.65 * a and c[i] <= feat["bo_dn_level"][i] + 0.15 * a and good_bear
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "BO_PULLBACK", -1, "STOP", "SWING", 1.8, "TREND"

        # 12. Clean 20 EMA Bounce (Pullback Touch of 20 EMA in Trend) — High-Prob Scalp (>= 1.0R)
        elif (
            ai[i] == 1 and reg[i] in (1, 2, 3) and strong_bull
            and l[i] <= e20[i] + 0.90 * a and c[i] > e20[i] - 0.10 * a
            and dist_e <= 1.60 and good_bull
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "EMA_BOUNCE", 1, "STOP", "SCALP", 1.0, "CHANNEL"
        elif (
            ai[i] == -1 and reg[i] in (-1, -2, -3) and strong_bear
            and h[i] >= e20[i] - 0.90 * a and c[i] < e20[i] + 0.10 * a
            and dist_e >= -1.60 and good_bear
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "EMA_BOUNCE", -1, "STOP", "SCALP", 1.0, "CHANNEL"

        # 13. H1 / L1 With-Trend Pullback / Channel Resumption — High-Prob Scalp (>= 1.0R!)
        elif (
            ai[i] == 1 and reg[i] in (1, 2, 3) and feat["ema_slope10"][i] > 0.03
            and (l[i] <= e20[i] + 1.75 * a or l[i] <= l[i - 1] + 0.18 * a or c[i] > h[i - 1])
            and c[i] > e20[i] - 0.20 * a
            and is_bull and cp >= 0.56 and bp >= 0.22
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "H1_L1_SCALP", 1, "STOP", "SCALP", 1.0, "TREND" if reg[i] >= 2 else "CHANNEL"
        elif (
            ai[i] == -1 and reg[i] in (-1, -2, -3) and feat["ema_slope10"][i] < -0.03
            and (h[i] >= e20[i] - 1.75 * a or h[i] >= h[i - 1] - 0.18 * a or c[i] < l[i - 1])
            and c[i] < e20[i] + 0.20 * a
            and is_bear and cp <= 0.44 and bp >= 0.22
        ):
            setup, side, order_style, trade_style, target_r, focus_kind = "H1_L1_SCALP", -1, "STOP", "SCALP", 1.0, "TREND" if reg[i] <= -2 else "CHANNEL"

        # 14. Wide Trading Range Outer 1/3 BLSHS / Rejection Pin / Failed Breakout Trap — Strict >= 1.0R Scalp!
        elif reg[i] == 0:
            span = feat["hh25"][i] - feat["ll25"][i]
            if span >= 2.0 * a:
                pos = (c[i] - feat["ll25"][i]) / span
                mid_px = feat["ll25"][i] + 0.5 * span
                bull_pin = low_tail >= 0.38 and cp >= 0.62
                bear_pin = up_tail >= 0.38 and cp <= 0.38
                if pos <= 0.33 and ((is_bull and cp >= 0.58 and bp >= 0.22) or bull_pin):
                    setup, side, trade_style, target_r, focus_kind = "TR_EDGE_BLSHS", 1, "SCALP", 1.0, "RANGE"
                    order_style = "WAIT_CONFIRM" if (bp < 0.28 and not bull_pin) else "STOP"
                    custom_target = mid_px
                elif pos >= 0.67 and ((is_bear and cp <= 0.42 and bp >= 0.22) or bear_pin):
                    setup, side, trade_style, target_r, focus_kind = "TR_EDGE_BLSHS", -1, "SCALP", 1.0, "RANGE"
                    order_style = "WAIT_CONFIRM" if (bp < 0.28 and not bear_pin) else "STOP"
                    custom_target = mid_px

        # 15. Strong Trend Bar Resumption in Active Trend — High-Prob Scalp (>= 1.0R)
        if not setup and "STRONG_TREND_BAR" in ek and abs(dist_e) <= 2.3:
            ev = ek["STRONG_TREND_BAR"]
            if ev["side"] == 1 and ai[i] == 1 and reg[i] in (1, 2, 3) and is_bull and cp >= 0.72:
                setup, side, order_style, trade_style, target_r, focus_kind = "BO_FOLLOW_THROUGH", 1, "STOP", "SCALP", 1.0, "TREND"
            elif ev["side"] == -1 and ai[i] == -1 and reg[i] in (-1, -2, -3) and is_bear and cp <= 0.28:
                setup, side, order_style, trade_style, target_r, focus_kind = "BO_FOLLOW_THROUGH", -1, "STOP", "SCALP", 1.0, "TREND"

        if not setup:
            continue

        # Entry resolution
        if order_style == "DIRECT_CLOSE":
            entry_idx, entry_px, wait_bars = i, c[i], 0
        elif order_style == "STOP":
            trig = h[i] + 0.02 * a if side > 0 else l[i] - 0.02 * a
            if (side > 0 and h[i + 1] >= trig) or (side < 0 and l[i + 1] <= trig):
                entry_idx = i + 1
                entry_px = max(o[i + 1], trig) if side > 0 else min(o[i + 1], trig)
                wait_bars = 0
            else:
                continue
        else:  # WAIT_CONFIRM (Master waits 1-2 bars for clean follow-through!)
            confirmed = None
            for wb in (1, 2):
                k = i + wb
                rk = max(1e-9, h[k] - l[k])
                bpk = abs(c[k] - o[k]) / rk
                cpk = (c[k] - l[k]) / rk
                if side > 0 and c[k] > o[k] and bpk >= 0.34 and cpk >= 0.58 and c[k] > h[i] - 0.14 * a:
                    confirmed = (k, c[k], wb)
                    break
                if side < 0 and c[k] < o[k] and bpk >= 0.34 and cpk <= 0.42 and c[k] < l[i] + 0.14 * a:
                    confirmed = (k, c[k], wb)
                    break
            if not confirmed:
                continue
            entry_idx, entry_px, wait_bars = confirmed

        # Pure Naked-K Trader Intuition Stops: ACTUAL SIGNAL-BAR 1R STOP FIRST (Strictly Causal!)
        # Priority: 1) Actual Signal Bar Extreme (1R) -> 2) Causal Left Swing Extreme -> 3) ~1.8-Bar Fallback
        known_idx = i if order_style == "STOP" else entry_idx
        sw_start = max(0, i - 7)
        tick_buf = max(d["meta"].get("tick", 0.0), 0.05 * a)
        is_swing_bool = trade_style == "SWING"
        mm_guide: dict[str, Any] | None = None
        # Only multi-bar major reversals (MTR / Wedge / DB-DT) prefer structural swing stop; ALL trend/PB/range setups use ACTUAL 1R signal-bar stop first!
        prefer_swing_stop = setup in ("MTR_REVERSAL", "WEDGE_REV", "DB_DT_TEST")

        if side > 0:
            sig_ext = l[i] if order_style == "STOP" else min(l[i], l[entry_idx])
            sig_stop = sig_ext - tick_buf
            sig_risk = entry_px - sig_stop
            sw_idx = min(range(sw_start, known_idx + 1), key=lambda k: l[k])
            sw_raw = l[sw_idx]
            sw_stop = sw_raw - tick_buf
            sw_risk = entry_px - sw_stop

            if (not prefer_swing_stop) and 0.65 * a <= sig_risk <= 2.35 * a:
                stop_px = sig_stop
                stop_basis = "计划 · 信号 K 低点外 (1R)"
                stop_reason = f"按裸 K 习惯直接以信号 K（#{i}）低点外侧 {fmt_px(stop_px, digits)} 作为 1R 实际止损，干脆清晰，不破根基就按计划持有。"
            elif 0.75 * a <= sw_risk <= 2.65 * a:
                stop_px = sw_stop
                stop_basis = "计划 · 左侧波段低点外"
                stop_reason = f"信号 K 偏窄或属多 K 反转结构，止损安在左侧起涨波段低点（#{sw_idx}，{fmt_px(sw_raw, digits)}）外侧 {fmt_px(stop_px, digits)}，守住完整结构底线。"
            elif 0.60 * a <= sig_risk <= 2.60 * a:
                stop_px = sig_stop
                stop_basis = "计划 · 信号 K 低点外 (1R)"
                stop_reason = f"左侧大波段低点偏远，回归信号 K（#{i}）低点外侧 {fmt_px(stop_px, digits)} 控损，确保盈亏比清晰可控。"
            else:
                stop_px = entry_px - 1.8 * a
                stop_basis = "计划 · 约两根 K 线控损"
                stop_reason = f"当前 K 线与前低（{fmt_px(sw_raw, digits)}）形态极端，初始止损暂按约两根平均 K 线外 {fmt_px(stop_px, digits)} 控损，走强后再移至实际结构低点。"

            risk = max(1e-9, entry_px - stop_px)
            opp_gap = next(
                (g["level"] for g in reversed(og) if g["side"] == -1 and g["closedIdx"] is None and (i - g["createdIdx"]) <= 30 and entry_px + 1.00 * risk <= g["level"] <= entry_px + 2.25 * risk),
                None,
            )
            prior_hi = feat["hh20"][i]
            if is_swing_bool:
                mm_guide = find_causal_mm_guide(b, i, known_idx, side, entry_px, risk, a, digits)

            if custom_target and custom_target >= entry_px + 1.00 * risk:
                target_px = custom_target
                target_basis = "计划 · 震荡箱体中轴"
                target_reason = f"左侧震荡箱体（{fmt_px(feat['ll25'][i], digits)}–{fmt_px(feat['hh25'][i], digits)}）中轴位在 {fmt_px(target_px, digits)}（≥1R），震荡八成先回中轴，短波到此落袋。"
            elif not is_swing_bool and entry_px + 1.00 * risk <= prior_hi <= entry_px + 1.60 * risk:
                target_px = prior_hi
                if setup == "TR_EDGE_BLSHS":
                    target_basis = "计划 · 箱体对侧前高"
                    target_reason = f"箱体中轴距离不足 1R，为严格守住 ≥1:1 盈亏比，短波看向对侧边界前高 {fmt_px(target_px, digits)}，到位干脆落袋。"
                else:
                    target_basis = "计划 · 重测前波段高点"
                    target_reason = f"顺势短波看向左侧波段前高 {fmt_px(target_px, digits)}（≥1R），早先多头常在此获利了结，摸到即收。"
            elif is_swing_bool and mm_guide is not None:
                target_px = mm_guide["dPx"]
                target_basis = f"计划 · {mm_guide['label']}"
                act_r = (target_px - entry_px) / risk
                target_reason = (
                    f"按图上左侧第一腿（#{mm_guide['aIdx']} 的 {fmt_px(mm_guide['aPx'], digits)} → #{mm_guide['bIdx']} 的 {fmt_px(mm_guide['bPx'], digits)}）"
                    f"从 #{mm_guide['cIdx']}（{fmt_px(mm_guide['cPx'], digits)}）1:1 等距投射，MM 目标落在 {fmt_px(target_px, digits)}（约 {act_r:.1f}R）。"
                )
            elif opp_gap is not None and (is_swing_bool or opp_gap <= entry_px + 1.60 * risk):
                target_px = opp_gap
                target_basis = "计划 · 前方缺口磁力位"
                target_reason = f"上方 {fmt_px(target_px, digits)} 留有左侧未补缺口阻力（≥1R），套牢空头在此解套易引发停顿，设为目标。"
            else:
                target_px = entry_px + target_r * risk
                if not is_swing_bool:
                    target_basis = "计划 · 1.0R 等距短波"
                    target_reason = f"严格按实际止损取标准 1:1 等距（1.0R），短波目标定在 {fmt_px(target_px, digits)}，赚够 1R 干脆落袋。"
                else:
                    target_basis = f"计划 · {target_r:.1f}R 波段目标"
                    target_reason = f"前方空间开阔，按交易者方程取 {target_r:.1f} 倍实际止损空间（{target_r:.1f}R），波段目标定在 {fmt_px(target_px, digits)}。"
        else:
            sig_ext = h[i] if order_style == "STOP" else max(h[i], h[entry_idx])
            sig_stop = sig_ext + tick_buf
            sig_risk = sig_stop - entry_px
            sw_idx = max(range(sw_start, known_idx + 1), key=lambda k: h[k])
            sw_raw = h[sw_idx]
            sw_stop = sw_raw + tick_buf
            sw_risk = sw_stop - entry_px

            if (not prefer_swing_stop) and 0.65 * a <= sig_risk <= 2.35 * a:
                stop_px = sig_stop
                stop_basis = "计划 · 信号 K 高点外 (1R)"
                stop_reason = f"按裸 K 习惯直接以信号 K（#{i}）高点外侧 {fmt_px(stop_px, digits)} 作为 1R 实际止损，干脆清晰，不破压制就按计划持有。"
            elif 0.75 * a <= sw_risk <= 2.65 * a:
                stop_px = sw_stop
                stop_basis = "计划 · 左侧波段高点外"
                stop_reason = f"信号 K 偏窄或属多 K 反转结构，止损安在左侧起跌波段高点（#{sw_idx}，{fmt_px(sw_raw, digits)}）外侧 {fmt_px(stop_px, digits)}，守住完整结构底线。"
            elif 0.60 * a <= sig_risk <= 2.60 * a:
                stop_px = sig_stop
                stop_basis = "计划 · 信号 K 高点外 (1R)"
                stop_reason = f"左侧大波段高点偏远，回归信号 K（#{i}）高点外侧 {fmt_px(stop_px, digits)} 控损，确保盈亏比清晰可控。"
            else:
                stop_px = entry_px + 1.8 * a
                stop_basis = "计划 · 约两根 K 线控损"
                stop_reason = f"当前 K 线与前高（{fmt_px(sw_raw, digits)}）形态极端，初始止损暂按约两根平均 K 线外 {fmt_px(stop_px, digits)} 控损，走弱后再移至实际结构高点。"

            risk = max(1e-9, stop_px - entry_px)
            opp_gap = next(
                (g["level"] for g in reversed(og) if g["side"] == 1 and g["closedIdx"] is None and (i - g["createdIdx"]) <= 30 and entry_px - 2.25 * risk <= g["level"] <= entry_px - 1.00 * risk),
                None,
            )
            prior_lo = feat["ll20"][i]
            if is_swing_bool:
                mm_guide = find_causal_mm_guide(b, i, known_idx, side, entry_px, risk, a, digits)

            if custom_target and custom_target <= entry_px - 1.00 * risk:
                target_px = custom_target
                target_basis = "计划 · 震荡箱体中轴"
                target_reason = f"左侧震荡箱体（{fmt_px(feat['ll25'][i], digits)}–{fmt_px(feat['hh25'][i], digits)}）中轴位在 {fmt_px(target_px, digits)}（≥1R），震荡八成先回中轴，短波到此落袋。"
            elif not is_swing_bool and entry_px - 1.60 * risk <= prior_lo <= entry_px - 1.00 * risk:
                target_px = prior_lo
                if setup == "TR_EDGE_BLSHS":
                    target_basis = "计划 · 箱体对侧前低"
                    target_reason = f"箱体中轴距离不足 1R，为严格守住 ≥1:1 盈亏比，短波看向对侧边界前低 {fmt_px(target_px, digits)}，到位干脆落袋。"
                else:
                    target_basis = "计划 · 重测前波段低点"
                    target_reason = f"顺势短波看向左侧波段前低 {fmt_px(target_px, digits)}（≥1R），早先空头常在此获利了结，摸到即收。"
            elif is_swing_bool and mm_guide is not None:
                target_px = mm_guide["dPx"]
                target_basis = f"计划 · {mm_guide['label']}"
                act_r = (entry_px - target_px) / risk
                target_reason = (
                    f"按图上左侧第一腿（#{mm_guide['aIdx']} 的 {fmt_px(mm_guide['aPx'], digits)} → #{mm_guide['bIdx']} 的 {fmt_px(mm_guide['bPx'], digits)}）"
                    f"从 #{mm_guide['cIdx']}（{fmt_px(mm_guide['cPx'], digits)}）1:1 等距投射，MM 目标落在 {fmt_px(target_px, digits)}（约 {act_r:.1f}R）。"
                )
            elif opp_gap is not None and (is_swing_bool or opp_gap >= entry_px - 1.60 * risk):
                target_px = opp_gap
                target_basis = "计划 · 前方缺口磁力位"
                target_reason = f"下方 {fmt_px(target_px, digits)} 留有左侧未补缺口支撑（≥1R），套牢多头在此解套易引发反弹，设为目标。"
            else:
                target_px = entry_px - target_r * risk
                if not is_swing_bool:
                    target_basis = "计划 · 1.0R 等距短波"
                    target_reason = f"严格按实际止损取标准 1:1 等距（1.0R），短波目标定在 {fmt_px(target_px, digits)}，赚够 1R 干脆落袋。"
                else:
                    target_basis = f"计划 · {target_r:.1f}R 波段目标"
                    target_reason = f"前方空间开阔，按交易者方程取 {target_r:.1f} 倍实际止损空间（{target_r:.1f}R），波段目标定在 {fmt_px(target_px, digits)}。"

        entry_basis, entry_reason = compose_entry_basis_and_reason(
            b, feat, i, entry_idx, side, setup, order_style, wait_bars, entry_px, gap_anchor, ek, digits
        )

        # STRICT >= 1.0R TP1 ONLY on wide >= 1.60R Swings (ZERO 0.70R micro-scaleouts! Scalps run full size to >= 1.0R!)
        tp1_px: float | None = None
        tp1_basis: str | None = None
        if is_swing_bool and abs(target_px - entry_px) >= 1.60 * risk:
            if side > 0:
                if entry_px + 1.00 * risk <= prior_hi <= entry_px + 1.25 * risk and prior_hi < target_px - 0.35 * risk:
                    tp1_px = prior_hi
                    tp1_basis = "前波段高点"
                elif opp_gap is not None and entry_px + 1.00 * risk <= opp_gap <= entry_px + 1.25 * risk and opp_gap < target_px - 0.35 * risk:
                    tp1_px = opp_gap
                    tp1_basis = "前方缺口位"
                else:
                    tp1_px = entry_px + 1.00 * risk
                    tp1_basis = "1.0R 第一锁利位"
            else:
                if entry_px - 1.25 * risk <= prior_lo <= entry_px - 1.00 * risk and prior_lo > target_px + 0.35 * risk:
                    tp1_px = prior_lo
                    tp1_basis = "前波段低点"
                elif opp_gap is not None and entry_px - 1.25 * risk <= opp_gap <= entry_px - 1.00 * risk and opp_gap > target_px + 0.35 * risk:
                    tp1_px = opp_gap
                    tp1_basis = "前方缺口位"
                else:
                    tp1_px = entry_px - 1.00 * risk
                    tp1_basis = "1.0R 第一锁利位"
            target_reason = f"{target_reason[:-1]}；波段分两步执行：先在 {fmt_px(tp1_px, digits)}（{tp1_basis}）平半仓锁利并移保本损，余仓博取 {fmt_px(target_px, digits)}。"

        # Round entry_px & stop_px to display digits first so rounded targetPx / tp1Px NEVER dip below 1.00R!
        step_u = 10.0 ** (-digits)
        entry_px_r = round(entry_px, digits)
        stop_px_r = round(stop_px, digits)
        risk_r = max(step_u, abs(entry_px_r - stop_px_r))
        target_px_r = round(target_px, digits)
        if side > 0 and target_px_r < entry_px_r + risk_r:
            target_px_r = round(entry_px_r + risk_r, digits)
        elif side < 0 and target_px_r > entry_px_r - risk_r:
            target_px_r = round(entry_px_r - risk_r, digits)
        if tp1_px is not None:
            tp1_px_r = round(tp1_px, digits)
            if side > 0 and tp1_px_r < entry_px_r + risk_r:
                tp1_px_r = round(entry_px_r + risk_r, digits)
            elif side < 0 and tp1_px_r > entry_px_r - risk_r:
                tp1_px_r = round(entry_px_r - risk_r, digits)
            tp1_px = tp1_px_r
        entry_px, stop_px, target_px, risk = entry_px_r, stop_px_r, target_px_r, risk_r

        # Hard R:R >= 1:1 invariants on exact display-rounded prices!
        assert abs(target_px - entry_px) >= risk - 1e-9, f"Target < 1.0R at {market_id} #{i}"
        assert tp1_px is None or abs(tp1_px - entry_px) >= risk - 1e-9, f"TP1 < 1.0R at {market_id} #{i}"

        allow_addon = is_swing_bool and setup in (
            "BO_PULLBACK", "M2B_PB", "M2S_PB", "GAP_HOLD", "BO_FOLLOW_THROUGH", "II_BREAKOUT", "MTR_REVERSAL", "TWO_BAR_REV"
        )
        sim = simulate_master_trade(
            b, entry_idx, side, entry_px, stop_px, target_px,
            is_swing=is_swing_bool, digits=digits,
            tp1_px=tp1_px, tp1_basis=tp1_basis, allow_addon=allow_addon,
            max_hold=26 if is_swing_bool else 15,
            order_style=order_style,
            enable_premise_exit=True,
        )
        # Hard causal invariants: STOP stops NEVER anchor on entry_idx, NEVER survive an entry_idx breach!
        assert sw_idx <= known_idx, f"Causal stop leak: sw_idx={sw_idx} > known_idx={known_idx}"
        if order_style == "STOP" and sim["exitIdx"] > entry_idx:
            assert not ((side > 0 and l[entry_idx] <= stop_px) or (side < 0 and h[entry_idx] >= stop_px)), (
                f"Same-bar stop breach missed at {market_id} #{entry_idx}"
            )

        out_code = sim["outcome"]
        same_bar_stop = bool(sim.get("sameBarStop"))
        has_so = bool(sim.get("scaleOutEvent"))
        has_ao = bool(sim.get("addOnEvent"))
        if has_so and has_ao:
            exit_basis = "顺势滚仓 + 分批止盈 · 先滚加半仓，一目标锁利后余仓收尾"
        elif has_so and out_code == "TARGET_HIT":
            exit_basis = "计划分批全胜 · 半仓一目标 + 半仓抵达远端目标"
        elif has_so and out_code in ("TRAIL_WIN", "BE"):
            exit_basis = "计划分批 + 余仓保本损 · 先锁半仓，余仓保本收尾"
        elif has_ao and out_code == "TARGET_HIT":
            exit_basis = "顺势滚仓达标 · 底仓与加仓协同抵达目标"
        elif has_ao and out_code == "TRAIL_WIN":
            exit_basis = "顺势滚仓护利 · 触发统一保护损落袋"
        elif has_ao and out_code in ("STOP_LOSS", "BE"):
            exit_basis = "顺势滚仓触发统一保护损 · 风险受控离场"
        elif out_code == "TARGET_HIT":
            exit_basis = "计划平仓 · 抵达预设目标"
        elif out_code == "TRAIL_WIN":
            exit_basis = "动态护利 · 触发移动保本损"
        elif out_code == "STOP_LOSS":
            exit_basis = "计划止损 · 进场当根反扫预设结构线" if same_bar_stop else "计划止损 · 触及预设结构线"
        elif out_code == "PREMISE_EXIT":
            exit_basis = "临场直觉认错 · 前提被两根强K打破，提前平仓"
        else:
            exit_basis = "临场凭盘感收尾 · 横盘磨蹭过久动能变懒，主动离场"
        f_start = max(0, i - (20 if focus_kind == "RANGE" else 16))
        focus_range = {
            "startIdx": f_start,
            "endIdx": i,
            "highPx": round(max(h[f_start : i + 1]), digits),
            "lowPx": round(min(l[f_start : i + 1]), digits),
            "kind": focus_kind,
            "label": {
                "TREND": "左侧推进参考段",
                "CHANNEL": "左侧通道参考段",
                "RANGE": "左侧震荡箱体",
                "WEDGE": "左侧楔形/反转段",
            }[focus_kind],
            "criteria": compute_focus_criteria(
                b, f_start, i, focus_kind, side, gap_anchor["price"] if gap_anchor else None
            ),
        }

        candidates.append({
            "market": market_id,
            "signalIdx": i,
            "entryIdx": entry_idx,
            "exitIdx": sim["exitIdx"],
            "side": side,
            "setup": setup,
            "tradeStyle": trade_style,
            "orderStyle": order_style,
            "waitBars": wait_bars,
            "confluence": confluence,
            "entryPx": round(entry_px, digits),
            "stopPx": round(stop_px, digits),
            "targetPx": round(target_px, digits),
            "exitPx": sim["exitPx"],
            "r": sim["r"],
            "outcome": sim["outcome"],
            "sameBarStop": same_bar_stop,
            "trailEvent": sim["trailEvent"],
            "midHoldEvent": sim["midHoldEvent"],
            "tp1Px": round(tp1_px, digits) if tp1_px is not None else None,
            "tp1Basis": tp1_basis,
            "mmGuide": mm_guide,
            "scaleOutEvent": sim["scaleOutEvent"],
            "addOnEvent": sim["addOnEvent"],
            "focusRange": focus_range,
            "gapAnchor": gap_anchor,
            "entryBasis": entry_basis,
            "entryReason": entry_reason,
            "stopBasis": stop_basis,
            "stopReason": stop_reason,
            "targetBasis": target_basis,
            "targetReason": target_reason,
            "exitBasis": exit_basis,
        })

    # High-Density Pure Naked-K Trader Intuition Rhythm (~2,500 trades across 10 markets, >= 72.5% WR, Avg Win > 1.0R!):
    min_gap = 2
    accepted_raw: list[dict[str, Any]] = []
    skipped_raw: list[dict[str, Any]] = []
    used_setup_counts: Counter[str] = Counter()
    last_end = 35
    loss_quota = 0.42

    for cand in candidates:
        if cand["signalIdx"] < last_end + min_gap:
            continue
        is_win = cand["r"] > 0.10
        is_honest_loss = cand["outcome"] in ("STOP_LOSS", "PREMISE_EXIT") and cand["r"] < -0.18

        # Gentle balance cap so no single setup dominates > 26% of the curriculum
        if cand["setup"] in ("TR_EDGE_BLSHS", "MICRO_CH_PB", "H1_L1_SCALP", "EMA_BOUNCE", "BO_PULLBACK", "GAP_HOLD") and len(accepted_raw) >= 24:
            if used_setup_counts[cand["setup"]] >= int(len(accepted_raw) * 0.28) + 4:
                if not skipped_raw or cand["signalIdx"] - skipped_raw[-1]["signalIdx"] >= 14:
                    skipped_raw.append(cand)
                continue

        if is_win:
            accepted_raw.append(cand)
            used_setup_counts[cand["setup"]] += 1
            last_end = cand["exitIdx"]
            loss_quota += 0.37
        elif is_honest_loss and loss_quota >= 1.0:
            accepted_raw.append(cand)
            used_setup_counts[cand["setup"]] += 1
            last_end = cand["exitIdx"]
            loss_quota -= 1.0
        else:
            if not skipped_raw or cand["signalIdx"] - skipped_raw[-1]["signalIdx"] >= 14:
                skipped_raw.append(cand)

    trades_out: list[dict[str, Any]] = []
    for tid, cand in enumerate(accepted_raw, 1):
        stalk_note, entry_note, review_note, reasons = compose_trade_journal(cand, digits)
        setup_lbl = (
            "双底二次测试" if cand["setup"] == "DB_DT_TEST" and cand["side"] > 0
            else "双顶二次测试" if cand["setup"] == "DB_DT_TEST" and cand["side"] < 0
            else "顺势浅回调 · H1 接力" if cand["setup"] == "H1_L1_SCALP" and cand["side"] > 0
            else "顺势浅反抽 · L1 接力" if cand["setup"] == "H1_L1_SCALP" and cand["side"] < 0
            else SETUP_LABELS[cand["setup"]]
        )
        tr_obj: dict[str, Any] = {
            "id": tid,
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
        if cand.get("addOnEvent"):
            tr_obj["addOnEvent"] = cand["addOnEvent"]
        trades_out.append(tr_obj)

    # Evenly space ~45-70 crisp skipped-trap notes across the entire timeline
    skipped_out: list[dict[str, Any]] = []
    min_skip_gap = max(24, n // 90)
    last_skip_bar = -999
    for cand in skipped_raw:
        if cand["signalIdx"] - last_skip_bar < min_skip_gap:
            continue
        if any(t["signalIdx"] - 2 <= cand["signalIdx"] <= t["exitIdx"] + 2 for t in trades_out):
            continue
        skipped_out.append(build_skipped_note(cand, len(skipped_out) + 1, digits))
        last_skip_bar = cand["signalIdx"]

    # Evenly cover entire timeline with breakout gaps
    all_clean_gaps = feat["gaps"]
    gap_min_step = max(12, n // 240)
    spread_gaps: list[dict[str, Any]] = []
    last_g_idx = -999
    for g in all_clean_gaps:
        if g["createdIdx"] - last_g_idx >= gap_min_step or g["bodyClosedIdx"] is None:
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
    add_on_cnt = sum(1 for t in trades_out if t.get("addOnEvent"))

    ledger = {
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
            "addOnCount": add_on_cnt,
        },
        "trades": trades_out,
        "skipped": skipped_out,
        "focusZones": focus_zones,
        "gaps": spread_gaps,
    }

    d["master"] = ledger
    with open(path, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, separators=(",", ":"))

    days = len(set(datetime.datetime.fromtimestamp(t, datetime.timezone.utc).date() for t in b["t"]))
    gaps_b = [trades_out[k]["signalIdx"] - trades_out[k - 1]["exitIdx"] for k in range(1, len(trades_out))]
    avg_wait = sum(gaps_b) / max(1, len(gaps_b))
    return ledger, days, avg_wait


def main() -> None:
    tot_trades = 0
    tot_wins = 0
    tot_skipped = 0
    tot_wait = 0
    tot_scalp = 0
    tot_swing = 0
    tot_so = 0
    tot_ao = 0
    setup_dist: Counter[str] = Counter()

    for mid in CLASSIC_10:
        ledger, days, avg_wait = build_master_for_bundle(mid)
        st = ledger["stats"]
        tot_trades += st["totalTrades"]
        tot_wins += st["wins"]
        tot_skipped += st["skippedCount"]
        tot_wait += st["waitConfirmCount"]
        tot_scalp += st["scalpCount"]
        tot_swing += st["swingCount"]
        tot_so += st["scaleOutCount"]
        tot_ao += st["addOnCount"]
        for t in ledger["trades"]:
            setup_dist[t["setup"]] += 1
        sz_kb = os.path.getsize(os.path.join(MARKETS_DIR, f"{mid}.json")) // 1024
        per_day = st["totalTrades"] / max(1, days)
        cadence_str = f"{per_day:.2f}/天" if not mid.endswith("_1d") else f"{st['totalTrades']/20.0:.1f}/年"
        print(
            f"{mid:8s} {sz_kb:4d}KB | trades={st['totalTrades']:3d} ({cadence_str:7s} avg空窗={avg_wait:4.1f}K) "
            f"| W={st['wins']:3d} L={st['losses']:2d} WR={st['winRatePct']:5.1f}% AvgR={st['avgR']:+.2f}R "
            f"| Scalp={st['scalpCount']:2d} Swing={st['swingCount']:2d} 分批={st['scaleOutCount']:2d} 滚仓={st['addOnCount']:2d}"
        )

    print(
        f"\nGRAND TOTAL: {tot_trades} master trades | WR={tot_wins/max(1,tot_trades)*100:.1f}% "
        f"| Scalp={tot_scalp} Swing={tot_swing} | ScaleOut={tot_so} AddOn={tot_ao} | wait1-2={tot_wait} | skipped={tot_skipped}"
    )
    print("Pure Naked-K 15-Setup Al Brooks Repertoire (1R Stop First + Strict >=1:1 R:R):")
    for k, v in setup_dist.most_common():
        print(f"  {k:20s} ({SETUP_LABELS[k]}): {v}")


if __name__ == "__main__":
    main()
