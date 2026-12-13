#!/usr/bin/env python3
"""
PA All Day — Original Six-Volume Curriculum Quality Gate & Index Compiler
-------------------------------------------------------------------------
Validates all 6 volumes (`public/data/curriculum/vol1.json` .. `vol6.json`):
1. Structural completeness (6 volumes x 10 chapters = 60 chapters, all 39 coreIds covered)
2. Zero external book/video dependency leaks (p.XX, PDF, 伴读站, 打开原书, 视频第X讲, etc.)
3. Zero acceleration/hype words (闪电战, 秒杀, 一秒, 三秒, 10分钟, 殿堂级, 必胜, 稳赚, etc.)
4. Minimum substantive prose density (>= 1,400 Chinese chars per chapter)
5. 100% verified local media files (`public/media/...`) & `kchartIds` (`public/data/vault/kcharts.json`)
6. Anti-cheating quiz check (correct option is not systematically the longest)
7. Compiles `public/data/curriculum/index.json` when audit passes.
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CURR_DIR = ROOT / "public" / "data" / "curriculum"
MEDIA_DIR = ROOT / "public" / "media"
VAULT_DIR = ROOT / "public" / "data" / "vault"

VOLUMES = [
    ("vol1", 1, 1, "卷一·识K", "单根语言与买卖压力", "从零读懂每一根 K 线的实体、影线、收盘权与候选信号结构"),
    ("vol2", 2, 2, "卷二·辨势", "Always In、市场周期与语境过滤", "先看清市场此刻处于脉冲、通道、区间还是铁丝网，再谈一切细节"),
    ("vol3", 3, 3, "卷三·数浪", "回调计数、均线关系、突破与缺口", "掌握 H1/H2 回调节奏、20 EMA 公允锚、突破跟进与测量缺口"),
    ("vol4", 4, 4, "卷四·猎反", "形态、磁力、陷阱、高潮与主要反转", "识别谁被套在错误一边，学会等待趋势线突破与二次测试失败"),
    ("vol5", 5, 5, "卷五·透视", "ICT ↔ Brooks 实证双语对照", "在同一张真实 K 线上祛魅对照流动性扫荡、FVG、位移与交易时段"),
    ("vol6", 6, 6, "卷六·方程", "交易者方程、日内结构与长期修炼", "把读图还原为 P×R−(1−P)×L 的概率决策，建立克制耐用的盘感习惯"),
]

FORBIDDEN_BOOK_VIDEO = re.compile(
    r"(?:iPad\s*PDF|PDF\s*第\s*\d+|伴读站|打开原书|对照原书|原书图\s*[A-Z0-9.]+|(?<![a-zA-Z])p\.\s*\d+|视频第\s*\d+\s*讲|跳到那一秒|点开跳到)",
    re.IGNORECASE,
)

FORBIDDEN_HYPE = re.compile(
    r"(?:闪电战|闪电特训|秒杀|一秒口诀|三秒条件反射|0\.5\s*秒|10\s*分钟速成|殿堂级|神级|必胜|稳赚|起爆|绞肉机|梦寐以求|暴富|轻松拿下|秒认|连击火焰|毫秒计时)"
)

FORBIDDEN_STALE_EXERCISE = re.compile(
    r"(?:_kc_|动态图解|显微剧场|真图道场|盲盒模式|GBP|JPY|ETH|英镑|日元|以太坊|"
    r"(?:SPX|标普\s*500)\s*[·]?\s*(?:15m|1H|4H)|"
    r"(?:NDX|纳指\s*100)\s*[·]?\s*(?:15m|1H|4H)|"
    r"(?:XAU|黄金)\s*[·]?\s*(?:5m|1H|4H)|"
    r"(?:BTC|比特币)\s*[·]?\s*(?:5m|1H|4H)|"
    r"(?:EUR|欧元/美元)\s*[·]?\s*(?:5m|4H))"
)


def count_zh_chars(text: str) -> int:
    return len(re.findall(r"[\u4e00-\u9fff0-9A-Za-z]", text))


def chapter_text_blob(ch: dict) -> str:
    parts = [ch.get("title", ""), ch.get("subtitle", ""), ch.get("coreAnchor", ""), ch.get("practiceExercise", "")]
    parts.extend(ch.get("takeaways", []))
    for sec in ch.get("sections", []):
        parts.append(sec.get("heading", ""))
        parts.extend(sec.get("paragraphs", []))
        c = sec.get("callout")
        if c:
            parts.extend([c.get("title", ""), c.get("body", "")])
        fig = sec.get("figure")
        if fig:
            parts.extend([fig.get("caption", ""), fig.get("walkthrough", "")])
    for q in ch.get("questions", []):
        parts.extend([q.get("q", ""), q.get("f", "")])
        parts.extend(q.get("o", []))
    return "\n".join(parts)


def main() -> int:
    strict = "--strict" in sys.argv
    catalog = json.loads((VAULT_DIR / "catalog.json").read_text(encoding="utf-8"))
    legacy_charts = VAULT_DIR / "kcharts.json"
    kcharts = json.loads(legacy_charts.read_text(encoding="utf-8")) if legacy_charts.exists() else []
    valid_cores = {c["id"] for g in catalog["coreGroups"] for c in g["cores"]}
    valid_kcharts = {kc["id"] for kc in kcharts}

    errors: list[str] = []
    warnings: list[str] = []
    all_chapters_idx = []
    volumes_meta = []
    covered_cores: set[str] = set()
    total_chars = 0
    longest_correct_q = 0
    total_q = 0

    for vid, no, realm, short, title, subtitle in VOLUMES:
        vpath = CURR_DIR / f"{vid}.json"
        if not vpath.exists():
            msg = f"Missing volume file: {vpath.name}"
            (errors if strict else warnings).append(msg)
            continue

        chapters = json.loads(vpath.read_text(encoding="utf-8"))
        if len(chapters) != 10:
            errors.append(f"{vid}.json has {len(chapters)} chapters (expected 10)")

        volumes_meta.append({
            "id": vid,
            "no": no,
            "realm": realm,
            "short": short,
            "title": title,
            "subtitle": subtitle,
            "chapterCount": len(chapters),
        })

        for ch in chapters:
            cid = ch.get("id", "UNKNOWN")
            blob = chapter_text_blob(ch)
            chars = count_zh_chars(blob)
            total_chars += chars

            if chars < 1400:
                errors.append(f"[{cid}] Too thin: {chars} chars (< 1400 minimum)")

            m_bv = FORBIDDEN_BOOK_VIDEO.findall(blob)
            if m_bv:
                errors.append(f"[{cid}] Book/video dependency leak: {m_bv[:3]}")

            m_hype = FORBIDDEN_HYPE.findall(blob)
            if m_hype:
                errors.append(f"[{cid}] Forbidden acceleration/hype wording: {m_hype[:3]}")

            m_stale_ex = FORBIDDEN_STALE_EXERCISE.findall(ch.get("practiceExercise", ""))
            if m_stale_ex:
                errors.append(f"[{cid}] Stale market/timeframe/kchart in practiceExercise: {m_stale_ex[:3]}")

            for core_id in ch.get("coreIds", []):
                if core_id not in valid_cores:
                    errors.append(f"[{cid}] Invalid coreId: {core_id}")
                else:
                    covered_cores.add(core_id)

            for kcid in ch.get("kchartIds", []):
                if kcid not in valid_kcharts:
                    errors.append(f"[{cid}] Missing kchartId: {kcid}")

            fig_cnt = 0
            for sec in ch.get("sections", []):
                fig = sec.get("figure")
                if fig:
                    fig_cnt += 1
                    lc = fig.get("liveChart")
                    if lc:
                        if not lc.get("bars") or len(lc["bars"]) < 15:
                            errors.append(f"[{cid}] Invalid liveChart bars count")
                    elif fig.get("imgPath"):
                        p1 = MEDIA_DIR / fig["imgPath"]
                        if not p1.exists():
                            errors.append(f"[{cid}] Missing image file: {fig['imgPath']}")
                    else:
                        errors.append(f"[{cid}] Figure missing both liveChart and imgPath")

            if fig_cnt < 1:
                warnings.append(f"[{cid}] No embedded chart figure")

            qs = ch.get("questions", [])
            if len(qs) < 3:
                errors.append(f"[{cid}] Only {len(qs)} questions (expected >= 3)")
            for q in qs:
                total_q += 1
                opts = q.get("o", [])
                ans = q.get("a", 0)
                if not (0 <= ans < len(opts)):
                    errors.append(f"[{cid}] Invalid question answer index in {q.get('id')}")
                elif len(opts) >= 3:
                    lens = [len(o) for o in opts]
                    ans_len = lens[ans]
                    other_max = max(l for idx, l in enumerate(lens) if idx != ans)
                    if ans_len > other_max:
                        longest_correct_q += 1
                    if other_max > 0 and ans_len / other_max > 1.38:
                        warnings.append(f"[{cid}/{q.get('id')}] Correct option much longer ({ans_len} vs {other_max})")

            all_chapters_idx.append({
                "id": cid,
                "volume": vid,
                "order": ch["order"],
                "realm": ch["realm"],
                "title": ch["title"],
                "subtitle": ch["subtitle"],
                "coreIds": ch["coreIds"],
                "readingMins": ch.get("readingMins", max(5, round(chars / 320))),
                "coreAnchor": ch["coreAnchor"],
                "kchartCount": len(ch.get("kchartIds", [])),
                "questionCount": len(qs),
                "figureCount": fig_cnt,
            })

    # Also verify v4 interactive bundles (`theaters.json`, `drills.json`, `cards.json`)
    v4_dir = ROOT / "public" / "data" / "v4"
    for fname in ("theaters.json", "drills.json", "cards.json"):
        fp = v4_dir / fname
        if not fp.exists():
            errors.append(f"Missing v4 bundle: {fname}")
            continue
        raw_txt = fp.read_text(encoding="utf-8")
        m_bv = FORBIDDEN_BOOK_VIDEO.findall(raw_txt)
        m_hp = FORBIDDEN_HYPE.findall(raw_txt)
        if m_bv:
            errors.append(f"[v4/{fname}] Book/video leak: {m_bv[:3]}")
        if m_hp:
            errors.append(f"[v4/{fname}] Forbidden hype wording: {m_hp[:3]}")
        if "enc/" in raw_txt:
            errors.append(f"[v4/{fname}] Legacy English enc/ reference found")

    if strict:
        missing_cores = sorted(valid_cores - covered_cores)
        if missing_cores:
            errors.append(f"Uncovered coreIds ({len(missing_cores)}): {missing_cores}")

    if strict and "--check" in sys.argv:
        index = json.loads((CURR_DIR / "index.json").read_text(encoding="utf8"))
        if (index["chapters"] != all_chapters_idx or index["volumes"] != volumes_meta
                or index["totalChars"] != total_chars or index["totalChapters"] != len(all_chapters_idx)):
            errors.append("Outdated curriculum index. Run audit_curriculum.py --strict")

    if total_q > 0:
        ratio = longest_correct_q / total_q
        print(f"Quiz anti-tell check: correct-is-longest = {longest_correct_q}/{total_q} ({ratio*100:.1f}%)")
        if strict and ratio > 0.45:
            warnings.append(f"Correct option is longest in {ratio*100:.1f}% of questions (target <= 45%)")

    print(f"Audited {len(all_chapters_idx)} chapters across {len(volumes_meta)} volumes | Total chars: {total_chars:,} | Covered cores: {len(covered_cores)}/39")
    print(f"Errors: {len(errors)} | Warnings: {len(warnings)}")
    for e in errors[:30]:
        print("  [ERROR]", e)
    for w in warnings[:20]:
        print("  [WARN] ", w)

    if len(all_chapters_idx) > 0 and not errors and "--check" not in sys.argv:
        CURR_DIR.mkdir(parents=True, exist_ok=True)
        index_obj = {
            "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "totalChapters": len(all_chapters_idx),
            "totalChars": total_chars,
            "volumes": volumes_meta,
            "chapters": all_chapters_idx,
        }
        (CURR_DIR / "index.json").write_text(
            json.dumps(index_obj, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"Compiled -> {CURR_DIR / 'index.json'}")

    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
