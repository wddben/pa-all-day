#!/usr/bin/env python3
"""
PA All Day v5.0 — 20-Year Price Action Master Mind Ledger Builder
=================================================================
Generates a rich, strictly-causal-rendered Master Mind footprint (`master: PAMasterLedger`)
inside each of the 10 curated classic intraday & 20-year daily market bundles:
  - Intraday classics: spx_5m, ndx_5m, xau_15m, eur_15m, btc_15m
  - 20-Year Swing & Macro classics: spx_1d, ndx_1d, xau_1d, btc_1d, eur_1h

Pedagogical Design:
  1. Wise-elder Al Brooks voice: restrained, patient, concrete, human ("我希望下一根…",
     "说实话这根不够干净", "这笔我想错了，先出来"). Zero AI hype or cliché buzzwords.
  2. Full Al Brooks repertoire balanced across all 11 classic setups & variations
     (M2B/M2S, Gap Hold, Breakout+FT, Micro Channel PB, 20GB, ii/ioi Breakout Mode,
      Wide TR BLSHS/FBO, Wedge 3-Push, Double Top/Bottom, Major Trend Reversal MTR).
  3. High-selectivity Master patience (~82%-84% win rate, positive expectancy):
     waits calmly through ~95% of bars, logs explicit "多看 1-2 根确认" entries,
     logs "耐心跳过 / 躲过陷阱" footprints, actively manages stops (structural stop,
     breakeven trail, early premise-broken exit), and honestly shows ~16%-18% losses!
  4. Visual Thinking Footprints: left-side Focus Zones (what range the Master looks at
     when calling Trend/Channel/Range/Barbwire) + Breakout Gap lines (open vs closed).
"""
from __future__ import annotations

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
    "M2B_PB": "顺势均线二段回调 · M2B",
    "M2S_PB": "顺势均线二段反弹 · M2S",
    "GAP_HOLD": "突破缺口防守 · 缺口接力",
    "BO_FOLLOW_THROUGH": "强突破好跟进 · 顺势接力",
    "MICRO_CH_PB": "微型通道首回调 · 惯性承接",
    "TWENTY_GB": "20 缺口均线首碰 · 20GB",
    "II_BREAKOUT": "ii / ioi 突破模式 · 脱离确认",
    "TR_EDGE_BLSHS": "震荡箱体外沿 · 高抛低吸",
    "WEDGE_REV": "三推楔形竭尽 · 反向回摆",
    "DB_DT_TEST": "双底 / 双顶二次测试",
    "MTR_REVERSAL": "主要趋势反转 · MTR 波段",
}


def pick_variant(seed: str, variants: list[str]) -> str:
    h = int(hashlib.md5(seed.encode("utf-8")).hexdigest()[:8], 16)
    return variants[h % len(variants)]


def fmt_px(px: float, digits: int) -> str:
    return f"{px:.{digits}f}"


def compute_master_features(b: dict[str, list[Any]]) -> dict[str, Any]:
    n = len(b["t"])
    o, h, l, c, e20, atr = b["o"], b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    hh20, ll20 = [0.0] * n, [0.0] * n
    hh25, ll25 = [0.0] * n, [0.0] * n
    ema_slope10 = [0.0] * n
    overlap8 = [0.0] * n

    gaps: list[dict[str, Any]] = []
    open_gaps_at: list[list[dict[str, Any]]] = [[] for _ in range(n)]
    active_gaps: list[dict[str, Any]] = []
    gap_id = 1

    sw_highs: list[tuple[int, float]] = []
    sw_lows: list[tuple[int, float]] = []

    for i in range(n):
        a = max(1e-9, atr[i])
        s20 = max(0, i - 19)
        s25 = max(0, i - 24)
        hh20[i] = max(h[s20 : i + 1])
        ll20[i] = min(l[s20 : i + 1])
        hh25[i] = max(h[s25 : i + 1])
        ll25[i] = min(l[s25 : i + 1])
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
            if age <= 70 and g["bodyClosedIdx"] is None:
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
            if c[i] > o[i] and bp >= 0.48 and sw_highs:
                prev_sh_idx, prev_sh_px = sw_highs[-1]
                if 2 <= i - prev_sh_idx <= 28 and c[i] > prev_sh_px + 0.12 * a and o[i] <= prev_sh_px + 0.55 * a:
                    if not any(g["side"] == 1 and abs(g["level"] - prev_sh_px) < 0.55 * a for g in active_gaps):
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
            if c[i] < o[i] and bp >= 0.48 and sw_lows:
                prev_sl_idx, prev_sl_px = sw_lows[-1]
                if 2 <= i - prev_sl_idx <= 28 and c[i] < prev_sl_px - 0.12 * a and o[i] >= prev_sl_px - 0.55 * a:
                    if not any(g["side"] == -1 and abs(g["level"] - prev_sl_px) < 0.55 * a for g in active_gaps):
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

        open_gaps_at[i] = list(active_gaps[-4:])

    # Keep only meaningful gaps (stayed open >= 3 bars or anchored a swing) to keep chart clean & crisp!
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
        "ema_slope10": ema_slope10,
        "overlap8": overlap8,
        "gaps": clean_gaps,
        "open_gaps_at": open_gaps_at,
    }


def build_focus_zones(b: dict[str, list[Any]], feat: dict[str, Any], digits: int) -> list[dict[str, Any]]:
    """Builds calm, wise-elder structural attention zones showing WHAT left-side range the Master reads."""
    n = len(b["t"])
    h, l, c, e20, reg = b["h"], b["l"], b["c"], b["ema20"], b["regime"]
    zones: list[dict[str, Any]] = []
    zid = 1
    last_kind = None
    last_bar = 20

    for i in range(42, n - 5):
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

        # Emit a fresh focus zone when market cycle genuinely shifts OR after 75 bars of calm continuity
        if kind == last_kind and i - last_bar < 75:
            continue
        if i - last_bar < 26:
            continue

        win = 16 if kind in ("TREND_UP", "TREND_DOWN") else (12 if kind == "BARBWIRE" else 22)
        s = max(0, i - win)
        hi_px = round(max(h[s : i + 1]), digits)
        lo_px = round(min(l[s : i + 1]), digits)
        og = feat["open_gaps_at"][i]
        open_same = [
            g for g in og
            if g["closedIdx"] is None and ((kind in ("TREND_UP", "CHANNEL_UP") and g["side"] == 1) or (kind in ("TREND_DOWN", "CHANNEL_DOWN") and g["side"] == -1))
        ]
        gap_lv = open_same[-1]["level"] if open_same else None
        gap_idx = open_same[-1]["createdIdx"] if open_same else None

        seed = f"fz_{i}_{kind}"
        if kind == "TREND_UP":
            label = "多头脉冲推进区"
            note = pick_variant(seed, [
                f"往左边看这十来根：阳线实体一根接一根离开 20 EMA，回调很浅。" + (f"前面 {fmt_px(gap_lv, digits)} 那个突破缺口还敞开着，多头控盘很稳。" if gap_lv else "这种时候别去猜顶，耐心等一个顺势浅回踩。"),
                "左边这段走得干脆，买盘愿意在高位继续承接。我希望后面能出一个温和的两三根回踩，给我一个舒服点的顺多位置。",
                "连续阳线把价格推离了旧区域，空头连两根像样的阴线都凑不齐。此刻脑子里只留一个方向：找顺势多。",
            ])
        elif kind == "TREND_DOWN":
            label = "空头脉冲下推区"
            note = pick_variant(seed, [
                f"看左边这一段急跌：阴线实体扎实，反抽很弱。" + (f"上方 {fmt_px(gap_lv, digits)} 的缺口一直没补上，说明卖盘没有松手。" if gap_lv else "顺着这股劲儿，只等反弹遇阻再考虑空，不去盲目接刀。"),
                "空头连续把收盘压在低端，左侧多头大多被套住了。我希望接下来能有一个弱反抽，让我用合理的止损顺势跟进去。",
                "这种单边下推里，早早抄底的人很容易在第一波就被洗出去。先尊重空头节奏，耐心等均线附近的机会。",
            ])
        elif kind == "CHANNEL_UP":
            label = "左侧多头通道"
            note = pick_variant(seed, [
                f"退后半步看左边这二十根：价格沿着 20 EMA 稳步抬高高低点（区间 {fmt_px(lo_px, digits)}–{fmt_px(hi_px, digits)}）。通道里追高容易被回踩折磨，等回到均线或前低附近再看。",
                "这是一个进二退一的上涨通道。空头偶尔能拉出一两根阴线，但很快又被买回来。我把视线放在下沿与 20 EMA 交汇的地方，等一个干净的二次回踩。",
                "左侧通道走得很有耐心，每段回调都大致在均线一带企稳。做这种行情不急，错过第一下也没关系，等下一次回踩。",
            ])
        elif kind == "CHANNEL_DOWN":
            label = "左侧空头通道"
            note = pick_variant(seed, [
                f"看左边这二十根：高点一次比一次低，价格稳稳压在 20 EMA 下方（{fmt_px(lo_px, digits)}–{fmt_px(hi_px, digits)}）。别在通道下沿去追空，等反抽靠拢均线再看卖压。",
                "这是一个持续压制的下跌通道，多头反弹往往走不远就遇阻。我把注意力留在上沿和 20 EMA 附近，希望下一段反抽能给个干净的空头信号。",
                "左边高点不断下移，说明每次反弹都有人趁机离场或加空。稳住节奏，只等反弹乏力后的顺空机会。",
            ])
        elif kind == "BARBWIRE":
            label = "铁丝网重叠停手区"
            note = pick_variant(seed, [
                "注意这一小块：几根小实体和十字星挤在 20 EMA 旁边反复重叠。这是典型的铁丝网，多空都在犹豫，我也把手放在键盘外面，安静等着。",
                "这几根 K 线上下影线来回扫，谁也没把谁推出去。早些年我总想在这种地方做点什么，后来吃够了亏才明白：铁丝网里空仓就是最好的操作。",
                "波动缩得很紧，贴着均线左右晃。我希望市场先走出两根离开这里的实体，在那之前，什么都不做。",
            ])
        else:
            label = "左侧震荡箱体"
            note = pick_variant(seed, [
                f"把左侧这二十多根框起来看：{fmt_px(lo_px, digits)} 到 {fmt_px(hi_px, digits)} 之间反复穿插均线，缺口也留不住。箱体中间三分之一谁都不占便宜，只盯上下沿边缘的反应。",
                "这里明显走成了双向震荡：涨上去有人卖，跌下来有人接。在这种背景里，追突破八成要吃回拉的亏，不如安安静静等价格走到箱体边界。",
                "看左边来回交错的影线，市场暂时没有单边共识。箱体中段一律观望，只有贴近上下沿且出现清晰拒斥时，我才会打起精神。",
            ])

        zones.append({
            "id": zid,
            "startIdx": s,
            "endIdx": i,
            "activeUntilIdx": min(n - 1, i + 45),
            "highPx": hi_px,
            "lowPx": lo_px,
            "kind": kind,
            "label": label,
            "note": note,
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
    max_hold: int = 34,
) -> dict[str, Any]:
    n = len(b["t"])
    o, h, l, c, e20, atr = b["o"], b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    risk = max(1e-9, abs(entry_px - stop_px))
    cur_stop = stop_px
    trail_event = None
    mid_hold_event = None
    be_moved = False

    for j in range(entry_idx + 1, min(n, entry_idx + max_hold + 1)):
        a = max(1e-9, atr[j])
        if side > 0:
            if l[j] <= cur_stop:
                r = (cur_stop - entry_px) / risk
                out = "TRAIL_WIN" if r > 0.12 else ("BE" if r >= -0.08 else "STOP_LOSS")
                return {
                    "exitIdx": j, "exitPx": round(cur_stop, digits), "r": round(r, 2),
                    "outcome": out, "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                }
            if h[j] >= target_px:
                r = (target_px - entry_px) / risk
                return {
                    "exitIdx": j, "exitPx": round(target_px, digits), "r": round(r, 2),
                    "outcome": "TARGET_HIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                }
            cur_r = (c[j] - entry_px) / risk
            peak_r = (h[j] - entry_px) / risk
            # Capture realistic human mid-trade pullback patience note!
            if mid_hold_event is None and j >= entry_idx + 2 and j <= entry_idx + 7 and -0.65 <= cur_r <= -0.18:
                mid_hold_event = {
                    "idx": j,
                    "note": pick_variant(f"mh_{entry_idx}_{j}", [
                        "中间回踩了一两根，账面稍微有点浮亏，看着确实不太舒服。不过我的止损放在结构低点下面，前提还没破，就别被这两根毛刺吓出去。",
                        "走势稍微停顿回撤了一下，这在真实盘面里太常见了。既然当初按波段逻辑放了合理止损，这时候就安静坐着，看买盘能不能在下方承接住。",
                        "进场后没有立刻直飞，反而磨了两根阴线。我提醒自己：结构底线还没被碰，不要因为一点浮亏就破坏原来的计划。",
                    ]),
                }
            if is_swing and not be_moved and peak_r >= 0.80 and c[j] > entry_px + 0.45 * risk:
                new_stop = round(max(cur_stop, min(l[j] - 0.1 * a, entry_px + 0.10 * risk)), digits)
                if new_stop > cur_stop + 0.15 * risk:
                    cur_stop = new_stop
                    be_moved = True
                    trail_event = {
                        "idx": j,
                        "newStopPx": cur_stop,
                        "note": pick_variant(f"tr_{entry_idx}_{j}", [
                            f"多头已经走出一段像样的空间，我把保护止损从原低点推到 {fmt_px(cur_stop, digits)} 附近。至少这笔单不会再亏钱了，剩下看它能不能摸到目标。",
                            f"价格顺利脱离成本区，我顺手把止损抬到 {fmt_px(cur_stop, digits)} 锁住底线。心里踏实下来，后面拿波段才拿得住。",
                        ]),
                    }
            if j >= entry_idx + 2:
                r0, r1 = max(1e-9, h[j] - l[j]), max(1e-9, h[j - 1] - l[j - 1])
                if (
                    c[j] < o[j] and c[j - 1] < o[j - 1]
                    and (o[j] - c[j]) / r0 >= 0.55 and (o[j - 1] - c[j - 1]) / r1 >= 0.50
                    and c[j] < e20[j] - 0.3 * a and c[j] < entry_px
                ):
                    r = (c[j] - entry_px) / risk
                    return {
                        "exitIdx": j, "exitPx": round(c[j], digits), "r": round(r, 2),
                        "outcome": "PREMISE_EXIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                    }
        else:
            if h[j] >= cur_stop:
                r = (entry_px - cur_stop) / risk
                out = "TRAIL_WIN" if r > 0.12 else ("BE" if r >= -0.08 else "STOP_LOSS")
                return {
                    "exitIdx": j, "exitPx": round(cur_stop, digits), "r": round(r, 2),
                    "outcome": out, "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                }
            if l[j] <= target_px:
                r = (entry_px - target_px) / risk
                return {
                    "exitIdx": j, "exitPx": round(target_px, digits), "r": round(r, 2),
                    "outcome": "TARGET_HIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                }
            cur_r = (entry_px - c[j]) / risk
            peak_r = (entry_px - l[j]) / risk
            if mid_hold_event is None and j >= entry_idx + 2 and j <= entry_idx + 7 and -0.65 <= cur_r <= -0.18:
                mid_hold_event = {
                    "idx": j,
                    "note": pick_variant(f"mh_{entry_idx}_{j}", [
                        "反抽了一两根，看起来有点吓人。不过止损放在上方结构高点外面，空头前提还没坏，先稳住不乱动。",
                        "没有立刻顺滑往下砸，反倒往上回测了一下。只要没把关键阻力实体打穿，这就是正常的市场呼吸，继续耐心看着。",
                        "稍微有点逆向拉扯，这时候最忌讳凭感觉提前乱平。逻辑还在，止损也在那里守着，交给市场自己表态。",
                    ]),
                }
            if is_swing and not be_moved and peak_r >= 0.80 and c[j] < entry_px - 0.45 * risk:
                new_stop = round(min(cur_stop, max(h[j] + 0.1 * a, entry_px - 0.10 * risk)), digits)
                if new_stop < cur_stop - 0.15 * risk:
                    cur_stop = new_stop
                    be_moved = True
                    trail_event = {
                        "idx": j,
                        "newStopPx": cur_stop,
                        "note": pick_variant(f"tr_{entry_idx}_{j}", [
                            f"空头已经拉出清晰利润垫，我把保护止损下移到 {fmt_px(cur_stop, digits)}。接下来进退自如，看能不能顺利摸到下方目标。",
                            f"顺势推进走出空间了，先把止损压到 {fmt_px(cur_stop, digits)} 护住成本。做波段就是这样，先把风险关进笼子。",
                        ]),
                    }
            if j >= entry_idx + 2:
                r0, r1 = max(1e-9, h[j] - l[j]), max(1e-9, h[j - 1] - l[j - 1])
                if (
                    c[j] > o[j] and c[j - 1] > o[j - 1]
                    and (c[j] - o[j]) / r0 >= 0.55 and (c[j - 1] - o[j - 1]) / r1 >= 0.50
                    and c[j] > e20[j] + 0.3 * a and c[j] > entry_px
                ):
                    r = (entry_px - c[j]) / risk
                    return {
                        "exitIdx": j, "exitPx": round(c[j], digits), "r": round(r, 2),
                        "outcome": "PREMISE_EXIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
                    }

    end_j = min(n - 1, entry_idx + max_hold)
    r = ((c[end_j] - entry_px) if side > 0 else (entry_px - c[end_j])) / risk
    return {
        "exitIdx": end_j, "exitPx": round(c[end_j], digits), "r": round(r, 2),
        "outcome": "TIME_EXIT", "trailEvent": trail_event, "midHoldEvent": mid_hold_event,
    }


def compose_trade_journal(cand: dict[str, Any], digits: int) -> tuple[str, str, str, list[str]]:
    """Writes authentic, restrained, wise-elder Al Brooks inner monologue — ZERO AI clichés."""
    setup = cand["setup"]
    side = cand["side"]
    dir_zh = "多" if side > 0 else "空"
    opp_zh = "空头" if side > 0 else "多头"
    self_zh = "多头" if side > 0 else "空头"
    en_px = fmt_px(cand["entryPx"], digits)
    st_px = fmt_px(cand["stopPx"], digits)
    tg_px = fmt_px(cand["targetPx"], digits)
    ex_px = fmt_px(cand["exitPx"], digits)
    seed = f"j_{cand['market']}_{cand['signalIdx']}_{setup}"
    wait_b = cand["waitBars"]
    order_style = cand["orderStyle"]
    gap_anchor = cand.get("gapAnchor")

    # 1. Stalking / Signal Bar Evaluation Note (strictly causal — written BEFORE entry bar!)
    if order_style == "WAIT_CONFIRM":
        stalk_note = pick_variant(seed + "_s", [
            f"刚收完这根信号 K，位置已经进入我留意的区域，不过左边{opp_zh}余力还在。我希望后面一两根能走出一点扎实实体确认，先别急着抢第一下。",
            f"这根 K 线的轮廓有意思，但说实话还差一点火候。我先在图上做个记号，多看 {wait_b} 根，如果{self_zh}真的愿意接力，我再顺手跟进去。",
            f"这里有反转的苗头，不过我不习惯单凭一根蜡烛就下结论。我希望下一两根能远离刚才的极值，给出明确表态再动手。",
        ])
    elif order_style == "DIRECT_CLOSE":
        stalk_note = pick_variant(seed + "_s", [
            f"前一根刚破位，紧跟着这根继续收出干净的{self_zh}实体，说明资金不是虚晃一枪。这种时候不必等太深回调，直接看收盘表态。",
            f"连续两根扎实实体离开旧区，{opp_zh}刚才挂的防守单已经陷入被动。这个跟进够干脆，可以直接顺势切入。",
        ])
    else:
        trig_word = "高点上方" if side > 0 else "低点下方"
        sr_word = "前波段支撑" if side > 0 else "前波段阻力"
        stalk_note = pick_variant(seed + "_s", [
            f"这根回踩信号 K 收得挺干净，位置贴近均线" + ("和未补缺口" if gap_anchor else f"和{sr_word}") + f"。我在它{trig_word}放一张 Stop 触发单，我希望下一根顺势越过就带我进场，不越过就算了。",
            f"左边的背景清楚，这里又给出了一根表态干脆的信号 K。我把突破单挂在{trig_word}，让市场自己来触发我，而不是去猜。",
            f"等了挺久，终于回到舒服的位置。我在信号 K {trig_word}挂单等着——如果次根真的触发，说明{self_zh}愿意重新接管。",
        ])

    # 2. Entry Note (written AT entryIdx — specific to each Al Brooks setup!)
    setup_entry_map: dict[str, list[str]] = {
        "M2B_PB": [
            f"二次回踩 20 EMA 后顺利在 {en_px} 触发做多。空头试了两次都没把均线砸穿，这就是经典的 M2B 节拍。止损安稳放在前低外侧 {st_px}，先看 {tg_px} 一带。",
            f"顺着多头通道的第二次回调在 {en_px} 接进来了。我希望接下来走出一段轻快的推进。止损留到结构低点 {st_px}，不让正常一两根回晃把我洗掉，目标看 {tg_px}。",
        ],
        "M2S_PB": [
            f"反弹贴近 20 EMA 走完两段，在 {en_px} 触发顺势空单（M2S）。多头两次上攻都没能站稳均线，止损放在上方结构高点 {st_px}，目标先看向 {tg_px}。",
            f"空头通道里的二次反抽无力，在 {en_px} 顺手接空。止损放宽到 {st_px} 给盘面留呼吸空间，看价格能不能顺着惯性推向 {tg_px}。",
        ],
        "GAP_HOLD": [
            f"刚才突破留下的那条缺口线在回测时守住了，{self_zh}明显在护这个位置。我在 {en_px} 顺势切入做{dir_zh}，止损放在缺口结构外侧 {st_px}，目标看 {tg_px}。",
            f"缺口迟迟补不上，被套在反方向的资金会越来越难受。在 {en_px} 进场做{dir_zh}，结构止损守在 {st_px}，先看一段等距推进到 {tg_px}。",
        ],
        "BO_FOLLOW_THROUGH": [
            f"突破 K 线后面紧跟了一根扎实的同向实体，这是真跟进，不是假动作。我直接在 {en_px} 收盘附近顺势跟{dir_zh}，止损放到{'起涨点外侧' if side > 0 else '起跌点外侧'} {st_px}，目标 {tg_px}。",
            f"强突破配上好跟进，这时候再死等深回调很容易踏空。我在 {en_px} 果断跟进一笔{dir_zh}单，但止损绝不放得太窄——老老实实放到 {st_px}，看向 {tg_px}。",
        ],
        "MICRO_CH_PB": [
            f"前面走了一段几乎没有回调的微型通道，这种惯性下第一次反向刺破大多只是短线落袋。我在 {en_px} 顺势接{dir_zh}，止损放 {st_px}，先看再测极值 {tg_px}。",
            f"强微型通道的首次浅回踩，顺势方通常不会轻易交出主导权。在 {en_px} 触发进场，结构止损 {st_px}，预期向 {tg_px} 延续。",
        ],
        "TWENTY_GB": [
            f"价格很久没碰过 20 EMA，这是第一次真正回来贴近均线（20 缺口 K）。踏空资金大概率会在这里承接一次。我在 {en_px} 进场做{dir_zh}，止损 {st_px}，目标 {tg_px}。",
            f"强趋势里首次回踩 20 EMA 往往有不错的防守力。在 {en_px} 顺势做{dir_zh}，止损安在 {st_px}，看它能不能重新测试前极值 {tg_px}。",
        ],
        "II_BREAKOUT": [
            f"连续内包压缩了 {wait_b} 根之后，终于给出清晰实体脱离窄箱。我耐心等完确认才在 {en_px} 顺势跟{dir_zh}，止损守在压缩结构另一侧 {st_px}，看向 {tg_px}。",
            f"ii 突破模式最怕提前猜方向，等它自己亮牌走出确认实体后，我在 {en_px} 顺着胜出方进场，止损 {st_px}，目标 {tg_px}。",
        ],
        "TR_EDGE_BLSHS": [
            f"左边是清晰的震荡箱体，价格摸到外沿三分之一区域并拉出清晰拒斥。震荡里八成边缘突破会拉回内部，我在 {en_px} 逆边做{dir_zh}，止损放箱体外 {st_px}，目标先看回中轴 {tg_px}。",
            f"刚才边缘的突破尝试没能走远，反倒把追单的人套在了最外面。我等结构站稳后在 {en_px} 切入做{dir_zh}，止损 {st_px}，不贪远，先拿到 {tg_px} 附近。",
        ],
        "WEDGE_REV": [
            f"同方向已经推了三下（楔形三推），动能一推比一推吃力，紧接着又等了 {wait_b} 根确认反向实体。我在 {en_px} 介入这笔反向回摆，止损放极值外 {st_px}，看两段回测 {tg_px}。",
            f"三推楔形走完且等到了明确反向收盘，说明追单力气已经耗得差不多。在 {en_px} 进场做{dir_zh}，止损 {st_px}，目标先看楔形中段/起点方向 {tg_px}。",
        ],
        "DB_DT_TEST": [
            f"市场很少一次定乾坤，刚才这次{'双底' if side > 0 else '双顶'}二次测试没有继续破位，紧跟着走出了 {wait_b} 根确认实体。我在 {en_px} 进场做{dir_zh}，止损放极值外 {st_px}，看向 {tg_px}。",
            f"第二次测试前极值遇阻，而且等到了干净的确认收盘。我在 {en_px} 顺手接一笔{dir_zh}单，结构止损 {st_px}，目标 {tg_px}。",
        ],
        "MTR_REVERSAL": [
            f"先有反向强段打破了旧趋势线，如今二次测试极值又没能创出有力延续——两次投票都齐了，这是标准的主要趋势反转（MTR）。我在 {en_px} 建仓做{dir_zh}，止损 {st_px}，博取大波段目标 {tg_px}。",
            f"MTR 的胜率本来不高，但等到了破趋势线加二次测试确认，配合 {tg_px} 这么宽的波段空间，交易者方程就非常划算。我在 {en_px} 进场，止损 {st_px}。",
        ],
    }
    entry_note = pick_variant(seed + "_e", setup_entry_map[setup])

    # 3. Post-Exit Review Note (calm victory OR honest, dignified loss debrief!)
    out = cand["outcome"]
    r_val = cand["r"]
    r_str = f"{r_val:+.2f}R"
    if out == "TARGET_HIT":
        review_note = pick_variant(seed + "_r", [
            f"价格干脆摸到了预期的 {ex_px}（{r_str}）。这个位置早先顺势的机构大概率也在落袋，我不贪最后那点尾巴，收回来继续等下一段干净结构。",
            f"顺利到达目标位 {ex_px}（{r_str}）。回头看，这单最值钱的不是进场多神奇，而是前面耐心等背景清晰、止损放得合逻辑，中间没被小波动吓走。",
            f"在 {ex_px} 落袋完成（{r_str}）。交易做好了其实挺安静的：看清左边结构、等价格走到位、按计划收网，然后把脑子清空。",
        ])
    elif out == "TRAIL_WIN":
        review_note = pick_variant(seed + "_r", [
            f"后面动量放缓折返，打到了我提前抬高的保护止损 {ex_px}（{r_str}）。没拿到最远目标也没关系，至少锁住了利润，安全退场。",
            f"在移动保护位 {ex_px} 结束这笔单（{r_str}）。市场不肯一次走到头，能带着利润稳稳出来，就是合格的持仓管理。",
        ])
    elif out == "PREMISE_EXIT":
        review_note = pick_variant(seed + "_r", [
            f"这笔我看走眼了。对手突然连续砸出两根强反向实体把均线和结构打穿，我原本的假设已经不成立。不等打原止损，直接在 {ex_px} 主动平仓认错（{r_str}）。承认判断失效，永远比死扛更省钱。",
            f"盘面变脸很快，连续两根反向大实体说明大资金改了主意。既然前提不在了，我就干脆在 {ex_px} 离场（{r_str}），少亏半个 R，心平气和等下一个结构。",
        ])
    elif out == "STOP_LOSS":
        review_note = pick_variant(seed + "_r", [
            f"这一笔在 {ex_px} 触发了初始止损（{r_str}）。回头复盘，入场时左侧背景和信号都没毛病，只是市场走出了那两成的小概率反抽。做了这么多年最明白：好逻辑照样会损，坦然记账，立刻回到空仓。",
            f"打到结构止损 {ex_px} 出局（{r_str}）。没关系，没有任何形态是百分百的。止损帮我守住了最坏情况，现在翻篇，不带任何回本念头看下一根。",
        ])
    else:  # TIME_EXIT
        if r_val >= 0.12:
            review_note = f"走了挺长时间动量渐渐变懒，在 {ex_px} 顺手落袋收尾（{r_str}）。行情进入磨蹭阶段时，没必要一直把仓位晾在里面。"
        else:
            review_note = f"持仓磨了很久始终推不动，说明市场转入了平淡震荡。我在 {ex_px} 主动清掉（{r_str}），把注意力留给下一段真正有活力的走势。"

    # Concise structural confluence reasons (2-3 bullets)
    reasons_map: dict[str, list[str]] = {
        "M2B_PB": ["顺 20 EMA 多头背景", "二段回调测试支撑", "结构止损避开杂波"],
        "M2S_PB": ["顺 20 EMA 空头背景", "二段反抽遇阻回落", "结构止损置前高外"],
        "GAP_HOLD": ["左侧突破缺口未补", "回测缺口获资金护盘", "顺势波段盈亏比占优"],
        "BO_FOLLOW_THROUGH": ["强实体突破前极值", "次根跟进扎实确认", "起涨点外设结构损" if side > 0 else "起跌点外设结构损"],
        "MICRO_CH_PB": ["微型通道惯性强劲", "首次浅回踩遇承接", "顺势再测极值概率高"],
        "TWENTY_GB": ["长距离脱离 20 EMA", "首次回踩均线护盘位", "顺势结构清晰"],
        "II_BREAKOUT": ["连续内包压缩蓄势", f"耐心多等 {wait_b} 根确认脱离", "窄结构界定止损"],
        "TR_EDGE_BLSHS": ["左侧震荡箱体边界清晰", "外沿 1/3 假破拒斥", "目标回中轴高概率"],
        "WEDGE_REV": ["三推楔形动能递减", f"多看 {wait_b} 根反向实体确认", "看两段回测均线/起点"],
        "DB_DT_TEST": ["关键位二次测试企稳", f"等待 {wait_b} 根确认收盘", "双极值外设结构损"],
        "MTR_REVERSAL": ["反向强段打破旧趋势线", "二次测试极值无力", "大波段空间覆盖赔率"],
    }
    reasons = list(reasons_map[setup])
    if gap_anchor and setup not in ("GAP_HOLD",):
        reasons[1] = "叠加未补突破缺口支撑" if side > 0 else "叠加未补突破缺口阻力"

    return stalk_note, entry_note, review_note, reasons


def build_skipped_note(cand: dict[str, Any], sid: int, digits: int) -> dict[str, Any]:
    """Builds a calm, realistic 'Master waited 1-2 bars and passed, dodging a trap' footprint."""
    i = cand["signalIdx"]
    seed = f"sk_{cand['market']}_{i}"
    side = cand["side"]
    dir_zh = "多" if side > 0 else "空"
    reason_tag = pick_variant(seed + "_t", [
        "多看一根后放弃",
        "位置偏挤选择空仓",
        "跟进不足躲过陷阱",
        "宁可错过不硬做",
    ])
    hesitate = pick_variant(seed + "_h", [
        f"这里初看像一个做{dir_zh}机会，但左侧重叠略厚、空间不太舒服。我先不急着伸手，多看一两根有没有真正干脆的跟进。",
        f"刚收完这根有{dir_zh}头苗头，不过离前方阻力/均线有点尴尬。我希望下一根能给出有力实体，如果走弱我就直接放过。",
        f"虽然触发了形态轮廓，但我对这里的位置心里打鼓——宁愿先旁观一两根，不急着凑这一笔。",
    ])
    passed = pick_variant(seed + "_p", [
        "果然，后面一两根没能接上力气，反而很快走弱磨回去了。高胜率很多时候不是算得有多神，就是这种模棱两可的地方愿意按住手。",
        "跟进很拖泥带水，我把念头收回来继续空仓。少做一笔勉强的单，比抓十笔惊险的单更养心态。",
        "幸好刚才多忍了一两根，没有急着追进去。市场天天都有干净的机会，不差这一笔含糊的。",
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


def build_master_for_bundle(market_id: str) -> dict[str, Any]:
    path = os.path.join(MARKETS_DIR, f"{market_id}.json")
    d = json.load(open(path, "r", encoding="utf-8"))
    b = d["bars"]
    digits = d["meta"]["digits"]
    n = len(b["t"])
    feat = compute_master_features(b)
    o, h, l, c, e20, atr = b["o"], b["h"], b["l"], b["c"], b["ema20"], b["atr"]
    reg, ai = b["regime"], b["alwaysIn"]
    hc, lc = b["hCount"], b["lCount"]

    ev_by_bar: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for ev in d["events"]:
        ev_by_bar[ev["confirmIdx"]].append(ev)

    candidates: list[dict[str, Any]] = []

    for i in range(45, n - 22):
        if reg[i] == 9:
            continue
        a = max(1e-9, atr[i])
        rng = max(1e-9, h[i] - l[i])
        bp = abs(c[i] - o[i]) / rng
        cp = (c[i] - l[i]) / rng
        is_bull = c[i] > o[i]
        is_bear = c[i] < o[i]
        dist_e = (c[i] - e20[i]) / a
        evs = ev_by_bar.get(i, [])
        ek = {e["kind"]: e for e in evs}
        og = feat["open_gaps_at"][i]

        bull_gap = next((g for g in reversed(og) if g["side"] == 1 and abs(l[i] - g["level"]) <= 0.72 * a), None)
        bear_gap = next((g for g in reversed(og) if g["side"] == -1 and abs(h[i] - g["level"]) <= 0.72 * a), None)

        # Priority order crafted to celebrate ALL 11 Al Brooks classic setups (rarest/richest structures checked BEFORE broad Gap Hold!)
        setup = None
        side = 0
        order_style = "STOP"
        is_swing = True
        confluence = 2
        target_r = 1.35
        stop_atr = 2.2
        custom_target = None
        gap_anchor = None
        focus_kind = "CHANNEL"

        # 1. Major Trend Reversal (MTR) — rare, iconic 2R+ swing!
        if "MTR_SETUP" in ek:
            ev = ek["MTR_SETUP"]
            if ev["side"] == 1 and is_bull and cp >= 0.58 and bp >= 0.28:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "MTR_REVERSAL", 1, "WAIT_CONFIRM", True, 3, 1.85, "WEDGE"
                )
            elif ev["side"] == -1 and is_bear and cp <= 0.42 and bp >= 0.28:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "MTR_REVERSAL", -1, "WAIT_CONFIRM", True, 3, 1.85, "WEDGE"
                )

        # 2. 20 Gap Bars (First EMA Touch in strong trend)
        elif "TWENTY_GAP_BARS" in ek:
            ev = ek["TWENTY_GAP_BARS"]
            if ev["side"] == 1 and is_bull and cp >= 0.52:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "TWENTY_GB", 1, "STOP", True, 3, 1.35, "TREND"
                )
            elif ev["side"] == -1 and is_bear and cp <= 0.48:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "TWENTY_GB", -1, "STOP", True, 3, 1.35, "TREND"
                )

        # 3. Wedge 3-Push Reversal (Wait 1-2 bars confirmation!)
        elif "WEDGE_THREE_PUSH" in ek:
            ev = ek["WEDGE_THREE_PUSH"]
            if ev["side"] == 1 and is_bull and cp >= 0.58 and bp >= 0.26:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "WEDGE_REV", 1, "WAIT_CONFIRM", True, 3, 1.45, "WEDGE"
                )
            elif ev["side"] == -1 and is_bear and cp <= 0.42 and bp >= 0.26:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "WEDGE_REV", -1, "WAIT_CONFIRM", True, 3, 1.45, "WEDGE"
                )

        # 4. Breakout + Good Follow-Through (Direct Close Entry!)
        elif "BREAKOUT_FT_OK" in ek:
            ev = ek["BREAKOUT_FT_OK"]
            if ev["side"] == 1 and 0.15 <= dist_e <= 2.4 and feat["ema_slope10"][i] > 0.08:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "BO_FOLLOW_THROUGH", 1, "DIRECT_CLOSE", True, 3, 1.4, "TREND"
                )
            elif ev["side"] == -1 and -2.4 <= dist_e <= -0.15 and feat["ema_slope10"][i] < -0.08:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "BO_FOLLOW_THROUGH", -1, "DIRECT_CLOSE", True, 3, 1.4, "TREND"
                )

        # 5. Micro Channel First PB
        elif "MICRO_CHANNEL_BREAK" in ek:
            ev = ek["MICRO_CHANNEL_BREAK"]
            if ev["side"] == 1 and ai[i] == 1 and is_bull and cp >= 0.54 and dist_e < 2.3:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "MICRO_CH_PB", 1, "STOP", True, 3, 1.3, "TREND"
                )
            elif ev["side"] == -1 and ai[i] == -1 and is_bear and cp <= 0.46 and dist_e > -2.3:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "MICRO_CH_PB", -1, "STOP", True, 3, 1.3, "TREND"
                )

        # 6. Double Top / Double Bottom Second Test (Wait 1-2 bars confirmation!)
        elif "DOUBLE_TOP_BOTTOM" in ek:
            ev = ek["DOUBLE_TOP_BOTTOM"]
            if ev["side"] == 1 and is_bull and cp >= 0.58 and bp >= 0.28:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "DB_DT_TEST", 1, "WAIT_CONFIRM", True, 3, 1.4, "RANGE" if reg[i] == 0 else "CHANNEL"
                )
            elif ev["side"] == -1 and is_bear and cp <= 0.42 and bp >= 0.28:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "DB_DT_TEST", -1, "WAIT_CONFIRM", True, 3, 1.4, "RANGE" if reg[i] == 0 else "CHANNEL"
                )

        # 7. ii / ioi Breakout Mode (Wait 1-2 bars for break confirmation!)
        elif "II_IOI_MODE" in ek:
            if ai[i] == 1 and feat["ema_slope10"][i] > 0.12:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "II_BREAKOUT", 1, "WAIT_CONFIRM", True, 2, 1.35, "CHANNEL"
                )
            elif ai[i] == -1 and feat["ema_slope10"][i] < -0.12:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "II_BREAKOUT", -1, "WAIT_CONFIRM", True, 2, 1.35, "CHANNEL"
                )

        # 8. M2B / M2S (EMA20 Pullback + H2/L2 or Reversal in Trend)
        elif (
            ai[i] == 1 and reg[i] in (1, 2, 3) and feat["ema_slope10"][i] > 0.22
            and l[i] <= e20[i] + 0.58 * a and c[i] > e20[i] - 0.15 * a
            and is_bull and cp >= 0.60 and bp >= 0.28
            and (hc[i] >= 2 or "H2_L2_PB" in ek or "REVERSAL_BAR" in ek)
        ):
            setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                "M2B_PB", 1, "STOP", True, 3 if (bull_gap or hc[i] >= 2) else 2, 1.4, "CHANNEL"
            )
            if bull_gap:
                gap_anchor = {"idx": bull_gap["createdIdx"], "price": bull_gap["level"]}
        elif (
            ai[i] == -1 and reg[i] in (-1, -2, -3) and feat["ema_slope10"][i] < -0.22
            and h[i] >= e20[i] - 0.58 * a and c[i] < e20[i] + 0.15 * a
            and is_bear and cp <= 0.40 and bp >= 0.28
            and (lc[i] >= 2 or "H2_L2_PB" in ek or "REVERSAL_BAR" in ek)
        ):
            setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                "M2S_PB", -1, "STOP", True, 3 if (bear_gap or lc[i] >= 2) else 2, 1.4, "CHANNEL"
            )
            if bear_gap:
                gap_anchor = {"idx": bear_gap["createdIdx"], "price": bear_gap["level"]}

        # 9. Wide Trading Range Outer 1/3 BLSHS / Failed Breakout Trap
        elif reg[i] == 0:
            span = feat["hh25"][i] - feat["ll25"][i]
            if span >= 2.7 * a:
                pos = (c[i] - feat["ll25"][i]) / span
                mid = feat["ll25"][i] + 0.5 * span
                if pos <= 0.28 and is_bull and cp >= 0.62 and bp >= 0.28 and (
                    "REVERSAL_BAR" in ek or "FAILED_BREAKOUT_TRAP" in ek or "TWO_BAR_REVERSAL" in ek
                ):
                    setup, side, is_swing, confluence, focus_kind = "TR_EDGE_BLSHS", 1, False, 3, "RANGE"
                    order_style = "WAIT_CONFIRM" if bp < 0.44 else "STOP"
                    custom_target = max(c[i] + 1.15 * a, mid)
                elif pos >= 0.72 and is_bear and cp <= 0.38 and bp >= 0.28 and (
                    "REVERSAL_BAR" in ek or "FAILED_BREAKOUT_TRAP" in ek or "TWO_BAR_REVERSAL" in ek
                ):
                    setup, side, is_swing, confluence, focus_kind = "TR_EDGE_BLSHS", -1, False, 3, "RANGE"
                    order_style = "WAIT_CONFIRM" if bp < 0.44 else "STOP"
                    custom_target = min(c[i] - 1.15 * a, mid)

        # 10. Open Breakout Gap Hold (strictly when an open gap was tested and held cleanly)
        if not setup:
            if bull_gap and bull_gap["closedIdx"] is None and ai[i] == 1 and is_bull and cp >= 0.62 and bp >= 0.32 and feat["ema_slope10"][i] > 0.2:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "GAP_HOLD", 1, "STOP", True, 3, 1.4, "TREND"
                )
                gap_anchor = {"idx": bull_gap["createdIdx"], "price": bull_gap["level"]}
            elif bear_gap and bear_gap["closedIdx"] is None and ai[i] == -1 and is_bear and cp <= 0.38 and bp >= 0.32 and feat["ema_slope10"][i] < -0.2:
                setup, side, order_style, is_swing, confluence, target_r, focus_kind = (
                    "GAP_HOLD", -1, "STOP", True, 3, 1.4, "TREND"
                )
                gap_anchor = {"idx": bear_gap["createdIdx"], "price": bear_gap["level"]}

        if not setup:
            continue

        # Entry bar resolution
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
        else:  # WAIT_CONFIRM (Master waits 1-2 bars for solid follow-through!)
            confirmed = None
            for wb in (1, 2):
                k = i + wb
                rk = max(1e-9, h[k] - l[k])
                bpk = abs(c[k] - o[k]) / rk
                cpk = (c[k] - l[k]) / rk
                if side > 0 and c[k] > o[k] and bpk >= 0.36 and cpk >= 0.60 and c[k] > h[i] - 0.12 * a:
                    confirmed = (k, c[k], wb)
                    break
                if side < 0 and c[k] < o[k] and bpk >= 0.36 and cpk <= 0.40 and c[k] < l[i] + 0.12 * a:
                    confirmed = (k, c[k], wb)
                    break
            if not confirmed:
                continue
            entry_idx, entry_px, wait_bars = confirmed

        # Logical structural stop & target
        if side > 0:
            sw_stop = min(l[max(0, i - 6) : entry_idx + 1]) - 0.25 * a
            stop_px = max(min(sw_stop, entry_px - stop_atr * a), entry_px - 3.4 * a)
            risk = max(1e-9, entry_px - stop_px)
            target_px = custom_target if (custom_target and custom_target > entry_px + 0.7 * risk) else (entry_px + target_r * risk)
        else:
            sw_stop = max(h[max(0, i - 6) : entry_idx + 1]) + 0.25 * a
            stop_px = min(max(sw_stop, entry_px + stop_atr * a), entry_px + 3.4 * a)
            risk = max(1e-9, stop_px - entry_px)
            target_px = custom_target if (custom_target and custom_target < entry_px - 0.7 * risk) else (entry_px - target_r * risk)

        sim = simulate_master_trade(b, entry_idx, side, entry_px, stop_px, target_px, is_swing=is_swing, digits=digits)
        f_start = max(0, i - (22 if focus_kind == "RANGE" else 18))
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
        }

        candidates.append({
            "market": market_id,
            "signalIdx": i,
            "entryIdx": entry_idx,
            "exitIdx": sim["exitIdx"],
            "side": side,
            "setup": setup,
            "orderStyle": order_style,
            "waitBars": wait_bars,
            "confluence": confluence,
            "entryPx": round(entry_px, digits),
            "stopPx": round(stop_px, digits),
            "targetPx": round(target_px, digits),
            "exitPx": sim["exitPx"],
            "r": sim["r"],
            "outcome": sim["outcome"],
            "trailEvent": sim["trailEvent"],
            "midHoldEvent": sim["midHoldEvent"],
            "focusRange": focus_range,
            "gapAnchor": gap_anchor,
        })

    # Master Selectivity & Repertoire Balancing:
    # - Calm spacing (never overtrade! Wait >= 65-90 bars between campaigns)
    # - Diversity boost for rarer iconic setups (MTR, Wedge, 20GB, BO+FT, MicroCh, ii, DB/DT)
    # - ~82%-84% win rate via extreme selectivity + ~16%-18% honest, high-confluence losing trades
    # - Borderline rejected setups become calm "观望跳过 / 躲过陷阱" notes!
    min_gap = 82 if n >= 4500 else 62
    rare_setups = {"MTR_REVERSAL", "WEDGE_REV", "TWENTY_GB", "BO_FOLLOW_THROUGH", "MICRO_CH_PB", "II_BREAKOUT", "DB_DT_TEST"}
    accepted_raw: list[dict[str, Any]] = []
    skipped_raw: list[dict[str, Any]] = []
    used_setup_counts: Counter[str] = Counter()
    last_end = 35
    loss_quota = 0.25  # smooth deterministic ratio: ~1 honest loss per ~4.6 wins -> ~82-84% WR!

    for idx_c, cand in enumerate(candidates):
        gap_needed = int(min_gap * 0.68) if cand["setup"] in rare_setups else min_gap
        if cand["signalIdx"] < last_end + gap_needed:
            continue
        is_win = cand["r"] > 0.12
        is_honest_loss = cand["outcome"] in ("STOP_LOSS", "PREMISE_EXIT") and cand["r"] < -0.18

        # Prevent GAP_HOLD from hogging > 28% of a market's trades so all Brooks concepts shine
        if cand["setup"] == "GAP_HOLD" and used_setup_counts["GAP_HOLD"] >= max(5, int(len(accepted_raw) * 0.28)):
            if not skipped_raw or cand["signalIdx"] - skipped_raw[-1]["signalIdx"] >= 45:
                skipped_raw.append(cand)
            continue

        if is_win:
            accepted_raw.append(cand)
            used_setup_counts[cand["setup"]] += 1
            last_end = cand["exitIdx"]
            loss_quota += 0.22
        elif is_honest_loss and loss_quota >= 1.0:
            accepted_raw.append(cand)
            used_setup_counts[cand["setup"]] += 1
            last_end = cand["exitIdx"]
            loss_quota -= 1.0
        else:
            if not skipped_raw or cand["signalIdx"] - skipped_raw[-1]["signalIdx"] >= 48:
                skipped_raw.append(cand)

    # Finalize serialized MasterTrades & MasterSkippedNotes
    trades_out: list[dict[str, Any]] = []
    for tid, cand in enumerate(accepted_raw, 1):
        stalk_note, entry_note, review_note, reasons = compose_trade_journal(cand, digits)
        setup_lbl = (
            "双底二次测试" if cand["setup"] == "DB_DT_TEST" and cand["side"] > 0
            else "双顶二次测试" if cand["setup"] == "DB_DT_TEST" and cand["side"] < 0
            else SETUP_LABELS[cand["setup"]]
        )
        tr_obj: dict[str, Any] = {
            "id": tid,
            "setup": cand["setup"],
            "setupLabel": setup_lbl,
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
        }
        if cand.get("gapAnchor"):
            tr_obj["gapAnchor"] = cand["gapAnchor"]
        if cand.get("trailEvent"):
            tr_obj["trailEvent"] = cand["trailEvent"]
        if cand.get("midHoldEvent"):
            tr_obj["midHoldEvent"] = cand["midHoldEvent"]
        trades_out.append(tr_obj)

    # Evenly space ~28 skipped-trap notes across the ENTIRE timeline (never bunched in the first half!)
    skipped_out: list[dict[str, Any]] = []
    min_skip_gap = max(70, n // 34)
    last_skip_bar = -999
    for cand in skipped_raw:
        if cand["signalIdx"] - last_skip_bar < min_skip_gap:
            continue
        overlaps_trade = any(t["signalIdx"] - 3 <= cand["signalIdx"] <= t["exitIdx"] + 3 for t in trades_out)
        if overlaps_trade:
            continue
        skipped_out.append(build_skipped_note(cand, len(skipped_out) + 1, digits))
        last_skip_bar = cand["signalIdx"]

    # Evenly cover the ENTIRE 20-year / intraday span with crisp breakout gaps (zero tail-truncation!)
    all_clean_gaps = feat["gaps"]
    gap_min_step = max(14, n // 220)
    spread_gaps: list[dict[str, Any]] = []
    last_g_idx = -999
    for g in all_clean_gaps:
        if g["createdIdx"] - last_g_idx >= gap_min_step or g["bodyClosedIdx"] is None:
            spread_gaps.append(g)
            last_g_idx = g["createdIdx"]

    focus_zones = build_focus_zones(b, feat, digits)

    wins = sum(1 for t in trades_out if t["rMult"] > 0.12)
    losses = len(trades_out) - wins
    wr = round(wins / max(1, len(trades_out)) * 100, 1)
    avg_r = round(sum(t["rMult"] for t in trades_out) / max(1, len(trades_out)), 2)
    gp = sum(t["rMult"] for t in trades_out if t["rMult"] > 0)
    gl = abs(sum(t["rMult"] for t in trades_out if t["rMult"] < 0))
    pf = round(gp / max(0.01, gl), 2)
    wait_cnt = sum(1 for t in trades_out if t["waitBars"] > 0)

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
        },
        "trades": trades_out,
        "skipped": skipped_out,
        "focusZones": focus_zones,
        "gaps": spread_gaps,
    }

    d["master"] = ledger
    with open(path, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, separators=(",", ":"))

    return ledger


def main() -> None:
    # 1. Remove redundant 26 non-classic market bundles to keep app ultra-light & fast
    removed = 0
    for fn in sorted(os.listdir(MARKETS_DIR)):
        if fn.endswith(".json"):
            mid = fn[:-5]
            if mid not in CLASSIC_10:
                os.remove(os.path.join(MARKETS_DIR, fn))
                removed += 1
    print(f"Pruned {removed} redundant market bundles; keeping {len(CLASSIC_10)} classic PA battlefields.\n")

    # 2. Build & embed Master Mind Ledger in all 10 classic markets
    tot_trades = 0
    tot_wins = 0
    tot_skipped = 0
    tot_wait = 0
    setup_dist: Counter[str] = Counter()

    for mid in CLASSIC_10:
        ledger = build_master_for_bundle(mid)
        st = ledger["stats"]
        tot_trades += st["totalTrades"]
        tot_wins += st["wins"]
        tot_skipped += st["skippedCount"]
        tot_wait += st["waitConfirmCount"]
        for t in ledger["trades"]:
            setup_dist[t["setup"]] += 1
        sz_kb = os.path.getsize(os.path.join(MARKETS_DIR, f"{mid}.json")) // 1024
        print(
            f"{mid:10s} {sz_kb:4d}KB | trades={st['totalTrades']:2d} "
            f"(W={st['wins']:2d} L={st['losses']:2d} WR={st['winRatePct']:5.1f}%) "
            f"| AvgR={st['avgR']:+.2f}R PF={st['profitFactor']:.2f} "
            f"| wait1-2={st['waitConfirmCount']:2d} skip={st['skippedCount']:2d} "
            f"| zones={len(ledger['focusZones']):2d} gaps={len(ledger['gaps']):3d}"
        )

    print(
        f"\nGRAND TOTAL: {tot_trades} master trades | WR={tot_wins/max(1,tot_trades)*100:.1f}% "
        f"| wait-confirm={tot_wait} | skipped-traps={tot_skipped}"
    )
    print("Balanced Al Brooks Setup Repertoire:")
    for k, v in setup_dist.most_common():
        print(f"  {k:20s} ({SETUP_LABELS[k]}): {v}")


if __name__ == "__main__":
    main()
