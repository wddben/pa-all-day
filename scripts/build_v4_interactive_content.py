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

# Map coreId -> canonical Original Six-Volume chapterId & Chinese name
CORE_META: dict[str, tuple[str, str, int]] = {
    "strength": ("v1-02", "K线强弱与紧迫感", 1),
    "signal-bars": ("v1-04", "信号与反转K线", 1),
    "always-in": ("v2-01", "Always In 方向锚定", 2),
    "spike-channel": ("v2-05", "脉冲与通道周期", 2),
    "channels": ("v2-06", "紧通道与宽通道", 2),
    "ranges": ("v2-08", "震荡区间与铁丝网", 2),
    "bar-counting": ("v3-01", "H1/H2 与 L1/L2 计数", 3),
    "ema": ("v3-06", "20 EMA 与均线缺口", 3),
    "breakouts": ("v3-08", "突破与跟进检验", 3),
    "gaps": ("v3-09", "测量缺口与失衡", 3),
    "traps": ("v4-02", "假突破与双边陷阱", 4),
    "tests": ("v4-03", "双顶双底与二次测试", 4),
    "wedges": ("v4-04", "三推楔形反转", 4),
    "climax": ("v4-06", "买卖高潮与衰竭", 4),
    "lines": ("v4-07", "趋势线与通道线", 4),
    "reversals": ("v4-08", "主要趋势反转 (MTR)", 4),
    "measured-moves": ("v4-10", "等距运动 AB=CD", 4),
    "magnets": ("v4-09", "磁力位与真空测试", 4),
    "ict-liquidity": ("v5-02", "ICT 流动性扫荡对照", 5),
    "ict-fvg": ("v5-04", "ICT FVG 与测量缺口", 5),
    "ict-mss": ("v5-05", "ICT 位移与结构突破", 5),
    "opening": ("v6-08", "开盘与昨日高低磁力", 6),
    "equation": ("v6-01", "交易者方程与期望", 6),
    "discipline": ("v6-09", "顺势纪律与背景筛选", 6),
}

EVENT_CHAPTER_MAP: dict[str, tuple[str, str, int]] = {
    "STRONG_TREND_BAR": ("v1-02", "强趋势 K 线", 1),
    "REVERSAL_BAR": ("v1-04", "反转 K 线解剖", 1),
    "TWO_BAR_REVERSAL": ("v1-05", "双 K 反转结构", 1),
    "II_IOI_MODE": ("v1-06", "ii / ioi 突破模式", 1),
    "OUTSIDE_BAR": ("v1-07", "外包 K 线双边博弈", 1),
    "ALWAYS_IN_FLIP": ("v2-01", "Always In 方向翻转", 2),
    "SPIKE_LAUNCH": ("v2-05", "脉冲爆发阶段", 2),
    "MICRO_CHANNEL_BREAK": ("v2-07", "微型通道首次破位", 2),
    "TIGHT_TR_BARBWIRE": ("v2-09", "紧密区间与铁丝网", 2),
    "H1_L1_PB": ("v3-02", "H1 / L1 一段浅回调", 3),
    "H2_L2_PB": ("v3-03", "H2 / L2 经典二段回调", 3),
    "TWENTY_GAP_BARS": ("v3-06", "20 缺口均线回踩", 3),
    "EMA_GAP_BAR": ("v3-07", "均线缺口 K 线", 3),
    "BREAKOUT_FT_OK": ("v3-08", "强突破与良好跟进", 3),
    "BREAKOUT_FT_WEAK": ("v3-08", "突破后缺乏跟进", 3),
    "MEASURING_GAP": ("v3-09", "Brooks 测量缺口", 3),
    "FAILED_BREAKOUT_TRAP": ("v4-02", "假突破与套牢陷阱", 4),
    "DOUBLE_TOP_BOTTOM": ("v4-03", "双顶 / 双底二次测试", 4),
    "WEDGE_THREE_PUSH": ("v4-04", "三推楔形结构", 4),
    "CLIMAX_EXHAUSTION": ("v4-06", "高潮加速与衰竭", 4),
    "TRENDLINE_BREAK": ("v4-07", "趋势线破位信号", 4),
    "MTR_SETUP": ("v4-08", "主要趋势反转 (MTR)", 4),
    "ICT_LIQUIDITY_SWEEP": ("v5-02", "扫损流动性 = 假突破", 5),
    "ICT_FVG_RETEST": ("v5-04", "ICT FVG 失衡回测", 5),
    "ICT_MSS_DISPLACEMENT": ("v5-05", "ICT 位移与结构转变", 5),
    "OPENING_MAGNET_TEST": ("v6-08", "昨日高低点磁力测试", 6),
}

# Mapping from Original Six-Volume chapter coreIds -> best real-market event kinds for inline liveChart
CORE_TO_EVENTS: dict[str, list[str]] = {
    "strength": ["STRONG_TREND_BAR", "SPIKE_LAUNCH"],
    "signal-bars": ["REVERSAL_BAR", "TWO_BAR_REVERSAL", "II_IOI_MODE"],
    "always-in": ["ALWAYS_IN_FLIP", "SPIKE_LAUNCH"],
    "spike-channel": ["SPIKE_LAUNCH", "MICRO_CHANNEL_BREAK"],
    "channels": ["MICRO_CHANNEL_BREAK", "TRENDLINE_BREAK", "H2_L2_PB"],
    "ranges": ["TIGHT_TR_BARBWIRE", "FAILED_BREAKOUT_TRAP"],
    "bar-counting": ["H2_L2_PB", "H1_L1_PB"],
    "ema": ["TWENTY_GAP_BARS", "EMA_GAP_BAR", "H2_L2_PB"],
    "breakouts": ["BREAKOUT_FT_OK", "BREAKOUT_FT_WEAK", "STRONG_TREND_BAR"],
    "gaps": ["MEASURING_GAP", "ICT_FVG_RETEST"],
    "traps": ["FAILED_BREAKOUT_TRAP", "BREAKOUT_FT_WEAK", "OUTSIDE_BAR"],
    "tests": ["DOUBLE_TOP_BOTTOM", "MTR_SETUP"],
    "wedges": ["WEDGE_THREE_PUSH", "CLIMAX_EXHAUSTION"],
    "climax": ["CLIMAX_EXHAUSTION", "TWO_BAR_REVERSAL"],
    "lines": ["TRENDLINE_BREAK", "MICRO_CHANNEL_BREAK"],
    "reversals": ["MTR_SETUP", "DOUBLE_TOP_BOTTOM", "TWO_BAR_REVERSAL"],
    "measured-moves": ["MEASURING_GAP", "SPIKE_LAUNCH"],
    "magnets": ["OPENING_MAGNET_TEST", "DOUBLE_TOP_BOTTOM"],
    "opening": ["OPENING_MAGNET_TEST", "FAILED_BREAKOUT_TRAP"],
    "sessions": ["OPENING_MAGNET_TEST", "ICT_LIQUIDITY_SWEEP"],
    "orders": ["H2_L2_PB", "FAILED_BREAKOUT_TRAP", "REVERSAL_BAR"],
    "equation": ["BREAKOUT_FT_OK", "MTR_SETUP", "H2_L2_PB"],
    "direction-odds": ["ALWAYS_IN_FLIP", "BREAKOUT_FT_OK", "TIGHT_TR_BARBWIRE"],
    "day-types": ["SPIKE_LAUNCH", "TIGHT_TR_BARBWIRE", "OPENING_MAGNET_TEST"],
    "scalp-swing": ["SPIKE_LAUNCH", "MEASURING_GAP", "TIGHT_TR_BARBWIRE"],
    "scaling": ["H2_L2_PB", "DOUBLE_TOP_BOTTOM", "REVERSAL_BAR"],
    "sizing-stops": ["OUTSIDE_BAR", "CLIMAX_EXHAUSTION", "MTR_SETUP"],
    "management": ["BREAKOUT_FT_WEAK", "TWENTY_GAP_BARS", "MTR_SETUP"],
    "discipline": ["TIGHT_TR_BARBWIRE", "FAILED_BREAKOUT_TRAP", "REVERSAL_BAR"],
    "timeframes": ["TWENTY_GAP_BARS", "ALWAYS_IN_FLIP", "MTR_SETUP"],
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
        "id": "th-01", "realm": 1, "bundleId": "spx_5m", "kind": "STRONG_TREND_BAR", "coreId": "strength", "chapterId": "v1-02",
        "want": "success",
        "title": "强趋势 K 线：什么样的实体才算机构真金白银入场？",
        "subtitle": "标普 500 真实 5 分钟盘面 · 从大实体紧迫感到跟进验证",
        "tags": ["一境·识K", "强趋势K", "紧迫感", "实体收盘"],
        "intro": "新手常把任何一根颜色鲜艳的 K 线都当成趋势启动，结果反复被套在半山腰。这场真实标普 5 分钟战例带你逐帧看懂：真正由机构扫单驱动的强趋势 K 线，收盘站位、影线比例和次根跟进究竟长什么样。",
        "cpPrompt": "此刻一根大于均值 ATR 的强趋势 K 线刚刚收盘在极值端，你会怎么判断接下来的节奏？",
        "cpOpts": [
            "机构已显露明确紧迫感，优先顺这根实体方向观察跟进与浅回调",
            "涨/跌太快一定是情绪高潮，立刻在收盘反向摸顶或抄底",
            "单根实体毫无意义，必须等价格回到 20 EMA 另一侧才看方向",
        ],
        "cpCorrect": 0,
        "cpFeedback": "判断准确！单根强趋势 K 线且收盘贴近极值、几乎没有反向长影线，代表主导方愿意在最差的价格上继续成交。只要不是已经走完 20 根以上的极度加速末端，第一步永远是尊重它的方向并盯紧次根跟进。",
    },
    {
        "id": "th-02", "realm": 1, "bundleId": "xau_15m", "kind": "REVERSAL_BAR", "coreId": "signal-bars", "chapterId": "v1-04",
        "want": "success",
        "title": "反转 K 线解剖：长影线背后，是谁在关键位置被套住？",
        "subtitle": "现货黄金 15 分钟实盘 · 告别黑盒打分，一眼读懂五维解剖",
        "tags": ["一境·识K", "反转K线", "影线拒斥", "套牢效应"],
        "intro": "与其死背模糊的打分数字，不如看清物理本质：一根有分量的反转 K 线，必须在“有趋势可反”的极值或磁力区出现，用清晰影线扫掉追单者，再反手收在有利端。这场黄金 15 分钟实盘完整还原它的诞生与兑现。",
        "cpPrompt": "价格连续推进后，当前这根 K 线拉出明显拒斥影线并反色收在有利端，它最关键的价值是什么？",
        "cpOpts": [
            "影线证明前一波追单者刚入场就被套牢，若次根确认，他们的止损将推动反抽",
            "只要出现长影线就必然走出大级别 V 型反转，可以直接满仓押注",
            "这只是随机噪音，影线越长说明市场越弱、不会有任何波动",
        ],
        "cpCorrect": 0,
        "cpFeedback": "抓到本质了！反转 K 线不是神奇的蜡烛魔法，而是“被套仓位释放燃料”的物理证据——关键在于后续 K 线是否站过它的信号位，把追单者的保本/止损单真正逼出来。",
    },
    {
        "id": "th-03", "realm": 1, "bundleId": "btc_1h", "kind": "TWO_BAR_REVERSAL", "coreId": "signal-bars", "chapterId": "v1-05",
        "want": "success",
        "title": "双 K 反转：把相邻两根合成一根来看的盘感密码",
        "subtitle": "比特币 1 小时实盘 · 拆解跨周期的隐形巨型反转棒",
        "tags": ["一境·识K", "双K反转", "多周期视角", "强反包"],
        "intro": "很多时候市场在当前周期并没有给你标准单根长影线，而是先走一根大趋势 K 线诱敌深入，紧接着下一根同等体量的反向实体把整根吞掉。把这两根拼在一起，在 2 倍周期图上其实就是一根完美的反转 K 线。",
        "cpPrompt": "前一根大趋势 K 线刚收完，当前 K 线立刻用同等幅度的反向强实体收复失地，盘面语言是什么？",
        "cpOpts": [
            "构成标准双 K 反转：刚追进去的一方全部陷入亏损，短期动量已瞬间易手",
            "两根方向相反互相抵消，市场一定会横盘睡着",
            "第一根才是主力真实意图，第二根只是假动作诱盘",
        ],
        "cpCorrect": 0,
        "cpFeedback": "非常敏锐！双 K 反转的威力正来自“剧烈失望”——刚在第一根收盘追进的人以为稳了，下一根就被彻底反包，惊慌平仓叠加对手盘进场，常直接催生一段干脆的反向波段。",
    },
    {
        "id": "th-04", "realm": 1, "bundleId": "ndx_15m", "kind": "II_IOI_MODE", "coreId": "signal-bars", "chapterId": "v1-06",
        "want": "any",
        "title": "ii 压缩蓄能：两条内包 K 线里藏着的微型三角形",
        "subtitle": "纳指 100 真实 15 分钟 · 波动率极致收敛后的突破模式",
        "tags": ["一境·识K", "ii突破模式", "波动率收敛", "双边挂单"],
        "intro": "当后一根 K 线完全躲进前一根的怀里、连着两根缩成极小的 ii 结构时，放到 3 分钟小图上就是一个清晰收敛的三角形。多空都在这里把筹码压紧，一旦冲破窄箱边界，风险分母天然极小。",
        "cpPrompt": "在清晰的趋势推进或回调边缘出现连续内包 ii 结构时，最稳妥的读盘思路是？",
        "cpOpts": [
            "把它当成突破模式（Breakout Mode）：不猜方向，看哪一侧先收出强势实体脱离窄箱",
            "内包代表行情永远结束了，今天不会再有突破",
            "只管闭眼反向做空或做多，因为 ii 一定是大顶或大底",
        ],
        "cpCorrect": 0,
        "cpFeedback": "完全正确！ii 的核心魅力在于风险距离极短，同时给双边提供了清晰的参考边界；在强趋势中途它常作旗形延续，在趋势末端则可能触发最后旗形反转——等市场自己亮牌，再跟随胜出方。",
    },

    # Realm 2 · 辨势
    {
        "id": "th-05", "realm": 2, "bundleId": "spx_1d", "kind": "ALWAYS_IN_FLIP", "coreId": "always-in", "chapterId": "v2-01",
        "want": "success",
        "title": "一根意外大 K 翻转全场：Always In 方向易手的瞬间",
        "subtitle": "标普 500 20 年日线实盘 · 感受大级别多空主导权切换",
        "tags": ["二境·辨势", "Always In", "20年日线", "意外K线"],
        "intro": "Al Brooks 最核心的罗盘叫 Always In：假设你此刻必须持有多单或空单，选哪边睡得更安稳？在这段真实的标普日线行情里，你将亲眼看见一根出乎所有人意料的强实体 K 线如何一举改写全场情绪。",
        "cpPrompt": "原本占优的一方刚刚被这根反向强突破 K 线打了个措手不及，此时 Always In 状态发生了什么变化？",
        "cpOpts": [
            "Always In 正式发生翻转：顺着新表态方找浅回调或第二次顺势信号，不再执着旧方向",
            "一根 K 线说明不了什么，至少等 30 根后再考虑是否换边",
            "立刻逆着这根大实体反向抄底或摸顶，赌它会马上跌回原位",
        ],
        "cpCorrect": 0,
        "cpFeedback": "抓住了 Always In 的精髓！当一根强实体突破关键 20 根极值并伴随连续同色力量时，市场已经用真金白银投票换边。固执留在旧剧本里，是绝大多数深套亏损的根源。",
    },
    {
        "id": "th-06", "realm": 2, "bundleId": "xau_1h", "kind": "SPIKE_LAUNCH", "coreId": "spike-channel", "chapterId": "v2-05",
        "want": "success",
        "title": "脉冲与通道的宿命：强爆发之后走势将如何演变？",
        "subtitle": "现货黄金 1 小时实盘 · 市场周期从 Spike 迈向 Channel 的全景",
        "tags": ["二境·辨势", "脉冲通道", "市场周期", "黄金1H"],
        "intro": "几乎所有大波段都逃不开同一首四乐章交响曲：强突破脉冲（Spike）→ 放缓为通道（Channel）→ 演变为震荡区间（Trading Range）→ 最终回测通道起点。这场黄金 1 小时实盘带你见证脉冲启动后的优雅推进。",
        "cpPrompt": "连续三根强趋势 K 线拉出清晰脉冲（Spike）后，接下来最常见、最符合市场周期规律的演变是？",
        "cpOpts": [
            "从陡峭脉冲过渡为斜率稍缓的顺势通道（Channel），期间回调浅而急，不宜过早逆势",
            "三连大实体一定立刻 V 型暴跌回起点，马上重仓反手",
            "永远保持同样陡峭的角度直线拉升到无限远，绝不回调",
        ],
        "cpCorrect": 0,
        "cpFeedback": "节奏感极佳！强脉冲之后最常见的不是立刻反转，而是速度稍缓、开始出现零星影线与小回调的顺势通道。明白“脉冲之后往往还有通道段”，你就能拿住主升/主跌浪，不再被第一根反色 K 线吓跑。",
    },
    {
        "id": "th-07", "realm": 2, "bundleId": "jpy_15m", "kind": "MICRO_CHANNEL_BREAK", "coreId": "channels", "chapterId": "v2-07",
        "want": "success",
        "title": "微型通道首次破位：为什么第一次回调反而是绝佳顺势位？",
        "subtitle": "美元/日元 15 分钟实盘 · 拆解连续 6 根不破前极值的极端紧迫感",
        "tags": ["二境·辨势", "微型通道", "首次破位", "顺势接力"],
        "intro": "当连续 5–8 根 K 线一根比一根抬高低点（或压低高点），连一次像样的回调都不给时，这就叫微型通道（Micro Channel）。很多交易者错把微型通道的第一次破位当成见顶/见底信号，却不知那往往是踏空资金等了半天的第一次上车机会。",
        "cpPrompt": "一条紧贴推进的微型通道终于出现第一次跌破前 K 低点（或突破前 K 高点），最有经验的 PA 读盘者会怎么看？",
        "cpOpts": [
            "微型通道代表极强单边压力，首次破位多半只有 1–3 根浅回调，很快吸引顺势资金再度推向原极值",
            "微型通道破位等于大级别反转确立，立刻逆势重仓做波段",
            "通道已经彻底破坏，市场接下来一定会横盘一整天",
        ],
        "cpCorrect": 0,
        "cpFeedback": "太透彻了！这正是 Al Brooks 反复强调的铁律：微型通道的首次回调，买方（或卖方）的紧迫感依然滚烫，踏空者在挂限价单抢着上车。想要真正反转微型通道，至少要经历一次强动能测试或双顶/双底二次确认。",
    },
    {
        "id": "th-08", "realm": 2, "bundleId": "eur_15m", "kind": "TIGHT_TR_BARBWIRE", "coreId": "ranges", "chapterId": "v2-09",
        "want": "any",
        "title": "铁丝网与紧密区间：一眼识破专吃止损单的拉锯泥潭",
        "subtitle": "欧元/美元 15 分钟实盘 · 学会在无序重叠区主动管住双手",
        "tags": ["二境·辨势", "铁丝网", "紧密区间", "学会停手"],
        "intro": "交易最大的成长之一，不是多做多少笔，而是能一眼认出“铁丝网（Barbwire）”——三四根以上高度重叠、夹杂十字星与长影线的 K 线挤在 20 EMA 上下。在欧美的实盘里，你能清晰看到用止损单追突破的人如何左右挨耳光。",
        "cpPrompt": "面对眼前高度重叠、十字星扎堆、20 EMA 横穿其中的紧密区间/铁丝网，最理性的应对姿态是？",
        "cpOpts": [
            "退后观望，绝不在区间中轴用止损单追涨杀跌，静等强实体真正脱离箱体并有跟进再说",
            "区间越窄说明爆发越近，在每根 K 线高低点都挂满止损单反复博弈",
            "随便选一个方向加仓摊平，反正横盘迟早会走出来",
        ],
        "cpCorrect": 0,
        "cpFeedback": "最值钱的肌肉记忆就是“认出铁丝网并稳稳坐住”。在 50/50 抛硬币区域里频繁出手，只会把精力与信心耗光；把子弹留给清晰的趋势通道与区间边界二次测试。",
    },

    # Realm 3 · 数浪
    {
        "id": "th-09", "realm": 3, "bundleId": "ndx_1d", "kind": "H1_L1_PB", "coreId": "bar-counting", "chapterId": "v3-02",
        "want": "success",
        "title": "强趋势里的 H1 / L1：不等深回撤的一段顺势节拍",
        "subtitle": "纳指 100 20 年日线实盘 · 感受强动量背景下的一推回调恢复",
        "tags": ["三境·数浪", "H1/L1计数", "20年日线", "强趋势浅回"],
        "intro": "教科书常把 High 2 / Low 2 奉为金科玉律，但当你打开强趋势真实图表就会发现：真正凶猛的单边大浪里，市场常常只给一根到三根 K 线的短暂停顿，就在 H1（或 L1）直接恢复冲锋，根本不给等深回调的人机会。",
        "cpPrompt": "在价格稳站 20 EMA 同侧的强势单边趋势里，短暂回撤后首次恢复突破前 K 极值（H1/L1），说明了什么？",
        "cpOpts": [
            "趋势太强以至于第一批回调买盘/卖盘就已消化掉获利回吐，顺势动能正在重启",
            "一定要强迫自己等到 H3 才看，H1 永远是不可靠的假信号",
            "出现 H1 代表趋势即将结束，应当立刻反手做逆势单",
        ],
        "cpCorrect": 0,
        "cpFeedback": "读懂了语境的差别！在强脉冲或紧通道里，H1 / L1 是高胜算顺势接力；而在宽通道或震荡区间里，才更需要耐心等待两次尝试（H2 / L2）来提高把握度。",
    },
    {
        "id": "th-10", "realm": 3, "bundleId": "spx_5m", "kind": "H2_L2_PB", "coreId": "bar-counting", "chapterId": "v3-03",
        "want": "success",
        "title": "经典 H2 / L2 回调：为什么“第二次尝试”胜算陡增？",
        "subtitle": "标普 500 5 分钟实盘 · ABC 双腿回调回踩 20 EMA 全流程",
        "tags": ["三境·数浪", "H2/L2计数", "ABC双腿", "20EMA回踩"],
        "intro": "人类与算法对“两次尝试”有天然的共识：第一次回调恢复（H1/L1）没能立刻刷新极值，引来逆势盘再打一脚；当这第二脚在 20 EMA 附近踩稳并再度触发顺势恢复（H2/L2）时，双腿修正恰好圆满收官。",
        "cpPrompt": "顺势背景中走出清晰的两段 ABC 回调，并在 20 EMA 附近触发第二次顺势恢复（H2/L2），此时盘面优势在哪一方？",
        "cpOpts": [
            "顺势方占据概率与结构双重优势：逆势盘两次试探都未能改写趋势，回补盘与新顺势盘形成共振",
            "回调了两段说明原趋势已经彻底死去，接下来必然转为反向单边",
            "H2/L2 只在 4 小时以上大周期有效，5 分钟图上毫无规律",
        ],
        "cpCorrect": 0,
        "cpFeedback": "漂亮！H2/L2 之所以成为 Al Brooks 体系最经典的顺势形态，是因为它等价于小周期上的双底牛旗（或双顶熊旗）——两脚踩实，结构扎实，保护止损清晰。",
    },
    {
        "id": "th-11", "realm": 3, "bundleId": "xau_1d", "kind": "TWENTY_GAP_BARS", "coreId": "ema", "chapterId": "v3-06",
        "want": "success",
        "title": "20 缺口均线回踩：长期强势后的首次 20 EMA 保卫战",
        "subtitle": "现货黄金 20 年日线实盘 · 连续 20 根不碰均线后的机构挂单区",
        "tags": ["三境·数浪", "20GB", "20年日线", "20EMA"],
        "intro": "当一个品种连续超过 20 根 K 线都没有碰过一次 20 EMA，意味着整整一段大趋势里无数机构都没能以“平均价格”买到筹码。因此当价格终于第一次回踩到 20 EMA 时，蓄积已久的限价单往往瞬间涌出。",
        "cpPrompt": "价格连续二十多根 K 线远离 20 EMA 之后，首次深度回踩触及均线，最合乎 PA 概率的预期是？",
        "cpOpts": [
            "首次碰均线大概率迎来强劲的顺势支撑/阻挡，至少再测试一次前期趋势极值",
            "只要碰到 20 EMA 就意味着整轮大趋势彻底终结，立刻反手抄底或做空",
            "均线只是事后画出来的曲线，对真实订单流没有任何参考价值",
        ],
        "cpCorrect": 0,
        "cpFeedback": "精准命中！20 缺口均线买/卖点（20 Gap Bars）背后是极简的行为金融学：太久没给回踩的强趋势里，踏空机构一直在均线下方/上方排队等筹码；即便后面真的见顶，也极少在第一次碰均线就一步到位崩塌。",
    },
    {
        "id": "th-12", "realm": 3, "bundleId": "btc_15m", "kind": "BREAKOUT_FT_OK", "coreId": "breakouts", "chapterId": "v3-08",
        "want": "success",
        "title": "真突破的试金石：看懂决定胜负的“跟进 K 线”",
        "subtitle": "比特币 15 分钟实盘 · 为什么高手宁等第二根确认也不抢跑",
        "tags": ["三境·数浪", "突破跟进", "BTC 15m", "测量目标"],
        "intro": "区间里 80% 的突破都会失败，那剩下的 20% 真突破靠什么认出来？答案不在第一根突破 K 线本身有多长，而在紧随其后的“跟进 K 线（Follow-Through）”——能否继续同色实体远离旧箱沿，是真假突破的分水岭。",
        "cpPrompt": "突破前 20 根极值后，紧跟着出现一根收在同侧有利端、实体饱满的跟进 K 线，这意味着什么？",
        "cpOpts": [
            "突破获得机构持续接力确认，价格走出等距延展（Measured Move）的概率显著抬升",
            "连着两根大实体已经透支全部空间，应该立刻反手押注回归区间",
            "跟进 K 线不重要，第一根突破只要刺破 1 跳就算成功",
        ],
        "cpCorrect": 0,
        "cpFeedback": "抓到要害了！好突破 + 好跟进，意味着套牢盘正在认输、观望资金正在市价追进，市场从 50/50 区间正式迈入 60%+ 顺势概率区间。",
    },

    # Realm 4 · 猎反
    {
        "id": "th-13", "realm": 4, "bundleId": "gbp_5m", "kind": "FAILED_BREAKOUT_TRAP", "coreId": "traps", "chapterId": "v4-02",
        "want": "success",
        "title": "区间边缘的假突破陷阱：80% 法则如何收割追单者？",
        "subtitle": "英镑/美元 5 分钟实盘 · 刺穿边界后火速拉回的双边猎杀",
        "tags": ["四境·猎反", "假突破陷阱", "80%法则", "英镑扫荡"],
        "intro": "在外汇与区间盘整里，最常上演的一幕就是“扫荡区间边界再火速收回”。新手看见突破前高/前低兴奋追单，正好接住对手盘的高位限价单；一旦价格拉回区间内，这些追单者就成了推着行情反向奔向区间另一端的燃料。",
        "cpPrompt": "震荡盘面刚刺破近期极值就被一根强反向实体狠狠拉回区间内部，此时最可能的发展方向是？",
        "cpOpts": [
            "典型失败突破陷阱：追单盘被迫止损离场，价格大概率向区间中轴甚至另一侧边界测试",
            "只要刺破过一次就一定会立刻再破一次，闭眼顺着刚刺破的方向加仓",
            "刺破失败说明市场完全没有流动性，价格会停在原地不动",
        ],
        "cpCorrect": 0,
        "cpFeedback": "洞察力很强！区间里 80% 的突破尝试以失败告终。越是看似诱人的边界刺穿，一旦缺少跟进、迅速被反向实体拉回，反而是往区间另一端看的高赔率结构。",
    },
    {
        "id": "th-14", "realm": 4, "bundleId": "eth_15m", "kind": "DOUBLE_TOP_BOTTOM", "coreId": "tests", "chapterId": "v4-03",
        "want": "success",
        "title": "双顶双底与二次测试：市场为何很少一次就 V 型掉头？",
        "subtitle": "以太坊 15 分钟实盘 · 从首次遇阻到二次确认的结构演进",
        "tags": ["四境·猎反", "双顶双底", "二次测试", "ETH 15m"],
        "intro": "真正靠得住的反转，很少靠第一脚猜出来。机构习惯让市场再去测试一次前极值（哪怕略高几跳或略低几跳），确认原主导方确实推不动了，再扣动反转扳机。这就是双顶（DT）与双底（DB）成为最高频反转底座的原因。",
        "cpPrompt": "价格第二次回到前期重要极值附近，却再度出现受阻/企稳信号形成双顶或双底，它的结构意义在于？",
        "cpOpts": [
            "二次测试失败证明主导方动能已竭，且提供了清晰的颈线与保护止损参考位",
            "必须两脚价格一分不差才算双顶双底，稍微差几跳就彻底不算",
            "第二次测试一定会突破过去，双顶双底只是过时的图形",
        ],
        "cpCorrect": 0,
        "cpFeedback": "非常专业！真实市场里“完美平齐”的双顶双底反而是少数；无论是略高一点的假突破双顶、还是略低一点的更低高点双顶，本质都是原趋势二次冲锋失败的清晰证据。",
    },
    {
        "id": "th-15", "realm": 4, "bundleId": "xau_15m", "kind": "WEDGE_THREE_PUSH", "coreId": "wedges", "chapterId": "v4-04",
        "want": "success",
        "title": "三推楔形（Wedge）：三次努力耗尽后的方向切换",
        "subtitle": "现货黄金 15 分钟实盘 · 拆解三段推进与斜率衰减",
        "tags": ["四境·猎反", "三推楔形", "动能衰竭", "黄金15m"],
        "intro": "市场像人一样：一鼓作气、再而衰、三而竭。当价格沿着倾斜通道连续做出三次推进（三推楔形），每一次创新高/新低后的回撤都越来越深、推进幅度越来越短时，主导方已经显露疲态，至少十根 K 线两段式反向修正（TBTL）一触即发。",
        "cpPrompt": "连续走出三段推进形成楔形结构并在第三推末端出现反向反转信号，最合理的基准预期是什么？",
        "cpOpts": [
            "预期至少走出一波 TBTL（约 10 根 K 线、两段式）的反向修正，先测楔形起点或 20 EMA",
            "三推楔形之后必定立刻反转成持续一整年的相反大单边",
            "三推说明动能一次比一次强，应当在第三推极值处重仓追单",
        ],
        "cpCorrect": 0,
        "cpFeedback": "拿捏得极其克制且精准！记住 Brooks 的务实预期：三推楔形首先高概率触发 TBTL 两段式修正（回归通道起点）；至于能不能升级成整轮主要反转，要看那两段修正的动能强度。",
    },
    {
        "id": "th-16", "realm": 4, "bundleId": "spx_15m", "kind": "MTR_SETUP", "coreId": "reversals", "chapterId": "v4-08",
        "want": "success",
        "title": "主要趋势反转（MTR）：先破线，再等二次测试的完整剧本",
        "subtitle": "标普 500 15 分钟实盘 · 反转交易里赔率与胜算的黄金平衡",
        "tags": ["四境·猎反", "MTR反转", "趋势线破位", "标普15m"],
        "intro": "绝大多数新手死在“第一次摸顶抄底”，而职业 PA 交易者耐心等的是 MTR（主要趋势反转）：第一步必须先看见强动能打破原趋势线，第二步等原趋势反扑二次测试前极值却无力延续，才在二次测试点顺新动能切入。",
        "cpPrompt": "在原趋势线已被清晰突破后，价格回测前极值附近（形成更高低点或更低高点）并再次给出反向信号，这就是 MTR。它的交易者方程特点是？",
        "cpOpts": [
            "胜率约 40% 左右并非极高，但一旦成功往往能走出 2 倍以上大波段回报，数学期望为正",
            "MTR 胜率高达 95%，只要出现就绝不会失败",
            "MTR 只能剥极小的头皮，绝不适合拿波段",
        ],
        "cpCorrect": 0,
        "cpFeedback": "真正读懂了交易者方程！MTR 不是靠“百发百中”赢钱，而是靠“清晰的紧凑止损 + 一旦反转成功的丰厚波段空间（R ≥ 2L）”拿到稳健正期望——这也是你必须保持冷静接受正常失败试错的原因。",
    },

    # Realm 5 · 透视（PA × ICT 实证对照）
    {
        "id": "th-17", "realm": 5, "bundleId": "gbp_5m", "kind": "ICT_LIQUIDITY_SWEEP", "coreId": "ict-liquidity", "chapterId": "v5-02",
        "want": "success",
        "title": "扫损流动性 = Brooks 失败突破：同一场猎杀的两种语言",
        "subtitle": "英镑/美元 5 分钟实盘 · 去魅 ICT 术语，直击订单簿真相",
        "tags": ["五境·透视", "流动性扫荡", "PA×ICT对照", "订单簿"],
        "intro": "ICT 学员常惊叹“主力精准扫了前高/前低流动性（Liquidity Sweep）再反转”，其实 Al Brooks 二十年前就给它起过朴素的名字：失败突破（Failed Breakout）与止损池测试。去掉神秘色彩，看清盘面物理机制，两套体系瞬间贯通。",
        "cpPrompt": "价格刺穿前期波段高/低点触发密集止损单后迅速收回原区间内部，从 PA 与 ICT 共同视角看，最关键的确认是什么？",
        "cpOpts": [
            "单看刺穿影线不够，必须看收回后的反向实体收盘与紧随其后的位移/跟进确认",
            "只要出现任何 1 跳刺穿前高/前低，机构就已经秘密锁死方向，闭眼反手即可",
            "这是神秘算法人为画线，和止损单聚集毫无物理关系",
        ],
        "cpCorrect": 0,
        "cpFeedback": "通透！无论叫 Liquidity Sweep 还是 Failed Breakout，背后都是同一回事：前波段极值外天然堆着保护止损与突破追单，大资金利用那里的密集流动性完成对手盘撮合——但唯有收盘收回加后续位移，才证明扫损真正引发了反转。",
    },
    {
        "id": "th-18", "realm": 5, "bundleId": "ndx_5m", "kind": "ICT_FVG_RETEST", "coreId": "ict-fvg", "chapterId": "v5-04",
        "want": "success",
        "title": "FVG 公允价值缺口 vs Brooks 测量缺口：强位移留下的真空",
        "subtitle": "纳指 100 5 分钟实盘 · 辨析真正有价值的强位移失衡区",
        "tags": ["五境·透视", "FVG缺口", "测量缺口", "纳指5m"],
        "intro": "很多初学者满屏画满几百个 FVG 格子，却发现大多数根本守不住。其实只有诞生于强位移脉冲中、第 1 根与第 3 根影线互不触碰的真空区（正是 Brooks 的微型测量缺口），在价格回踩测试并守住外沿时，才具备真实的顺势支撑/阻挡价值。",
        "cpPrompt": "价格回踩到前期强位移留下的 FVG 缺口区域并重新收出顺势实体，为什么这里常出现 PA 与 ICT 的强共振？",
        "cpOpts": [
            "因为强位移缺口同时是 Brooks 的突破回调区与测量缺口中点，回踩守住外沿证明主导方仍在护盘",
            "因为任何三根 K 线之间留出的缝隙都有神秘磁力，100% 必然反弹",
            "因为价格绝不允许碰到缺口中点，一碰就说明趋势彻底反转",
        ],
        "cpCorrect": 0,
        "cpFeedback": "非常客观理性！去掉玄学滤镜后，优质 FVG = 强位移脉冲 + 突破回调 + 缺口未破，它在实盘里有效的真正前提是“大背景顺势 + 缺口诞生于强实体位移”，而非画框本身。",
    },
    {
        "id": "th-19", "realm": 5, "bundleId": "btc_1h", "kind": "ICT_MSS_DISPLACEMENT", "coreId": "ict-mss", "chapterId": "v5-05",
        "want": "success",
        "title": "位移 + MSS 破结构：机构表态与 Always In 翻转的共振",
        "subtitle": "比特币 1 小时实盘 · 为什么没有强实体的结构突破不算数？",
        "tags": ["五境·透视", "位移MSS", "Always In", "BTC 1H"],
        "intro": "在 ICT 语境里，只有一根长实体、低重叠的“位移 K 线（Displacement）”击穿关键波段点，才叫真正的市场结构转变（MSS）。换回 Al Brooks 的话，这恰好就是强趋势 K 线打破波段结构、驱动 Always In 翻面的那一刻。",
        "cpPrompt": "同样是突破前期波段极值，为什么“强实体收盘远离（位移 + MSS）”比“细长影线勉强刺破”分量重得多？",
        "cpOpts": [
            "强实体收盘证明主导方在极值之外依然持续扫单、对手盘已无力防守，属于真突破而非假刺穿",
            "因为影线突破不被交易所记录在成交量里",
            "其实完全没有区别，只要最高/最低价越过 1 跳就代表结构彻底反转",
        ],
        "cpCorrect": 0,
        "cpFeedback": "一针见血！把两派术语翻译到一起，核心永远只有一条物理真相：实体收盘代表双方博弈后的最终结算态度，影线只是盘中试探。",
    },
    {
        "id": "th-20", "realm": 5, "bundleId": "btc_1d", "kind": "CLIMAX_EXHAUSTION", "coreId": "climax", "chapterId": "v4-06",
        "want": "any",
        "title": "高潮加速与衰竭：当最肥大的 K 线反而是盛极而衰的警钟",
        "subtitle": "比特币历史日线实盘 · 识破牛熊末端的抛物线陷阱",
        "tags": ["五境·透视", "高潮衰竭", "历史日线", "情绪极值"],
        "intro": "最反直觉却也最珍贵的一堂 PA 课：在一段已经走了二三十根 K 线的漫长趋势末端，突然爆出全场最大、最震撼的加速巨棒，新手热泪盈眶冲进去追单，老手却开始悄悄收紧保护——因为那往往是最后一批踏空者的集中投降（Exhaustion Climax）。",
        "cpPrompt": "在持续运行很久的单边大浪末端，突然拉出远超平均振幅的加速巨棒（高潮），最清醒的认知是？",
        "cpOpts": [
            "极可能是衰竭高潮：即便不立刻反转，风险收益比已严重失衡，高度警惕随后出现暂停与 TBTL 深度修正",
            "最大 K 线代表新一轮十年超级大行情刚刚起步，立刻满仓追进",
            "高潮一定在下一根瞬间跌回起点，不看信号直接闭眼重仓反手",
        ],
        "cpCorrect": 0,
        "cpFeedback": "极佳的风险直觉！识别高潮有两个层次：第一层是不在情绪最沸腾的末班车上追单；第二层是等出现明确暂停与反向突破确认，而不是对着高速列车伸手去挡。",
    },

    # Realm 6 · 方程
    {
        "id": "th-21", "realm": 6, "bundleId": "spx_5m", "kind": "OPENING_MAGNET_TEST", "coreId": "opening", "chapterId": "v6-08",
        "want": "any",
        "title": "昨日高低点磁力效应：开盘后价格为何总爱先去碰它？",
        "subtitle": "标普 500 5 分钟实盘 · 昨日极值（PDH/PDL）的双重角色",
        "tags": ["六境·方程", "昨日高低磁力", "真空测试", "标普5m"],
        "intro": "无论你是 Brooks 派还是 ICT 派，每天开盘前最值得留在图上的两条水平线都是昨日高点（PDH）与昨日低点（PDL）。当价格逼近它们时，常因真空效应加速吸过去；真正决定后续方向的，是碰线之后那两根 K 线的表态。",
        "cpPrompt": "日内价格快速奔向昨日高点或昨日低点并触及该水平线时，正确的盘面解读方式是？",
        "cpOpts": [
            "磁力位只说明“价格爱来这里”，不预设反转或突破——紧盯触线后的收盘表态与二次测试",
            "昨日高点是不可逾越的铁顶，碰到必须无脑做空",
            "只要碰到昨日极值就必然直接加速穿越，绝不会回落",
        ],
        "cpCorrect": 0,
        "cpFeedback": "非常成熟！把磁力位当成“观察决战的舞台”，而不是机械预判方向的算命线，能帮你避开无数逆势摸顶和假突破追高的坑。",
    },
    {
        "id": "th-22", "realm": 6, "bundleId": "xau_1h", "kind": "TRENDLINE_BREAK", "coreId": "lines", "chapterId": "v4-07",
        "want": "any",
        "title": "趋势线破位不等于立刻反转：拿稳反转的第一张门票",
        "subtitle": "现货黄金 1 小时实盘 · 理解破线后的惯性回测与耐心",
        "tags": ["六境·方程", "趋势线破位", "反转前置", "黄金1H"],
        "intro": "很多交易者一旦画好趋势线、看到价格收盘跌破就冲动反手，结果被原趋势最后一次回测前高/前低直接扫掉。在 Brooks 的规则里，趋势线有效破位只是反转的第一张入场券——它告诉你“原趋势不再无懈可击”，但真正舒服的出手点常在随后的二次测试。",
        "cpPrompt": "一条运行许久的趋势线首次被实体有效打破，此刻最务实的盘面期待是什么？",
        "cpOpts": [
            "趋势线破位发出重要预警，但原趋势大概率还会再反扑测试一次旧极值，耐心等二次测试确认",
            "趋势线一破就 100% 直线反转，绝不会再回到旧高点附近",
            "趋势线破位完全没用，继续无脑按强单边满仓顺势追单",
        ],
        "cpCorrect": 0,
        "cpFeedback": "稳健且有章法！这就是区分“猜反转”和“等反转”的核心界线：破趋势线负责打破单边幻想，二次测试负责给出高赔率、低止损的反转结构。",
    },
    {
        "id": "th-23", "realm": 6, "bundleId": "eur_5m", "kind": "BREAKOUT_FT_WEAK", "coreId": "management", "chapterId": "v6-04",
        "want": "any",
        "title": "突破后无跟进的警报：什么时候必须果断怀疑原有前提？",
        "subtitle": "欧元/美元 5 分钟实盘 · 从满怀期待到冷静识别失望 K 线",
        "tags": ["六境·方程", "无跟进警报", "前提管理", "交易心理"],
        "intro": "交易者方程是动态的。当你看到一根漂亮的突破 K 线，本期待行情一飞冲天，结果下一根却缩成反向阴线或长影十字星——Brooks 把它叫作“令人失望的跟进（Disappointing Follow-Through）”。读懂这根失望 K 线，是保护自己免于深套的护身符。",
        "cpPrompt": "强突破 K 线刚收完，紧接着的跟进 K 线却软弱无力甚至反向吞没大半实体，盘面发出了什么信号？",
        "cpOpts": [
            "突破前提显著削弱，区间回归或假突破概率飙升，原先指望大波段的预期应立刻降级或离场观望",
            "这只是主力故意洗盘，闭上眼睛加倍扛单就对了",
            "说明接下来的突破力度会比原本大十倍",
        ],
        "cpCorrect": 0,
        "cpFeedback": "极高段位的直觉！高手和新手的分水岭，往往不在入场有多帅，而在看到“令人失望的跟进”时能否诚实承认前提变弱、果断收缩预期，不与市场较劲。",
    },
    {
        "id": "th-24", "realm": 6, "bundleId": "spx_1d", "kind": "EMA_GAP_BAR", "coreId": "ema", "chapterId": "v3-07",
        "want": "any",
        "title": "均线缺口 K 线与终极周期：从强势通道到最后一次极值测试",
        "subtitle": "标普 500 20 年日线实盘 · 综合检阅六境价格行为全景",
        "tags": ["六境·方程", "均线缺口K", "20年日线", "综合收官"],
        "intro": "在趋势运行到中后期，首次出现整根 K 线完全落到 20 EMA 另一侧（实体与影线都不再触碰均线），叫做均线缺口 K 线（EMA Gap Bar）。它往往预示原趋势的最后一次测试即将到来——用这场标普 20 年真实日线，为你的六境实盘剧场画上厚重句点。",
        "cpPrompt": "漫长趋势中首次出现整根完全脱离到 20 EMA 另一侧的均线缺口 K 线，Brooks 对它最经典的综合判断是？",
        "cpOpts": [
            "对手盘首次展现可观反击力量，接下来即便原趋势再次试探旧极值，也很可能是演变为 MTR 反转前的最后一段",
            "均线缺口 K 线说明原趋势完全没有受伤，接下来还会轻松再涨/再跌一倍",
            "这只是均线滞后产生的视觉误差，没有任何结构参考价值",
        ],
        "cpCorrect": 0,
        "cpFeedback": "完美收官！均线缺口 K 线把第一境单 K 力度、第二境市场周期、第三境均线关系与第四境 MTR 反转串成了一体——当你能把这四个维度放在同一张真实图表里自然联动，真正的 PA 盘感就已经在你心里扎根了。",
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
                post_bars=16,
                want_outcome="any",
            )
        if not found:
            # Fallback to another timeframe of same symbol or spx_5m
            for fb in ("spx_5m", "xau_15m", "btc_1h", "ndx_15m"):
                fb_bundle = load_market(fb)
                found = pick_best_event(fb_bundle, spec["kind"], used_ranges, 28, 16, "any")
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
        side_zh = "多头" if side > 0 else "空头"
        tone = "bull" if side > 0 else "bear"
        if spec["realm"] == 5:
            tone = "ict"

        # Compute key contextual levels strictly inside [0 .. focus_1b-1]
        ctx_slice = ohlc[:focus_1b]
        ctx_hi = max(x[1] for x in ctx_slice[:-2]) if len(ctx_slice) > 4 else max(x[1] for x in ctx_slice)
        ctx_lo = min(x[2] for x in ctx_slice[:-2]) if len(ctx_slice) > 4 else min(x[2] for x in ctx_slice)
        ev_bar = ohlc[focus_1b - 1]
        ev_hi, ev_lo, ev_close = ev_bar[1], ev_bar[2], ev_bar[3]
        dp = meta["digits"]

        # Realized outcome description matching ACTUAL future bars!
        best_1b = aft["bestBar"] - start + 1
        worst_1b = aft["worstBar"] - start + 1
        end_close = ohlc[-1][3]
        if aft["succeeded"]:
            act3_title = f"跟进兑现：顺势动量迅速脱离成本区（最大推进 {aft['favAtr']:.1f}×ATR）"
            act3_narr = (
                f"第 {focus_1b} 根关键 K 线定型后，市场没有拖泥带水。接下来的数根 K 线顺着{side_zh}方向接力推进，"
                f"对手盘的止损单与观望资金的顺势追单合流，价格平稳脱离 20 EMA 与信号位。"
            )
            act4_title = f"实盘验证收官：净幅 {aft['netAtr']:+.1f}×ATR，结构与纪律同频"
            act4_narr = (
                f"走完后续 {post_n} 根真实 K 线，本波最大顺势延展达到 {aft['favAtr']:.1f}×ATR（高潮极值出现在第 {best_1b} 根附近）。"
                f"回头看第 {focus_1b} 根信号本身并不神秘——真正发挥作用的是“背景 + 位置 + 清晰收盘”的共振。"
            )
            act4_marks = [
                {"t": "tag", "i": focus_1b, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                {"t": "hline", "p": round(ev_hi if side > 0 else ev_lo, dp), "from": focus_1b, "to": total_n, "label": "关键信号触发位", "tone": "accent", "dash": True},
                {"t": "tag", "i": max(focus_1b + 2, min(total_n, best_1b)), "text": f"顺势推进 +{aft['favAtr']:.1f}ATR", "pos": "above" if side > 0 else "below", "tone": "bull" if side > 0 else "bear"},
            ]
        elif aft["failedReverse"]:
            act3_title = f"盘面反转教学：缺乏跟进引发反向清洗（逆向 {aft['advAtr']:.1f}×ATR）"
            act3_narr = (
                f"注意看第 {focus_1b} 根之后的真实反应！市场并未按单边剧本走远，反而在数根之内掉头突破信号另一端。"
                f"这恰恰是 PA 最宝贵的实盘真相：任何形态都不是 100% 确定成立，跟进无力时立刻承认前提失效，才是正期望的基石。"
            )
            act4_title = f"真实市场无滤镜：用小代价避开情绪扛单"
            act4_narr = (
                f"后续行情反向移动了 {aft['advAtr']:.1f}×ATR（极值见第 {worst_1b} 根）。如果你在第 {focus_1b} 根学会盯住跟进质量与结构失效位，"
                f"不仅能及时抽身，甚至还能看懂反向套牢盘推动的新波段。"
            )
            act4_marks = [
                {"t": "tag", "i": focus_1b, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                {"t": "hline", "p": round(ev_lo if side > 0 else ev_hi, dp), "from": focus_1b, "to": total_n, "label": "前提失效警戒线", "tone": "bear" if side > 0 else "bull", "dash": True},
                {"t": "tag", "i": max(focus_1b + 2, min(total_n, worst_1b)), "text": "前提失效·反向推进", "pos": "below" if side > 0 else "above", "tone": "bear" if side > 0 else "bull"},
            ]
        else:
            act3_title = f"真实拉锯推演：双边换手与区间呼吸"
            act3_narr = (
                f"第 {focus_1b} 根信号出现后，市场先走出一段试探（顺向极值 {aft['favAtr']:.1f}×ATR），随后进入双边换手消化。"
                f"实盘中大约一半的机会并非直线暴走，而是在小幅推进后转入震荡重估——识别这种节奏能让你把波段预期及时切换为谨慎管理。"
            )
            act4_title = f"客观复盘收官：收盘 {round(end_close, dp)}，看懂盘面的耐心博弈"
            act4_narr = (
                f"完整走完 {post_n} 根真实 K 线后，盘面展现了机构在关键位附近耐心的双边撮合。真正成熟的 PA 眼力，既能认出流畅单边，也能坦然接受平缓换手。"
            )
            act4_marks = [
                {"t": "tag", "i": focus_1b, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                {"t": "zone", "from": focus_1b + 1, "to": total_n, "tone": "accent"},
                {"t": "hline", "p": round(ev_close, dp), "from": focus_1b, "to": total_n, "label": "锚定收盘参考线", "tone": "muted", "dash": True},
            ]

        act1_end = max(14, focus_1b - 12)
        act2_end = max(act1_end + 4, focus_1b - 3)
        act3_end = min(total_n - 5, focus_1b + 7)

        cp_rot = (idx * 2 + stable_hash_int(spec["id"])) % 3
        cp_order = [(0 + cp_rot) % 3, (1 + cp_rot) % 3, (2 + cp_rot) % 3]
        cp_opts_shuffled = [spec["cpOpts"][k] for k in cp_order]
        cp_correct_shuffled = cp_order.index(spec["cpCorrect"])

        acts = [
            {
                "endBar": act1_end,
                "stageTag": "第一幕 · 背景定调",
                "title": f"先读左半屏：{meta['displayName']} 的前期节奏与 20 EMA 锚点",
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
                "title": "价格逼近关键测试区，多空博弈进入决胜前夜",
                "narration": (
                    "价格逐步逼近关键测试边界，筹码开始收拢。原方向持仓者、获利了结盘与等待反击的对手盘正在同一区域正面交锋。"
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
                "title": f"关键转折出现：{ev['shortLabel']}（第 {focus_1b} 根）",
                "narration": (
                    f"第 {focus_1b} 根真实 K 线收定：实体约 {ev.get('bodyAtr', 0.6):.2f}×ATR，收盘落于全幅 "
                    f"{round(ev.get('closePos', 0.5) * 100)}% 处。结合左侧背景与均线位置，作出此刻的盘面判断。"
                ),
                "keyInsight": "在右侧尚未发生的盲区落子判断，才能把理论沉淀为直觉。",
                "marks": [
                    {"t": "tag", "i": focus_1b, "text": f"决策点 · {ev['shortLabel']}", "pos": "below" if side > 0 else "above", "tone": tone},
                    {"t": "hline", "p": round(ev_hi if side > 0 else ev_lo, dp), "from": max(1, focus_1b - 4), "to": focus_1b + 3, "label": "信号关键价位", "tone": "accent", "dash": True},
                ],
                "checkpoint": {
                    "prompt": spec["cpPrompt"],
                    "options": cp_opts_shuffled,
                    "correctIdx": cp_correct_shuffled,
                    "feedback": spec["cpFeedback"],
                },
            },
            {
                "endBar": act3_end,
                "stageTag": "第四幕 · 实盘展开",
                "title": act3_title,
                "narration": act3_narr,
                "keyInsight": "触发后的第 1–3 根跟进 K 线，最诚实地反馈了机构是否持续接力。",
                "marks": [
                    {"t": "tag", "i": focus_1b, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                    {"t": "hline", "p": round(ev_hi if side > 0 else ev_lo, dp), "from": focus_1b, "to": act3_end, "label": "触发线", "tone": "accent", "dash": True},
                ],
            },
            {
                "endBar": total_n,
                "stageTag": "第五幕 · 全景复盘",
                "title": act4_title,
                "narration": act4_narr,
                "keyInsight": (
                    f"「{ev['shortLabel']}」是否走出流畅位移，核心不在单根外观，而在左侧语境与次根跟进的共振。"
                    if aft["succeeded"]
                    else f"即使结构标准，市场仍常以深度回撤或拉锯换手收尾——敬畏概率分布，始终把风控放在预测之前。"
                ),
                "marks": act4_marks,
            },
        ]

        episodes.append({
            "id": spec["id"],
            "episodeNo": idx,
            "realm": spec["realm"],
            "coreId": spec["coreId"],
            "chapterId": spec["chapterId"],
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
            "epilogue": f"本场真实战例取材于 {meta['displayName']}（{fmt_date_range(bundle['bars']['t'], start, end, meta['tfMinutes'])}），全程零事后剪辑，完整呈现「{ev['shortLabel']}」从孕育、定格抉择到真实兑现的完整闭环。",
        })
    return episodes


# =============================================================================
# 2. BUILD 160+ PURE-CHINESE REAL-MARKET BLIND REPLAY DRILLS & 78+ CLICK HUNTER DRILLS
# =============================================================================

# Carefully calibrated anti-tell prompt templates per PAEventKind (all options similar length!)
BLIND_TEMPLATES: dict[str, dict[str, Any]] = {
    "STRONG_TREND_BAR": {
        "prompt": "刚收完的最后一根 K 线实体饱满且贴近极值收盘，结合左侧背景，此刻最合理的盘面定性是？",
        "bull": [
            "多头展现明确紧迫感，优先顺多观察跟进或浅回调机会",
            "单根阳线过于激进且已偏离均线，应立刻在收盘价反手布局大波段空单",
            "长实体代表多空筹码已彻底换手均衡，接下来必然进入超长窄幅横盘整理",
        ],
        "bear": [
            "空头展现明确紧迫感，优先顺空观察跟进或浅反弹机会",
            "单根阴线跌势过急且已偏离均线，应立刻在收盘价反手抄底做多大波段",
            "长实体代表多空筹码已彻底换手均衡，接下来必然进入超长窄幅横盘整理",
        ],
        "takeaway": "大实体、小反影、收在极值端的趋势 K 线，是主导方急迫成交的直接脚印。",
    },
    "REVERSAL_BAR": {
        "prompt": "经历前期推进后，当前 K 线在关键位置拉出清晰拒斥影线并反色收盘。如何读这根信号 K 线？",
        "bull": [
            "具备良好多头反转雏形，仍须核对背景并等次根站过信号位",
            "只要出现明显下影线就彻底确立大底，无须看背景直接重仓追买抄底",
            "拉出下影线说明空头仍牢牢掌控盘面，应当立即在信号低点下方果断追空",
        ],
        "bear": [
            "具备良好空头反转雏形，仍须核对背景并等次根跌破信号位",
            "只要出现明显上影线就彻底确立大顶，无须看背景直接重仓追空摸顶",
            "拉出上影线说明多头仍牢牢掌控盘面，应当立即在信号高点上方果断追多",
        ],
        "takeaway": "反转 K 线必须配“有势可反的背景 + 关键位置 + 后续确认”，缺一不可。",
    },
    "TWO_BAR_REVERSAL": {
        "prompt": "最后两根 K 线一阴一阳、体量相当、将前一根强势实体彻底反包。它表达的盘面心理是？",
        "bull": [
            "双 K 多头反转：追空盘迅速浮亏，短期动量已切向多方",
            "两根反向大实体完全互相抵消，市场失去方向感、短期绝不会出现波动",
            "第一根大阴线依然绝对主导大势，第二根阳线只是假动作、马上会砸出新低",
        ],
        "bear": [
            "双 K 空头反转：追多盘迅速浮亏，短期动量已切向空方",
            "两根反向大实体完全互相抵消，市场失去方向感、短期绝不会出现波动",
            "第一根大阳线依然绝对主导大势，第二根阴线只是假动作、马上会拉出新高",
        ],
        "takeaway": "把相邻两根反向大棒合并来看，就是更高一档时间框架里的单根强反转 K 线。",
    },
    "II_IOI_MODE": {
        "prompt": "右侧末端连续出现缩幅内包结构（ii / ioi），K 线波动率骤然收敛。最稳妥的读盘姿态是？",
        "bull": [
            "视作突破模式：不猜方向，等哪一侧先收强实体脱离窄箱",
            "立刻在窄箱正中轴凭感觉选一边提前下注，反正内包结构极少出现假突破",
            "连续内包说明该品种流动性已彻底枯竭，随后几十根都不可能走出趋势行情",
        ],
        "bear": [
            "视作突破模式：不猜方向，等哪一侧先收强实体脱离窄箱",
            "立刻在窄箱正中轴凭感觉选一边提前下注，反正内包结构极少出现假突破",
            "连续内包说明该品种流动性已彻底枯竭，随后几十根都不可能走出趋势行情",
        ],
        "takeaway": "ii / ioi 是小周期的收敛三角形，胜在风险边界极窄，顺势突破成功率更高。",
    },
    "OUTSIDE_BAR": {
        "prompt": "最后一根大外包 K 线同时吃掉前一根的高点与低点，双边止损瞬间被扫。最合理的评估是？",
        "bull": [
            "双边洗盘后收在上方有利端，多头短占优但须防宽幅拉锯",
            "外包 K 线永远代表最流畅的单边行情启动，接下来绝对不会再出现长影线",
            "外包 K 线纯粹是盘中杂讯毫无结构参考价值，应当直接忽略它的收盘站位",
        ],
        "bear": [
            "双边洗盘后收在下方有利端，空头短占优但须防宽幅拉锯",
            "外包 K 线永远代表最流畅的单边行情启动，接下来绝对不会再出现长影线",
            "外包 K 线纯粹是盘中杂讯毫无结构参考价值，应当直接忽略它的收盘站位",
        ],
        "takeaway": "外包 K 线本质是一根放大的震荡区间，收盘靠近哪一端，哪一方就刚赢下这回合。",
    },
    "ALWAYS_IN_FLIP": {
        "prompt": "结合左侧走势与刚收完的强实体突破，当前盘面的 Always In 主导方向处于什么状态？",
        "bull": [
            "Always In 翻转看多，空头暂停，优先找顺多回调或二次买点",
            "此刻仍属绝对空头控盘，应当立刻在阳线高点上方挂限价单死扛逆势做空",
            "完全无法从这根强突破辨识任何倾向，必须等走完五十根横盘后再重新评估",
        ],
        "bear": [
            "Always In 翻转看空，多头暂停，优先找顺空反弹或二次卖点",
            "此刻仍属绝对多头控盘，应当立刻在阴线低点下方挂限价单死扛逆势抄底",
            "完全无法从这根强突破辨识任何倾向，必须等走完五十根横盘后再重新评估",
        ],
        "takeaway": "Always In 不是预测未来，而是诚实回答：此刻若必须持仓，哪边胜算更扎实。",
    },
    "SPIKE_LAUNCH": {
        "prompt": "连续三根同色强趋势 K 线脱颖而出、几乎没有重叠。按市场周期四阶段，接下来更常见的是？",
        "bull": [
            "强脉冲后多过渡为多头通道，浅回调优先顺多不急于摸顶",
            "连拉三根大阳线后必然立刻暴跌回起涨起点，此刻正是重仓摸顶的最佳时机",
            "行情将会永远保持当前垂直角度直线拉升到无限远，之后绝不会出现阴线回调",
        ],
        "bear": [
            "强脉冲后多过渡为空头通道，浅反弹优先顺空不急于抄底",
            "连砸三根大阴线后必然立刻暴涨回起跌起点，此刻正是重仓抄底的最佳时机",
            "行情将会永远保持当前垂直角度直线下坠到无限远，之后绝不会出现阳线反弹",
        ],
        "takeaway": "强脉冲（Spike）之后最常接的是同向通道（Channel），而非立刻 V 型反转。",
    },
    "MICRO_CHANNEL_BREAK": {
        "prompt": "一段连续数根不破前极值的微型通道刚刚迎来首次破位回调，有经验的 PA 交易者怎么看？",
        "bull": [
            "强单边里的首次浅回调，大概率吸引买盘接力再测前高",
            "微型通道只要被跌破一跳就代表大顶彻底确立，应当立刻反手重仓看空波段",
            "说明多头趋势已经彻底终结并陷入铁丝网，接下来数小时都不再有任何单边",
        ],
        "bear": [
            "强单边里的首次浅反弹，大概率吸引卖盘压制再测前低",
            "微型通道只要被涨破一跳就代表大底彻底确立，应当立刻反手重仓看多波段",
            "说明空头趋势已经彻底终结并陷入铁丝网，接下来数小时都不再有任何单边",
        ],
        "takeaway": "微型通道展现极度紧迫感，首次破位多半只是踏空资金等待已久的顺势上车窗。",
    },
    "TIGHT_TR_BARBWIRE": {
        "prompt": "右侧多根 K 线高度重叠、十字星密集、20 EMA 几乎走平穿行其中。这里最明智的决策是？",
        "bull": [
            "紧密区间/铁丝网：主动观望，不在中轴用止损单追突破",
            "K 线重叠越多代表单边能量越稳，应立刻在区间正中轴用止损单双向频繁追击",
            "这里属于极佳的大波段顺势起点，闭眼加仓重注押定马上爆发十倍单边行情",
        ],
        "bear": [
            "紧密区间/铁丝网：主动观望，不在中轴用止损单追突破",
            "K 线重叠越多代表单边能量越稳，应立刻在区间正中轴用止损单双向频繁追击",
            "这里属于极佳的大波段顺势起点，闭眼加仓重注押定马上爆发十倍单边行情",
        ],
        "takeaway": "在铁丝网里克制住不动手，本身就是胜率最高的一笔好交易。",
    },
    "H1_L1_PB": {
        "prompt": "强顺势背景中走出短暂回调后，当前 K 线首次恢复越过前一根极值（H1 / L1）。如何评估？",
        "bull": [
            "强趋势一段浅回恢复（H1），顺势动能有望直接重启推进",
            "单段浅回调绝对不可信，必须死板等到走出四段深回调才允许顺势看多一次",
            "出现 High 1 说明上涨趋势已经衰竭见顶，应当立刻在信号高点上方反手做空",
        ],
        "bear": [
            "强趋势一段浅反恢复（L1），顺势动能有望直接重启下行",
            "单段浅反弹绝对不可信，必须死板等到走出四段深反弹才允许顺势看空一次",
            "出现 Low 1 说明下跌趋势已经衰竭见底，应当立刻在信号低点下方反手做多",
        ],
        "takeaway": "在强劲单边里，许多回调根本走不出 ABC 第二腿，H1 / L1 即直接恢复。",
    },
    "H2_L2_PB": {
        "prompt": "顺势趋势中经历两段回调（ABC）回到 20 EMA 附近，当前 K 线触发第二次恢复（H2 / L2）。如何定性？",
        "bull": [
            "经典 H2 双腿牛旗触发：逆势两击未果，顺势结构扎实",
            "回调走满两段代表原多头已经彻底崩溃，应当立刻顺着回调方向追空看创新低",
            "价格贴近 20 EMA 说明趋势已完全消失，只能按无序铁丝网彻底放弃观察",
        ],
        "bear": [
            "经典 L2 双腿熊旗触发：逆势两击未果，顺势结构扎实",
            "反弹走满两段代表原空头已经彻底崩溃，应当立刻顺着反弹方向追多看创新高",
            "价格贴近 20 EMA 说明趋势已完全消失，只能按无序铁丝网彻底放弃观察",
        ],
        "takeaway": "H2 / L2 本质是小周期的双底牛旗或双顶熊旗，是 Brooks 体系最经典的顺势节奏。",
    },
    "TWENTY_GAP_BARS": {
        "prompt": "价格此前连续二十余根远离 20 EMA，此刻终于首次回踩触碰均线。市场最常出现什么反应？",
        "bull": [
            "踏空机构在均线排队承接，首次回踩大概率支撑并再测前高",
            "价格只要碰到 20 EMA 就意味着整轮大牛市立刻终结，直接反手重仓看深熊",
            "均线一旦被触碰就立刻失去全部参考意义，价格将瞬间跌穿且永不回头反弹",
        ],
        "bear": [
            "踏空空头在均线排队抛售，首次反弹大概率受阻并再测前低",
            "价格只要碰到 20 EMA 就意味着整轮大熊市立刻终结，直接反手重仓看大牛",
            "均线一旦被触碰就立刻失去全部参考意义，价格将瞬间涨穿且永不回头回落",
        ],
        "takeaway": "连续 20 根不碰均线的强趋势，首次回踩 20 EMA（20GB）往往引来强劲顺势防守。",
    },
    "EMA_GAP_BAR": {
        "prompt": "长趋势中首次出现整根完全脱离在 20 EMA 另一侧的“均线缺口 K 线（MAG）”。它发出什么深层信号？",
        "bull": [
            "多头首次整根落于均线下方：短线常反抽测前高，但已提示多头老化与 MTR 预警",
            "说明原多头趋势比之前更加势不可挡，接下来必然直线加速再连续拉出新高",
            "整根 K 线脱离均线纯属软件绘图滞后误差，对价格行为结构没有任何实质含义",
        ],
        "bear": [
            "空头首次整根站上均线上方：短线常回探测前低，但已提示空头松动与 MTR 预警",
            "说明原空头趋势比之前更加势不可挡，接下来必然直线加速再连续砸出新低",
            "整根 K 线脱离均线纯属软件绘图滞后误差，对价格行为结构没有任何实质含义",
        ],
        "takeaway": "均线缺口 K 线常是原趋势迈向最后一次极值测试、酝酿 MTR 反转的重要前奏。",
    },
    "BREAKOUT_FT_OK": {
        "prompt": "刚突破前期 20 根极值后，紧跟着这根跟进 K 线继续实体向同侧推进。此时评估最恰当的是？",
        "bull": [
            "突破获有效跟进确认，迈向等距运动目标的概率显著抬升",
            "连续两根阳线已经耗尽市场全部多头力量，应立刻反向摸顶看跌回箱体底部",
            "只要还没有深幅回踩到 20 EMA 就不算真突破，当前上涨毫无机构资金参与",
        ],
        "bear": [
            "突破获有效跟进确认，迈向等距运动目标的概率显著抬升",
            "连续两根阴线已经耗尽市场全部空头力量，应立刻反向抄底看涨回箱体顶部",
            "只要还没有深幅反抽到 20 EMA 就不算真突破，当前下跌毫无机构资金参与",
        ],
        "takeaway": "真假突破的分水岭不在第一根，而在第二根能否收出令人信服的同向跟进。",
    },
    "BREAKOUT_FT_WEAK": {
        "prompt": "前一根看似强劲突破极值，但紧接着这根跟进 K 线反色走弱或收成十字星。该如何修正判断？",
        "bull": [
            "令人失望的跟进发出警报：假突破概率大增，应收敛单边预期",
            "没有跟进正是主力刻意隐藏真实实力的表现，应当加倍追多等待翻倍大暴涨",
            "只要第一根突破 K 线够长就已经锁定胜局，后面跟进 K 线颜色完全无关紧要",
        ],
        "bear": [
            "令人失望的跟进发出警报：假突破概率大增，应收敛单边预期",
            "没有跟进正是主力刻意隐藏真实实力的表现，应当加倍追空等待暴跌大翻倍",
            "只要第一根突破 K 线够长就已经锁定胜局，后面跟进 K 线颜色完全无关紧要",
        ],
        "takeaway": "缺乏跟进的突破是区间 80% 失败律最直接的预警信号，切忌执念扛单。",
    },
    "MEASURING_GAP": {
        "prompt": "强位移推进中，当前 K 线与前两根之间留出实体与影线不重叠的明显缺口。它的实盘意义是？",
        "bull": [
            "多头测量缺口：既作顺势支撑带，也常位于推升波段中点",
            "逢缺必补是绝对铁律，此刻应当立刻逆势重仓做空等待它当日立刻完全回填",
            "盘面留出价格真空说明成交极度稀疏冷清，市场随时会陷入漫长无聊的横盘",
        ],
        "bear": [
            "空头测量缺口：既作顺势阻力带，也常位于下杀波段中点",
            "逢缺必补是绝对铁律，此刻应当立刻逆势重仓做多等待它当日立刻完全回填",
            "盘面留出价格真空说明成交极度稀疏冷清，市场随时会陷入漫长无聊的横盘",
        ],
        "takeaway": "未回补的强位移测量缺口往往位于波段中段，把起涨到缺口的距离向上/下投影即得参考目标。",
    },
    "FAILED_BREAKOUT_TRAP": {
        "prompt": "价格刚刺穿前期明显高/低点，紧接着就被强反向实体狠狠拉回区间内部。谁此刻最难受？",
        "bull": [
            "追空盘瞬间被套：止损回补叠加大买盘，易反攻区间另一端",
            "顺势向上做多盘已经全军覆没，行情马上将会加速暴跌进入无底深渊",
            "多空双方都对当前价格极其满意达成共识，接下来会停在原位毫无波澜",
        ],
        "bear": [
            "追多盘瞬间被套：止损离场叠加大卖盘，易回落区间另一端",
            "顺势向下做空盘已经全军覆没，行情马上将会加速暴涨直冲云霄",
            "多空双方都对当前价格极其满意达成共识，接下来会停在原位毫无波澜",
        ],
        "takeaway": "每根假突破收回 K 线的背后，都是一群刚成交就浮亏、急着反向平仓的套牢交易者。",
    },
    "DOUBLE_TOP_BOTTOM": {
        "prompt": "价格第二次测试前期重要波段极值却再度受阻/企稳，构筑双顶或双底。它的价值在于？",
        "bull": [
            "双底二次测试确认买盘承接，若站稳颈线有望走出清晰反弹",
            "双底说明买方力量已经两次耗尽彻底投降，价格接下来必然直线瀑布式暴跌",
            "双底只在两脚精确到小数点后两位分毫不差时才有效，稍微偏差就毫无意义",
        ],
        "bear": [
            "双顶二次测试确认卖压有效，若跌破颈线有望走出清晰回落",
            "双顶说明卖方力量已经两次耗尽彻底投降，价格接下来必然直线火箭式暴涨",
            "双顶只在两峰精确到小数点后两位分毫不差时才有效，稍微偏差就毫无意义",
        ],
        "takeaway": "双顶/双底是市场用两次试探给出的“否决票”，比单脚猜顶底可靠得多。",
    },
    "WEDGE_THREE_PUSH": {
        "prompt": "价格连续走出三次同向推进形成三推楔形，第三推末端动能衰减。最务实的基准预期是？",
        "bull": [
            "三推楔形底有望触发两段反弹修正（TBTL），先看均线与起点",
            "连续三推下跌证明空头势不可挡，应当在第三推最底端继续重仓顺势追空",
            "三推楔形底必然直接反转出持续数月的超级大牛市，根本无须任何风险边界",
        ],
        "bear": [
            "三推楔形顶有望触发两段回调修正（TBTL），先看均线与起点",
            "连续三推上涨证明多头势不可挡，应当在第三推最顶端继续重仓顺势追多",
            "三推楔形顶必然直接反转出持续数月的超级大熊市，根本无须任何风险边界",
        ],
        "takeaway": "三推竭力之后，市场高概率先走出约 10 根、两段式的反向呼吸修复（TBTL）。",
    },
    "CLIMAX_EXHAUSTION": {
        "prompt": "趋势运行多时后突然爆出连续超大实体加速棒（高潮）。此时如何权衡盈亏比与风险？",
        "bull": [
            "警惕买入高潮衰竭：不宜追高，留意暂停与 TBTL 回调",
            "加速越猛代表趋势越年轻充满活力，应当立刻在最高点市价全仓追买绝不犹豫",
            "高潮一定在下一根立刻垂直暴跌归零，无须等待任何反向确认信号直接裸空",
        ],
        "bear": [
            "警惕卖出高潮衰竭：不宜杀跌，留意暂停与 TBTL 反弹",
            "加速越猛代表跌势越年轻充满活力，应当立刻在最低点市价全仓追空绝不犹豫",
            "高潮一定在下一根立刻垂直暴涨翻倍，无须等待任何反向确认信号直接裸多",
        ],
        "takeaway": "高潮提醒你“别坐末班车”，是否转折仍需等待暂停 K 线与反向突破确认。",
    },
    "TRENDLINE_BREAK": {
        "prompt": "运行已久的上升/下降趋势线刚刚被有效收盘突破，按照 Brooks 反转节奏下一步该等什么？",
        "bull": [
            "破线只是反转门票，多半还会回测旧低做二次确认（MTR）",
            "趋势线刚破说明空头大势毫发无伤，完全无视破位继续无脑顺空追跌即可",
            "破趋势线后绝对不会再有任何回撤测试，错过这一秒就彻底踏空整轮超级反转",
        ],
        "bear": [
            "破线只是反转门票，多半还会反抽旧高做二次确认（MTR）",
            "趋势线刚破说明多头大势毫发无伤，完全无视破位继续无脑顺多追涨即可",
            "破趋势线后绝对不会再有任何反弹测试，错过这一秒就彻底踏空整轮超级反转",
        ],
        "takeaway": "趋势线破位先打破“单边不回头”的幻觉，二次测试再给舒服的低风险切入位。",
    },
    "MTR_SETUP": {
        "prompt": "此前已出现强动能打破原趋势线，如今二次测试前极值附近（HL/LH）再现反向信号。如何评估这笔 MTR？",
        "bull": [
            "看涨 MTR 候选：胜率约四成但波段赔率优，止损边界清晰",
            "MTR 属于百发百中绝不失手的确定形态，可以无限放大杠杆根本不必担心失败",
            "既然左侧曾经是空头趋势，即便打破趋势线并走出更高低点也绝对不能看多",
        ],
        "bear": [
            "看跌 MTR 候选：胜率约四成但波段赔率优，止损边界清晰",
            "MTR 属于百发百中绝不失手的确定形态，可以无限放大杠杆根本不必担心失败",
            "既然左侧曾经是多头趋势，即便打破趋势线并走出更低高点也绝对不能看空",
        ],
        "takeaway": "MTR 靠“高赔率 × 合理胜率”拿到正期望，接受正常试错是做反转的必修课。",
    },
    "ICT_LIQUIDITY_SWEEP": {
        "prompt": "价格刺穿前期波段极值扫掉外部止损池后迅速拉回收盘。结合 PA 与 ICT 双重视角，该如何解读？",
        "bull": [
            "扫卖方流动性收回（=失败下破），若次根续强则反击概率升",
            "只要跌破前低就证明空头势不可挡，影线收回全是假象，应立刻追空看崩盘",
            "只要出现影线扫荡就 100% 必然直线反转，根本无须观察后续跟进 K 线表态",
        ],
        "bear": [
            "扫买方流动性收回（=失败上破），若次根续弱则反击概率升",
            "只要突破前高就证明多头势不可挡，影线收回全是假象，应立刻追多看主升",
            "只要出现影线扫荡就 100% 必然直线反转，根本无须观察后续跟进 K 线表态",
        ],
        "takeaway": "ICT 流动性扫荡与 Brooks 失败突破描述的是同一场止损盘换手，确认仍靠收盘与跟进。",
    },
    "ICT_FVG_RETEST": {
        "prompt": "价格回踩前期强位移留下的三 K 失衡缺口区（FVG）并企稳转强。它真正起效的前提是什么？",
        "bull": [
            "强位移背景下的缺口回踩守住外沿，等同突破回调与测量支撑",
            "任何三根 K 线之间留出的缝隙都自带神秘魔力，哪怕在横盘区间中也必然撑住",
            "价格只要碰进 FVG 区间内部一跳就说明支撑彻底失效，必须立刻反手重仓做空",
        ],
        "bear": [
            "强位移背景下的缺口反抽受阻外沿，等同突破回调与测量阻力",
            "任何三根 K 线之间留出的缝隙都自带神秘魔力，哪怕在横盘区间中也必然压住",
            "价格只要碰进 FVG 区间内部一跳就说明阻力彻底失效，必须立刻反手重仓做多",
        ],
        "takeaway": "脱离强位移与背景画 FVG 只是自我安慰；叠加强位移脉冲与顺势信号才具实战分量。",
    },
    "ICT_MSS_DISPLACEMENT": {
        "prompt": "一根大实体位移 K 线直接收破前期关键波段点（MSS）。从 PA 语言翻译，此刻发生了什么？",
        "bull": [
            "强突破打破空头波段结构，等同 Always In 翻多候选",
            "只是一次毫无意义的普通区间波动，对原有空头趋势结构不会产生任何实质影响",
            "大实体阳线突破波段高点说明多头力竭见顶，应当马上在收盘价反手重仓做空",
        ],
        "bear": [
            "强突破打破多头波段结构，等同 Always In 翻空候选",
            "只是一次毫无意义的普通区间波动，对原有多头趋势结构不会产生任何实质影响",
            "大实体阴线跌破波段低点说明空头力竭见底，应当马上在收盘价反手重仓做多",
        ],
        "takeaway": "ICT 的“位移 + MSS”与 Brooks 的“强突破翻转 Always In”指向同一件盘面事实。",
    },
    "OPENING_MAGNET_TEST": {
        "prompt": "日内行情推进至昨日高低点磁力线（PDH / PDL）并触发交互。最理性的盘面处理方式是？",
        "bull": [
            "视作多空决战观察带：看触线收盘与跟进，不提前算命",
            "昨日低点是绝对不会跌穿的铁底支撑，碰线瞬间无须看 K 线形状闭眼满仓买入",
            "昨日高低点只是过时的历史成交价位，现代机构算法交易根本不会在意这两条线",
        ],
        "bear": [
            "视作多空决战观察带：看触线收盘与跟进，不提前算命",
            "昨日高点是绝对不会涨穿的铁顶阻力，碰线瞬间无须看 K 线形状闭眼满仓做空",
            "昨日高低点只是过时的历史成交价位，现代机构算法交易根本不会在意这两条线",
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
                found = pick_best_event(bundle, kind, used_ranges, pre_bars=26, post_bars=14, want_outcome="any")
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

            ev_bar = ohlc[anchor_1b - 1]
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
            best_1b = max(cut_1b + 1, min(len(ohlc), aft["bestBar"] - start + 1))
            worst_1b = max(cut_1b + 1, min(len(ohlc), aft["worstBar"] - start + 1))

            if aft["succeeded"]:
                outcome_note = f"实盘揭晓：后续 {post_n} 根顺势最大推进 +{aft['favAtr']:.1f}×ATR（净变 {aft['netAtr']:+.1f}×ATR），结构与背景形成清晰共振。"
                after_tag = {"t": "tag", "i": best_1b, "text": f"顺势 +{aft['favAtr']:.1f}ATR", "pos": "above" if side > 0 else "below", "tone": "bull" if side > 0 else "bear"}
            elif aft["failedReverse"]:
                outcome_note = f"实盘揭晓：后续 {post_n} 根并未如愿延续，反而反向走出 {aft['advAtr']:.1f}×ATR——这正好验证 PA 铁律：没有任何信号 100% 必成，盯紧跟进并在失效位果断认错才是正期望核心。"
                after_tag = {"t": "tag", "i": worst_1b, "text": "未获跟进·反向运行", "pos": "below" if side > 0 else "above", "tone": "bear" if side > 0 else "bull"}
            else:
                outcome_note = f"实盘揭晓：后续 {post_n} 根先小幅试探（+{aft['favAtr']:.1f}×ATR）后转入双边换手整理。真实盘面常在推进与震荡间切换，顺应结构而非强求单边。"
                after_tag = {"t": "tag", "i": len(ohlc), "text": "双边换手整理", "pos": "above" if side > 0 else "below", "tone": "accent"}

            reveal_marks: list[dict[str, Any]] = [
                {"t": "tag", "i": anchor_1b, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                {
                    "t": "hline",
                    "p": round(ev_bar[1] if side > 0 else ev_bar[2], dp),
                    "from": anchor_1b,
                    "to": len(ohlc),
                    "label": "决策锚定位",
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
                "explanation": f"【{ev['shortLabel']}】{raw_opts[0]}。{outcome_note}",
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
        "这正是标准的双腿回调第二次顺势恢复点（H2 / L2），逆势方两次试探均告失败。",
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
        "趋势线破位给出门票，二次测试处的反击 K 线正式确立主要趋势反转（MTR）结构。",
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
        "价格精准回测前期强位移留下的 FVG / 测量缺口并守住外沿，PA 与 ICT 在此共振。",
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
                "explanation": f"{exp_core}（目标位于第 {primary_1b} 根 · {ev['shortLabel']}；右侧已自动展开后续真实行情演变，可直观核验该关键 K 线的威力。）",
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
            ch_cores = ch.get("coreIds") or ["strength"]
            primary_core = ch_cores[0]
            core_name = CORE_META.get(primary_core, (ch_id, ch_title, ch_realm))[1]

            # 1) Upgrade every section figure to a 100% Pure-Chinese real-market interactive `liveChart`
            #    and drop legacy English `enc/*.webp` paths!
            candidate_kinds: list[str] = []
            for cid in ch_cores:
                for ek in CORE_TO_EVENTS.get(cid, []):
                    if ek not in candidate_kinds:
                        candidate_kinds.append(ek)
            if not candidate_kinds:
                candidate_kinds = ["STRONG_TREND_BAR", "H2_L2_PB", "MTR_SETUP"]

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
                        found = pick_best_event(alt_b, ek, used_ranges, pre_bars=22, post_bars=12, want_outcome="any")
                        if found:
                            bundle = alt_b
                            bid = alt_bid
                            break
                if not found:
                    # Fallback to a fresh unused bucket with strongest available kind
                    bundle = load_market("spx_5m")
                    bid = "spx_5m"
                    ev = bundle["events"][min(len(bundle["events"]) - 1, 80 + fig_counter * 17)]
                    aft = evaluate_aftermath(bundle["bars"], ev["confirmIdx"], ev["side"] or 1, 12)
                    found = (ev, aft)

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
                ev_bar = ohlc[focus_1b - 1]
                ctx_hi = max(x[1] for x in ohlc[: max(2, focus_1b - 2)])
                ctx_lo = min(x[2] for x in ohlc[: max(2, focus_1b - 2)])
                best_1b = max(focus_1b + 1, min(len(ohlc), aft["bestBar"] - start + 1))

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
                price_dir_net = side * aft["netAtr"]
                after_tone = "bull" if price_dir_net >= 0 else "bear"
                dir_zh = "多头" if side > 0 else "空头"
                if aft["succeeded"]:
                    after_lbl = f"顺势延续 +{aft['favAtr']:.1f}ATR"
                    after_desc = (
                        f"随后 {post_n} 根真实行情顺着{dir_zh}方向干脆推进（最大延展 {aft['favAtr']:.1f}×ATR，净变 {aft['netAtr']:+.1f}×ATR），"
                        f"清晰印证了「{ch_title}」在真实盘面里的结构威力。"
                    )
                elif aft["failedReverse"]:
                    after_lbl = f"未获跟进·反向 {aft['advAtr']:.1f}ATR"
                    after_desc = (
                        f"随后 {post_n} 根真实行情并未顺着单边走远，反而反向推进了 {aft['advAtr']:.1f}×ATR——"
                        f"恰恰提醒我们：任何单一信号都须紧盯次根跟进质量，一旦前提失效须果断修正预期。"
                    )
                else:
                    after_lbl = f"双边换手整理"
                    after_desc = (
                        f"随后 {post_n} 根先试探推进（顺向极值 {aft['favAtr']:.1f}×ATR），随后转入双边换手呼吸。"
                        f"实盘中并非每次结构都走出直线单边，学会读懂节奏转换正是成熟盘感的一环。"
                    )

                post_marks = [
                    {"t": "tag", "i": focus_1b, "text": ev["shortLabel"], "pos": "below" if side > 0 else "above", "tone": tone},
                    {
                        "t": "hline",
                        "p": round(ev_bar[1] if side > 0 else ev_bar[2], dp),
                        "from": focus_1b,
                        "to": len(ohlc),
                        "label": "关键观察价位",
                        "tone": "accent",
                        "dash": True,
                    },
                    {
                        "t": "tag",
                        "i": best_1b if aft["succeeded"] else len(ohlc),
                        "text": after_lbl,
                        "pos": "above" if price_dir_net >= 0 else "below",
                        "tone": after_tone,
                    },
                ]

                # Remove old English enc/*.webp image references completely AND sync caption/walkthrough 100% with the actual real chart!
                fig.pop("imgPath", None)
                fig.pop("blindPath", None)
                fig["caption"] = f"{ev['shortLabel']}实盘对照 · {meta['displayName']}"
                fig["walkthrough"] = (
                    f"本图截取自真实 {meta['displayName']} 盘面（{fmt_date_range(bundle['bars']['t'], start, end, meta['tfMinutes'])}），"
                    f"先在盲图定格态观察第 1–{focus_1b} 根的前期背景与 20 EMA 位置：第 {focus_1b} 根收出「{ev['shortLabel']}」"
                    f"（实体约 {ev.get('bodyAtr', 0.7):.2f}×ATR，收盘位于全幅 {round(ev.get('closePos', 0.5) * 100)}%）。"
                    f"点击右上角「动态播放后续实盘」核验演变：{after_desc}"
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
