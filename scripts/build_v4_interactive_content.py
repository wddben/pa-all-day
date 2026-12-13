#!/usr/bin/env python3
"""
PA All Day v4.0 — Pure-Chinese Real-Market Interactive Content Pipeline
=======================================================================
100% original, 100% pure-Chinese, 100% real-market verified OHLC.
Retires all ported legacy English screenshots (enc/*.webp), old synthetic
book figures (kcharts.json), and old Claude Q&A/card dumps (cases.json/cards.json).

Outputs:
  1. public/data/v4/theaters.json  -> 24 curated real-market interactive movie episodes (6 Realms x 4)
  2. public/data/v4/drills.json    -> ~160 Blind Replay Drills + ~80 Click-the-Candle Hunter Drills
  3. public/data/v4/cards.json     -> 120 original Chinese SRS concept flashcards from Original Six Volumes
  4. Upgrades public/data/curriculum/vol1.json..vol6.json figures with pure-Chinese `liveChart` payloads
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from datetime import datetime, timezone
from typing import Any

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARKETS_DIR = os.path.join(ROOT, "public", "data", "markets")
CURRICULUM_DIR = os.path.join(ROOT, "public", "data", "curriculum")
V4_DIR = os.path.join(ROOT, "public", "data", "v4")

EVENT_CHAPTER_MAP: dict[str, tuple[str, str, int]] = {
    "STRONG_TREND_BAR": ("v1-02", "强趋势 K 线", 1),
    "REVERSAL_BAR": ("v1-04", "反转 K 线解剖", 1),
    "TWO_BAR_REVERSAL": ("v1-05", "双 K 反转结构", 1),
    "II_IOI_MODE": ("v1-06", "ii / ioi 突破模式", 1),
    "OUTSIDE_BAR": ("v1-07", "外包 K 线双边博弈", 1),
    "ALWAYS_IN_FLIP": ("v2-03", "Always In 方向翻转", 2),
    "SPIKE_LAUNCH": ("v2-05", "脉冲爆发阶段", 2),
    "MICRO_CHANNEL_BREAK": ("v2-06", "微型通道首次破位", 2),
    "TIGHT_TR_BARBWIRE": ("v2-09", "紧密区间与铁丝网", 2),
    "H1_L1_PB": ("v3-02", "H1 / L1 一段浅回调", 3),
    "H2_L2_PB": ("v3-03", "H2 / L2 经典二段回调", 3),
    "TWENTY_GAP_BARS": ("v3-06", "20 缺口均线回踩", 3),
    "EMA_GAP_BAR": ("v3-07", "均线缺口 K 线", 3),
    "BREAKOUT_FT_OK": ("v3-08", "强突破与良好跟进", 3),
    "BREAKOUT_FT_WEAK": ("v3-08", "突破后缺乏跟进", 3),
    "MEASURING_GAP": ("v3-09", "Brooks 测量缺口", 3),
    "FAILED_BREAKOUT_TRAP": ("v4-05", "假突破与套牢陷阱", 4),
    "DOUBLE_TOP_BOTTOM": ("v4-07", "双顶 / 双底二次测试", 4),
    "WEDGE_THREE_PUSH": ("v4-08", "三推楔形结构", 4),
    "CLIMAX_EXHAUSTION": ("v4-09", "高潮加速与衰竭", 4),
    "TRENDLINE_BREAK": ("v4-01", "趋势线破位信号", 4),
    "MTR_SETUP": ("v4-10", "主要趋势反转 (MTR)", 4),
    "ICT_LIQUIDITY_SWEEP": ("v5-02", "扫过前高或前低后收回", 5),
    "ICT_FVG_RETEST": ("v5-04", "ICT FVG 失衡回测", 5),
    "ICT_MSS_DISPLACEMENT": ("v5-05", "ICT 位移与结构转变", 5),
    "OPENING_MAGNET_TEST": ("v6-07", "昨日高低点磁力测试", 6),
}

# An illustration is a case to discuss. Many chapters have no dedicated detector.
CHAPTER_EVENTS = {
    "v1-01": ["STRONG_TREND_BAR", "SPIKE_LAUNCH"],
    "v1-02": ["STRONG_TREND_BAR"], "v1-03": ["REVERSAL_BAR", "OUTSIDE_BAR"],
    "v1-04": ["REVERSAL_BAR"], "v1-05": ["TWO_BAR_REVERSAL"],
    "v1-06": ["II_IOI_MODE"], "v1-07": ["OUTSIDE_BAR"],
    "v1-08": ["BREAKOUT_FT_OK", "BREAKOUT_FT_WEAK"],
    "v1-09": ["REVERSAL_BAR", "TWO_BAR_REVERSAL"], "v1-10": ["SPIKE_LAUNCH", "STRONG_TREND_BAR"],
    "v2-01": ["ALWAYS_IN_FLIP", "TIGHT_TR_BARBWIRE"], "v2-02": ["ALWAYS_IN_FLIP"],
    "v2-03": ["ALWAYS_IN_FLIP", "BREAKOUT_FT_OK"], "v2-04": ["SPIKE_LAUNCH", "MICRO_CHANNEL_BREAK"],
    "v2-05": ["SPIKE_LAUNCH"], "v2-06": ["MICRO_CHANNEL_BREAK"],
    "v2-07": ["TRENDLINE_BREAK", "H2_L2_PB"], "v2-08": ["FAILED_BREAKOUT_TRAP", "TIGHT_TR_BARBWIRE"],
    "v2-09": ["TIGHT_TR_BARBWIRE"], "v2-10": ["II_IOI_MODE", "OUTSIDE_BAR"],
    "v3-01": ["H1_L1_PB", "H2_L2_PB"], "v3-02": ["H1_L1_PB", "H2_L2_PB"],
    "v3-03": ["H2_L2_PB"], "v3-04": ["WEDGE_THREE_PUSH", "H2_L2_PB"],
    "v3-05": ["TWENTY_GAP_BARS", "EMA_GAP_BAR"], "v3-06": ["TWENTY_GAP_BARS"],
    "v3-07": ["EMA_GAP_BAR"], "v3-08": ["BREAKOUT_FT_OK", "BREAKOUT_FT_WEAK"],
    "v3-09": ["MEASURING_GAP"], "v3-10": ["BREAKOUT_FT_OK", "ALWAYS_IN_FLIP"],
    "v4-01": ["TRENDLINE_BREAK"], "v4-02": ["DOUBLE_TOP_BOTTOM", "OPENING_MAGNET_TEST"],
    "v4-03": ["MEASURING_GAP", "SPIKE_LAUNCH"], "v4-04": ["CLIMAX_EXHAUSTION", "OPENING_MAGNET_TEST"],
    "v4-05": ["FAILED_BREAKOUT_TRAP"], "v4-06": ["FAILED_BREAKOUT_TRAP", "BREAKOUT_FT_WEAK"],
    "v4-07": ["DOUBLE_TOP_BOTTOM"], "v4-08": ["WEDGE_THREE_PUSH"],
    "v4-09": ["CLIMAX_EXHAUSTION"], "v4-10": ["MTR_SETUP"],
    "v5-01": ["ICT_LIQUIDITY_SWEEP", "FAILED_BREAKOUT_TRAP"], "v5-02": ["ICT_LIQUIDITY_SWEEP"],
    "v5-03": ["ICT_LIQUIDITY_SWEEP"], "v5-04": ["ICT_FVG_RETEST", "MEASURING_GAP"],
    "v5-05": ["ICT_MSS_DISPLACEMENT", "ALWAYS_IN_FLIP"], "v5-06": ["H2_L2_PB", "SPIKE_LAUNCH"],
    "v5-07": ["OPENING_MAGNET_TEST", "ICT_LIQUIDITY_SWEEP"], "v5-08": ["WEDGE_THREE_PUSH", "ICT_LIQUIDITY_SWEEP"],
    "v5-09": ["TWENTY_GAP_BARS", "ALWAYS_IN_FLIP"], "v5-10": ["ICT_FVG_RETEST", "ICT_LIQUIDITY_SWEEP"],
    "v6-01": ["BREAKOUT_FT_OK", "BREAKOUT_FT_WEAK"], "v6-02": ["SPIKE_LAUNCH", "TIGHT_TR_BARBWIRE"],
    "v6-03": ["H2_L2_PB", "FAILED_BREAKOUT_TRAP"], "v6-04": ["OUTSIDE_BAR", "CLIMAX_EXHAUSTION"],
    "v6-05": ["BREAKOUT_FT_WEAK", "TWENTY_GAP_BARS"], "v6-06": ["H2_L2_PB", "DOUBLE_TOP_BOTTOM"],
    "v6-07": ["OPENING_MAGNET_TEST"], "v6-08": ["OPENING_MAGNET_TEST", "SPIKE_LAUNCH"],
    "v6-09": ["TIGHT_TR_BARBWIRE", "OUTSIDE_BAR"], "v6-10": ["TIGHT_TR_BARBWIRE", "FAILED_BREAKOUT_TRAP"],
}

MARKET_CACHE: dict[str, dict[str, Any]] = {}


def load_market(bundle_id: str) -> dict[str, Any]:
    if bundle_id not in MARKET_CACHE:
        path = os.path.join(MARKETS_DIR, f"{bundle_id}.json")
        MARKET_CACHE[bundle_id] = json.load(open(path, "r", encoding="utf-8"))
    return MARKET_CACHE[bundle_id]


def fmt_date(ts: int, tf_min: int) -> str:
    dt = datetime.fromtimestamp(ts, tz=timezone.utc)
    if tf_min >= 1440:
        return dt.strftime("%Y-%m-%d")
    return dt.strftime("%Y-%m-%d %H:%M")


def fmt_date_range(t_arr: list[int], i0: int, i1: int, tf_min: int) -> str:
    d0 = datetime.fromtimestamp(t_arr[i0], tz=timezone.utc)
    d1 = datetime.fromtimestamp(t_arr[i1], tz=timezone.utc)
    if tf_min >= 1440:
        return f"{d0.strftime('%Y-%m-%d')} — {d1.strftime('%Y-%m-%d')}"
    if d0.date() == d1.date():
        return f"{d0.strftime('%Y-%m-%d')} {d0.strftime('%H:%M')}–{d1.strftime('%H:%M')}"
    return f"{d0.strftime('%Y-%m-%d')} — {d1.strftime('%m-%d')}"


def stable_hash_int(seed: str) -> int:
    return int(hashlib.md5(seed.encode("utf-8")).hexdigest()[:8], 16)


def clean_window_quality(bars: dict[str, list[Any]], start: int, end: int, tf_min: int = 5) -> float:
    """Scores visual clarity of an OHLC slice (penalizes huge overnight/weekend gaps, dead bars, outliers)."""
    if start < 30 or end >= len(bars["t"]):
        return -1e9
    rngs = [max(1e-9, bars["h"][i] - bars["l"][i]) for i in range(start, end + 1)]
    med = sorted(rngs)[len(rngs) // 2]
    if med <= 1e-8:
        return -1e9
    max_r = max(rngs)
    if max_r > 6.5 * med:
        return -1e9
    flat_cnt = sum(1 for r in rngs if r < 0.08 * med)
    if flat_cnt > len(rngs) * 0.22:
        return -1e9
    # Reject overnight / weekend giant price gaps that squash adjacent candles vertically!
    max_gap = 0.0
    for i in range(start + 1, end + 1):
        gap = abs(bars["o"][i] - bars["c"][i - 1])
        if gap > max_gap:
            max_gap = gap
        if tf_min <= 60 and gap > 2.4 * med:
            return -1e9
        if tf_min <= 15 and (bars["t"][i] - bars["t"][i - 1]) > tf_min * 60 * 6:
            return -1e9
    hi_all = max(bars["h"][start : end + 1])
    lo_all = min(bars["l"][start : end + 1])
    span = hi_all - lo_all
    if span <= 3.0 * med:
        return -1e9
    return 100.0 - (max_r / med) * 4.0 - (max_gap / med) * 5.0 - flat_cnt * 2.0


def evaluate_aftermath(
    bars: dict[str, list[Any]],
    ev_idx: int,
    side: int,
    horizon: int = 14,
) -> dict[str, Any]:
    """Measures real realized movement over [ev_idx+1 .. ev_idx+horizon] in ATR multiples."""
    n = len(bars["t"])
    end = min(n - 1, ev_idx + horizon)
    entry_c = bars["c"][ev_idx]
    atr = max(1e-9, bars["atr"][ev_idx])
    fut_h = max(bars["h"][ev_idx + 1 : end + 1])
    fut_l = min(bars["l"][ev_idx + 1 : end + 1])
    end_c = bars["c"][end]

    if side >= 0:
        fav_atr = (fut_h - entry_c) / atr
        adv_atr = (entry_c - fut_l) / atr
        net_atr = (end_c - entry_c) / atr
        best_bar = max(range(ev_idx + 1, end + 1), key=lambda k: bars["h"][k])
        worst_bar = min(range(ev_idx + 1, end + 1), key=lambda k: bars["l"][k])
    else:
        fav_atr = (entry_c - fut_l) / atr
        adv_atr = (fut_h - entry_c) / atr
        net_atr = (entry_c - end_c) / atr
        best_bar = min(range(ev_idx + 1, end + 1), key=lambda k: bars["l"][k])
        worst_bar = max(range(ev_idx + 1, end + 1), key=lambda k: bars["h"][k])

    succeeded = fav_atr >= 1.65 and net_atr >= 0.45
    failed_reverse = adv_atr >= 1.55 and net_atr <= -0.45
    return {
        "favAtr": round(fav_atr, 2),
        "advAtr": round(adv_atr, 2),
        "netAtr": round(net_atr, 2),
        "bestBar": best_bar,
        "worstBar": worst_bar,
        "succeeded": succeeded,
        "failedReverse": failed_reverse,
    }


def describe_bar(b: dict[str, list[Any]], i: int) -> str:
    size = b["h"][i] - b["l"][i]
    if size <= 0:
        return "这根没有振幅，无法计算收盘位置"
    body = abs(b["c"][i] - b["o"][i]) / size
    close = (b["c"][i] - b["l"][i]) / size
    return f"实体占振幅 {body:.0%}，收盘在从低到高的 {close:.0%} 处"


def describe_path(b: dict[str, list[Any]], i: int, n: int) -> tuple[str, str]:
    """Report both sides, independently of event semantics or trade direction."""
    a = max(1e-9, b["atr"][i])
    base = b["c"][i]
    up = max(0.0, max(b["h"][i + 1:i + n + 1]) - base) / a
    down = max(0.0, base - min(b["l"][i + 1:i + n + 1])) / a
    net = (b["c"][i + n] - base) / a
    return (f"净涨跌 {net:+.2f} ATR",
            f"从确认棒收盘算起，随后 {n} 根最大上探 {up:.2f} ATR，最大下探 {down:.2f} ATR，"
            f"最后净涨跌 {net:+.2f} ATR。以确认时的 14 根平均真实波幅为单位，正值向上，负值向下。")


def compose_structural_review(ev: dict[str, Any], after: dict[str, Any], post_n: int) -> str:
    """Summarize post-confirmation price path through Brooks Trader's Equation lens."""
    fav = after["favAtr"]
    adv = after["advAtr"]
    net = after["netAtr"]
    label = ev["shortLabel"]
    if after["succeeded"]:
        return (
            f"在「{label}」确认后 {post_n} 根内，顺势方向最大推进 {fav:.2f} ATR（净延续 {net:+.2f} ATR）："
            "延续与结构假设获得跟进支持，顺势持仓者得以顺着结构空间追踪或管理离场。"
        )
    if after["failedReverse"]:
        return (
            f"「{label}」确认后并未走顺，反向最大扩展至 {adv:.2f} ATR（净变化 {net:+.2f} ATR）："
            "这也说明任何单 K 线或单一形态都只是概率优势，一旦连续反向实体打破前提，应按止损纪律退出并重估。"
        )
    return (
        f"「{label}」确认后 {post_n} 根呈均衡拉锯（最大顺势 {fav:.2f} ATR、最大回撤 {adv:.2f} ATR，净 {net:+.2f} ATR）："
        "多空仍在争夺边界，往往需要等待二次确认或更明晰的跟进。"
    )


def timing(ev: dict[str, Any], start: int) -> str:
    pivot, confirmed = ev["barIdx"] - start + 1, ev["confirmIdx"] - start + 1
    if pivot == confirmed:
        return f"第 {confirmed} 根收盘时可以识别。"
    return f"结构点在第 {pivot} 根，到第 {confirmed} 根收盘才确认。复盘时不能把确认信息移回第 {pivot} 根。"


def extract_slice(bundle: dict[str, Any], start: int, end: int) -> tuple[list[list[float]], list[float]]:
    b = bundle["bars"]
    ohlc = [[b["o"][i], b["h"][i], b["l"][i], b["c"][i]] for i in range(start, end + 1)]
    ema = [b["ema20"][i] for i in range(start, end + 1)]
    return ohlc, ema


def pick_best_event(
    bundle: dict[str, Any],
    kind: str,
    used_ranges: set[tuple[str, int]],
    pre_bars: int = 30,
    post_bars: int = 16,
    want_outcome: str = "any",  # 'success' | 'fail' | 'any'
    preferred_side: int | None = None,
    require_unique_in_window: bool = False,
) -> tuple[dict[str, Any], dict[str, Any]] | None:
    b = bundle["bars"]
    n = len(b["t"])
    bid = bundle["meta"]["id"]
    best: tuple[float, dict[str, Any], dict[str, Any]] | None = None

    same_kind_bars = [e["confirmIdx"] for e in bundle["events"] if e["kind"] == kind]

    for ev in bundle["events"]:
        if ev["kind"] != kind:
            continue
        if preferred_side is not None and ev["side"] != preferred_side:
            continue
        ci = ev["confirmIdx"]
        start = ci - pre_bars
        end = ci + post_bars
        if start < 50 or end >= n - 5:
            continue
        # Avoid overlapping with already mined slices in same bundle
        bucket = ci // 45
        if (bid, bucket) in used_ranges:
            continue
        q = clean_window_quality(b, start, end, bundle["meta"]["tfMinutes"])
        if q < -1e8:
            continue
        if require_unique_in_window:
            # Ensure no other same-kind event in [start, ci]
            others = [x for x in same_kind_bars if start <= x <= ci and x != ci]
            if others:
                continue

        # Climax exhaustion is a WARNING of stall/pullback, so evaluate aftermath against the overextended side!
        eval_side = -ev["side"] if kind == "CLIMAX_EXHAUSTION" and ev["side"] != 0 else (ev["side"] if ev["side"] != 0 else 1)
        aft = evaluate_aftermath(b, ci, eval_side, post_bars)
        if want_outcome == "success" and not aft["succeeded"]:
            continue
        if want_outcome == "fail" and not aft["failedReverse"]:
            continue

        score = q
        if want_outcome == "success":
            score += aft["favAtr"] * 6.0 + aft["netAtr"] * 5.0 - aft["advAtr"] * 3.0
        elif want_outcome == "fail":
            score += aft["advAtr"] * 6.0 - aft["netAtr"] * 4.0
        else:
            score += abs(aft["netAtr"]) * 4.0

        if ev.get("bodyAtr", 0) >= 0.7:
            score += 6.0

        if best is None or score > best[0]:
            best = (score, ev, aft)

    if best is None:
        return None
    _, ev, aft = best
    used_ranges.add((bid, ev["confirmIdx"] // 45))
    return ev, aft


# =============================================================================
# 1. BUILD 24 CURATED REAL-MARKET INTERACTIVE MOVIE EPISODES (THEATERS)
# =============================================================================

THEATER_SPECS: list[dict[str, Any]] = [
    # Realm 1 · 识K
    {
        "id": "th-01", "realm": 1, "bundleId": "spx_5m", "kind": "STRONG_TREND_BAR",
        "want": "success",
        "title": "强趋势 K 线能告诉你什么？",
        "subtitle": "标普 500 真实 5 分钟盘面 · 从大实体紧迫感到跟进验证",
        "tags": ["一境·识K", "强趋势K", "紧迫感", "实体收盘"],
        "intro": "新手常把任何一根颜色鲜艳的 K 线都当成趋势启动，结果反复被套在半山腰。这场真实标普 5 分钟战例带你逐帧看懂：强趋势 K 线，收盘站位、影线比例和次根跟进究竟长什么样。",
        "cpPrompt": "此刻一根明显大于近十根平均振幅的强趋势 K 线刚刚收盘在极值端，你会怎么判断接下来的节奏？",
        "cpOpts": [
            "大实体靠近极值收盘，先观察同向跟进和浅回调",
            "大实体短线偏离过多，优先等待先回到均值附近再看方向",
            "孤立阳线/阴线缺乏多根均线交叉配合，仍应视作随机波动",
        ],
        "cpCorrect": 0,
        "cpFeedback": "实体大小要和附近的 K 线比较。收盘靠近极值说明这一根有方向，但同样的形状在突破初期和长趋势末端可能有不同含义。",
    },
    {
        "id": "th-02", "realm": 1, "bundleId": "xau_15m", "kind": "REVERSAL_BAR",
        "want": "success",
        "title": "反转 K 线解剖：长影线背后，是谁在关键位置被套住？",
        "subtitle": "现货黄金 15 分钟实盘 · 告别黑盒打分，一眼读懂五维解剖",
        "tags": ["一境·识K", "反转K线", "影线拒斥", "套牢效应"],
        "intro": "与其死背模糊的打分数字，不如看清物理本质：一根有分量的反转 K 线，必须在“有趋势可反”的极值或磁力区出现，用清晰影线扫掉追单者，再反手收在有利端。这场黄金 15 分钟实盘完整还原它的诞生与兑现。",
        "cpPrompt": "价格连续推进后，当前这根 K 线拉出明显拒斥影线并反色收在有利端，它最关键的价值是什么？",
        "cpOpts": [
            "长影显示价格曾被推回，下一根收盘有助于区分反转和停顿",
            "只要出现长影线反色收盘，无需等确认即可提前按满额波段看反",
            "影线反映多空分歧较大，说明接下来更可能进入窄幅无序拉锯",
        ],
        "cpCorrect": 0,
        "cpFeedback": "影线显示极值与收盘之间的距离。仅凭 OHLC 看不出谁在成交，也分不清是平仓还是新开仓。先看反向收盘能否延续。",
    },
    {
        "id": "th-03", "realm": 1, "bundleId": "btc_1h", "kind": "TWO_BAR_REVERSAL",
        "want": "success",
        "title": "双 K 反转：把相邻两根合成一根来看的盘感密码",
        "subtitle": "比特币 1 小时实盘 · 拆解跨周期的隐形巨型反转棒",
        "tags": ["一境·识K", "双K反转", "多周期视角", "强反包"],
        "intro": "很多时候市场在当前周期并没有给你标准单根长影线，而是先走一根大趋势 K 线诱敌深入，紧接着下一根同等体量的反向实体把整根吞掉。把这两根拼在一起，在 2 倍周期图上其实就是一根完美的反转 K 线。",
        "cpPrompt": "前一根大趋势 K 线刚收完，当前 K 线立刻用同等幅度的反向强实体收复失地，盘面语言是什么？",
        "cpOpts": [
            "两根反向实体形成反转候选，观察能否脱离原结构",
            "两根力度接近互相抵消，市场短线缺乏单边延续的动力",
            "第一根顺势方向仍占背景优势，第二根更倾向于单根获利了结",
        ],
        "cpCorrect": 0,
        "cpFeedback": "把两根合成一根，用第一根开盘、第二根收盘和两根的最高最低价重读。若合并后仍在区间中部，交易空间可能很小。",
    },
    {
        "id": "th-04", "realm": 1, "bundleId": "ndx_15m", "kind": "II_IOI_MODE",
        "want": "any",
        "title": "ii 压缩蓄能：两条内包 K 线里藏着的微型三角形",
        "subtitle": "纳指 100 真实 15 分钟 · 波动率极致收敛后的突破模式",
        "tags": ["一境·识K", "ii突破模式", "波动率收敛", "双边挂单"],
        "intro": "当后一根 K 线完全躲进前一根的怀里、连着两根缩成极小的 ii 结构时，放到 3 分钟小图上就是一个清晰收敛的三角形。多空都在这里把筹码压紧，一旦冲破窄箱边界，风险分母天然极小。",
        "cpPrompt": "在清晰的趋势推进或回调边缘出现连续内包 ii 结构时，最稳妥的读盘思路是？",
        "cpOpts": [
            "把它视为突破模式，等待价格从压缩区间向一侧收出",
            "波幅收窄表明单边趋势已近尾声，随后更易转向相反方向波段",
            "原趋势结构并未遭到破坏，在箱体内部提前顺势挂单优于等突破",
        ],
        "cpCorrect": 0,
        "cpFeedback": "收缩说明可见的分歧暂时变小。突破一侧后若很快收回，检查另一侧被测试的可能性。",
    },

    # Realm 2 · 辨势
    {
        "id": "th-05", "realm": 2, "bundleId": "spx_1d", "kind": "ALWAYS_IN_FLIP",
        "want": "success",
        "title": "一根意外大 K 翻转全场：Always In 方向易手的瞬间",
        "subtitle": "标普 500 20 年日线实盘 · 感受大级别多空主导权切换",
        "tags": ["二境·辨势", "Always In", "20年日线", "意外K线"],
        "intro": "Al Brooks 最核心的罗盘叫 Always In：假设你此刻必须持有多单或空单，选哪边睡得更安稳？在这段真实的标普日线行情里，你将亲眼看见一根出乎所有人意料的强实体 K 线如何一举改写全场情绪。",
        "cpPrompt": "原本占优的一方刚刚被这根反向强突破 K 线打了个措手不及，此时 Always In 状态发生了什么变化？",
        "cpOpts": [
            "重新评估被迫持仓的方向，再单独考虑有没有合理入场位",
            "一根 K 线还不足以改变左侧大背景，仍须按旧方向回调处理",
            "大实体往往伴随情绪宣泄，接下来更倾向迅速回补缺口回到均线",
        ],
        "cpCorrect": 0,
        "cpFeedback": "如果此刻必须持仓，哪一边的证据更强？有方向偏好仍可以空仓，尤其是已经接近前高或前低时。",
    },
    {
        "id": "th-06", "realm": 2, "bundleId": "xau_1h", "kind": "SPIKE_LAUNCH",
        "want": "success",
        "title": "脉冲与通道的宿命：强爆发之后走势将如何演变？",
        "subtitle": "现货黄金 1 小时实盘 · 市场周期从 Spike 迈向 Channel 的全景",
        "tags": ["二境·辨势", "脉冲通道", "市场周期", "黄金1H"],
        "intro": "几乎所有大波段都逃不开同一首四乐章交响曲：强突破脉冲（Spike）→ 放缓为通道（Channel）→ 演变为震荡区间（Trading Range）→ 最终回测通道起点。这场黄金 1 小时实盘带你见证脉冲启动后的优雅推进。",
        "cpPrompt": "连续三根强趋势 K 线拉出清晰脉冲（Spike）后，接下来最常见、最符合市场周期规律的演变是？",
        "cpOpts": [
            "先检验脉冲能否过渡成同向通道，暂缓逆势判断",
            "三连强实体已经透支短线买/卖压，通常先回吐一半起点再震荡",
            "强脉冲代表持续单边推力，因此只有等不到回调时再考虑入场",
        ],
        "cpCorrect": 0,
        "cpFeedback": "比较前后的实体大小、重叠和回调深度。推进减速可以先转成通道，只有反向也开始连续收在极值附近，才需要提高反转权重。",
    },
    {
        "id": "th-07", "realm": 2, "bundleId": "jpy_15m", "kind": "MICRO_CHANNEL_BREAK",
        "want": "success",
        "title": "微型通道首次破位后，顺势机会还在吗？",
        "subtitle": "美元/日元 15 分钟实盘 · 拆解连续 6 根不破前极值的极端紧迫感",
        "tags": ["二境·辨势", "微型通道", "首次破位", "顺势接力"],
        "intro": "当连续 5–8 根 K 线一根比一根抬高低点（或压低高点），连一次像样的回调都不给时，这就叫微型通道（Micro Channel）。很多交易者错把微型通道的第一次破位当成见顶/见底信号，却不知那往往是踏空资金等了半天的第一次上车机会。",
        "cpPrompt": "一条紧贴推进的微型通道终于出现第一次跌破前 K 低点（或突破前 K 高点），最有经验的 PA 读盘者会怎么看？",
        "cpOpts": [
            "首次破位先按回调候选观察，检查能否再测原极值",
            "微型通道连续性被破坏，标志着主导结构已转为反转向下/向上",
            "首次跌破说明顺势买盘耗尽，接下来更可能直接演变为长时间横盘",
        ],
        "cpCorrect": 0,
        "cpFeedback": "数清连续多少根没有破前低或前高。首次破坏这串关系只证明节奏改变，回调后的再测试更能区分趋势延续与失速。",
    },
    {
        "id": "th-08", "realm": 2, "bundleId": "eur_15m", "kind": "TIGHT_TR_BARBWIRE",
        "want": "any",
        "title": "铁丝网与紧密区间：一眼识破专吃止损单的拉锯泥潭",
        "subtitle": "欧元/美元 15 分钟实盘 · 学会在无序重叠区主动管住双手",
        "tags": ["二境·辨势", "铁丝网", "紧密区间", "学会停手"],
        "intro": "交易最大的成长之一，不是多做多少笔，而是能一眼认出“铁丝网（Barbwire）”——三四根以上高度重叠、夹杂十字星与长影线的 K 线挤在 20 EMA 上下。在欧美的实盘里，你能清晰看到用止损单追突破的人如何左右挨耳光。",
        "cpPrompt": "面对眼前高度重叠、十字星扎堆、20 EMA 横穿其中的紧密区间/铁丝网，最理性的应对姿态是？",
        "cpOpts": [
            "区间中部暂缓追价，等价格离开重叠区并出现跟进",
            "窄幅盘整蓄积了方向能量，应当提前在高低点双边埋伏止损单",
            "均线穿过中间证明多空即将摊牌，先按前波段方向持仓等待突破",
        ],
        "cpCorrect": 0,
        "cpFeedback": "多根重叠、十字星和反复穿越均线会让两侧突破都容易回到原地。先量到箱体边界的空间，再比较止损距离。",
    },

    # Realm 3 · 数浪
    {
        "id": "th-09", "realm": 3, "bundleId": "ndx_1d", "kind": "H1_L1_PB",
        "want": "success",
        "title": "强趋势里的 H1 / L1：不等深回撤的一段顺势节拍",
        "subtitle": "纳指 100 20 年日线实盘 · 感受强动量背景下的一推回调恢复",
        "tags": ["三境·数浪", "H1/L1计数", "20年日线", "强趋势浅回"],
        "intro": "教科书常把 High 2 / Low 2 奉为金科玉律，但当你打开强趋势真实图表就会发现：真正凶猛的单边大浪里，市场常常只给一根到三根 K 线的短暂停顿，就在 H1（或 L1）直接恢复冲锋，根本不给等深回调的人机会。",
        "cpPrompt": "在价格稳站 20 EMA 同侧的强势单边趋势里，短暂回撤后首次恢复突破前 K 极值（H1/L1），说明了什么？",
        "cpOpts": [
            "强趋势中可观察首次顺势触发，仍需检查前方空间",
            "单段回调往往不够消化获利盘，稳妥起见仍需等第三次尝试确认",
            "首次恢复突破只代表短线反弹/回抽，原推动多已接近极限位置",
        ],
        "cpCorrect": 0,
        "cpFeedback": "H1 看回调后第一次越过前一根的高点，L1 方向相反。在强趋势里，第一次尝试可能已经足够。宽通道里要防更深的第二段。",
    },
    {
        "id": "th-10", "realm": 3, "bundleId": "spx_5m", "kind": "H2_L2_PB",
        "want": "success",
        "title": "H2 / L2 回调中的第二次尝试值得跟吗？",
        "subtitle": "标普 500 5 分钟实盘 · ABC 双腿回调回踩 20 EMA 全流程",
        "tags": ["三境·数浪", "H2/L2计数", "ABC双腿", "20EMA回踩"],
        "intro": "人类与算法对“两次尝试”有天然的共识：第一次回调恢复（H1/L1）没能立刻刷新极值，引来逆势盘再打一脚；当这第二脚在 20 EMA 附近踩稳并再度触发顺势恢复（H2/L2）时，双腿修正恰好圆满收官。",
        "cpPrompt": "顺势背景中走出清晰的两段 ABC 回调，并在 20 EMA 附近触发第二次顺势恢复（H2/L2），此时盘面优势在哪一方？",
        "cpOpts": [
            "同一回调中出现第二次顺势尝试，先看原趋势是否完整",
            "回调了两段说明原趋势已经彻底死去，接下来必然转为反向单边",
            "H2/L2 只在 4 小时以上大周期有效，5 分钟图上毫无规律",
        ],
        "cpCorrect": 0,
        "cpFeedback": "先标出第一次越界，再找两次尝试之间的回撤。H2 和 L2 指第二次尝试，不能直接推断它有两次均线触碰或必有两段利润。",
    },
    {
        "id": "th-11", "realm": 3, "bundleId": "xau_1d", "kind": "TWENTY_GAP_BARS",
        "want": "success",
        "title": "20 缺口均线回踩：长期强势后的首次 20 EMA 保卫战",
        "subtitle": "现货黄金 20 年日线实盘 · 连续 20 根不碰均线后的机构挂单区",
        "tags": ["三境·数浪", "20GB", "20年日线", "20EMA"],
        "intro": "当一个品种连续超过 20 根 K 线都没有碰过一次 20 EMA，意味着整整一段大趋势里无数机构都没能以“平均价格”买到筹码。因此当价格终于第一次回踩到 20 EMA 时，蓄积已久的限价单往往瞬间涌出。",
        "cpPrompt": "价格连续二十多根 K 线远离 20 EMA 之后，首次深度回踩触及均线，最合乎 PA 概率的预期是？",
        "cpOpts": [
            "第一次回到均线时观察能否守住，再判断有没有条件重测极值",
            "只要碰到 20 EMA 就意味着整轮大趋势彻底终结，立刻反手抄底或做空",
            "均线只是事后画出来的曲线，对真实订单流没有任何参考价值",
        ],
        "cpCorrect": 0,
        "cpFeedback": "连续多根 K 线与均线留有距离，是前段趋势强的证据。第一次触线后如果反向大实体连续收过均线，原来的强势前提会减弱。",
    },
    {
        "id": "th-12", "realm": 3, "bundleId": "btc_15m", "kind": "BREAKOUT_FT_OK",
        "want": "success",
        "title": "真突破的试金石：看懂决定胜负的“跟进 K 线”",
        "subtitle": "比特币 15 分钟实盘 · 为什么高手宁等第二根确认也不抢跑",
        "tags": ["三境·数浪", "突破跟进", "BTC 15m", "测量目标"],
        "intro": "区间里 80% 的突破都会失败，那剩下的 20% 真突破靠什么认出来？答案不在第一根突破 K 线本身有多长，而在紧随其后的“跟进 K 线（Follow-Through）”——能否继续同色实体远离旧箱沿，是真假突破的分水岭。",
        "cpPrompt": "突破前 20 根极值后，紧跟着出现一根收在同侧有利端、实体饱满的跟进 K 线，这意味着什么？",
        "cpOpts": [
            "后续收盘支持突破，可投射等距目标并核对中间阻力",
            "连着两根大实体耗尽了短期推动力，优先看回归突破起点的回补",
            "只要第一根收盘已越过旧极值，跟进 K 线大小本身并不影响判断",
        ],
        "cpCorrect": 0,
        "cpFeedback": "先看收盘是否留在旧边界外，再量起点到终点的价差。目标是观察价格反应的位置，途中可能先遇到更近的阻力或支撑。",
    },

    # Realm 4 · 猎反
    {
        "id": "th-13", "realm": 4, "bundleId": "gbp_5m", "kind": "FAILED_BREAKOUT_TRAP",
        "want": "success",
        "title": "价格越过边界后，为什么又收回区间？",
        "subtitle": "英镑/美元 5 分钟实盘 · 刺穿边界后火速拉回的双边猎杀",
        "tags": ["四境·猎反", "假突破陷阱", "80%法则", "英镑扫荡"],
        "intro": "在外汇与区间盘整里，最常上演的一幕就是“扫荡区间边界再火速收回”。新手看见突破前高/前低兴奋追单，正好接住对手盘的高位限价单；一旦价格拉回区间内，这些追单者就成了推着行情反向奔向区间另一端的燃料。",
        "cpPrompt": "震荡盘面刚刺破近期极值就被一根强反向实体狠狠拉回区间内部，此时最可能的发展方向是？",
        "cpOpts": [
            "价格退回区间，先观察能否持续向中轴推进",
            "价格刚突破过重要边界，回调只是回踩确认，随后仍占优延续突破",
            "影线刺破说明上方/下方存在强阻挡，盘面将收窄为微幅停顿",
        ],
        "cpCorrect": 0,
        "cpFeedback": "突破后收回区间会让追价者承压。若下一根又站回突破方向，失败突破的解释也要撤回。",
    },
    {
        "id": "th-14", "realm": 4, "bundleId": "eth_15m", "kind": "DOUBLE_TOP_BOTTOM",
        "want": "success",
        "title": "双顶双底与二次测试：市场为何很少一次就 V 型掉头？",
        "subtitle": "以太坊 15 分钟实盘 · 从首次遇阻到二次确认的结构演进",
        "tags": ["四境·猎反", "双顶双底", "二次测试", "ETH 15m"],
        "intro": "真正靠得住的反转，很少靠第一脚猜出来。机构习惯让市场再去测试一次前极值（哪怕略高几跳或略低几跳），确认原主导方确实推不动了，再扣动反转扳机。这就是双顶（DT）与双底（DB）成为最高频反转底座的原因。",
        "cpPrompt": "价格第二次回到前期重要极值附近，却再度出现受阻/企稳信号形成双顶或双底，它的结构意义在于？",
        "cpOpts": [
            "旧极值附近出现拒绝，先看颈线能否被有效突破",
            "两脚高低存在几跳误差，无法视作严格对称的双顶或双底",
            "二次测试往往是继续突破前的蓄势回踩，大概率直接创出新极值",
        ],
        "cpCorrect": 0,
        "cpFeedback": "两个极值不必完全等高或等低。第二次测试后的反向推进若仍困在颈线之内，原趋势仍有恢复的可能。",
    },
    {
        "id": "th-15", "realm": 4, "bundleId": "xau_15m", "kind": "WEDGE_THREE_PUSH",
        "want": "success",
        "title": "三推楔形（Wedge）：三次努力耗尽后的方向切换",
        "subtitle": "现货黄金 15 分钟实盘 · 拆解三段推进与斜率衰减",
        "tags": ["四境·猎反", "三推楔形", "动能衰竭", "黄金15m"],
        "intro": "市场像人一样：一鼓作气、再而衰、三而竭。当价格沿着倾斜通道连续做出三次推进（三推楔形），每一次创新高/新低后的回撤都越来越深、推进幅度越来越短时，主导方已经显露疲态，至少十根 K 线两段式反向修正（TBTL）一触即发。",
        "cpPrompt": "连续走出三段推进形成楔形结构并在第三推末端出现反向反转信号，最合理的基准预期是什么？",
        "cpOpts": [
            "先把三推当成回调警报，观察反向能否走出两段",
            "只要三推形态收出反向信号 K，即可直接押注长期单边大反转",
            "连续三次创新极值证明主导动能依然稳健，回调后仍优先顺推",
        ],
        "cpCorrect": 0,
        "cpFeedback": "三推既能出现在趋势末端，也能组成顺势旗形。十根两段是观察修正持续性的经验尺度，不能从第三推直接推断幅度。",
    },
    {
        "id": "th-16", "realm": 4, "bundleId": "spx_15m", "kind": "MTR_SETUP",
        "want": "success",
        "title": "主要趋势反转（MTR）：先破线，再等二次测试的完整剧本",
        "subtitle": "标普 500 15 分钟实盘 · 反转交易里赔率与胜算的黄金平衡",
        "tags": ["四境·猎反", "MTR反转", "趋势线破位", "标普15m"],
        "intro": "绝大多数新手死在“第一次摸顶抄底”，而职业 PA 交易者耐心等的是 MTR（主要趋势反转）：第一步必须先看见强动能打破原趋势线，第二步等原趋势反扑二次测试前极值却无力延续，才在二次测试点顺新动能切入。",
        "cpPrompt": "在原趋势线已被清晰突破后，价格回测前极值附近（形成更高低点或更低高点）并再次给出反向信号，这就是 MTR。它的交易者方程特点是？",
        "cpOpts": [
            "先核对破线和再测试，再按实际空间估计试错代价",
            "趋势线破位配合二次测试已是高胜率信号，即便窄目标也占优",
            "反转初期空间难料，先落袋半倍风险剥头皮比留仓等波段稳健",
        ],
        "cpCorrect": 0,
        "cpFeedback": "假设平均赢 2R、平均亏 1R、胜率 40%，毛期望为 0.2R。若只能兑现 1R，毛期望降到负 0.2R。两种都是假设，不能用形态名称代入胜率。",
    },

    # Realm 5 · 透视（PA × ICT 实证对照）
    {
        "id": "th-17", "realm": 5, "bundleId": "gbp_5m", "kind": "ICT_LIQUIDITY_SWEEP",
        "want": "success",
        "title": "扫过前高或前低后，怎样判断突破失败？",
        "subtitle": "英镑/美元 5 分钟实盘 · 去魅 ICT 术语，直击订单簿真相",
        "tags": ["五境·透视", "流动性扫荡", "PA×ICT对照", "订单簿"],
        "intro": "ICT 学员常惊叹“主力精准扫了前高/前低流动性（Liquidity Sweep）再反转”，其实 Al Brooks 二十年前就给它起过朴素的名字：失败突破（Failed Breakout）与止损池测试。去掉神秘色彩，看清盘面物理机制，两套体系瞬间贯通。",
        "cpPrompt": "价格刺穿前期波段高/低点触发密集止损单后迅速收回原区间内部，从 PA 与 ICT 共同视角看，最关键的确认是什么？",
        "cpOpts": [
            "观察刺穿后能否收回，再找反向实体和持续跟进",
            "只要极值外侧已被触及，流动性目标达成便标志着结构立刻反转",
            "影线刺穿属于随机波动噪声，与场内止损分布没有结构上的联系",
        ],
        "cpCorrect": 0,
        "cpFeedback": "扫过极值只说明那个价位成交过。收回和后续反向延伸支持失败突破的解读，无法从图上确认谁主动扫了止损。",
    },
    {
        "id": "th-18", "realm": 5, "bundleId": "ndx_5m", "kind": "ICT_FVG_RETEST",
        "want": "success",
        "title": "FVG 回测与测量缺口有哪些区别？",
        "subtitle": "纳指 100 5 分钟实盘 · 辨析真正有价值的强位移失衡区",
        "tags": ["五境·透视", "FVG缺口", "测量缺口", "纳指5m"],
        "intro": "很多初学者满屏画满几百个 FVG 格子，却发现大多数根本守不住。其实只有诞生于强位移脉冲中、第 1 根与第 3 根影线互不触碰的真空区（正是 Brooks 的微型测量缺口），在价格回踩测试并守住外沿时，才具备真实的顺势支撑/阻挡价值。",
        "cpPrompt": "价格回踩到前期强位移留下的 FVG 缺口区域并重新收出顺势实体，为什么这里常出现 PA 与 ICT 的强共振？",
        "cpOpts": [
            "回测守住是延续线索，能否作测量缺口需要另外验证",
            "只要出现三 K 不重叠区间，就足以构成独立的顺势强支撑依据",
            "价格一旦进入缺口范围，说明原始失衡已被填平，原有推力即告失效",
        ],
        "cpCorrect": 0,
        "cpFeedback": "三根 K 线的局部不重叠定义了 FVG。要拿它做等距推演，还需明确趋势起点、突破位置和测量依据。",
    },
    {
        "id": "th-19", "realm": 5, "bundleId": "btc_1h", "kind": "ICT_MSS_DISPLACEMENT",
        "want": "success",
        "title": "位移突破结构后，Always In 方向变了吗？",
        "subtitle": "比特币 1 小时实盘 · 为什么没有强实体的结构突破不算数？",
        "tags": ["五境·透视", "位移MSS", "Always In", "BTC 1H"],
        "intro": "在 ICT 语境里，只有一根长实体、低重叠的“位移 K 线（Displacement）”击穿关键波段点，才叫真正的市场结构转变（MSS）。换回 Al Brooks 的话，这恰好就是强趋势 K 线打破波段结构、驱动 Always In 翻面的那一刻。",
        "cpPrompt": "同样是突破前期波段极值，为什么“强实体收盘远离（位移 + MSS）”比“细长影线勉强刺破”分量重得多？",
        "cpOpts": [
            "收盘越过波段点提供初步证据，等下一根检验突破质量",
            "决定性影线刺穿与实体收盘穿透在本质上表达同样强度的供需变化",
            "一旦单根突破了前摆动极值，右侧就不再需要二次回测验证结构",
        ],
        "cpCorrect": 0,
        "cpFeedback": "强收盘比单纯刺穿提供更多信息，但结构被突破后仍可能立刻失败。被迫持仓的方向还要综合前面的趋势和反向压力。",
    },
    {
        "id": "th-20", "realm": 5, "bundleId": "btc_1d", "kind": "CLIMAX_EXHAUSTION",
        "want": "any",
        "title": "高潮加速与衰竭：当最肥大的 K 线反而是盛极而衰的警钟",
        "subtitle": "比特币历史日线实盘 · 识破牛熊末端的抛物线陷阱",
        "tags": ["五境·透视", "高潮衰竭", "历史日线", "情绪极值"],
        "intro": "最反直觉却也最珍贵的一堂 PA 课：在一段已经走了二三十根 K 线的漫长趋势末端，突然爆出全场最大、最震撼的加速巨棒，新手热泪盈眶冲进去追单，老手却开始逐步收紧止损——因为那往往是最后一批踏空者的集中投降（Exhaustion Climax）。",
        "cpPrompt": "在持续运行很久的单边大浪末端，突然拉出远超平均振幅的加速巨棒（高潮），最清醒的认知是？",
        "cpOpts": [
            "趋势末端追价的风险上升，先观察停顿或修正",
            "全天最大实体说明机构买/卖力仍在爆发，后续仍看同向大空间延伸",
            "高潮大棒出现后常伴随直接对称的反向剧烈拉回，宜提前反向入场",
        ],
        "cpCorrect": 0,
        "cpFeedback": "大实体离均线很远时，比较剩余空间与结构止损。高潮之后可以横盘，也可以再冲一段，逆向入场还需要独立信号。",
    },

    # Realm 6 · 方程
    {
        "id": "th-21", "realm": 6, "bundleId": "spx_5m", "kind": "OPENING_MAGNET_TEST",
        "want": "any",
        "title": "昨日高低点磁力效应：开盘后价格为何总爱先去碰它？",
        "subtitle": "标普 500 5 分钟实盘 · 昨日极值（PDH/PDL）的双重角色",
        "tags": ["六境·方程", "昨日高低磁力", "真空测试", "标普5m"],
        "intro": "无论你是 Brooks 派还是 ICT 派，每天开盘前最值得留在图上的两条水平线都是昨日高点（PDH）与昨日低点（PDL）。当价格逼近它们时，常因真空效应加速吸过去；真正决定后续方向的，是碰线之后那两根 K 线的表态。",
        "cpPrompt": "日内价格快速奔向昨日高点或昨日低点并触及该水平线时，正确的盘面解读方式是？",
        "cpOpts": [
            "先把昨日高低当作观察位置，等触线后的收盘与再测试",
            "昨日极值构成天然隔夜压制/托底，首次抵达通常适合逆边高抛低吸",
            "触及隔夜重要高/低点后触发止损盘，常顺着刺破方向直推而过",
        ],
        "cpCorrect": 0,
        "cpFeedback": "同一价位既能吸引价格靠近，也可能被突破。比较触线后的收盘位置、下一次测试的深度和回到区间内的速度。",
    },
    {
        "id": "th-22", "realm": 6, "bundleId": "xau_1h", "kind": "TRENDLINE_BREAK",
        "want": "any",
        "title": "趋势线破位不等于立刻反转：拿稳反转的第一张门票",
        "subtitle": "现货黄金 1 小时实盘 · 理解破线后的惯性回测与耐心",
        "tags": ["六境·方程", "趋势线破位", "反转前置", "黄金1H"],
        "intro": "很多交易者一旦画好趋势线、看到价格收盘跌破就冲动反手，结果被原趋势最后一次回测前高/前低直接扫掉。在 Brooks 的规则里，趋势线有效破位只是反转的第一张入场券——它告诉你“原趋势不再无懈可击”，但真正舒服的出手点常在随后的二次测试。",
        "cpPrompt": "一条运行许久的趋势线首次被实体有效打破，此刻最务实的盘面期待是什么？",
        "cpOpts": [
            "趋势线突破是预警，观察原趋势是否再测试旧极值",
            "趋势线既已被实体击穿，通常直接走向对侧边界而不必再回测旧极值",
            "单一趋势线属于主观画线，突破并不影响原本紧密通道的顺势逻辑",
        ],
        "cpCorrect": 0,
        "cpFeedback": "破线说明原斜率受损。若旧方向再次推进却无法延续，才有更多理由考虑主要趋势反转。若突破旧极值并获跟进，则需重新评估。",
    },
    {
        "id": "th-23", "realm": 6, "bundleId": "eur_5m", "kind": "BREAKOUT_FT_WEAK",
        "want": "any",
        "title": "突破后无跟进的警报：什么时候必须果断怀疑原有前提？",
        "subtitle": "欧元/美元 5 分钟实盘 · 从满怀期待到冷静识别失望 K 线",
        "tags": ["六境·方程", "无跟进警报", "前提管理", "交易心理"],
        "intro": "交易者方程是动态的。当你看到一根漂亮的突破 K 线，本期待行情一飞冲天，结果下一根却缩成反向阴线或长影十字星——Brooks 把它叫作“令人失望的跟进（Disappointing Follow-Through）”。读懂这根失望 K 线，是保护自己免于深套的护身符。",
        "cpPrompt": "强突破 K 线刚收完，紧接着的跟进 K 线却软弱无力甚至反向吞没大半实体，盘面发出了什么信号？",
        "cpOpts": [
            "原突破依据变弱，降低对延伸幅度的预期并检查失效位",
            "回撤只要尚未收破突破起点，仍属大周期多头/空头的常规震仓整理",
            "跟进不佳反而积蓄了更强张力，下一波突破的爆发幅面通常会更大",
        ],
        "cpCorrect": 0,
        "cpFeedback": "跟进弱与反向突破是两件事。先管好原来的风险。价格若仍留在旧边界外，还可能只是在做突破回调。",
    },
    {
        "id": "th-24", "realm": 6, "bundleId": "spx_1d", "kind": "EMA_GAP_BAR",
        "want": "any",
        "title": "均线缺口 K 线与终极周期：从强势通道到最后一次极值测试",
        "subtitle": "标普 500 20 年日线实盘 · 综合检阅六境价格行为全景",
        "tags": ["六境·方程", "均线缺口K", "20年日线", "综合收官"],
        "intro": "在趋势运行到中后期，首次出现整根 K 线完全落到 20 EMA 另一侧（实体与影线都不再触碰均线），叫做均线缺口 K 线（EMA Gap Bar）。它往往预示原趋势的最后一次测试即将到来——用这场标普 20 年真实日线，为你的六境实盘剧场画上厚重句点。",
        "cpPrompt": "漫长趋势中首次出现整根完全脱离到 20 EMA 另一侧的均线缺口 K 线，Brooks 对它最经典的综合判断是？",
        "cpOpts": [
            "首次整根越过均线说明反压增强，观察旧极值附近的再测试",
            "只要随后能重新站回均线同侧，说明前段趋势仍处于加速中段",
            "均线贴近程度容易滞后于实时走势，单根脱离无需过度改变偏好",
        ],
        "cpCorrect": 0,
        "cpFeedback": "先区分触及均线、收盘穿越均线、整根离开均线三种程度。反压增强后，原趋势仍可能再测极值，后续才决定这次回调是否演成反转。",
    },
]


def build_theaters(used_ranges: set[tuple[str, int]]) -> list[dict[str, Any]]:
    episodes: list[dict[str, Any]] = []
    for idx, spec in enumerate(THEATER_SPECS, start=1):
        bundle = load_market(spec["bundleId"])
        meta = bundle["meta"]
        found = pick_best_event(
            bundle,
            spec["kind"],
            used_ranges,
            pre_bars=30,
            post_bars=18,
            want_outcome=spec["want"],
        )
        if not found:
            found = pick_best_event(
                bundle,
                spec["kind"],
                used_ranges,
                pre_bars=28,
                post_bars=18,
                want_outcome="any",
            )
        if not found:
            # Fallback to another timeframe of same symbol or spx_5m
            for fb in ("spx_5m", "xau_15m", "btc_1h", "ndx_15m"):
                fb_bundle = load_market(fb)
                found = pick_best_event(fb_bundle, spec["kind"], used_ranges, 28, 18, "any")
                if found:
                    bundle = fb_bundle
                    meta = bundle["meta"]
                    break
        if not found:
            raise RuntimeError(f"Could not mine real-market segment for {spec['id']} ({spec['kind']})")

        ev, aft = found
        ci = ev["confirmIdx"]
        pre_n = 30
        post_n = 18
        start = ci - pre_n
        end = ci + post_n
        ohlc, ema = extract_slice(bundle, start, end)
        focus_1b = pre_n + 1  # 1-based index of the key event bar inside `ohlc`
        total_n = len(ohlc)
        side = ev["side"] if ev["side"] != 0 else (1 if ohlc[focus_1b - 1][3] >= ohlc[focus_1b - 1][0] else -1)
        tone = "ict" if spec["realm"] == 5 else ("bull" if side > 0 else "bear")
        ev_hi, ev_lo = ohlc[focus_1b - 1][1:3]
        dp = meta["digits"]
        act1_end = max(14, focus_1b - 12)
        act2_end = max(act1_end + 4, focus_1b - 3)
        act3_end = min(total_n - 5, focus_1b + 7)
        ctx_hi = max(x[1] for x in ohlc[:act1_end])
        ctx_lo = min(x[2] for x in ohlc[:act1_end])
        init_n = act3_end - focus_1b
        act3_title, act3_narr = describe_path(bundle["bars"], ci, init_n)
        act4_title, act4_narr = describe_path(bundle["bars"], ci, post_n)
        aftermath = evaluate_aftermath(bundle["bars"], ci, side, post_n)
        act5_review = compose_structural_review(ev, aftermath, post_n)
        pivot = ev["barIdx"] - start + 1
        act4_marks = [
            {"t": "tag", "i": pivot, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
            {"t": "hline", "p": ohlc[focus_1b - 1][3], "from": focus_1b, "to": total_n, "label": "确认棒收盘", "tone": "muted", "dash": True},
        ]

        cp_rot = (idx * 2 + stable_hash_int(spec["id"])) % 3
        cp_order = [(0 + cp_rot) % 3, (1 + cp_rot) % 3, (2 + cp_rot) % 3]
        cp_opts_shuffled = [spec["cpOpts"][k] for k in cp_order]
        cp_correct_shuffled = cp_order.index(spec["cpCorrect"])

        acts = [
            {
                "endBar": act1_end,
                "stageTag": "第一幕 · 背景定调",
                "title": f"先读左半屏：{meta['displayName']} 的前期走势及价格与 20 EMA 的位置关系",
                "narration": (
                    f"镜头切入 {meta['displayName']} 真实盘面（{fmt_date_range(bundle['bars']['t'], start, end, meta['tfMinutes'])}）。"
                    f"先读左半屏的背景结构：观察价格与 20 EMA 的相对位置、K 线重叠度与波段边界，再等待关键转折信号。"
                ),
                "keyInsight": "先判背景结构（趋势 / 通道 / 区间），再评估信号 K 线。",
                "marks": [
                    {"t": "hline", "p": round(ctx_hi, dp), "from": 1, "to": act1_end, "label": "前期波段高点", "tone": "muted", "dash": True},
                    {"t": "hline", "p": round(ctx_lo, dp), "from": 1, "to": act1_end, "label": "前期波段低点", "tone": "muted", "dash": True, "labelBelow": True},
                ],
            },
            {
                "endBar": act2_end,
                "stageTag": "第二幕 · 矛盾蓄积",
                "title": "价格在区间里的什么位置？",
                "narration": (
                    "以第一幕的高低点为参照。如果价格越过边界，数一数有几根能收在外侧。如果仍在区间内，估算到另一侧还有多远。"
                ),
                "keyInsight": "高赔率结构多诞生于多空矛盾集中的边界，而非区间中轴。",
                "marks": [
                    {"t": "zone", "from": max(1, act2_end - 5), "to": act2_end, "tone": "accent"},
                    {"t": "hline", "p": round(ctx_hi, dp), "from": 1, "to": act2_end, "label": "上方参考边界", "tone": "muted", "dash": True},
                    {"t": "hline", "p": round(ctx_lo, dp), "from": 1, "to": act2_end, "label": "下方参考边界", "tone": "muted", "dash": True, "labelBelow": True},
                ],
            },
            {
                "endBar": focus_1b,
                "stageTag": "第三幕 · 定格抉择",
                "title": f"停在第 {focus_1b} 根，给出你的判断",
                "narration": describe_bar(bundle["bars"], ci) + "。比较前两根，哪一方获得了跟进？",
                "keyInsight": "说出一个能改变你判断的价格，再选择答案。",
                "marks": [{"t": "hline", "p": ohlc[focus_1b - 1][3], "from": focus_1b - 4, "to": focus_1b, "label": "参考收盘价", "tone": "muted", "dash": True}],
                "checkpoint": {
                    "prompt": spec["cpPrompt"],
                    "options": cp_opts_shuffled,
                    "correctIdx": cp_correct_shuffled,
                    "feedback": timing(ev, start) + spec["cpFeedback"],
                },
            },
            {
                "endBar": act3_end,
                "stageTag": "第四幕 · 实盘展开",
                "title": f"前 {init_n} 根初步跟进 · {act3_title}",
                "narration": act3_narr + "\n重点核对触发后最初数根：是否出现同向收盘远离边界，还是立刻回撤吞没信号？",
                "keyInsight": "初段跟进验证市场是否立即认同方向，是判断真突破还是区间拉锯的第一道试纸。",
                "marks": [
                    {"t": "tag", "i": pivot, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                    {"t": "hline", "p": round(ev_hi if side > 0 else ev_lo, dp), "from": focus_1b, "to": act3_end, "label": "触发线", "tone": "accent", "dash": True},
                ],
            },
            {
                "endBar": total_n,
                "stageTag": "第五幕 · 全景复盘",
                "title": f"{post_n} 根完整复盘 · {act4_title}",
                "narration": f"{act4_narr}\n\n{act5_review}",
                "keyInsight": timing(ev, start) + "注：本场为按教学代表性挑选的历史片段，单个案例仅演示结构演变逻辑，不能直接估算长期胜率。",
                "marks": act4_marks,
            },
        ]

        episodes.append({
            "id": spec["id"],
            "episodeNo": idx,
            "realm": spec["realm"],
            "coreId": ev["coreId"],
            "chapterId": EVENT_CHAPTER_MAP[spec["kind"]][0],
            "bundleId": meta["id"],
            "symbolLabel": meta["displayName"],
            "dateLabel": fmt_date_range(bundle["bars"]["t"], start, end, meta["tfMinutes"]),
            "digits": dp,
            "title": spec["title"],
            "subtitle": spec["subtitle"],
            "introBrief": spec["intro"],
            "tags": spec["tags"],
            "bars": ohlc,
            "ema20": ema,
            "acts": acts,
            "epilogue": f"本场真实战例取材于 {meta['displayName']}（{fmt_date_range(bundle['bars']['t'], start, end, meta['tfMinutes'])}），按后续表现选取，供观察「{ev['shortLabel']}」的形成与后续变化。",
        })
    return episodes


# =============================================================================
# 2. BUILD 160+ PURE-CHINESE REAL-MARKET BLIND REPLAY DRILLS & 78+ CLICK HUNTER DRILLS
# =============================================================================

# Carefully calibrated poker-faced Brooks templates per PAEventKind (zero strawmen, equal length!)
BLIND_TEMPLATES: dict[str, dict[str, Any]] = {
    "STRONG_TREND_BAR": {
        "prompt": "结合左侧结构与 20 EMA，刚收完的最后一根饱满实体 K 线，此刻最合理的盘面定性是？",
        "bull": [
            "多头展现明确紧迫感，优先顺多观察跟进或浅回调机会",
            "阳线实体拉升过快，更像短线真空冲刺、易立刻回吐",
            "大实体代表多空筹码已充分换手，短线大概率转入窄幅横盘",
        ],
        "bear": [
            "空头展现明确紧迫感，优先顺空观察跟进或浅反弹机会",
            "阴线实体下探过快，更像短线真空急跌、易立刻反抽",
            "大实体代表多空筹码已充分换手，短线大概率转入窄幅横盘",
        ],
        "takeaway": "大实体、小反影、收在极值端的趋势 K 线，是主导方急迫成交的直接脚印。",
    },
    "REVERSAL_BAR": {
        "prompt": "经历前期推进后，当前 K 线拉出清晰拒斥影线并反色收盘。结合左侧背景，如何定性这根 K 线？",
        "bull": [
            "具备良好多头反转雏形，核对背景并等次根站过信号高点",
            "影线虽长但背景仍偏空，只宜视作下跌中继的短暂喘息",
            "买盘一次性释放完毕，直接以市价提前进场优于等突破确认",
        ],
        "bear": [
            "具备良好空头反转雏形，核对背景并等次根跌破信号低点",
            "影线虽长但背景仍偏多，只宜视作上涨中继的短暂喘息",
            "卖压一次性释放完毕，直接以市价提前进场优于等跌破确认",
        ],
        "takeaway": "反转 K 线必须配“有势可反的背景 + 关键位置 + 后续确认”，缺一不可。",
    },
    "TWO_BAR_REVERSAL": {
        "prompt": "最后两根 K 线一阴一阳、体量相当、将前一根强势实体反包。它表达的盘面心理更贴近？",
        "bull": [
            "双 K 多头反转：追空盘迅速浮亏，短期动量已切向多方",
            "两根反向大实体互相抵消，多空进入均衡窄幅收敛阶段",
            "前一根大阴线仍占主导，第二根阳线多属空头回补假反抽",
        ],
        "bear": [
            "双 K 空头反转：追多盘迅速浮亏，短期动量已切向空方",
            "两根反向大实体互相抵消，多空进入均衡窄幅收敛阶段",
            "前一根大阳线仍占主导，第二根阴线多属多头获利浅回撤",
        ],
        "takeaway": "把相邻两根反向大棒合并来看，就是更高一档时间框架里的单根强反转 K 线。",
    },
    "II_IOI_MODE": {
        "prompt": "右侧末端连续出现缩幅内包结构（ii / ioi），波动率骤然收敛。此刻最稳妥的读盘姿态是？",
        "bull": [
            "视作突破模式：不提前猜边，等哪一侧先收实体脱离窄箱",
            "顺势结构尚未被打破，不等破位在窄箱内部提前顺势布局",
            "波幅骤缩代表原趋势动能衰减，优先提前准备反向波段",
        ],
        "bear": [
            "视作突破模式：不提前猜边，等哪一侧先收实体脱离窄箱",
            "顺势结构尚未被打破，不等破位在窄箱内部提前顺势布局",
            "波幅骤缩代表原趋势动能衰减，优先提前准备反向波段",
        ],
        "takeaway": "ii / ioi 是小周期的收敛三角形，胜在风险边界极窄，顺势突破成功率更高。",
    },
    "OUTSIDE_BAR": {
        "prompt": "最后一根外包 K 线同时吃掉前一根的高低点，双边止损瞬间被扫。结合收盘，最合理的评估是？",
        "bull": [
            "双边洗盘后收在上方有利端，多头短占优但须防宽幅拉锯",
            "外包吞没说明单边主升已确立，止损可紧凑放在实体中点",
            "双边扫损代表盘面进入无序杂讯，收盘强弱失去参考意义",
        ],
        "bear": [
            "双边洗盘后收在下方有利端，空头短占优但须防宽幅拉锯",
            "外包吞没说明单边主跌已确立，止损可紧凑放在实体中点",
            "双边扫损代表盘面进入无序杂讯，收盘强弱失去参考意义",
        ],
        "takeaway": "外包 K 线本质是一根放大的震荡区间，收盘靠近哪一端，哪一方就刚赢下这回合。",
    },
    "ALWAYS_IN_FLIP": {
        "prompt": "结合左侧走势、20 EMA 与刚收完的强实体推进，当前盘面的 Always In 状态更贴近？",
        "bull": [
            "Always In 翻转看多，空头暂停，优先找顺多回调或二次买点",
            "左侧仍处大空头主导，本次上冲只宜按反弹高点反手做空",
            "单根突破尚不足以改变均衡，当前仍以区间中轴震荡定性",
        ],
        "bear": [
            "Always In 翻转看空，多头暂停，优先找顺空反弹或二次卖点",
            "左侧仍处大多头主导，本次下砸只宜按回踩低点反手做多",
            "单根突破尚不足以改变均衡，当前仍以区间中轴震荡定性",
        ],
        "takeaway": "Always In 不是预测未来，而是诚实回答：此刻若必须持仓，哪边胜算更扎实。",
    },
    "SPIKE_LAUNCH": {
        "prompt": "连续三根同色强趋势 K 线脱颖而出、几乎没有重叠。按市场周期演化，接下来更常见的是？",
        "bull": [
            "强脉冲后多过渡为多头通道，浅回调优先顺多不急于摸顶",
            "连续三根大阳线已透支短线买盘，高概率立刻 V 型回吐起点",
            "强脉冲后极少出现明显回调，应顺势直接市价追高不等待",
        ],
        "bear": [
            "强脉冲后多过渡为空头通道，浅反弹优先顺空不急于抄底",
            "连续三根大阴线已透支短线卖压，高概率立刻 V 型反抽起点",
            "强脉冲后极少出现明显反弹，应顺势直接市价追空不等待",
        ],
        "takeaway": "强脉冲（Spike）之后最常接的是同向通道（Channel），而非立刻 V 型反转。",
    },
    "MICRO_CHANNEL_BREAK": {
        "prompt": "一段连续数根不破前极值的微型通道刚刚迎来首次破位回调，按 Brooks 规律更常见的演变是？",
        "bull": [
            "强单边里的首次浅回调，大概率吸引买盘接力再测前高",
            "微型通道一旦被破即意味着波段见顶，优先转为顺空波段",
            "惯性被打破后多半直接陷入长期窄幅横盘，难再测试极值",
        ],
        "bear": [
            "强单边里的首次浅反弹，大概率吸引卖盘压制再测前低",
            "微型通道一旦被破即意味着波段见底，优先转为顺多波段",
            "惯性被打破后多半直接陷入长期窄幅横盘，难再测试极值",
        ],
        "takeaway": "微型通道展现极度紧迫感，首次破位多半只是踏空资金等待已久的顺势上车窗。",
    },
    "TIGHT_TR_BARBWIRE": {
        "prompt": "右侧多根 K 线高度重叠、十字星密集、20 EMA 几乎走平穿行其中。此刻更务实的应对是？",
        "bull": [
            "紧密区间/铁丝网：主动观望，不在中轴用止损单追突破",
            "高重叠代表能量正在高度蓄积，宜用止损单双向埋伏追破",
            "均线走平提供极佳支撑参考，直接贴近中轴反复顺势加仓",
        ],
        "bear": [
            "紧密区间/铁丝网：主动观望，不在中轴用止损单追突破",
            "高重叠代表能量正在高度蓄积，宜用止损单双向埋伏追破",
            "均线走平提供极佳阻力参考，直接贴近中轴反复顺势加仓",
        ],
        "takeaway": "在铁丝网里克制住不动手，本身就是胜率最高的一笔好交易。",
    },
    "H1_L1_PB": {
        "prompt": "强顺势背景中走出短暂回调后，当前 K 线首次恢复越过前一根极值。如何评估这记触发？",
        "bull": [
            "强趋势一段浅回恢复（H1），顺势动能有望直接重启推进",
            "仅一段回调整理尚不充分，应一律放弃并硬等第二段（H2）",
            "高位首次停顿后上破多属末班诱多，宜在极值上方反手看空",
        ],
        "bear": [
            "强趋势一段浅反恢复（L1），顺势动能有望直接重启下行",
            "仅一段反弹整理尚不充分，应一律放弃并硬等第二段（L2）",
            "低位首次停顿后下破多属末班诱空，宜在极值下方反手看多",
        ],
        "takeaway": "在强劲单边里，许多回调根本走不出 ABC 第二腿，H1 / L1 即直接恢复。",
    },
    "H2_L2_PB": {
        "prompt": "顺势趋势中经历两段回调回到 20 EMA 附近，当前 K 线触发第二次恢复。此刻最贴切的定性是？",
        "bull": [
            "经典 H2 双腿牛旗触发：逆势两击未果，顺势结构扎实",
            "回调走出两段说明多头动量减弱，宜按下降通道顺势看空",
            "价格回到 20 EMA 附近表明趋势失去斜率，应按震荡观望",
        ],
        "bear": [
            "经典 L2 双腿熊旗触发：逆势两击未果，顺势结构扎实",
            "反弹走出两段说明空头动量减弱，宜按上升通道顺势看多",
            "价格回到 20 EMA 附近表明趋势失去斜率，应按震荡观望",
        ],
        "takeaway": "H2 / L2 本质是小周期的双底牛旗或双顶熊旗，是 Brooks 体系最经典的顺势节奏。",
    },
    "TWENTY_GAP_BARS": {
        "prompt": "价格此前连续二十余根远离 20 EMA，此刻终于首次回踩触碰均线。市场最常出现什么反应？",
        "bull": [
            "首次回测均线，观察是否出现买盘承接并尝试再测前高",
            "长期离均线后首次回碰常标志多头终结，宜直接顺势转空",
            "首次碰均线后通常会直接跌穿 20 EMA 进入漫长深度回调",
        ],
        "bear": [
            "首次反弹到均线，观察是否遇到卖压并尝试再测前低",
            "长期离均线后首次回碰常标志空头终结，宜直接顺势转多",
            "首次碰均线后通常会直接涨穿 20 EMA 进入漫长深度反弹",
        ],
        "takeaway": "连续 20 根不碰均线的强趋势，首次回踩 20 EMA（20GB）往往引来强劲顺势防守。",
    },
    "EMA_GAP_BAR": {
        "prompt": "长趋势中首次出现整根完全脱离在 20 EMA 另一侧的 K 线（MAG）。它发出的深层信号是？",
        "bull": [
            "多头首次整根落于均线下方：常先反抽测前高，但已亮起老化预警",
            "深幅回踩彻底清洗了浮筹，多头随后将比前半段更陡峭地加速",
            "整根落于均线下方意味着大空头确立，不再会出现对前高的反抽",
        ],
        "bear": [
            "空头首次整根站上均线上方：常先回探测前低，但已亮起老化预警",
            "深幅反弹彻底清洗了浮筹，空头随后将比前半段更陡峭地加速",
            "整根站上均线上方意味着大多头确立，不再会出现对前低的回探",
        ],
        "takeaway": "均线缺口 K 线常是原趋势迈向最后一次极值测试、酝酿 MTR 反转的重要前奏。",
    },
    "BREAKOUT_FT_OK": {
        "prompt": "刚突破前期 20 根极值后，紧跟着这根跟进 K 线继续向同侧推进。此时评估最恰当的是？",
        "bull": [
            "突破获有效跟进确认，迈向等距运动目标的概率显著抬升",
            "连续两根阳线远离箱体，短线已透支买盘宜立刻逢高反看",
            "尚未回踩 20 EMA 确认支撑，目前仍只能归类为未验证突破",
        ],
        "bear": [
            "突破获有效跟进确认，迈向等距运动目标的概率显著抬升",
            "连续两根阴线远离箱体，短线已透支卖压宜立刻逢低反看",
            "尚未反抽 20 EMA 确认阻力，目前仍只能归类为未验证突破",
        ],
        "takeaway": "真假突破的分水岭不在第一根，而在第二根能否收出令人信服的同向跟进。",
    },
    "BREAKOUT_FT_WEAK": {
        "prompt": "前一根刚冲出近期极值，但紧接着这根跟进 K 线收弱或明显回吐。此刻该如何修正判断？",
        "bull": [
            "弱跟进发出警报：假突破概率上升，应收敛单边延续预期",
            "短暂停顿属于强势洗盘蓄力，宜趁回吐直接在突破口加码追多",
            "只要第一根突破实体足够饱满，第二根收弱并不影响延续概率",
        ],
        "bear": [
            "弱跟进发出警报：假突破概率上升，应收敛单边延续预期",
            "短暂停顿属于强势洗盘蓄力，宜趁反抽直接在突破口加码追空",
            "只要第一根突破实体足够饱满，第二根收弱并不影响延续概率",
        ],
        "takeaway": "缺乏跟进的突破是区间 80% 失败律最直接的预警信号，切忌执念扛单。",
    },
    "MEASURING_GAP": {
        "prompt": "强位移推进中，当前 K 线与前两根之间留出实体与影线不重叠的缺口。它的实盘意义是？",
        "bull": [
            "多头测量缺口：既作顺势支撑带，也常位于推升波段中点",
            "盘面留出跳空真空容易立刻回补，宜先反手做空博取填补",
            "缺口说明成交深度变薄，随后高概率转入无序窄幅横盘",
        ],
        "bear": [
            "空头测量缺口：既作顺势阻力带，也常位于下杀波段中点",
            "盘面留出跳空真空容易立刻回补，宜先反手做多博取填补",
            "缺口说明成交深度变薄，随后高概率转入无序窄幅横盘",
        ],
        "takeaway": "未回补的强位移测量缺口往往位于波段中段，把起涨到缺口的距离向上/下投影即得参考目标。",
    },
    "FAILED_BREAKOUT_TRAP": {
        "prompt": "价格刚刺穿前期明显极值，紧接着就被强反向实体拉回区间内部。此刻盘面博弈的关键在于？",
        "bull": [
            "追空盘瞬间被套：止损回补叠加大买盘，易反攻区间另一端",
            "破低动作已验证卖压充足，反拉只是再次提供顺空进场机会",
            "双向波动说明多空达成平衡，价格将停在区间下沿反复磨盘",
        ],
        "bear": [
            "追多盘瞬间被套：止损离场叠加大卖盘，易回落区间另一端",
            "破高动作已验证买盘充足，回落只是再次提供顺多进场机会",
            "双向波动说明多空达成平衡，价格将停在区间上沿反复磨盘",
        ],
        "takeaway": "每根假突破收回 K 线的背后，都是一群刚成交就浮亏、急着反向平仓的套牢交易者。",
    },
    "DOUBLE_TOP_BOTTOM": {
        "prompt": "价格第二次测试前期重要波段极值并再度企稳/受阻。按 Brooks 思路，这组二次测试的价值在于？",
        "bull": [
            "双底二次测试确认买盘承接，若站稳颈线有望走出清晰反弹",
            "两次下探同一低位说明买方承接消耗殆尽，更易向下破位",
            "两脚价位并未精确对齐同一刻度，因此不构成有效双底结构",
        ],
        "bear": [
            "双顶二次测试确认卖压有效，若跌破颈线有望走出清晰回落",
            "两次上攻同一高位说明卖方抛压消耗殆尽，更易向上破位",
            "两峰价位并未精确对齐同一刻度，因此不构成有效双顶结构",
        ],
        "takeaway": "双顶/双底是市场用两次试探给出的“否决票”，比单脚猜顶底可靠得多。",
    },
    "WEDGE_THREE_PUSH": {
        "prompt": "价格连续走出三次同向推进，第三推末端延伸收敛。此刻最务实的基准预期是？",
        "bull": [
            "三推楔形底有望触发两段反弹修正（TBTL），先看均线与起点",
            "连续三推创新低印证空头趋势稳固，宜趁第三推顺势追空",
            "三推完成即确立大周期反转，可直接看涨远超楔形起点数倍",
        ],
        "bear": [
            "三推楔形顶有望触发两段回调修正（TBTL），先看均线与起点",
            "连续三推创新高印证多头趋势稳固，宜趁第三推顺势追多",
            "三推完成即确立大周期反转，可直接看跌远超楔形起点数倍",
        ],
        "takeaway": "三推竭力之后，市场高概率先走出约 10 根、两段式的反向呼吸修复（TBTL）。",
    },
    "CLIMAX_EXHAUSTION": {
        "prompt": "趋势运行多时远离均线后，突然爆出异常巨幅实体加速棒。此时如何权衡盈亏比与风险？",
        "bull": [
            "警惕买入高潮衰竭：不宜追高，留意暂停与 TBTL 两段回踩",
            "实体放大说明主升浪刚刚进入加速段，宜顺势市价追多",
            "高潮出现后应不等反向收盘，立刻在最高点挂限价单裸空",
        ],
        "bear": [
            "警惕卖出高潮衰竭：不宜杀跌，留意暂停与 TBTL 两段反弹",
            "实体放大说明主跌浪刚刚进入加速段，宜顺势市价追空",
            "高潮出现后应不等反向收盘，立刻在最低点挂限价单裸多",
        ],
        "takeaway": "高潮提醒你“别坐末班车”，是否转折仍需等待暂停 K 线与反向突破确认。",
    },
    "TRENDLINE_BREAK": {
        "prompt": "运行已久的趋势线刚刚被有效收盘突破，按照 Brooks 的反转节奏，下一步最常见的剧本是？",
        "bull": [
            "破线只是反转门票，多半还会回测旧低做二次确认（MTR）",
            "单次破线不足以动摇空头结构，优先按顺空通道继续逢高空",
            "破线后行情往往一口气单边拉升，等二次回测多半会踏空",
        ],
        "bear": [
            "破线只是反转门票，多半还会反抽旧高做二次确认（MTR）",
            "单次破线不足以动摇多头结构，优先按顺多通道继续逢低多",
            "破线后行情往往一口气单边下杀，等二次反抽多半会踏空",
        ],
        "takeaway": "趋势线破位先打破“单边不回头”的幻觉，二次测试再给舒服的低风险切入位。",
    },
    "MTR_SETUP": {
        "prompt": "此前已有强动能打破原趋势线，如今二次测试前极值附近再现反向信号。如何评估这笔 MTR？",
        "bull": [
            "看涨 MTR 候选，先核对反向跟进和到最近阻力的空间",
            "破线加二次测试已将胜率推至八成，可按短线剥头皮快进快出",
            "既然左侧曾经是空头趋势，二次测试低点时仍只宜顺旧势看空",
        ],
        "bear": [
            "看跌 MTR 候选，先核对反向跟进和到最近支撑的空间",
            "破线加二次测试已将胜率推至八成，可按短线剥头皮快进快出",
            "既然左侧曾经是多头趋势，二次测试高点时仍只宜顺旧势看多",
        ],
        "takeaway": "破线和再测试只定义候选。能否覆盖试错成本，取决于实际胜率、平均盈亏及成本。",
    },
    "ICT_LIQUIDITY_SWEEP": {
        "prompt": "价格刺穿前期波段极值后迅速拉回收盘。结合 PA 与 ICT 双重视角，最克制的解读是？",
        "bull": [
            "扫卖方流动性收回（=失败下破），若次根续强则反击概率升",
            "刺破前低说明买方防线已被击穿，影线收回后仍优先顺势看空",
            "流动性已被一次性扫清，无须看次根跟进即可提前确立大反转",
        ],
        "bear": [
            "扫买方流动性收回（=失败上破），若次根续弱则反击概率升",
            "刺破前高说明卖方防线已被击穿，影线收回后仍优先顺势看多",
            "流动性已被一次性扫清，无须看次根跟进即可提前确立大反转",
        ],
        "takeaway": "ICT 流动性扫荡与 Brooks 失败突破描述的是同一场止损盘换手，确认仍靠收盘与跟进。",
    },
    "ICT_FVG_RETEST": {
        "prompt": "价格回踩前期强位移留下的三 K 失衡缺口区（FVG）并企稳转强。它真正起效的前提是？",
        "bull": [
            "强位移背景下的缺口回踩守住外沿，等同突破回调与测量支撑",
            "只要出现三 K 失衡区就具备强支撑力，与前期位移强弱无关",
            "价格一旦进入 FVG 内部便意味失衡修复完成，应立刻转向看空",
        ],
        "bear": [
            "强位移背景下的缺口反抽受阻外沿，等同突破回调与测量阻力",
            "只要出现三 K 失衡区就具备强阻力效应，与前期位移强弱无关",
            "价格一旦进入 FVG 内部便意味失衡修复完成，应立刻转向看多",
        ],
        "takeaway": "脱离强位移与背景画 FVG 只是自我安慰；叠加强位移脉冲与顺势信号才具实战分量。",
    },
    "ICT_MSS_DISPLACEMENT": {
        "prompt": "一根大实体位移 K 线直接收破前期关键波段点（MSS）。翻译成 Brooks 语言，此刻发生了什么？",
        "bull": [
            "强突破打破空头波段结构，等同 Always In 翻多候选",
            "属于震荡区间的常规扩张波动，对原有空头主导尚无影响",
            "大实体阳线突破波段高点反而意味短线高潮，应立即反看回落",
        ],
        "bear": [
            "强突破打破多头波段结构，等同 Always In 翻空候选",
            "属于震荡区间的常规扩张波动，对原有多头主导尚无影响",
            "大实体阴线跌破波段低点反而意味短线高潮，应立即反看反弹",
        ],
        "takeaway": "ICT 的“位移 + MSS”与 Brooks 的“强突破翻转 Always In”指向同一件盘面事实。",
    },
    "OPENING_MAGNET_TEST": {
        "prompt": "日内行情推进至昨日高低点磁力线（PDH / PDL）附近并触发交互。更理性的盘面处理方式是？",
        "bull": [
            "视作多空决战观察带：看触线收盘与跟进，不提前预判方向",
            "昨日低点天然构成强劲买方防线，触线瞬间直接挂限价单接多",
            "隔夜参考位对日内 5 分钟节奏影响甚微，可忽略其磁力作用",
        ],
        "bear": [
            "视作多空决战观察带：看触线收盘与跟进，不提前预判方向",
            "昨日高点天然构成强劲卖方防线，触线瞬间直接挂限价单接空",
            "隔夜参考位对日内 5 分钟节奏影响甚微，可忽略其磁力作用",
        ],
        "takeaway": "昨日高低点是日内最强磁力位之一，先观察触线表态，再决定顺破还是做假突破。",
    },
}


def build_blind_drills(used_ranges: set[tuple[str, int]]) -> list[dict[str, Any]]:
    drills: list[dict[str, Any]] = []
    pool_markets = [
        "spx_5m", "spx_15m", "spx_1h", "spx_1d",
        "xau_15m", "xau_1h", "xau_1d",
        "btc_15m", "btc_1h", "btc_1d",
        "ndx_5m", "ndx_15m", "ndx_1d",
        "eth_15m", "eur_15m", "gbp_5m", "jpy_15m",
    ]
    all_kinds = list(BLIND_TEMPLATES.keys())
    drill_no = 1

    # Mine 6 crisp real-market drills per event kind (total ~156 drills across all 26 kinds & 6 realms!)
    for kind_i, kind in enumerate(all_kinds):
        tpl = BLIND_TEMPLATES[kind]
        chapter_id, core_label, realm = EVENT_CHAPTER_MAP[kind]
        mined_for_kind = 0
        for pass_i in range(len(pool_markets)):
            if mined_for_kind >= 6:
                break
            bid = pool_markets[(kind_i * 3 + pass_i) % len(pool_markets)]
            if kind == "OPENING_MAGNET_TEST" and bid.endswith("_1d"):
                continue
            bundle = load_market(bid)
            want = "success" if mined_for_kind < 4 else "any"
            found = pick_best_event(bundle, kind, used_ranges, pre_bars=28, post_bars=15, want_outcome=want)
            if not found:
                found = pick_best_event(bundle, kind, used_ranges, pre_bars=26, post_bars=15, want_outcome="any")
            if not found:
                continue
            ev, aft = found
            meta = bundle["meta"]
            dp = meta["digits"]
            ci = ev["confirmIdx"]
            bi = ev["barIdx"]
            pre_n = 28 if ci >= 78 else 24
            post_n = 15 if ci + 15 < len(bundle["bars"]["t"]) - 2 else 12
            start = ci - pre_n
            end = ci + post_n
            ohlc, ema = extract_slice(bundle, start, end)
            cut_1b = pre_n + 1
            anchor_1b = max(1, min(cut_1b, bi - start + 1))
            side = ev["side"] if ev["side"] != 0 else (1 if ohlc[anchor_1b - 1][3] >= ohlc[anchor_1b - 1][0] else -1)

            raw_opts = list(tpl["bull"] if side > 0 else tpl["bear"])
            # Deterministic balanced shuffle so correct index rotates evenly across 0, 1, 2
            rot = (drill_no + stable_hash_int(f"{bid}_{ci}")) % 3
            order = [(0 + rot) % 3, (1 + rot) % 3, (2 + rot) % 3]
            opts = [raw_opts[i] for i in order]
            correct_idx = order.index(0)

            ev_bar = ohlc[cut_1b - 1]
            ctx_hi = max(x[1] for x in ohlc[: max(2, cut_1b - 2)])
            ctx_lo = min(x[2] for x in ohlc[: max(2, cut_1b - 2)])

            ctx_marks: list[dict[str, Any]] = []
            if ev.get("auxPrice") is not None:
                ctx_marks.append({
                    "t": "hline",
                    "p": round(float(ev["auxPrice"]), dp),
                    "from": 1,
                    "to": cut_1b,
                    "label": "关键参考价位",
                    "tone": "muted",
                    "dash": True,
                })
            else:
                ctx_marks.append({
                    "t": "hline",
                    "p": round(ctx_hi if side > 0 else ctx_lo, dp),
                    "from": 1,
                    "to": cut_1b,
                    "label": "前期波段边界",
                    "tone": "muted",
                    "dash": True,
                    "labelBelow": side < 0,
                })

            tone = "ict" if realm == 5 else ("bull" if side > 0 else "bear")
            result_label, outcome_note = describe_path(bundle["bars"], ci, post_n)
            drill_after = evaluate_aftermath(bundle["bars"], ci, side, post_n)
            drill_review = compose_structural_review(ev, drill_after, post_n)
            after_tag = {"t": "tag", "i": len(ohlc), "text": result_label, "pos": "above", "tone": "accent"}

            reveal_marks: list[dict[str, Any]] = [
                {"t": "tag", "i": anchor_1b, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                {
                    "t": "hline",
                    "p": round(ev_bar[3], dp),
                    "from": cut_1b,
                    "to": len(ohlc),
                    "label": "确认棒收盘",
                    "tone": "accent",
                    "dash": True,
                },
                after_tag,
            ]

            drills.append({
                "id": f"bd-{drill_no:03d}",
                "realm": realm,
                "coreId": ev["coreId"],
                "coreName": core_label,
                "chapterId": chapter_id,
                "eventKind": kind,
                "bundleId": bid,
                "symbolLabel": meta["displayName"],
                "dateLabel": fmt_date_range(bundle["bars"]["t"], start, end, meta["tfMinutes"]),
                "digits": dp,
                "bars": ohlc,
                "ema20": ema,
                "cutIdx": cut_1b,
                "contextMarks": ctx_marks,
                "revealMarks": reveal_marks,
                "prompt": tpl["prompt"],
                "options": opts,
                "correctIdx": correct_idx,
                "explanation": f"【{ev['shortLabel']}】{timing(ev, start)}{raw_opts[0]}。{outcome_note} {drill_review}",
                "takeaway": tpl["takeaway"],
            })
            drill_no += 1
            mined_for_kind += 1

    return drills


HUNTER_SPECS: list[tuple[str, str, str, str, int]] = [
    (
        "ALWAYS_IN_FLIP",
        "请直接在图上点击那根真正打破僵局、驱动 Always In 翻转方向的关键突破 K 线",
        "提示：找实体明显放大、收盘贴近极值且一举改变盘面主导方向的那一根。",
        "这根强实体 K 线以绝对紧迫感改变了双边平衡，驱动 Always In 正式易手。",
        1,
    ),
    (
        "REVERSAL_BAR",
        "请直接在图上点击那根在关键极值处拉出拒斥影线、反色收尾的反转 K 线",
        "提示：先看哪一段走出了明显反向推进，再在拐点处寻找长影线反色收盘棒。",
        "这根反转 K 线在有势可反的极值位置清扫了追单者，并反手收在有利端。",
        1,
    ),
    (
        "TWO_BAR_REVERSAL",
        "请直接在图上点击完成「双 K 反转」的那根强力反包 K 线（点中相邻两根之一均算准确）",
        "提示：寻找一根强趋势棒紧接着被下一根同等体量反色大棒彻底吞没的位置。",
        "两根反向大实体紧挨在一起，合并视角下就是更高周期的一根强反转棒。",
        2,
    ),
    (
        "II_IOI_MODE",
        "请直接在图上点击构成「ii / ioi 连续内包压缩」的收口 K 线",
        "提示：找振幅突然缩窄、完全躲进前一根高低点内部的小型压缩组合。",
        "连续内包压缩把波动率压紧成微型三角形，提供了极窄风险边界的突破模式。",
        2,
    ),
    (
        "H2_L2_PB",
        "请直接在图上点击顺势回调中完成「第二次顺势恢复（H2 / L2）」的触发 K 线",
        "提示：先数清趋势里的第一段回撤与短暂恢复（H1/L1），再点出第二脚踩稳后恢复的那一根。",
        "程序把这里标为第二次顺势尝试。H2 看再次上破前高，L2 看再次下破前低。触发和最终成功是两件事。",
        1,
    ),
    (
        "FAILED_BREAKOUT_TRAP",
        "请直接在图上点击那根刺穿前高/前低却迅速收回、把追单者套牢的「假突破陷阱 K 线」",
        "提示：紧盯区间或波段边缘——刚探出头就被狠狠拽回来的那一根。",
        "刺破关键边界后未能站稳反而强势收回，追单者的止损随之转化为反向燃料。",
        1,
    ),
    (
        "WEDGE_THREE_PUSH",
        "请直接在图上点击完成「三推楔形」第三推末端转折的那根关键 K 线",
        "提示：沿着倾斜结构数出第 1 推、第 2 推，点出第 3 推竭力转折的位置。",
        "三推楔形走完第三段努力后动能衰减，往往开启至少十根两段式的反向修复（TBTL）。",
        1,
    ),
    (
        "MTR_SETUP",
        "请直接在图上点击在趋势线已破之后、二次测试极值处触发「MTR 反转」的那根关键 K 线",
        "提示：先找打破原趋势的那波反击，再点出随后回测旧极值却失败掉头的二次确认点。",
        "趋势线突破后，旧极值附近的再测试提供 MTR 候选。还应观察有没有足够强的反向跟进，市场也可能转成区间。",
        1,
    ),
    (
        "ICT_LIQUIDITY_SWEEP",
        "请直接在图上点击那根刺穿前期波段高低点扫掉止损池（Liquidity Sweep）后迅速收回的 K 线",
        "提示：观察前期醒目波段极值外侧，寻找长影线猎杀并快速拉回的那一根。",
        "这根 K 线精准扫清了波段极值外的密集止损池并收回内部——PA 称为失败突破，ICT 称为扫损流动性。",
        1,
    ),
    (
        "ICT_FVG_RETEST",
        "请直接在图上点击回踩强位移 FVG 失衡缺口后、重新顺势表态的那根测试 K 线",
        "提示：先找到强位移留下的不重叠缺口带，再点出价格回踩缺口并企稳转强的那一根。",
        "这里测试了三根 K 线形成的 FVG。要把它用作测量缺口，还得单独论证它在趋势中的位置及突破强度。",
        1,
    ),
    (
        "ICT_MSS_DISPLACEMENT",
        "请直接在图上点击那根以强实体位移直接收盘击穿波段结构（MSS）的关键 K 线",
        "提示：寻找大实体、收在极值端且收盘明确越过前期波段高低点的那一根。",
        "强实体位移收破关键波段点，既完成 ICT 的 MSS 结构转变，也标志 Brooks 的 Always In 易手。",
        1,
    ),
    (
        "STRONG_TREND_BAR",
        "请直接在图上点击全场实体最饱满、收盘贴近极值的强趋势表态 K 线",
        "提示：抛开十字星和长影线，直觉点出最具单边紧迫感的那根大实体趋势棒。",
        "大实体、极小反向影线与贴近极值的收盘，正是机构资金毫不犹豫扫单的标志。",
        1,
    ),
]


def build_hunter_drills(used_ranges: set[tuple[str, int]]) -> list[dict[str, Any]]:
    hunters: list[dict[str, Any]] = []
    pool_markets = [
        "spx_5m", "xau_15m", "btc_1h", "ndx_15m", "spx_1d", "xau_1d",
        "btc_1d", "eth_15m", "gbp_5m", "jpy_15m", "eur_15m", "spx_15m",
    ]
    h_no = 1
    for s_idx, (kind, prompt, hint, exp_core, span) in enumerate(HUNTER_SPECS):
        chapter_id, core_label, realm = EVENT_CHAPTER_MAP[kind]
        mined = 0
        for p_i in range(len(pool_markets)):
            if mined >= 6:
                break
            bid = pool_markets[(s_idx * 2 + p_i) % len(pool_markets)]
            bundle = load_market(bid)
            # Place target comfortably inside [16 .. 28] of a 32-bar hunt window + 12 hidden aftermath bars!
            offset_after_target = 3 + ((h_no * 3) % 7)  # 3..9 bars after target still visible during hunt!
            pre_bars = 29 - offset_after_target
            post_bars = offset_after_target + 12
            found = pick_best_event(
                bundle,
                kind,
                used_ranges,
                pre_bars=pre_bars,
                post_bars=post_bars,
                want_outcome="any",
                require_unique_in_window=True,
            )
            if not found:
                continue
            ev, aft = found
            meta = bundle["meta"]
            dp = meta["digits"]
            ci = ev["confirmIdx"]
            bi = ev["barIdx"]
            start = ci - pre_bars
            end = ci + post_bars
            ohlc, ema = extract_slice(bundle, start, end)
            # Anchor click-hunter target on the ACTUAL structure bar `barIdx` (not lagged confirmIdx piv+4!), while huntEnd stays >= confirmIdx!
            primary_1b = max(2, min(pre_bars + 1, bi - start + 1))
            hunt_end = pre_bars + 1 + offset_after_target
            side = ev["side"] if ev["side"] != 0 else 1
            tone = "ict" if realm == 5 else ("bull" if side > 0 else "bear")

            # Acceptable click targets (primary bar, plus neighbor if 2-bar structure or +/-1 tolerance for huge patterns)
            targets = [primary_1b]
            if span == 2 and primary_1b > 1:
                targets.append(primary_1b - 1)
            elif kind in ("WEDGE_THREE_PUSH", "MTR_SETUP", "ICT_FVG_RETEST") and primary_1b > 1:
                targets.append(primary_1b - 1)
            targets = sorted(set(targets))

            reveal_marks: list[dict[str, Any]] = [
                {"t": "zone", "from": min(targets), "to": max(targets), "tone": tone},
                {"t": "tag", "i": primary_1b, "text": f"命中 · {ev['shortLabel']}", "pos": "below" if side > 0 else "above", "tone": tone},
            ]
            if ev.get("auxPrice") is not None:
                reveal_marks.append({
                    "t": "hline",
                    "p": round(float(ev["auxPrice"]), dp),
                    "from": max(1, primary_1b - 10),
                    "to": len(ohlc),
                    "label": "关键结构线",
                    "tone": "accent",
                    "dash": True,
                })

            hunters.append({
                "id": f"ht-{h_no:03d}",
                "realm": realm,
                "coreId": ev["coreId"],
                "coreName": core_label,
                "chapterId": chapter_id,
                "eventKind": kind,
                "bundleId": bid,
                "symbolLabel": meta["displayName"],
                "dateLabel": fmt_date_range(bundle["bars"]["t"], start, end, meta["tfMinutes"]),
                "digits": dp,
                "bars": ohlc,
                "ema20": ema,
                "targetBars": targets,
                "primaryBar": primary_1b,
                "huntEndBar": hunt_end,
                "prompt": prompt,
                "hint": hint,
                "revealMarks": reveal_marks,
                "explanation": f"{ev['shortLabel']}。{timing(ev, start)}{exp_core}",
            })
            h_no += 1
            mined += 1

    return hunters


# =============================================================================
# 3. BUILD 120 100%-ORIGINAL CHINESE CONCEPT CARDS FROM ORIGINAL SIX VOLUMES
#    & UPGRADE ALL 60 CHAPTERS' FIGURES WITH PURE-CHINESE REAL-MARKET `liveChart`
# =============================================================================

def strip_md(s: str) -> str:
    return re.sub(r"\*\*([^*]+)\*\*", r"\1", s).strip()


def trim_sentence_clean(s: str, max_chars: int = 185) -> str:
    """Never chops mid-word or mid-clause: trims strictly at Chinese sentence punctuation."""
    s = strip_md(s)
    if len(s) <= max_chars:
        return s
    cut = s[:max_chars]
    for punc in ("。", "！", "？"):
        pos = cut.rfind(punc)
        if pos >= 48:
            return cut[: pos + 1]
    return cut.rstrip("，、；：") + "。"


def upgrade_curriculum_and_build_cards(used_ranges: set[tuple[str, int]]) -> list[dict[str, Any]]:
    cards: list[dict[str, Any]] = []
    chart_markets = [
        "spx_5m", "xau_15m", "btc_1h", "ndx_15m", "spx_1d", "xau_1d",
        "btc_1d", "eur_15m", "gbp_5m", "jpy_15m", "eth_15m", "spx_15m",
    ]
    fig_counter = 0
    card_counter = 1

    for vol_no in range(1, 7):
        vol_path = os.path.join(CURRICULUM_DIR, f"vol{vol_no}.json")
        chapters = json.load(open(vol_path, "r", encoding="utf-8"))

        for ch in chapters:
            ch_id = ch["id"]
            ch_realm = ch["realm"]
            ch_title = ch["title"]
            primary_core = ch["coreIds"][0]
            core_name = ch_title.split("：")[0]
            candidate_kinds = CHAPTER_EVENTS[ch_id]

            sec_fig_idx = 0
            for sec in ch.get("sections", []):
                fig = sec.get("figure")
                if not fig:
                    continue
                ek = candidate_kinds[sec_fig_idx % len(candidate_kinds)]
                bid = chart_markets[(fig_counter * 3 + vol_no) % len(chart_markets)]
                if ek == "OPENING_MAGNET_TEST" and bid.endswith("_1d"):
                    bid = "spx_5m"
                bundle = load_market(bid)
                found = pick_best_event(bundle, ek, used_ranges, pre_bars=24, post_bars=14, want_outcome="any")
                if not found:
                    # Try relaxed pool (allow reuse on different offset only if exhausted)
                    for alt_bid in chart_markets:
                        if ek == "OPENING_MAGNET_TEST" and alt_bid.endswith("_1d"):
                            continue
                        alt_b = load_market(alt_bid)
                        found = pick_best_event(alt_b, ek, used_ranges, pre_bars=22, post_bars=14, want_outcome="any")
                        if found:
                            bundle = alt_b
                            bid = alt_bid
                            break
                if not found:
                    raise ValueError(f"No example for {ch_id} / {ek}. Do not substitute an unrelated pattern.")

                ev, aft = found
                meta = bundle["meta"]
                dp = meta["digits"]
                ci = ev["confirmIdx"]
                pre_n = min(24, ci - 30)
                post_n = min(14, len(bundle["bars"]["t"]) - ci - 2)
                start = ci - pre_n
                end = ci + post_n
                ohlc, ema = extract_slice(bundle, start, end)
                focus_1b = pre_n + 1
                side = ev["side"] if ev["side"] != 0 else 1
                tone = "ict" if ch_realm == 5 else ("bull" if side > 0 else "bear")
                pivot = ev["barIdx"] - start + 1
                ctx_hi = max(x[1] for x in ohlc[:focus_1b - 1])
                ctx_lo = min(x[2] for x in ohlc[:focus_1b - 1])
                pre_marks = [
                    {
                        "t": "hline",
                        "p": round(float(ev["auxPrice"]) if ev.get("auxPrice") is not None else (ctx_hi if side > 0 else ctx_lo), dp),
                        "from": 1,
                        "to": focus_1b,
                        "label": "关键参考线",
                        "tone": "muted",
                        "dash": True,
                        "labelBelow": side < 0,
                    }
                ]
                after_lbl, after_desc = describe_path(bundle["bars"], ci, post_n)
                fig_after = evaluate_aftermath(bundle["bars"], ci, side, post_n)
                fig_review = compose_structural_review(ev, fig_after, post_n)
                post_marks = [
                    {"t": "tag", "i": pivot, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                    {"t": "hline", "p": ohlc[focus_1b - 1][3], "from": focus_1b, "to": len(ohlc),
                     "label": "确认棒收盘", "tone": "accent", "dash": True},
                    {"t": "tag", "i": len(ohlc), "text": after_lbl, "pos": "above", "tone": "accent"},
                ]
                fig.pop("imgPath", None)
                fig.pop("blindPath", None)
                fig["caption"] = f"{ev['shortLabel']} · {meta['displayName']}"
                fig["walkthrough"] = (
                    timing(ev, start) + f"第 {focus_1b} 根" + describe_bar(bundle["bars"], ci) + "。"
                    + after_desc + " " + fig_review + " 对照左侧关键价位，观察哪一次越界收盘确认或改变了原假设？"
                )
                fig["liveChart"] = {
                    "bundleId": bid,
                    "symbolLabel": meta["displayName"],
                    "dateRange": fmt_date_range(bundle["bars"]["t"], start, end, meta["tfMinutes"]),
                    "digits": dp,
                    "bars": ohlc,
                    "ema20": ema,
                    "focusIdx": focus_1b,
                    "preMarks": pre_marks,
                    "postMarks": post_marks,
                    "badge": ev["shortLabel"],
                }
                fig_counter += 1
                sec_fig_idx += 1

            # Also clear legacy ported kchartIds (replace with matching v4 theater id!)
            ch["kchartIds"] = []

            # 2) Distill 2 high-signal 100%-original Chinese concept flashcards from this chapter
            anchor = strip_md(ch.get("coreAnchor", ""))
            takeaways = [strip_md(t) for t in ch.get("takeaways", []) if t.strip()]
            first_callout = None
            pitfall_callout = None
            for sec in ch.get("sections", []):
                co = sec.get("callout")
                if co:
                    if first_callout is None:
                        first_callout = co
                    if co.get("kind") in ("常见误读", "边界与例外") and pitfall_callout is None:
                        pitfall_callout = co

            # Card A: Core intuition card
            cards.append({
                "id": f"v4c-{card_counter:03d}",
                "realm": ch_realm,
                "coreId": primary_core,
                "coreName": core_name,
                "chapterId": ch_id,
                "chapterTitle": ch_title,
                "termLabel": ch_title,
                "frontPrompt": f"在实盘读图中面对「{ch_title}」时，最核心的一句话底层逻辑是什么？",
                "backCore": anchor or (takeaways[0] if takeaways else ch["subtitle"]),
                "pitfall": trim_sentence_clean(pitfall_callout["body"], 185) if pitfall_callout else (takeaways[1] if len(takeaways) > 1 else "切忌脱离大背景孤立套用单根形态。"),
            })
            card_counter += 1

            # Card B: Pitfall / boundary / practical lens card
            co_use = pitfall_callout or first_callout
            if co_use:
                cards.append({
                    "id": f"v4c-{card_counter:03d}",
                    "realm": ch_realm,
                    "coreId": primary_core,
                    "coreName": core_name,
                    "chapterId": ch_id,
                    "chapterTitle": ch_title,
                    "termLabel": f"{co_use.get('kind', '实盘观察')} · {co_use.get('title', ch_title)}",
                    "frontPrompt": f"关于「{ch_title}」中的【{co_use.get('title', '常见误区')}】，你在盘中最容易踩什么坑、边界在哪里？",
                    "backCore": strip_md(co_use.get("body", "")),
                    "pitfall": takeaways[-1] if takeaways else anchor,
                })
                card_counter += 1

        with open(vol_path, "w", encoding="utf-8") as f:
            json.dump(chapters, f, ensure_ascii=False, indent=2)
        print(f"  [OK] Upgraded vol{vol_no}.json inline figures to pure-Chinese real-market liveChart")

    # Update curriculum/index.json kchartCount -> 0 cleanly
    idx_path = os.path.join(CURRICULUM_DIR, "index.json")
    if os.path.isfile(idx_path):
        idx_data = json.load(open(idx_path, "r", encoding="utf-8"))
        for item in idx_data.get("chapters", []):
            item["kchartCount"] = 0
        with open(idx_path, "w", encoding="utf-8") as f:
            json.dump(idx_data, f, ensure_ascii=False, indent=2)

    return cards


def main() -> None:
    os.makedirs(V4_DIR, exist_ok=True)
    used_ranges: set[tuple[str, int]] = set()

    print("1/4 Mining 24 real-market interactive movie episodes (theaters.json)...")
    theaters = build_theaters(used_ranges)
    theaters_path = os.path.join(V4_DIR, "theaters.json")
    with open(theaters_path, "w", encoding="utf-8") as f:
        json.dump(theaters, f, ensure_ascii=False, separators=(",", ":"))
    print(f"  -> theaters.json: {len(theaters)} episodes ({os.path.getsize(theaters_path)/1024:.1f} KB)")

    print("2/4 Mining real-market Blind Replay Drills & Click-Hunter Drills (drills.json)...")
    blind_drills = build_blind_drills(used_ranges)
    hunter_drills = build_hunter_drills(used_ranges)
    drills_path = os.path.join(V4_DIR, "drills.json")
    with open(drills_path, "w", encoding="utf-8") as f:
        json.dump(
            {"blindDrills": blind_drills, "hunterDrills": hunter_drills},
            f,
            ensure_ascii=False,
            separators=(",", ":"),
        )
    print(
        f"  -> drills.json: {len(blind_drills)} blind drills + {len(hunter_drills)} click-hunter drills "
        f"({os.path.getsize(drills_path)/1024:.1f} KB)"
    )

    print("3/4 Upgrading Original Six Volumes inline figures & distilling 120 original concept cards...")
    cards = upgrade_curriculum_and_build_cards(used_ranges)
    cards_path = os.path.join(V4_DIR, "cards.json")
    with open(cards_path, "w", encoding="utf-8") as f:
        json.dump(cards, f, ensure_ascii=False, separators=(",", ":"))
    print(f"  -> cards.json: {len(cards)} original Chinese cards ({os.path.getsize(cards_path)/1024:.1f} KB)")

    # Quick anti-tell verification on blind drills
    longest_correct = 0
    for d in blind_drills:
        lens = [len(o) for o in d["options"]]
        if lens[d["correctIdx"]] == max(lens) and lens.count(max(lens)) == 1:
            longest_correct += 1
    pct = 100.0 * longest_correct / max(1, len(blind_drills))
    print(f"4/4 Anti-tell check on blind drills: correct-is-strictly-longest = {longest_correct}/{len(blind_drills)} ({pct:.1f}%)")
    print("\nALL v4.0 PURE-CHINESE REAL-MARKET INTERACTIVE CONTENT GENERATED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
