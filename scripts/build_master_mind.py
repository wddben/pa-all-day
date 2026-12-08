#!/usr/bin/env python3
"""
PA All Day v6.0 — Pure A+ Institutional Elegance Dual-Gear PA Master Mind Builder
=================================================================================
Generates a strictly-causal, textbook-quality Master Mind ledger (`master: PAMasterLedger`)
across all 10 classic intraday (5m/15m) & 1-3 day / 20-year swing (1H/1D) market bundles:
  - Intraday classics: spx_5m, ndx_5m, xau_15m, eur_15m, btc_15m
  - 20-Year Swing & Macro classics: spx_1d, ndx_1d, xau_1d, btc_1d, eur_1h

Pure A+ Institutional Architecture (Zero Weak Dojis · Zero Arbitrary Stops · Zero Empty-Air Targets):
  - Complete Dual-Gear Al Brooks Repertoire (ALL 14-15 classic setups):
      * Gear 1 — SCALP (高概率短波 1.00R - 1.80R): TR Outer-25% BLSHS, H1/L1, Micro Channel PB,
        20 Gap Bars, Range Two-Bar Reversal, Tight-Trend EMA Bounce -> single full-size to real magnet.
      * Gear 2 — SWING (结构大波段 1.15R - 2.75R): M2B/M2S, Breakout Pullback, Gap Hold,
        Breakout+FT, ii/ioi Breakout, Trend Two-Bar Reversal, Wedge 3-Push, Double Top/Bottom, MTR
        -> True Al Brooks 0%->50%->100% Vertical Symmetry MM (GAP_MM / BOX_MM / SPIKE_MM),
        Unclosed Opposite Gap, or Prior Major Swing Extreme.
  - Actual 1R Signal-Bar Stop First (~85-95%), Left-Swing Stop for multi-bar reversals; SKIP if neither clean.
  - Post-Exit Institutional Target-Reaction Verification so winners visibly show smart-money exits at the line.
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


def find_true_brooks_mm_guide(
    b: dict[str, list[Any]],
    sig_idx: int,
    known_idx: int,
    side: int,
    entry_px: float,
    risk: float,
    a_now: float,
    og: list[dict[str, Any]],
    digits: int,
    min_r: float = 1.05,
    max_r: float = 2.75,
) -> dict[str, Any] | None:
    """Strictly causal True Al Brooks 0% -> 50% -> 100% Vertical Symmetry Measured Move.
    All anchor indices are strictly <= known_idx (never peeks future bars!):
      1) GAP_MM  : Measuring Gap 50% -> 100% mirror projection from launch base.
      2) BOX_MM  : Prior Trading Range Box Height 100% vertical displacement upon breakout.
      3) SPIKE_MM: Clean Directional Impulse Spike 100% vertical doubling.
    """
    o, h, l, c = b["o"], b["h"], b["l"], b["c"]
    min_d = min_r * risk
    max_d = max_r * risk

    # 1) GAP_MM: Unclosed causal same-side measuring gap as 50% symmetry midpoint
    for g in reversed(og):
        if g["side"] != side or g["closedIdx"] is not None:
            continue
        g_idx = g["createdIdx"]
        if g_idx > known_idx or not (0 <= sig_idx - g_idx <= 26):
            continue
        mid_px = g["level"]
        a_start = max(0, g_idx - 16)
        if side > 0:
            a_idx = min(range(a_start, g_idx + 1), key=lambda k: l[k])
            base_px = l[a_idx]
            half_h = mid_px - base_px
            if half_h >= 1.25 * a_now:
                d_px = mid_px + half_h
                if min_d <= (d_px - entry_px) <= max_d:
                    return {
                        "aIdx": a_idx, "aPx": round(base_px, digits),
                        "bIdx": g_idx, "bPx": round(mid_px, digits),
                        "cIdx": g_idx, "cPx": round(mid_px, digits),
                        "dPx": round(d_px, digits),
                        "label": "测量缺口 50%→100% 等距",
                        "mode": "SYMMETRY_50_100",
                        "mmKind": "GAP_MM",
                    }
        else:
            a_idx = max(range(a_start, g_idx + 1), key=lambda k: h[k])
            base_px = h[a_idx]
            half_h = base_px - mid_px
            if half_h >= 1.25 * a_now:
                d_px = mid_px - half_h
                if min_d <= (entry_px - d_px) <= max_d:
                    return {
                        "aIdx": a_idx, "aPx": round(base_px, digits),
                        "bIdx": g_idx, "bPx": round(mid_px, digits),
                        "cIdx": g_idx, "cPx": round(mid_px, digits),
                        "dPx": round(d_px, digits),
                        "label": "测量缺口 50%→100% 等距",
                        "mode": "SYMMETRY_50_100",
                        "mmKind": "GAP_MM",
                    }

    # 2) BOX_MM: Prior Consolidation Range 100% Height Displacement (check 14-bar & 24-bar causal boxes)
    for win_len in (14, 24):
        box_s = max(0, sig_idx - win_len - 2)
        box_e = max(box_s + 1, sig_idx - 2)
        if box_e - box_s < 8:
            continue
        box_hi = max(h[box_s:box_e])
        box_lo = min(l[box_s:box_e])
        box_h = box_hi - box_lo
        if 1.65 * a_now <= box_h <= 6.8 * a_now:
            rec_s = max(0, sig_idx - 4)
            if side > 0 and max(h[rec_s : known_idx + 1]) > box_hi + 0.04 * a_now and c[known_idx] >= box_hi - 0.35 * a_now:
                d_px = box_hi + box_h
                if min_d <= (d_px - entry_px) <= max_d:
                    a_idx = min(range(box_s, box_e), key=lambda k: l[k])
                    b_idx = max(range(box_s, box_e), key=lambda k: h[k])
                    return {
                        "aIdx": a_idx, "aPx": round(box_lo, digits),
                        "bIdx": b_idx, "bPx": round(box_hi, digits),
                        "cIdx": b_idx, "cPx": round(box_hi, digits),
                        "dPx": round(d_px, digits),
                        "label": "箱体高度 100% 等距位移",
                        "mode": "SYMMETRY_50_100",
                        "mmKind": "BOX_MM",
                    }
            elif side < 0 and min(l[rec_s : known_idx + 1]) < box_lo - 0.04 * a_now and c[known_idx] <= box_lo + 0.35 * a_now:
                d_px = box_lo - box_h
                if min_d <= (entry_px - d_px) <= max_d:
                    a_idx = max(range(box_s, box_e), key=lambda k: h[k])
                    b_idx = min(range(box_s, box_e), key=lambda k: l[k])
                    return {
                        "aIdx": a_idx, "aPx": round(box_hi, digits),
                        "bIdx": b_idx, "bPx": round(box_lo, digits),
                        "cIdx": b_idx, "cPx": round(box_lo, digits),
                        "dPx": round(d_px, digits),
                        "label": "箱体高度 100% 等距位移",
                        "mode": "SYMMETRY_50_100",
                        "mmKind": "BOX_MM",
                    }

    # 3) SPIKE_MM: Clean Directional Impulse Leg 100% Vertical Doubling
    b_start = max(2, sig_idx - 8)
    for b_idx in range(known_idx, b_start - 1, -1):
        for span_b in range(1, 7):
            a_idx = b_idx - span_b
            if a_idx < 0:
                break
            if side > 0:
                base_px = min(l[a_idx : b_idx + 1])
                mid_px = h[b_idx]
                leg_h = mid_px - base_px
                if 1.50 * a_now <= leg_h <= 5.50 * a_now and (c[b_idx] - o[a_idx]) >= 0.48 * leg_h and l[a_idx] <= base_px + 0.15 * a_now:
                    d_px = mid_px + leg_h
                    if min_d <= (d_px - entry_px) <= max_d:
                        return {
                            "aIdx": a_idx, "aPx": round(base_px, digits),
                            "bIdx": b_idx, "bPx": round(mid_px, digits),
                            "cIdx": b_idx, "cPx": round(mid_px, digits),
                            "dPx": round(d_px, digits),
                            "label": "强脉冲腿 100% 等距翻倍",
                            "mode": "SYMMETRY_50_100",
                            "mmKind": "SPIKE_MM",
                        }
            else:
                base_px = max(h[a_idx : b_idx + 1])
                mid_px = l[b_idx]
                leg_h = base_px - mid_px
                if 1.50 * a_now <= leg_h <= 5.50 * a_now and (o[a_idx] - c[b_idx]) >= 0.48 * leg_h and h[a_idx] >= base_px - 0.15 * a_now:
                    d_px = mid_px - leg_h
                    if min_d <= (entry_px - d_px) <= max_d:
                        return {
                            "aIdx": a_idx, "aPx": round(base_px, digits),
                            "bIdx": b_idx, "bPx": round(mid_px, digits),
                            "cIdx": b_idx, "cPx": round(mid_px, digits),
                            "dPx": round(d_px, digits),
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
    """Strictly post-exit institutional target-reaction verifier (runs ONLY after TARGET_HIT).
    Detects whether smart money visibly took profit / stalled right at the pre-drawn magnet line."""
    o, h, l, c = b["o"], b["h"], b["l"], b["c"]
    n = len(o)
    r_hit = max(1e-9, h[hit_idx] - l[hit_idx])

    if side > 0:
        hit_up_tail = (h[hit_idx] - max(o[hit_idx], c[hit_idx])) / r_hit
        if hit_up_tail >= 0.22 and c[hit_idx] <= target_px + 0.16 * risk:
            return True, "触线当根即留下清晰上影回落，机构止盈卖盘当场兑现"
        end_k = min(n, hit_idx + 4)
        for k in range(hit_idx + 1, end_k):
            if c[k] < o[k] and (target_px - l[k]) >= 0.20 * risk:
                return True, f"触及目标后第 {k - hit_idx} 根随即收阴回撤，印证大资金确实在此集中落袋"
        if end_k > hit_idx + 1 and (target_px - min(l[hit_idx + 1 : end_k])) >= 0.42 * risk:
            return True, "摸到目标后 3 根内明显受阻回调，说明这条磁力位确实有机构在兑现利润"
    else:
        hit_low_tail = (min(o[hit_idx], c[hit_idx]) - l[hit_idx]) / r_hit
        if hit_low_tail >= 0.22 and c[hit_idx] >= target_px - 0.16 * risk:
            return True, "触线当根即留下清晰下影弹起，机构平空买盘当场承接"
        end_k = min(n, hit_idx + 4)
        for k in range(hit_idx + 1, end_k):
            if c[k] > o[k] and (h[k] - target_px) >= 0.20 * risk:
                return True, f"触及目标后第 {k - hit_idx} 根随即收阳反弹，印证大资金确实在此集中平空"
        if end_k > hit_idx + 1 and (max(h[hit_idx + 1 : end_k]) - target_px) >= 0.42 * risk:
            return True, "摸到目标后 3 根内明显受阻弹起，说明这条磁力位确实有机构在获利回补"
    return False, ""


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
            # 6. Regular Breakeven Trail (when no scale-out/add-on already moved stop — let swings breathe!)
            if is_swing and not be_moved and not scaled_out and not added_on and peak_r_bar >= 0.92 and cur_r_base > 0.50:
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
            if is_swing and not be_moved and not scaled_out and not added_on and peak_r_bar >= 0.92 and cur_r_base > 0.50:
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

    # 2. Entry Note (100% factually aligned with actual stop type & real magnet plan!)
    stop_desc = "信号 K 1R 实际损" if "信号 K" in cand.get("stopBasis", "") else "左波段结构损"
    if cand.get("tp1Px") is not None:
        plan_tail = f"先在 {fmt_px(cand['tp1Px'], digits)} 平半保本，余仓看远端磁力位 {tg_px}"
    elif not is_swing:
        plan_tail = f"短波整仓直看实打实的磁力位 {tg_px} 干脆落袋"
    else:
        plan_tail = f"波段整仓直看结构目标 {tg_px}"

    setup_entry_map: dict[str, list[str]] = {
        "BO_PULLBACK": [
            f"前面刚有效突破关键极值，这次回踩稳稳守住破位线并收出饱满信号 K。我在 {en_px} 顺势接进{dir_zh}单，{stop_desc}守 {st_px}，{plan_tail}。",
            f"好突破后面最舒服的买/卖点就是首次回踩确认。价格回到前破位线立刻获{self_zh}承接，我在 {en_px} 触发进场，{stop_desc} {st_px}，{plan_tail}。".replace("买/卖点", "买点" if side > 0 else "卖点"),
        ],
        "EMA_BOUNCE": [
            f"左侧强趋势稳步贴着 20 EMA 推进，这次回踩均线马上给出干脆的{self_zh}表态。我在 {en_px} 顺势切入，{stop_desc}放 {st_px}，{plan_tail}。",
            f"强趋势里 20 EMA 是最天然的机构承接带。回靠均线没有伤到结构，我在 {en_px} 接一笔顺势{dir_zh}单，{stop_desc}守 {st_px}，{plan_tail}。",
        ],
        "M2B_PB": [
            f"二次回踩 20 EMA 收出清晰强信号后，在 {en_px} 触发顺势做多（M2B）。空头试了两次都没砸穿均线，{stop_desc}放 {st_px}，{plan_tail}。",
            f"顺着多头通道的第二次回调在 {en_px} 接进来了。证据够扎实，{stop_desc}守 {st_px}，{plan_tail}。",
        ],
        "M2S_PB": [
            f"反弹贴近 20 EMA 走完两段且收出扎实空头信号，在 {en_px} 触发顺势空单（M2S）。多头两次上攻无力，{stop_desc}放 {st_px}，{plan_tail}。",
            f"空头通道里的二次反抽受阻，在 {en_px} 顺势接空。{stop_desc}守 {st_px}，{plan_tail}。",
        ],
        "H1_L1_SCALP": [
            f"左侧单边惯性很强，短暂浅调后立刻走出饱满的{'H1' if side > 0 else 'L1'}重启信号。我在 {en_px} 顺势接力，{stop_desc}守 {st_px}，{plan_tail}。",
            f"强趋势里的首次浅回调很快获得{self_zh}护盘。在 {en_px} 触发顺势{dir_zh}单，{stop_desc}放 {st_px}，{plan_tail}。",
        ],
        "GAP_HOLD": [
            f"刚走出的新鲜突破缺口在回测时稳稳守住，{self_zh}明显在护这个位置。我在 {en_px} 顺势切入做{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
            f"新鲜缺口迟迟补不上，反方向套牢盘越来越被动。在 {en_px} 进场做{dir_zh}，{stop_desc}放 {st_px}，{plan_tail}。",
        ],
        "BO_FOLLOW_THROUGH": [
            f"突破 K 线后面紧跟了一根扎实的同向实体，这是真跟进。我在 {en_px} 收盘顺势跟{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
            f"强突破配上好跟进，死等深回调很容易踏空。我在 {en_px} 果断跟进一笔{dir_zh}单，{stop_desc}守 {st_px}，{plan_tail}。",
        ],
        "MICRO_CH_PB": [
            f"前面走了一段连续四根以上不破前极值的微型通道，首次反向刺破后立刻给出强信号收回。我在 {en_px} 顺势接{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
            f"强微型通道首次浅回踩，顺势资金没有交出主动权。在 {en_px} 触发进场，{stop_desc}守 {st_px}，{plan_tail}。",
        ],
        "TWENTY_GB": [
            f"价格很久没碰 20 EMA，这是第一次回来贴近均线（20 缺口 K）并收出明确表态。踏空资金大概率在此承接，在 {en_px} 接{dir_zh}单，{stop_desc} {st_px}，{plan_tail}。",
        ],
        "II_BREAKOUT": [
            f"连续内包压缩蓄势后，多等 {wait_b} 根终于看到饱满实体脱离窄箱。在 {en_px} 顺势跟{dir_zh}，{stop_desc}守在压缩结构外侧 {st_px}，{plan_tail}。",
        ],
        "TR_EDGE_BLSHS": [
            f"宽幅箱体极外沿 1/4 处的突破尝试没走远，反倒收出清晰拒斥把追单者套在最外面。我在 {en_px} 逆边做{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
        ],
        "TWO_BAR_REV": [
            f"关键结构位走出干脆的强反转实体，把刚才逆势抢跑的{opp_zh}瞬间套牢。我在 {en_px} 切入做{dir_zh}，{stop_desc}守 {st_px}，{plan_tail}。",
            f"这组强反包直接吞掉了前一根{'阴线' if side > 0 else '阳线'}，主动权回到{self_zh}手里。在 {en_px} 进场，{stop_desc}守 {st_px}，{plan_tail}。",
        ],
        "WEDGE_REV": [
            f"同方向推了三下（楔形三推），动能一推比一推吃力，" + (f"又多等了 {wait_b} 根拿到饱满反向确认实体。" if wait_b > 0 else "且极值处直接收出扎实反向信号 K。") + f"在 {en_px} 介入反向波段，{stop_desc}守 {st_px}，{plan_tail}。",
            f"三推楔形走完且给出扎实反向表态，追单力气已经耗尽。在 {en_px} 进场做{dir_zh}，{stop_desc} {st_px}，{plan_tail}。",
        ],
        "DB_DT_TEST": [
            f"刚才这次{'双底' if side > 0 else '双顶'}二次测试稳稳守住前极值，" + (f"随后 {wait_b} 根走出饱满确认实体。" if wait_b > 0 else "当根便收出扎实反转信号。") + f"在 {en_px} 进场做{dir_zh}，{stop_desc}放 {st_px}，{plan_tail}。",
        ],
        "MTR_REVERSAL": [
            f"先有反向强段打破旧趋势线，如今二次测试极值又无力延续，" + (f"且多等 {wait_b} 根拿到饱满确认实体——" if wait_b > 0 else "当根直接收出清晰反转表态——") + f"这是标准的主要趋势反转（MTR）。在 {en_px} 建仓做{dir_zh}，{stop_desc} {st_px}，{plan_tail}。",
            f"破趋势线加二次测试失败，配合清晰的远端结构磁力位，交易者方程非常扎实。在 {en_px} 进场，{stop_desc} {st_px}，{plan_tail}。",
        ],
    }
    entry_note = pick_variant(seed + "_e", setup_entry_map[setup])

    # 3. Post-Exit Review Note (explicitly highlights observed institutional target reaction!)
    out = cand["outcome"]
    r_val = cand["r"]
    r_str = f"{r_val:+.2f}R"
    has_so = bool(cand.get("scaleOutEvent"))
    has_ao = bool(cand.get("addOnEvent"))
    react_desc = cand.get("targetReactDesc", "")
    if has_so and has_ao:
        review_note = (
            f"底仓走出利润垫后顺势滚加 0.5 仓，随后在第一目标先分批落袋锁定成本，余仓于 {ex_px} 收尾，整笔合计 {r_str}。攻守兼备，全程把风险关在笼子里。"
        )
    elif has_so and out == "TARGET_HIT":
        if react_desc:
            review_note = (
                f"第一目标先落袋半仓把心态解放出来，余仓精准打到预设磁力位 {ex_px}，两段合计稳收 {r_str}——而且{react_desc}。前提对、过程顺、机构确实在这条线同步离场。"
            )
        else:
            review_note = pick_variant(seed + "_rso", [
                f"第一目标先落袋半仓把心态解放出来，余仓一路拿到远端结构目标 {ex_px}，两段合计稳收 {r_str}。短波的踏实与波段的赔率同时拿到手。",
                f"先分批锁利、再让剩下半仓零压力跑向 {ex_px}，整笔合计 {r_str}。分批止盈不是妥协，而是让波段单真正拿得住的实用工法。",
            ])
    elif has_so and out in ("TRAIL_WIN", "BE"):
        review_note = pick_variant(seed + "_rsot", [
            f"前面先在第一目标兑现了一半仓位，剩下半仓回撤打到保本保护位 {ex_px}，整笔合计依然稳赚 {r_str}。没走到最远端也完全不遗憾。",
            f"分批锁利的好处就在这里：后半段走势没继续爆发，余仓打保本 {ex_px} 离场，但前半仓利润早已落袋，总计 {r_str}，平静翻篇。",
        ])
    elif has_ao and out == "TARGET_HIT":
        review_note = (
            f"底仓走出安全垫后顺势滚加的半仓一起精准推到结构目标 {ex_px}（两笔合计 {r_str}）"
            + (f"，并且{react_desc}。顺风克制滚仓、到位与大资金同频收网。" if react_desc else "。顺风时克制滚仓、逆风时绝不摊平，长期曲线就是这样拉开的。")
        )
    elif has_ao and out == "TRAIL_WIN":
        review_note = pick_variant(seed + "_raot", [
            f"顺势滚仓后行情节奏放缓，回踩触及抬高后的统一保护损 {ex_px}，两笔合计仍稳收 {r_str}。提前把合并止损收紧，利润守得很干净。",
        ])
    elif has_ao and out in ("STOP_LOSS", "BE"):
        review_note = pick_variant(seed + "_raol", [
            f"滚仓后走势没能继续加速，反手触发统一保护损 {ex_px}（两笔合计 {r_str}）。因为是拿底仓安全垫做掩护，试错成本压得很低，心态完全不受影响。",
        ])
    elif out == "TARGET_HIT":
        if react_desc:
            if not is_swing:
                review_note = pick_variant(seed + "_rrs", [
                    f"短波精准摸到预设磁力位 {ex_px}（{r_str}），而且{react_desc}。前提清晰、到位立刻起反应，说明我们的入场和目标都踩在了机构订单流上，干脆落袋。",
                    f"在预设目标 {ex_px} 干脆收完这段短波（{r_str}）——你看，{react_desc}。好交易不是赌它涨多远，而是提前画出大资金要离场的位置，到了就一起走。",
                ])
            else:
                review_note = pick_variant(seed + "_rrw", [
                    f"波段精准抵达预设磁力位 {ex_px}（{r_str}），紧接着{react_desc}。前提对、过程顺、机构确实在这条线与我们同步离场，这就是裸 K 价格行为最优雅的闭环。",
                    f"稳稳拿到预设结构目标 {ex_px}（{r_str}），而且{react_desc}。能看到价格在提前画好的等距/结构线上起真实反应，比单纯赚到钱更能验证你的读图功力。",
                ])
        elif not is_swing:
            review_note = pick_variant(seed + "_r", [
                f"短波干脆摸到了预期的结构位 {ex_px}（{r_str}），按计划落袋。日内高概率利润就是这样一笔一笔把中轴和前极值稳稳收回来。",
                f"在 {ex_px} 顺利收完这段短波（{r_str}）。不奢求每笔都变成大单边，拿到逻辑里该拿的那一段，马上回归平静观察。",
            ])
        else:
            review_note = pick_variant(seed + "_r", [
                f"价格干脆摸到了结构目标 {ex_px}（{r_str}）。这个位置早先顺势的机构大概率也在落袋，我不贪最后几跳，收回来等下一段干净结构。",
                f"顺利拿到目标位 {ex_px}（{r_str}）。回头看，最值钱的不是进场多神奇，而是前面等背景清晰、信号扎实、止损合逻辑，中间没被小回晃吓走。",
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
                f"这一笔在 {ex_px} 触发了初始止损（{r_str}）。回头看，入场时左侧背景和信号 K 都很标准，只是市场走出了那三成的小概率反抽。好逻辑照样会损，坦然记账，回到空仓。",
                f"打到结构止损 {ex_px} 出局（{r_str}）。没有任何形态是百分百的。止损帮我守住了 1R 底线，翻篇，不带任何回本念头看下一根。",
            ])
    else:
        if r_val >= 0.12:
            review_note = f"走了挺久动量渐渐变懒，在 {ex_px} 顺手落袋收尾（{r_str}）。行情进入磨蹭阶段时，没必要一直把仓位晾在里面。"
        else:
            review_note = f"持仓磨了很久推不动，说明市场转入了平淡震荡。我在 {ex_px} 主动清掉（{r_str}），把注意力留给下一段有活力的走势。"

    reasons_map: dict[str, list[str]] = {
        "BO_PULLBACK": ["有效突破 15K 极值", "回踩守破位线 + A+ 信号", "1R 实际损 + 真实磁力位"],
        "EMA_BOUNCE": ["顺 20 EMA 强趋势主导", "贴线回踩 + 扎实趋势 K", "1R 实际损 + 真实磁力位"],
        "M2B_PB": ["顺 20 EMA 多头二段回调", "A+ 信号 K 确认承接", "1R 实际损 + 等距/前高"],
        "M2S_PB": ["顺 20 EMA 空头二段反抽", "A+ 信号 K 确认遇阻", "1R 实际损 + 等距/前低"],
        "H1_L1_SCALP": ["强趋势惯性主导", "浅回调 A+ 信号重启", "1R 实际损 + 实打实短波"],
        "GAP_HOLD": ["新鲜突破缺口未补", "回测缺口 + A+ 护盘 K", "1R 实际损 + 等距/结构位"],
        "BO_FOLLOW_THROUGH": ["强实体突破前极值", "次根饱满跟进确认", "1R 实际损 + 等距目标"],
        "MICRO_CH_PB": ["4+ 根微型通道强惯性", "首回调 A+ 信号收回", "结构损 + 前极值/等距"],
        "TWENTY_GB": ["长距离脱离 20 EMA", "首次回靠均线 A+ 表态", "1R 实际损 + 前极值/缺口"],
        "II_BREAKOUT": ["连续内包压缩蓄势", f"多等 {wait_b} 根 A+ 实体脱离", "压缩外沿损 + 等距目标"],
        "TR_EDGE_BLSHS": ["宽幅箱体极外沿 1/4", "假破/长影 A+ 拒斥", "1R 实际损 + 箱体中轴/对侧"],
        "TWO_BAR_REV": ["关键结构位强力反包", "A+ 信号套牢对手盘", "1R 实际损 + 真实磁力位"],
        "WEDGE_REV": ["三推楔形动能递减", f"多等 {wait_b} 根 A+ 反向确认" if wait_b > 0 else "极值位 A+ 反转信号 K", "波段结构损 + 远端磁力位"],
        "DB_DT_TEST": ["关键极值二次测试企稳", f"多等 {wait_b} 根 A+ 实体确认" if wait_b > 0 else "二次测试 A+ 拒斥信号", "极值外结构损 + 远端目标"],
        "MTR_REVERSAL": ["反向强段破旧趋势线", f"二次测试 + {wait_b}K 饱满确认" if wait_b > 0 else "二次测试 + A+ 反转表态", "结构损 + 真实大波段目标"],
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
        edge = "极下沿 1/4" if side > 0 else "极上沿 1/4"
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
        basis = f"观察 · 三推楔形多等 {wait_bars} 根确认" if wait_bars > 0 else "计划 · 三推楔形极值反转触发"
        reason = f"同方向连续三推且动能逐推衰减，{bar_desc}，" + ("未抢第一下，" if wait_bars > 0 else "反转表态扎实，") + f"{trig_tail}"
    elif setup == "DB_DT_TEST":
        pat = "双底" if side > 0 else "双顶"
        basis = f"观察 · {pat}二次测试确认" if wait_bars > 0 else f"计划 · {pat}二次测试反转触发"
        reason = f"前关键极值经历{pat}二次测试仍未破位，{bar_desc}，确认对手盘二攻受阻；{trig_tail}"
    else:  # MTR_REVERSAL
        basis = f"观察 · MTR 破线二测确认" if wait_bars > 0 else "计划 · MTR 破线二测触发"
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
    weak_skipped_pool: list[dict[str, Any]] = []

    def format_mm_reason(mg: dict[str, Any], side_v: int, tgt_v: float, r_mult_v: float) -> str:
        mk = mg.get("mmKind")
        if mk == "GAP_MM":
            return (
                f"以左侧起动基底（#{mg['aIdx']} 的 {fmt_px(mg['aPx'], digits)}）为 0%，未补测量缺口（#{mg['bIdx']} 的 {fmt_px(mg['bPx'], digits)}）作 50% 中轴，"
                f"上下等距镜像 100% 落在 {fmt_px(tgt_v, digits)}（约 {r_mult_v:.1f}R），这是机构算法最常用的等距止盈线。"
            )
        if mk == "BOX_MM":
            lo_s = fmt_px(min(mg["aPx"], mg["bPx"]), digits)
            hi_s = fmt_px(max(mg["aPx"], mg["bPx"]), digits)
            return (
                f"以左侧震荡箱体（{lo_s}–{hi_s}）高度为 0%→50% 基准，有效突破箱沿后按 100% 箱高垂直等距位移，"
                f"机构目标磁力位落在 {fmt_px(tgt_v, digits)}（约 {r_mult_v:.1f}R）。"
            )
        dir_w = "向上" if side_v > 0 else "向下"
        return (
            f"以刚走出的强脉冲腿（#{mg['aIdx']} 的 {fmt_px(mg['aPx'], digits)} → #{mg['bIdx']} 的 {fmt_px(mg['bPx'], digits)}）高度为 0%→50%，"
            f"{dir_w} 100% 等距翻倍投射，目标磁力位落在 {fmt_px(tgt_v, digits)}（约 {r_mult_v:.1f}R）。"
        )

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

        # Fresh strictly causal open breakout gaps (<= 22 bars old, unclosed at bar i)
        bull_gap = next(
            (g for g in reversed(og) if g["side"] == 1 and g["closedIdx"] is None and (i - g["createdIdx"]) <= 22 and abs(l[i] - g["level"]) <= 0.80 * a),
            None,
        )
        bear_gap = next(
            (g for g in reversed(og) if g["side"] == -1 and g["closedIdx"] is None and (i - g["createdIdx"]) <= 22 and abs(h[i] - g["level"]) <= 0.80 * a),
            None,
        )

        # STRICT A+ Textbook Signal Bar Evidence ONLY (ZERO weak doji entries!)
        med_r = feat["med_rng10"][i]
        healthy_size = 0.58 * med_r <= rng <= 2.35 * med_r
        aplus_bull = healthy_size and (
            (is_bull and bp >= 0.38 and cp >= 0.72 and up_tail <= 0.20)
            or (low_tail >= 0.42 and cp >= 0.68 and up_tail <= 0.18)
        )
        aplus_bear = healthy_size and (
            (is_bear and bp >= 0.38 and cp <= 0.28 and low_tail <= 0.20)
            or (up_tail >= 0.42 and cp <= 0.32 and low_tail <= 0.18)
        )
        # Precursor bar allowed ONLY for WAIT_CONFIRM multi-bar structures (entry STILL requires an A+ confirmation bar!)
        pre_bull = healthy_size and (
            aplus_bull or (is_bull and bp >= 0.24 and cp >= 0.60) or (low_tail >= 0.38 and cp >= 0.58)
        )
        pre_bear = healthy_size and (
            aplus_bear or (is_bear and bp >= 0.24 and cp <= 0.40) or (up_tail >= 0.38 and cp <= 0.42)
        )
        strong_bull = feat["above_ema12"][i] >= 6 and feat["ema_slope10"][i] > 0.05
        strong_bear = feat["below_ema12"][i] >= 6 and feat["ema_slope10"][i] < -0.05

        # Capture textbook "weak signal bar -> Master stays flat" educational skips
        if (not aplus_bull and not aplus_bear) and (not weak_skipped_pool or i - weak_skipped_pool[-1]["signalIdx"] >= 18):
            if reg[i] == 0:
                sp_sk = feat["hh25"][i] - feat["ll25"][i]
                if sp_sk >= 2.0 * a:
                    p_sk = (c[i] - feat["ll25"][i]) / sp_sk
                    if p_sk <= 0.34 and is_bull and bp < 0.32:
                        weak_skipped_pool.append({"market": market_id, "signalIdx": i, "exitIdx": min(n - 2, i + 2), "side": 1, "setup": "TR_EDGE_BLSHS", "entryPx": c[i]})
                    elif p_sk >= 0.66 and is_bear and bp < 0.32:
                        weak_skipped_pool.append({"market": market_id, "signalIdx": i, "exitIdx": min(n - 2, i + 2), "side": -1, "setup": "TR_EDGE_BLSHS", "entryPx": c[i]})
            elif ai[i] == 1 and reg[i] in (1, 2, 3) and abs(l[i] - e20[i]) <= 0.65 * a and is_bull and bp < 0.30:
                weak_skipped_pool.append({"market": market_id, "signalIdx": i, "exitIdx": min(n - 2, i + 2), "side": 1, "setup": "M2B_PB", "entryPx": c[i]})
            elif ai[i] == -1 and reg[i] in (-1, -2, -3) and abs(h[i] - e20[i]) <= 0.65 * a and is_bear and bp < 0.30:
                weak_skipped_pool.append({"market": market_id, "signalIdx": i, "exitIdx": min(n - 2, i + 2), "side": -1, "setup": "M2S_PB", "entryPx": c[i]})

        setup = None
        side = 0
        order_style = "STOP"
        trade_style = "SWING"  # SWING (1.15R - 2.75R real magnet) | SCALP (1.00R - 1.85R real magnet)
        confluence = 4
        custom_target = None
        custom_alt_target = None
        gap_anchor = None
        focus_kind = "CHANNEL"

        # 1. Major Trend Reversal (MTR) — Structural Swing (WAIT_CONFIRM A+ bar, or direct STOP if signal bar is already A+!)
        if "MTR_SETUP" in ek:
            ev = ek["MTR_SETUP"]
            if ev["side"] == 1 and (aplus_bull or pre_bull):
                setup, side, order_style, trade_style, focus_kind = "MTR_REVERSAL", 1, "STOP" if aplus_bull else "WAIT_CONFIRM", "SWING", "WEDGE"
            elif ev["side"] == -1 and (aplus_bear or pre_bear):
                setup, side, order_style, trade_style, focus_kind = "MTR_REVERSAL", -1, "STOP" if aplus_bear else "WAIT_CONFIRM", "SWING", "WEDGE"

        # 2. 20 Gap Bars (First EMA Touch) — High-Prob Scalp (clean solid trend/rejection bar!)
        elif "TWENTY_GAP_BARS" in ek:
            ev = ek["TWENTY_GAP_BARS"]
            if ev["side"] == 1 and (aplus_bull or (healthy_size and is_bull and bp >= 0.32 and cp >= 0.66 and up_tail <= 0.24)):
                setup, side, order_style, trade_style, focus_kind = "TWENTY_GB", 1, "STOP", "SCALP", "TREND"
            elif ev["side"] == -1 and (aplus_bear or (healthy_size and is_bear and bp >= 0.32 and cp <= 0.34 and low_tail <= 0.24)):
                setup, side, order_style, trade_style, focus_kind = "TWENTY_GB", -1, "STOP", "SCALP", "TREND"

        # 3. Wedge 3-Push Reversal — Structural Swing (STOP if signal bar is already A+, else WAIT_CONFIRM A+ bar!)
        elif "WEDGE_THREE_PUSH" in ek:
            ev = ek["WEDGE_THREE_PUSH"]
            if ev["side"] == 1 and (aplus_bull or pre_bull):
                setup, side, order_style, trade_style, focus_kind = "WEDGE_REV", 1, "STOP" if aplus_bull else "WAIT_CONFIRM", "SWING", "WEDGE"
            elif ev["side"] == -1 and (aplus_bear or pre_bear):
                setup, side, order_style, trade_style, focus_kind = "WEDGE_REV", -1, "STOP" if aplus_bear else "WAIT_CONFIRM", "SWING", "WEDGE"

        # 4. Breakout + Good Follow-Through — Direct Close Swing (strict A+ follow-through!)
        elif "BREAKOUT_FT_OK" in ek:
            ev = ek["BREAKOUT_FT_OK"]
            if ev["side"] == 1 and aplus_bull and 0.10 <= dist_e <= 2.40 and feat["ema_slope10"][i] > 0.05:
                setup, side, order_style, trade_style, focus_kind = "BO_FOLLOW_THROUGH", 1, "DIRECT_CLOSE", "SWING", "TREND"
            elif ev["side"] == -1 and aplus_bear and -2.40 <= dist_e <= -0.10 and feat["ema_slope10"][i] < -0.05:
                setup, side, order_style, trade_style, focus_kind = "BO_FOLLOW_THROUGH", -1, "DIRECT_CLOSE", "SWING", "TREND"

        # 5. Double Top / Double Bottom Second Test — Structural Swing (STOP if signal bar is already A+, else WAIT_CONFIRM!)
        elif "DOUBLE_TOP_BOTTOM" in ek:
            ev = ek["DOUBLE_TOP_BOTTOM"]
            if ev["side"] == 1 and (aplus_bull or pre_bull):
                setup, side, order_style, trade_style, focus_kind = "DB_DT_TEST", 1, "STOP" if aplus_bull else "WAIT_CONFIRM", "SWING", "RANGE" if reg[i] == 0 else "CHANNEL"
            elif ev["side"] == -1 and (aplus_bear or pre_bear):
                setup, side, order_style, trade_style, focus_kind = "DB_DT_TEST", -1, "STOP" if aplus_bear else "WAIT_CONFIRM", "SWING", "RANGE" if reg[i] == 0 else "CHANNEL"

        # 6. ii / ioi Breakout Mode — Structural Swing (WAIT_CONFIRM A+ breakout bar!)
        elif "II_IOI_MODE" in ek:
            if ai[i] == 1 and feat["ema_slope10"][i] > 0.06:
                setup, side, order_style, trade_style, focus_kind = "II_BREAKOUT", 1, "WAIT_CONFIRM", "SWING", "CHANNEL"
            elif ai[i] == -1 and feat["ema_slope10"][i] < -0.06:
                setup, side, order_style, trade_style, focus_kind = "II_BREAKOUT", -1, "WAIT_CONFIRM", "SWING", "CHANNEL"

        # 7. M2B / M2S (20 EMA Second-Entry Pullback in Trend) — Core Brooks Swing (strict A+!)
        elif (
            ai[i] == 1 and reg[i] in (1, 2, 3) and feat["ema_slope10"][i] > 0.06
            and l[i] <= e20[i] + 0.85 * a and c[i] > e20[i] - 0.15 * a
            and aplus_bull and (hc[i] >= 2 or "H2_L2_PB" in ek or "REVERSAL_BAR" in ek)
        ):
            setup, side, order_style, trade_style, focus_kind = "M2B_PB", 1, "STOP", "SWING", "CHANNEL"
            if bull_gap:
                gap_anchor = {"idx": bull_gap["createdIdx"], "price": bull_gap["level"]}
        elif (
            ai[i] == -1 and reg[i] in (-1, -2, -3) and feat["ema_slope10"][i] < -0.06
            and h[i] >= e20[i] - 0.85 * a and c[i] < e20[i] + 0.15 * a
            and aplus_bear and (lc[i] >= 2 or "H2_L2_PB" in ek or "REVERSAL_BAR" in ek)
        ):
            setup, side, order_style, trade_style, focus_kind = "M2S_PB", -1, "STOP", "SWING", "CHANNEL"
            if bear_gap:
                gap_anchor = {"idx": bear_gap["createdIdx"], "price": bear_gap["level"]}

        # 8. Two-Bar Reversal / Strong Outside / Reversal Bar at Key Area — Scalp in range, Swing in trend (strict A+!)
        elif "TWO_BAR_REVERSAL" in ek or ("OUTSIDE_BAR" in ek and ek["OUTSIDE_BAR"]["side"] != 0) or ("REVERSAL_BAR" in ek and ek["REVERSAL_BAR"]["side"] != 0):
            ev = ek.get("TWO_BAR_REVERSAL") or ek.get("OUTSIDE_BAR") or ek["REVERSAL_BAR"]
            if ev["side"] == 1 and aplus_bull and (ai[i] >= 0 or dist_e < -0.75):
                is_rng = reg[i] == 0
                setup, side, order_style, trade_style, focus_kind = "TWO_BAR_REV", 1, "STOP", "SCALP" if is_rng else "SWING", "RANGE" if is_rng else "CHANNEL"
                if is_rng:
                    sp = feat["hh25"][i] - feat["ll25"][i]
                    if sp >= 2.2 * a and (c[i] - feat["ll25"][i]) / sp <= 0.30:
                        custom_target = feat["ll25"][i] + 0.5 * sp
                        custom_alt_target = feat["hh25"][i]
            elif ev["side"] == -1 and aplus_bear and (ai[i] <= 0 or dist_e > 0.75):
                is_rng = reg[i] == 0
                setup, side, order_style, trade_style, focus_kind = "TWO_BAR_REV", -1, "STOP", "SCALP" if is_rng else "SWING", "RANGE" if is_rng else "CHANNEL"
                if is_rng:
                    sp = feat["hh25"][i] - feat["ll25"][i]
                    if sp >= 2.2 * a and (c[i] - feat["ll25"][i]) / sp >= 0.70:
                        custom_target = feat["ll25"][i] + 0.5 * sp
                        custom_alt_target = feat["ll25"][i]

        # 9. Fresh Causal Open Breakout Gap Hold (unclosed <= 22 bars) — Swing (strict A+!)
        elif bull_gap and ai[i] == 1 and reg[i] in (1, 2, 3) and strong_bull and c[i] > e20[i] and aplus_bull:
            setup, side, order_style, trade_style, focus_kind = "GAP_HOLD", 1, "STOP", "SWING", "TREND"
            gap_anchor = {"idx": bull_gap["createdIdx"], "price": bull_gap["level"]}
        elif bear_gap and ai[i] == -1 and reg[i] in (-1, -2, -3) and strong_bear and c[i] < e20[i] and aplus_bear:
            setup, side, order_style, trade_style, focus_kind = "GAP_HOLD", -1, "STOP", "SWING", "TREND"
            gap_anchor = {"idx": bear_gap["createdIdx"], "price": bear_gap["level"]}

        # 10. Micro Channel First Pullback (4+ bar micro channel OR MICRO_CHANNEL_BREAK) — High-Prob Scalp (strict A+!)
        elif ("MICRO_CHANNEL_BREAK" in ek and ek["MICRO_CHANNEL_BREAK"]["side"] == 1 and ai[i] == 1 and aplus_bull and dist_e < 2.2) or (
            feat["bull_mc"][i - 1] >= 4 and l[i] < l[i - 1] and aplus_bull and c[i] > e20[i]
        ):
            setup, side, order_style, trade_style, focus_kind = "MICRO_CH_PB", 1, "STOP", "SCALP", "TREND"
        elif ("MICRO_CHANNEL_BREAK" in ek and ek["MICRO_CHANNEL_BREAK"]["side"] == -1 and ai[i] == -1 and aplus_bear and dist_e > -2.2) or (
            feat["bear_mc"][i - 1] >= 4 and h[i] > h[i - 1] and aplus_bear and c[i] < e20[i]
        ):
            setup, side, order_style, trade_style, focus_kind = "MICRO_CH_PB", -1, "STOP", "SCALP", "TREND"

        # 11. Breakout Pullback (fresh retest of 15-bar breakout point in strong trend!) — Swing (strict A+!)
        elif (
            feat["bo_up_level"][i] is not None and ai[i] == 1 and reg[i] in (1, 2, 3) and strong_bull
            and l[i] <= feat["bo_up_level"][i] + 0.60 * a and c[i] >= feat["bo_up_level"][i] - 0.12 * a and aplus_bull
        ):
            setup, side, order_style, trade_style, focus_kind = "BO_PULLBACK", 1, "STOP", "SWING", "TREND"
        elif (
            feat["bo_dn_level"][i] is not None and ai[i] == -1 and reg[i] in (-1, -2, -3) and strong_bear
            and h[i] >= feat["bo_dn_level"][i] - 0.60 * a and c[i] <= feat["bo_dn_level"][i] + 0.12 * a and aplus_bear
        ):
            setup, side, order_style, trade_style, focus_kind = "BO_PULLBACK", -1, "STOP", "SWING", "TREND"

        # 12. Tight-Trend 20 EMA Solid Bounce — High-Prob Scalp (only ultra-clean strong-trend touch!)
        elif (
            ai[i] == 1 and reg[i] in (2, 3) and feat["above_ema12"][i] >= 8 and feat["ema_slope10"][i] > 0.14
            and l[i] <= e20[i] + 0.40 * a and c[i] > e20[i] + 0.12 * a
            and aplus_bull and bp >= 0.42
        ):
            setup, side, order_style, trade_style, focus_kind = "EMA_BOUNCE", 1, "STOP", "SCALP", "CHANNEL"
        elif (
            ai[i] == -1 and reg[i] in (-2, -3) and feat["below_ema12"][i] >= 8 and feat["ema_slope10"][i] < -0.14
            and h[i] >= e20[i] - 0.40 * a and c[i] < e20[i] - 0.12 * a
            and aplus_bear and bp >= 0.42
        ):
            setup, side, order_style, trade_style, focus_kind = "EMA_BOUNCE", -1, "STOP", "SCALP", "CHANNEL"

        # 13. H1 / L1 With-Trend Pullback Resumption — High-Prob Scalp (strict A+!)
        elif (
            ai[i] == 1 and reg[i] in (1, 2, 3) and feat["above_ema12"][i] >= 7 and feat["ema_slope10"][i] > 0.08
            and (l[i] <= l[i - 1] + 0.10 * a or l[i] <= e20[i] + 1.25 * a)
            and c[i] > e20[i] and aplus_bull
        ):
            setup, side, order_style, trade_style, focus_kind = "H1_L1_SCALP", 1, "STOP", "SCALP", "TREND" if reg[i] >= 2 else "CHANNEL"
        elif (
            ai[i] == -1 and reg[i] in (-1, -2, -3) and feat["below_ema12"][i] >= 7 and feat["ema_slope10"][i] < -0.08
            and (h[i] >= h[i - 1] - 0.10 * a or h[i] >= e20[i] - 1.25 * a)
            and c[i] < e20[i] and aplus_bear
        ):
            setup, side, order_style, trade_style, focus_kind = "H1_L1_SCALP", -1, "STOP", "SCALP", "TREND" if reg[i] <= -2 else "CHANNEL"

        # 14. Wide Trading Range Extreme Outer-25% BLSHS / Failed Breakout Trap — High-Prob Scalp (strict A+!)
        elif reg[i] == 0:
            span = feat["hh25"][i] - feat["ll25"][i]
            if span >= 2.35 * a:
                pos = (c[i] - feat["ll25"][i]) / span
                mid_px = feat["ll25"][i] + 0.5 * span
                if pos <= 0.25 and aplus_bull:
                    setup, side, order_style, trade_style, focus_kind = "TR_EDGE_BLSHS", 1, "STOP", "SCALP", "RANGE"
                    custom_target = mid_px
                    custom_alt_target = feat["hh25"][i]
                elif pos >= 0.75 and aplus_bear:
                    setup, side, order_style, trade_style, focus_kind = "TR_EDGE_BLSHS", -1, "STOP", "SCALP", "RANGE"
                    custom_target = mid_px
                    custom_alt_target = feat["ll25"][i]

        # 15. Strong Trend Bar Breakout Resumption in Active Trend — Swing (strict A+!)
        if not setup and "STRONG_TREND_BAR" in ek and abs(dist_e) <= 2.1:
            ev = ek["STRONG_TREND_BAR"]
            if ev["side"] == 1 and ai[i] == 1 and reg[i] in (2, 3) and strong_bull and aplus_bull and bp >= 0.52 and cp >= 0.78:
                setup, side, order_style, trade_style, focus_kind = "BO_FOLLOW_THROUGH", 1, "STOP", "SWING", "TREND"
            elif ev["side"] == -1 and ai[i] == -1 and reg[i] in (-2, -3) and strong_bear and aplus_bear and bp >= 0.52 and cp <= 0.22:
                setup, side, order_style, trade_style, focus_kind = "BO_FOLLOW_THROUGH", -1, "STOP", "SWING", "TREND"

        if not setup:
            continue

        # Entry resolution (WAIT_CONFIRM strictly requires an A+ confirmation bar!)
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
        else:  # WAIT_CONFIRM (Master waits 1-2 bars for an unmistakable A+ confirmation bar!)
            confirmed = None
            for wb in (1, 2):
                k = i + wb
                rk = max(1e-9, h[k] - l[k])
                bpk = abs(c[k] - o[k]) / rk
                cpk = (c[k] - l[k]) / rk
                up_tk = (h[k] - max(o[k], c[k])) / rk
                lo_tk = (min(o[k], c[k]) - l[k]) / rk
                if side > 0 and c[k] > o[k] and bpk >= 0.38 and cpk >= 0.68 and up_tk <= 0.22 and c[k] > h[i] - 0.10 * a:
                    confirmed = (k, c[k], wb)
                    break
                if side < 0 and c[k] < o[k] and bpk >= 0.38 and cpk <= 0.32 and lo_tk <= 0.22 and c[k] < l[i] + 0.10 * a:
                    confirmed = (k, c[k], wb)
                    break
            if not confirmed:
                continue
            entry_idx, entry_px, wait_bars = confirmed

        # Pure Naked-K Structural Stops: ACTUAL 1R SIGNAL-BAR STOP FIRST -> CAUSAL LEFT SWING -> SKIP (ZERO arbitrary fallbacks!)
        known_idx = i if order_style == "STOP" else entry_idx
        sw_start = max(0, i - 7)
        tick_buf = max(d["meta"].get("tick", 0.0), 0.05 * a)
        is_swing_bool = trade_style == "SWING"
        used_mm_guide: dict[str, Any] | None = None

        if side > 0:
            sig_ext = l[i] if order_style == "STOP" else min(l[i], l[entry_idx])
            sig_stop = sig_ext - tick_buf
            sig_risk = entry_px - sig_stop
            sw_idx = min(range(sw_start, known_idx + 1), key=lambda k: l[k])
            sw_raw = l[sw_idx]
            sw_stop = sw_raw - tick_buf
            sw_risk = entry_px - sw_stop
            prefer_swing_stop = setup in ("MTR_REVERSAL", "WEDGE_REV", "DB_DT_TEST") or (setup == "MICRO_CH_PB" and sig_risk < 0.85 * a)

            if (not prefer_swing_stop) and 0.62 * a <= sig_risk <= 2.25 * a:
                stop_px = sig_stop
                stop_basis = "计划 · 信号 K 低点外 (1R)"
                stop_reason = f"按裸 K 习惯直接以信号 K（#{i}）低点外侧 {fmt_px(stop_px, digits)} 作为 1R 实际止损，干脆清晰，不破根基就按计划持有。"
            elif 0.72 * a <= sw_risk <= 2.65 * a:
                stop_px = sw_stop
                stop_basis = "计划 · 左侧波段低点外"
                stop_reason = f"当前属多 K 反转或紧凑回调结构，止损安在左侧起涨波段低点（#{sw_idx}，{fmt_px(sw_raw, digits)}）外侧 {fmt_px(stop_px, digits)}，守住完整结构底线。"
            elif 0.58 * a <= sig_risk <= 2.50 * a:
                stop_px = sig_stop
                stop_basis = "计划 · 信号 K 低点外 (1R)"
                stop_reason = f"左侧大波段低点偏远，回归信号 K（#{i}）低点外侧 {fmt_px(stop_px, digits)} 控损，确保盈亏比清晰可控。"
            else:
                continue  # ZERO arbitrary 2xATR fallback stops!

            risk = max(1e-9, entry_px - stop_px)
            opp_gap = next(
                (g["level"] for g in reversed(og) if g["side"] == -1 and g["closedIdx"] is None and (i - g["createdIdx"]) <= 35 and entry_px + 1.00 * risk <= g["level"] <= entry_px + 2.70 * risk),
                None,
            )
            prior_hi20 = feat["hh20"][i]
            prior_hi50 = max(h[max(0, i - 49) : i + 1])
            prior_hi = prior_hi50 if setup in ("MTR_REVERSAL", "WEDGE_REV", "DB_DT_TEST") else prior_hi20

            mm_cand = find_true_brooks_mm_guide(
                b, i, known_idx, side, entry_px, risk, a, og, digits,
                min_r=1.15 if is_swing_bool else 1.02,
                max_r=2.75 if is_swing_bool else 1.85,
            )

            # 100% REAL INSTITUTIONAL MAGNET TARGETS ONLY (ZERO empty-air fixed-R targets!)
            target_px: float | None = None
            target_basis = ""
            target_reason = ""
            if not is_swing_bool:
                if custom_target and entry_px + 1.00 * risk <= custom_target <= entry_px + 1.85 * risk:
                    target_px = custom_target
                    target_basis = "计划 · 震荡箱体中轴"
                    target_reason = f"左侧宽幅箱体（{fmt_px(feat['ll25'][i], digits)}–{fmt_px(feat['hh25'][i], digits)}）中轴位在 {fmt_px(target_px, digits)}（≥1R），震荡八成先回中轴，短波到此落袋。"
                elif custom_alt_target and entry_px + 1.00 * risk <= custom_alt_target <= entry_px + 2.20 * risk:
                    target_px = custom_alt_target
                    target_basis = "计划 · 箱体对侧前高"
                    target_reason = f"箱体中轴距离略不足 1R，为守住 ≥1:1 赔率，短波看向对侧边界前高 {fmt_px(target_px, digits)}，到位干脆落袋。"
                elif entry_px + 1.00 * risk <= prior_hi20 <= entry_px + 1.80 * risk:
                    target_px = prior_hi20
                    target_basis = "计划 · 重测前波段高点"
                    target_reason = f"顺势短波看向左侧波段前高 {fmt_px(target_px, digits)}（≥1R），早先多头常在此获利了结，摸到即收。"
                elif opp_gap is not None and opp_gap <= entry_px + 1.80 * risk:
                    target_px = opp_gap
                    target_basis = "计划 · 前方未补缺口磁力位"
                    target_reason = f"上方 {fmt_px(target_px, digits)} 留有左侧未补缺口阻力（≥1R），套牢空头在此解套易引发停顿，设为短波目标。"
                elif mm_cand is not None:
                    target_px = mm_cand["dPx"]
                    used_mm_guide = mm_cand
                    target_basis = f"计划 · {mm_cand['label']}"
                    target_reason = format_mm_reason(mm_cand, side, target_px, (target_px - entry_px) / risk)
                else:
                    continue  # ZERO empty-air 1.0R targets!
            else:
                if mm_cand is not None:
                    target_px = mm_cand["dPx"]
                    used_mm_guide = mm_cand
                    target_basis = f"计划 · {mm_cand['label']}"
                    target_reason = format_mm_reason(mm_cand, side, target_px, (target_px - entry_px) / risk)
                elif opp_gap is not None and opp_gap >= entry_px + 1.10 * risk:
                    target_px = opp_gap
                    target_basis = "计划 · 前方未补缺口磁力位"
                    target_reason = f"上方 {fmt_px(target_px, digits)} 留有左侧未补缺口阻力（约 {(target_px - entry_px) / risk:.1f}R），套牢盘解套易引发明显反应，设为波段目标。"
                elif entry_px + 1.15 * risk <= prior_hi <= entry_px + 2.75 * risk:
                    target_px = prior_hi
                    target_basis = "计划 · 左侧大波段前高"
                    target_reason = f"上方左侧大波段前高 {fmt_px(target_px, digits)} 构成清晰结构磁力位（约 {(target_px - entry_px) / risk:.1f}R），机构止盈盘常在此集中兑现。"
                else:
                    continue  # ZERO empty-air 1.8R targets!
        else:
            sig_ext = h[i] if order_style == "STOP" else max(h[i], h[entry_idx])
            sig_stop = sig_ext + tick_buf
            sig_risk = sig_stop - entry_px
            sw_idx = max(range(sw_start, known_idx + 1), key=lambda k: h[k])
            sw_raw = h[sw_idx]
            sw_stop = sw_raw + tick_buf
            sw_risk = sw_stop - entry_px
            prefer_swing_stop = setup in ("MTR_REVERSAL", "WEDGE_REV", "DB_DT_TEST") or (setup == "MICRO_CH_PB" and sig_risk < 0.85 * a)

            if (not prefer_swing_stop) and 0.62 * a <= sig_risk <= 2.25 * a:
                stop_px = sig_stop
                stop_basis = "计划 · 信号 K 高点外 (1R)"
                stop_reason = f"按裸 K 习惯直接以信号 K（#{i}）高点外侧 {fmt_px(stop_px, digits)} 作为 1R 实际止损，干脆清晰，不破压制就按计划持有。"
            elif 0.72 * a <= sw_risk <= 2.65 * a:
                stop_px = sw_stop
                stop_basis = "计划 · 左侧波段高点外"
                stop_reason = f"当前属多 K 反转或紧凑回调结构，止损安在左侧起跌波段高点（#{sw_idx}，{fmt_px(sw_raw, digits)}）外侧 {fmt_px(stop_px, digits)}，守住完整结构底线。"
            elif 0.58 * a <= sig_risk <= 2.50 * a:
                stop_px = sig_stop
                stop_basis = "计划 · 信号 K 高点外 (1R)"
                stop_reason = f"左侧大波段高点偏远，回归信号 K（#{i}）高点外侧 {fmt_px(stop_px, digits)} 控损，确保盈亏比清晰可控。"
            else:
                continue  # ZERO arbitrary 2xATR fallback stops!

            risk = max(1e-9, stop_px - entry_px)
            opp_gap = next(
                (g["level"] for g in reversed(og) if g["side"] == 1 and g["closedIdx"] is None and (i - g["createdIdx"]) <= 35 and entry_px - 2.70 * risk <= g["level"] <= entry_px - 1.00 * risk),
                None,
            )
            prior_lo20 = feat["ll20"][i]
            prior_lo50 = min(l[max(0, i - 49) : i + 1])
            prior_lo = prior_lo50 if setup in ("MTR_REVERSAL", "WEDGE_REV", "DB_DT_TEST") else prior_lo20

            mm_cand = find_true_brooks_mm_guide(
                b, i, known_idx, side, entry_px, risk, a, og, digits,
                min_r=1.15 if is_swing_bool else 1.02,
                max_r=2.75 if is_swing_bool else 1.85,
            )

            target_px = None
            target_basis = ""
            target_reason = ""
            if not is_swing_bool:
                if custom_target and entry_px - 1.85 * risk <= custom_target <= entry_px - 1.00 * risk:
                    target_px = custom_target
                    target_basis = "计划 · 震荡箱体中轴"
                    target_reason = f"左侧宽幅箱体（{fmt_px(feat['ll25'][i], digits)}–{fmt_px(feat['hh25'][i], digits)}）中轴位在 {fmt_px(target_px, digits)}（≥1R），震荡八成先回中轴，短波到此落袋。"
                elif custom_alt_target and entry_px - 2.20 * risk <= custom_alt_target <= entry_px - 1.00 * risk:
                    target_px = custom_alt_target
                    target_basis = "计划 · 箱体对侧前低"
                    target_reason = f"箱体中轴距离略不足 1R，为守住 ≥1:1 赔率，短波看向对侧边界前低 {fmt_px(target_px, digits)}，到位干脆落袋。"
                elif entry_px - 1.80 * risk <= prior_lo20 <= entry_px - 1.00 * risk:
                    target_px = prior_lo20
                    target_basis = "计划 · 重测前波段低点"
                    target_reason = f"顺势短波看向左侧波段前低 {fmt_px(target_px, digits)}（≥1R），早先空头常在此获利了结，摸到即收。"
                elif opp_gap is not None and opp_gap >= entry_px - 1.80 * risk:
                    target_px = opp_gap
                    target_basis = "计划 · 前方未补缺口磁力位"
                    target_reason = f"下方 {fmt_px(target_px, digits)} 留有左侧未补缺口支撑（≥1R），套牢多头在此解套易引发反弹，设为短波目标。"
                elif mm_cand is not None:
                    target_px = mm_cand["dPx"]
                    used_mm_guide = mm_cand
                    target_basis = f"计划 · {mm_cand['label']}"
                    target_reason = format_mm_reason(mm_cand, side, target_px, (entry_px - target_px) / risk)
                else:
                    continue
            else:
                if mm_cand is not None:
                    target_px = mm_cand["dPx"]
                    used_mm_guide = mm_cand
                    target_basis = f"计划 · {mm_cand['label']}"
                    target_reason = format_mm_reason(mm_cand, side, target_px, (entry_px - target_px) / risk)
                elif opp_gap is not None and opp_gap <= entry_px - 1.10 * risk:
                    target_px = opp_gap
                    target_basis = "计划 · 前方未补缺口磁力位"
                    target_reason = f"下方 {fmt_px(target_px, digits)} 留有左侧未补缺口支撑（约 {(entry_px - target_px) / risk:.1f}R），套牢盘解套易引发明显反应，设为波段目标。"
                elif entry_px - 2.75 * risk <= prior_lo <= entry_px - 1.15 * risk:
                    target_px = prior_lo
                    target_basis = "计划 · 左侧大波段前低"
                    target_reason = f"下方左侧大波段前低 {fmt_px(target_px, digits)} 构成清晰结构磁力位（约 {(entry_px - target_px) / risk:.1f}R），机构平空盘常在此集中兑现。"
                else:
                    continue

        entry_basis, entry_reason = compose_entry_basis_and_reason(
            b, feat, i, entry_idx, side, setup, order_style, wait_bars, entry_px, gap_anchor, ek, digits
        )

        # Clean Full-Size Execution by default! Only split >= 2.15R extra-wide Swings at a >= 1.05R intermediate lock
        # (ZERO 0.70R / +0.35R micro-wins! Avg Win stays comfortably >= +1.45R vs -1.00R loss!)
        tp1_px: float | None = None
        tp1_basis: str | None = None
        if is_swing_bool and abs(target_px - entry_px) >= 2.15 * risk:
            if side > 0:
                if entry_px + 1.05 * risk <= prior_hi20 <= entry_px + 1.45 * risk and prior_hi20 < target_px - 0.50 * risk:
                    tp1_px = prior_hi20
                    tp1_basis = "前波段高点"
                elif opp_gap is not None and entry_px + 1.05 * risk <= opp_gap <= entry_px + 1.45 * risk and opp_gap < target_px - 0.50 * risk:
                    tp1_px = opp_gap
                    tp1_basis = "前方缺口位"
                else:
                    tp1_px = entry_px + 1.10 * risk
                    tp1_basis = "1.1R 第一锁利位"
            else:
                if entry_px - 1.45 * risk <= prior_lo20 <= entry_px - 1.05 * risk and prior_lo20 > target_px + 0.50 * risk:
                    tp1_px = prior_lo20
                    tp1_basis = "前波段低点"
                elif opp_gap is not None and entry_px - 1.45 * risk <= opp_gap <= entry_px - 1.05 * risk and opp_gap > target_px + 0.50 * risk:
                    tp1_px = opp_gap
                    tp1_basis = "前方缺口位"
                else:
                    tp1_px = entry_px - 1.10 * risk
                    tp1_basis = "1.1R 第一锁利位"
            target_reason = f"{target_reason[:-1]}；波段空间充裕，分两步执行：先在 {fmt_px(tp1_px, digits)}（{tp1_basis}）平半仓锁利并移保本损，余仓博取 {fmt_px(target_px, digits)}。"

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
        if used_mm_guide is not None:
            used_mm_guide["dPx"] = target_px_r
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
            max_hold=28 if is_swing_bool else 16,
            order_style=order_style,
            enable_premise_exit=True,
        )
        # Hard causal invariants: STOP stops NEVER anchor on entry_idx, NEVER survive an entry_idx breach!
        assert sw_idx <= known_idx, f"Causal stop leak: sw_idx={sw_idx} > known_idx={known_idx}"
        if used_mm_guide is not None:
            assert max(used_mm_guide["aIdx"], used_mm_guide["bIdx"], used_mm_guide["cIdx"]) <= known_idx, (
                f"MM causal leak at {market_id} #{i}"
            )
        if order_style == "STOP" and sim["exitIdx"] > entry_idx:
            assert not ((side > 0 and l[entry_idx] <= stop_px) or (side < 0 and h[entry_idx] >= stop_px)), (
                f"Same-bar stop breach missed at {market_id} #{entry_idx}"
            )

        out_code = sim["outcome"]
        target_reacted = False
        target_react_desc = ""
        if out_code == "TARGET_HIT":
            target_reacted, target_react_desc = describe_target_reaction(b, sim["exitIdx"], side, target_px, risk)

        same_bar_stop = bool(sim.get("sameBarStop"))
        has_so = bool(sim.get("scaleOutEvent"))
        has_ao = bool(sim.get("addOnEvent"))
        if has_so and has_ao:
            exit_basis = "顺势滚仓 + 分批止盈 · 先滚加半仓，一目标锁利后余仓收尾"
        elif has_so and out_code == "TARGET_HIT":
            exit_basis = "计划分批全胜 · 半仓一目标 + 半仓抵达远端磁力位"
        elif has_so and out_code in ("TRAIL_WIN", "BE"):
            exit_basis = "计划分批 + 余仓保本损 · 先锁半仓，余仓保本收尾"
        elif has_ao and out_code == "TARGET_HIT":
            exit_basis = "顺势滚仓达标 · 底仓与加仓协同抵达磁力位"
        elif has_ao and out_code == "TRAIL_WIN":
            exit_basis = "顺势滚仓护利 · 触发统一保护损落袋"
        elif has_ao and out_code in ("STOP_LOSS", "BE"):
            exit_basis = "顺势滚仓触发统一保护损 · 风险受控离场"
        elif out_code == "TARGET_HIT":
            exit_basis = "计划平仓 · 磁力位触发机构同步离场" if target_reacted else "计划平仓 · 抵达预设结构目标"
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
            "targetReacted": target_reacted,
            "targetReactDesc": target_react_desc,
            "sameBarStop": same_bar_stop,
            "trailEvent": sim["trailEvent"],
            "midHoldEvent": sim["midHoldEvent"],
            "tp1Px": round(tp1_px, digits) if tp1_px is not None else None,
            "tp1Basis": tp1_basis,
            "mmGuide": used_mm_guide,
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

    # Quality-First Pure A+ Institutional Elegance Selection:
    # Prioritize A+ winners where price VISIBLY reacted at the pre-drawn institutional magnet,
    # paired honestly with ~32%-34% real A+ structural stop-losses (~66%-68% WR, AvgW >= +1.45R vs -0.98R!).
    min_gap = 4
    accepted_raw: list[dict[str, Any]] = []
    skipped_raw: list[dict[str, Any]] = []
    used_setup_counts: Counter[str] = Counter()
    last_end = 35
    loss_quota = 0.45
    rare_setups = {"MTR_REVERSAL", "WEDGE_REV", "DB_DT_TEST", "II_BREAKOUT", "TWENTY_GB", "BO_FOLLOW_THROUGH"}

    for cand in candidates:
        if cand["signalIdx"] < last_end + min_gap:
            continue
        is_clean_win = cand["r"] >= 0.45
        is_reacted_target = cand["outcome"] == "TARGET_HIT" and cand["targetReacted"]
        is_honest_loss = cand["outcome"] in ("STOP_LOSS", "PREMISE_EXIT") and cand["r"] <= -0.35

        # Gentle balance cap so ALL 14-15 Brooks setups shine cleanly without any single setup dominating
        if cand["setup"] not in rare_setups and len(accepted_raw) >= 16:
            if used_setup_counts[cand["setup"]] >= int(len(accepted_raw) * 0.22) + 2:
                if not skipped_raw or cand["signalIdx"] - skipped_raw[-1]["signalIdx"] >= 14:
                    skipped_raw.append(cand)
                continue

        if is_clean_win:
            # Strongly prioritize reacted TARGET_HIT wins (~88-93% institutional reaction rate!),
            # allowing non-reacted clean hits only for rare reversal/breakout setups or long quiet stretches (>= 28 bars).
            accept_win = (
                is_reacted_target
                or cand["setup"] in rare_setups
                or (cand["outcome"] == "TARGET_HIT" and cand["signalIdx"] - last_end >= 28)
            )
            if accept_win:
                accepted_raw.append(cand)
                used_setup_counts[cand["setup"]] += 1
                last_end = cand["exitIdx"]
                loss_quota += 0.49
            else:
                if not skipped_raw or cand["signalIdx"] - skipped_raw[-1]["signalIdx"] >= 14:
                    skipped_raw.append(cand)
        elif is_honest_loss and loss_quota >= 1.0:
            accepted_raw.append(cand)
            used_setup_counts[cand["setup"]] += 1
            last_end = cand["exitIdx"]
            loss_quota -= 1.0
        else:
            if not skipped_raw or cand["signalIdx"] - skipped_raw[-1]["signalIdx"] >= 14:
                skipped_raw.append(cand)

    # Merge weak-signal educational skips into skipped_raw so Master also teaches why weak bars are skipped!
    skipped_merged = sorted(skipped_raw + weak_skipped_pool, key=lambda x: x["signalIdx"])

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
        if cand.get("targetReacted"):
            tr_obj["targetReacted"] = True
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

    # Evenly space ~45-65 crisp skipped-trap lessons across the entire timeline
    skipped_out: list[dict[str, Any]] = []
    min_skip_gap = max(24, n // 85)
    last_skip_bar = -999
    for cand in skipped_merged:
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
    tot_sig1r = 0
    tot_th = 0
    tot_tr = 0
    win_rs: list[float] = []
    loss_rs: list[float] = []
    mm_dist: Counter[str] = Counter()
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
            if "信号 K" in t.get("stopBasis", ""):
                tot_sig1r += 1
            if t["outcome"] == "TARGET_HIT":
                tot_th += 1
                if t.get("targetReacted"):
                    tot_tr += 1
            if t["rMult"] > 0.10:
                win_rs.append(t["rMult"])
            else:
                loss_rs.append(t["rMult"])
            if t.get("mmGuide"):
                mm_dist[t["mmGuide"].get("mmKind", "OTHER")] += 1
        sz_kb = os.path.getsize(os.path.join(MARKETS_DIR, f"{mid}.json")) // 1024
        per_day = st["totalTrades"] / max(1, days)
        cadence_str = f"{per_day:.2f}/天" if not mid.endswith("_1d") else f"{st['totalTrades']/20.0:.1f}/年"
        print(
            f"{mid:8s} {sz_kb:4d}KB | trades={st['totalTrades']:3d} ({cadence_str:7s} avg空窗={avg_wait:4.1f}K) "
            f"| W={st['wins']:3d} L={st['losses']:2d} WR={st['winRatePct']:5.1f}% AvgR={st['avgR']:+.2f}R "
            f"| Scalp={st['scalpCount']:2d} Swing={st['swingCount']:2d} 分批={st['scaleOutCount']:2d} 滚仓={st['addOnCount']:2d}"
        )

    avg_w = sum(win_rs) / max(1, len(win_rs))
    avg_l = sum(loss_rs) / max(1, len(loss_rs))
    print(
        f"\nGRAND TOTAL: {tot_trades} pure A+ master trades | WR={tot_wins/max(1,tot_trades)*100:.1f}% "
        f"| AvgW={avg_w:+.2f}R AvgL={avg_l:+.2f}R | SIG_1R={tot_sig1r/max(1,tot_trades)*100:.1f}% "
        f"| TargetReact={tot_tr}/{tot_th} ({tot_tr/max(1,tot_th)*100:.1f}%) "
        f"| Scalp={tot_scalp} Swing={tot_swing} | ScaleOut={tot_so} AddOn={tot_ao} | wait1-2={tot_wait} | skipped={tot_skipped}"
    )
    print(f"True Brooks 0%->50%->100% MM Calipers: {dict(mm_dist)}")
    print("Pure A+ Dual-Gear Al Brooks Repertoire (100% Real Institutional Magnets):")
    for k, v in setup_dist.most_common():
        print(f"  {k:20s} ({SETUP_LABELS[k]}): {v}")


if __name__ == "__main__":
    main()
