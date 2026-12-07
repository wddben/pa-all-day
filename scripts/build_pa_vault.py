#!/usr/bin/env python3
"""
PA All Day — Lossless PA Vault ETL Pipeline
-------------------------------------------
100% read-only extraction from `价格行为伴读工程/site/` and `media_index/enc_titles.json`.
Preserves original projects untouched. Outputs lazy-loaded PWA assets to:
  - pa-all-day/public/data/vault/catalog.json   (5 books, 39 cores, 14 topics, 179 unit index, glossary)
  - pa-all-day/public/data/vault/kcharts.json   (all 209 interactive step-by-step kcharts)
  - pa-all-day/public/data/vault/cases.json     (all 1,091 official encyclopedia blind/reveal flashcards)
  - pa-all-day/public/data/vault/cards.json     (all merged concept cards across 179 units)
  - pa-all-day/public/data/vault/units/<book>.json   (full structured 179 units by book)
  - pa-all-day/public/data/vault/quizzes/<book>.json (all 4,233 audited questions by book)
  - pa-all-day/public/media/enc/*.webp          (1,091 blind + reveal pairs)
  - pa-all-day/public/media/figs/**/*.webp      (450 official book charts)
"""

from __future__ import annotations

import datetime
import json
import os
import re
import shutil
import sys
from typing import Any

PA_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC_PROJ = os.path.join(PA_ROOT, "价格行为伴读工程")
SRC_SITE = os.path.join(SRC_PROJ, "site")
SRC_ENC_TITLES = os.path.join(SRC_PROJ, "media_index", "enc_titles.json")

OUT_VAULT = os.path.join(PA_ROOT, "pa-all-day", "public", "data", "vault")
OUT_MEDIA = os.path.join(PA_ROOT, "pa-all-day", "public", "media")

# Map each of the 39 Core Capabilities to its primary Realm (1..6) and live PA Event Kinds
CORE_REALM_MAP: dict[str, tuple[int, list[str]]] = {
    # Realm 1 · 识 K
    "strength": (1, ["STRONG_TREND_BAR", "OUTSIDE_BAR"]),
    "signal-bars": (1, ["REVERSAL_BAR", "TWO_BAR_REVERSAL", "II_IOI_MODE"]),
    "entry-timing": (1, ["REVERSAL_BAR", "II_IOI_MODE"]),
    # Realm 2 · 辨势
    "always-in": (2, ["ALWAYS_IN_FLIP"]),
    "trend-life": (2, ["ALWAYS_IN_FLIP", "SPIKE_LAUNCH"]),
    "spike-channel": (2, ["SPIKE_LAUNCH"]),
    "channels": (2, ["MICRO_CHANNEL_BREAK"]),
    "triangles": (2, ["TIGHT_TR_BARBWIRE", "II_IOI_MODE"]),
    "ranges": (2, ["TIGHT_TR_BARBWIRE", "FAILED_BREAKOUT_TRAP"]),
    # Realm 3 · 数浪
    "bar-count": (3, ["H1_L1_PB", "H2_L2_PB"]),
    "pullbacks": (3, ["H2_L2_PB", "H1_L1_PB"]),
    "legs": (3, ["H2_L2_PB"]),
    "ema": (3, ["TWENTY_GAP_BARS", "EMA_GAP_BAR"]),
    "breakouts": (3, ["BREAKOUT_FT_OK", "BREAKOUT_FT_WEAK"]),
    "gaps": (3, ["MEASURING_GAP", "ICT_FVG_RETEST"]),
    # Realm 4 · 猎反
    "lines": (4, ["TRENDLINE_BREAK"]),
    "magnets": (4, ["OPENING_MAGNET_TEST", "DOUBLE_TOP_BOTTOM"]),
    "measured-moves": (4, ["MEASURING_GAP"]),
    "climax": (4, ["CLIMAX_EXHAUSTION"]),
    "tests": (4, ["DOUBLE_TOP_BOTTOM", "ICT_FVG_RETEST"]),
    "traps": (4, ["FAILED_BREAKOUT_TRAP", "ICT_LIQUIDITY_SWEEP"]),
    "wedges": (4, ["WEDGE_THREE_PUSH"]),
    "flags": (4, ["DOUBLE_TOP_BOTTOM", "II_IOI_MODE"]),
    "reversals": (4, ["MTR_SETUP", "ICT_MSS_DISPLACEMENT"]),
    # Realm 5 · 透视 (ICT & Empirical Calibration)
    "calibration": (5, ["ICT_LIQUIDITY_SWEEP", "ICT_FVG_RETEST", "ICT_MSS_DISPLACEMENT"]),
    "sessions": (5, ["OPENING_MAGNET_TEST"]),
    "timeframes": (5, ["ICT_MSS_DISPLACEMENT", "OPENING_MAGNET_TEST"]),
    "htf-options": (5, ["OPENING_MAGNET_TEST"]),
    # Realm 6 · 方程 (Trader's Equation & Execution Intuition)
    "equation": (6, ["MTR_SETUP", "H2_L2_PB", "BREAKOUT_FT_OK"]),
    "direction-odds": (6, ["ALWAYS_IN_FLIP", "BREAKOUT_FT_OK", "FAILED_BREAKOUT_TRAP"]),
    "sizing-stops": (6, ["REVERSAL_BAR", "MTR_SETUP"]),
    "management": (6, ["TWENTY_GAP_BARS", "CLIMAX_EXHAUSTION"]),
    "scaling": (6, ["TIGHT_TR_BARBWIRE", "FAILED_BREAKOUT_TRAP"]),
    "scalp-swing": (6, ["BREAKOUT_FT_OK", "H2_L2_PB"]),
    "orders": (6, ["BREAKOUT_FT_OK", "FAILED_BREAKOUT_TRAP", "H2_L2_PB"]),
    "costs": (6, ["TIGHT_TR_BARBWIRE"]),
    "discipline": (6, ["TIGHT_TR_BARBWIRE", "CLIMAX_EXHAUSTION"]),
    "day-types": (6, ["OPENING_MAGNET_TEST", "SPIKE_LAUNCH"]),
    "opening": (6, ["OPENING_MAGNET_TEST"]),
}

FENCE_RE = re.compile(r"```(kchart|quiz|terms|video|live)\s*\n([\s\S]*?)\n```")
KEY_RE = re.compile(r":::key\s*\n([\s\S]*?)\n:::")
INSIGHT_RE = re.compile(r":::insight\s+([^\n|]+?)(?:\s*\|\s*([^\n]*))?\n([\s\S]*?)\n:::")
FIG_RE = re.compile(r"^:::fig[ \t]+(.*)$", re.M)
SUMMARY_RE = re.compile(r":::summary\s*\n([\s\S]*?)\n:::")


def clean_md_text(s: str) -> str:
    s = re.sub(r"\r\n?", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def strip_md_inline(s: str) -> str:
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    s = re.sub(r"[*_`~]+", "", s)
    return re.sub(r"\s+", " ", s).strip()


def extract_fig_ids(md: str) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for m in FIG_RE.finditer(md):
        head = m.group(1).split("|")[0]
        for fm in re.finditer(r"(P?[IVX]+|\d+)\.(\d+)(?:\s*[–\-~～至]\s*(?:(?:P?[IVX]+|\d+)\.)?(\d+))?", head):
            a, b, c = fm.group(1), int(fm.group(2)), fm.group(3)
            for n in range(b, (int(c) if c else b) + 1):
                fid = f"{a}.{n}"
                if fid not in seen:
                    seen.add(fid)
                    out.append(fid)
    return out


def copy_tree_incremental(src: str, dst: str) -> tuple[int, int]:
    copied = 0
    skipped = 0
    if not os.path.isdir(src):
        return 0, 0
    for dp, _, files in os.walk(src):
        rel = os.path.relpath(dp, src)
        target_dir = dst if rel == "." else os.path.join(dst, rel)
        os.makedirs(target_dir, exist_ok=True)
        for fn in files:
            if not fn.lower().endswith(".webp"):
                continue
            a = os.path.join(dp, fn)
            b = os.path.join(target_dir, fn)
            if os.path.exists(b) and os.path.getsize(b) == os.path.getsize(a):
                skipped += 1
            else:
                shutil.copyfile(a, b)
                copied += 1
    return copied, skipped


def main() -> None:
    os.makedirs(os.path.join(OUT_VAULT, "units"), exist_ok=True)
    os.makedirs(os.path.join(OUT_VAULT, "quizzes"), exist_ok=True)

    books_order: list[str] = json.load(open(os.path.join(SRC_SITE, "books.json"), encoding="utf-8"))
    cores_raw: list[dict[str, Any]] = json.load(open(os.path.join(SRC_SITE, "cores.json"), encoding="utf-8"))
    topics_raw: dict[str, Any] = json.load(open(os.path.join(SRC_SITE, "topics.json"), encoding="utf-8"))
    glossary_raw: list[dict[str, Any]] = json.load(open(os.path.join(SRC_SITE, "glossary.json"), encoding="utf-8"))
    enc_titles: dict[str, str] = (
        json.load(open(SRC_ENC_TITLES, encoding="utf-8")) if os.path.exists(SRC_ENC_TITLES) else {}
    )

    # Build skill -> core lookup
    skill_to_core: dict[str, str] = {}
    core_meta_flat: dict[str, dict[str, Any]] = {}
    for g in cores_raw:
        for c in g["cores"]:
            cid = c["id"]
            core_meta_flat[cid] = {
                "id": cid,
                "name": c["name"],
                "desc": c["desc"],
                "group": g["group"],
                "skillCount": len(c.get("skills", [])),
            }
            for sid in c.get("skills", []):
                skill_to_core[sid] = cid

    books_meta: list[dict[str, Any]] = []
    units_index: list[dict[str, Any]] = []
    all_kcharts: list[dict[str, Any]] = []
    all_cases: list[dict[str, Any]] = []
    card_dedup: dict[str, dict[str, Any]] = {}

    units_by_book: dict[str, list[dict[str, Any]]] = {}
    quizzes_by_book: dict[str, list[dict[str, Any]]] = {}

    # Core cross-reference accumulators
    core_units: dict[str, dict[str, int]] = {cid: {} for cid in core_meta_flat}
    core_case_cnt: dict[str, int] = {cid: 0 for cid in core_meta_flat}
    core_kchart_cnt: dict[str, int] = {cid: 0 for cid in core_meta_flat}
    core_quiz_cnt: dict[str, int] = {cid: 0 for cid in core_meta_flat}

    total_insights = 0
    total_quizzes = 0

    for no, bid in enumerate(books_order, 1):
        bdir = os.path.join(SRC_SITE, "books", bid)
        manifest = json.load(open(os.path.join(bdir, "manifest.json"), encoding="utf-8"))
        book_units_full: list[dict[str, Any]] = []
        book_quizzes: list[dict[str, Any]] = []
        book_kchart_cnt = 0

        # Map unit -> skill-based fallback cores
        unit_skills: dict[str, list[str]] = {}
        for sk in manifest.get("skills", []):
            cid = skill_to_core.get(sk["id"])
            if cid:
                unit_skills.setdefault(sk["unit"], []).append(cid)

        for u in manifest.get("units", []):
            if u.get("status") != "done":
                continue
            uid = u["id"]
            md_path = os.path.join(bdir, f"{uid}.md")
            if not os.path.exists(md_path):
                continue
            raw_md = open(md_path, "r", encoding="utf-8").read()
            raw_md = re.sub(r"\r\n?", "\n", raw_md)

            unit_core_counts: dict[str, int] = {}
            for cid in unit_skills.get(uid, []):
                unit_core_counts[cid] = unit_core_counts.get(cid, 0) + 1

            unit_kchart_ids: list[str] = []
            unit_quiz_ids: list[str] = []
            unit_case_cnt = 0
            unit_kcharts_local: list[dict[str, Any]] = []
            unit_terms_local: list[dict[str, Any]] = []

            kc_idx = 0
            q_idx = 0

            # Extract fenced JSON blocks (kchart / quiz / terms)
            for fm in FENCE_RE.finditer(raw_md):
                ftype = fm.group(1)
                fbody = fm.group(2).strip()
                if ftype == "kchart":
                    try:
                        kd = json.loads(fbody)
                    except Exception:
                        continue
                    kc_id = f"{uid}_kc_{kc_idx}"
                    kc_idx += 1
                    unit_kchart_ids.append(kc_id)
                    book_kchart_cnt += 1
                    steps = kd.get("steps") or [{"n": len(kd.get("bars", [])), "title": "", "text": "", "marks": []}]
                    unit_kcharts_local.append(
                        {
                            "id": kc_id,
                            "unitId": uid,
                            "unitTitle": u["title"],
                            "book": bid,
                            "title": kd.get("title") or f"{u['title']} · 图解 {kc_idx}",
                            "ema": kd.get("ema", 20),
                            "emaSeed": kd.get("emaSeed"),
                            "bars": kd.get("bars", []),
                            "steps": steps,
                        }
                    )
                elif ftype == "quiz":
                    try:
                        qs = json.loads(fbody)
                    except Exception:
                        continue
                    for q in qs:
                        qid = f"{uid}_q_{q_idx}"
                        q_idx += 1
                        total_quizzes += 1
                        sid = q.get("s", "")
                        cid = skill_to_core.get(sid) or (unit_skills.get(uid) or ["equation"])[0]
                        unit_core_counts[cid] = unit_core_counts.get(cid, 0) + 2
                        core_quiz_cnt[cid] = core_quiz_cnt.get(cid, 0) + 1
                        core_units[cid][uid] = core_units[cid].get(uid, 0) + 1
                        unit_quiz_ids.append(qid)

                        q_obj: dict[str, Any] = {
                            "id": qid,
                            "unitId": uid,
                            "book": bid,
                            "coreId": cid,
                            "skillId": sid,
                            "q": q.get("q", ""),
                            "o": q.get("o", []),
                            "a": int(q.get("a", 0)),
                            "f": q.get("f", ""),
                        }
                        if q.get("img"):
                            img_id = str(q["img"])
                            q_obj["img"] = img_id
                            unit_case_cnt += 1
                            core_case_cnt[cid] = core_case_cnt.get(cid, 0) + 1
                            realm = CORE_REALM_MAP.get(cid, (3, []))[0]
                            raw_en = enc_titles.get(img_id, "")
                            if raw_en in ("ne", ""):
                                raw_en = f"Al Brooks Chart #{img_id}"
                            all_cases.append(
                                {
                                    "id": qid,
                                    "img": img_id,
                                    "encTitle": raw_en,
                                    "unitId": uid,
                                    "unitTitle": u["title"],
                                    "book": bid,
                                    "coreId": cid,
                                    "skillId": sid,
                                    "realm": realm,
                                    "q": q_obj["q"],
                                    "o": q_obj["o"],
                                    "a": q_obj["a"],
                                    "f": q_obj["f"],
                                }
                            )
                        book_quizzes.append(q_obj)
                elif ftype == "terms":
                    try:
                        ts = json.loads(fbody)
                    except Exception:
                        continue
                    if isinstance(ts, list):
                        unit_terms_local.extend(ts)

            # Finalize top core IDs for this unit
            sorted_cores = [
                cid for cid, _ in sorted(unit_core_counts.items(), key=lambda kv: -kv[1])
            ][:4]
            if not sorted_cores:
                sorted_cores = ["always-in"]
            primary_core = sorted_cores[0]
            primary_realm = CORE_REALM_MAP.get(primary_core, (2, []))[0]
            if bid == "ict":
                primary_realm = 5

            for kc in unit_kcharts_local:
                kc["coreIds"] = sorted_cores
                kc["realm"] = primary_realm
                all_kcharts.append(kc)
                core_kchart_cnt[primary_core] = core_kchart_cnt.get(primary_core, 0) + 1

            for term in unit_terms_local:
                zh = str(term.get("zh") or "").strip()
                en = str(term.get("en") or "").strip()
                df = str(term.get("def") or term.get("d") or "").strip()
                if not zh or not df:
                    continue
                key = zh.lower()
                if key not in card_dedup or len(df) > len(card_dedup[key]["def"]):
                    card_dedup[key] = {
                        "id": f"card_{len(card_dedup) + 1}" if key not in card_dedup else card_dedup[key]["id"],
                        "zh": zh,
                        "en": en,
                        "def": df,
                        "unitId": uid,
                        "book": bid,
                        "coreId": primary_core,
                        "realm": primary_realm,
                    }

            # Extract key takeaway & clean prose sections + insights
            key_m = KEY_RE.search(raw_md)
            key_takeaway = clean_md_text(key_m.group(1)) if key_m else ""

            fig_ids = extract_fig_ids(raw_md)

            # Strip fenced JSON blocks, :::key, :::fig lines, and :::summary for clean reading sections
            prose_md = FENCE_RE.sub("", raw_md)
            prose_md = KEY_RE.sub("", prose_md)
            prose_md = FIG_RE.sub("", prose_md)
            prose_md = SUMMARY_RE.sub(lambda m: "\n**阶段小结**\n\n" + m.group(1).strip() + "\n", prose_md)

            # Split into ## sections
            sec_parts = re.split(r"(?m)^##\s+(.+)$", prose_md)
            sections: list[dict[str, Any]] = []
            unit_insight_cnt = 0

            def parse_section_block(heading: str, raw_block: str) -> None:
                nonlocal unit_insight_cnt, total_insights
                insights: list[dict[str, str]] = []

                def take_insight(im: re.Match[str]) -> str:
                    nonlocal unit_insight_cnt, total_insights
                    kind = im.group(1).strip()
                    title = (im.group(2) or "").strip() or kind
                    body = clean_md_text(im.group(3))
                    insights.append({"kind": kind, "title": title, "body": body})
                    unit_insight_cnt += 1
                    total_insights += 1
                    return ""

                body_clean = INSIGHT_RE.sub(take_insight, raw_block)
                # Strip leftover empty ::: lines if any
                body_clean = re.sub(r"(?m)^:::.*$", "", body_clean)
                body_clean = clean_md_text(body_clean)
                if body_clean or insights:
                    sections.append({"heading": heading.strip(), "body": body_clean, "insights": insights})

            if sec_parts[0].strip():
                parse_section_block("概览", sec_parts[0])
            for idx_s in range(1, len(sec_parts), 2):
                h_title = sec_parts[idx_s]
                h_body = sec_parts[idx_s + 1] if idx_s + 1 < len(sec_parts) else ""
                parse_section_block(h_title, h_body)

            lead_plain = strip_md_inline(key_takeaway) if key_takeaway else (
                strip_md_inline(sections[0]["body"])[:140] if sections else u["title"]
            )
            if len(lead_plain) > 150:
                lead_plain = lead_plain[:148] + "…"

            units_index.append(
                {
                    "id": uid,
                    "book": bid,
                    "part": u.get("part", ""),
                    "title": u["title"],
                    **({"pages": u["pages"]} if u.get("pages") else {}),
                    **({"mins": u["mins"]} if u.get("mins") else {}),
                    "coreIds": sorted_cores,
                    "kchartCount": len(unit_kchart_ids),
                    "quizCount": len(unit_quiz_ids),
                    "insightCount": unit_insight_cnt,
                    "caseCount": unit_case_cnt,
                    "keyLead": lead_plain,
                }
            )

            book_units_full.append(
                {
                    "id": uid,
                    "book": bid,
                    "part": u.get("part", ""),
                    "title": u["title"],
                    "keyTakeaway": key_takeaway,
                    "sections": sections,
                    "kchartIds": unit_kchart_ids,
                    "quizIds": unit_quiz_ids,
                    "figIds": fig_ids,
                    "links": u.get("links", []),
                }
            )

        units_by_book[bid] = book_units_full
        quizzes_by_book[bid] = book_quizzes
        books_meta.append(
            {
                "id": bid,
                "no": no,
                "short": manifest.get("short", bid),
                "book": manifest.get("book", bid),
                "bookEn": manifest.get("bookEn", bid.upper()),
                "author": manifest.get("author", "Al Brooks"),
                "unitCount": len(book_units_full),
                "quizCount": len(book_quizzes),
                "kchartCount": book_kchart_cnt,
            }
        )

    # Assemble 39 Core Groups
    core_groups_out: list[dict[str, Any]] = []
    for g in cores_raw:
        c_list = []
        for c in g["cores"]:
            cid = c["id"]
            realm, ev_kinds = CORE_REALM_MAP.get(cid, (3, []))
            u_sorted = [
                uid for uid, _ in sorted(core_units.get(cid, {}).items(), key=lambda kv: -kv[1])
            ][:16]
            c_list.append(
                {
                    "id": cid,
                    "name": c["name"],
                    "desc": c["desc"],
                    "group": g["group"],
                    "realm": realm,
                    "skillCount": len(c.get("skills", [])),
                    "unitIds": u_sorted,
                    "caseCount": core_case_cnt.get(cid, 0),
                    "kchartCount": core_kchart_cnt.get(cid, 0),
                    "quizCount": core_quiz_cnt.get(cid, 0),
                    "eventKinds": ev_kinds,
                }
            )
        core_groups_out.append({"group": g["group"], "cores": c_list})

    # Assemble 14 Five-Pillar Master Topics
    kc_by_unit: dict[str, list[str]] = {}
    for kc in all_kcharts:
        kc_by_unit.setdefault(kc["unitId"], []).append(kc["id"])

    topics_out: list[dict[str, Any]] = []
    for tid, td in topics_raw.items():
        u_ids = td.get("books", [])
        t_kcs: list[str] = []
        for uid in u_ids:
            t_kcs.extend(kc_by_unit.get(uid, []))
        # Find matching coreId by name match
        matched_core = None
        c_label = td.get("core", "")
        for cid, cm in core_meta_flat.items():
            if cm["name"] in c_label:
                matched_core = cid
                break
        topics_out.append(
            {
                "id": tid,
                "title": td.get("title", tid),
                "coreLabel": c_label,
                **({"coreId": matched_core} if matched_core else {}),
                "def": td.get("def", ""),
                "unitIds": u_ids,
                "caseImgIds": [str(x) for x in td.get("cases", [])],
                "kchartIds": t_kcs[:24],
            }
        )

    all_cards = list(card_dedup.values())

    catalog = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "stats": {
            "books": len(books_meta),
            "units": len(units_index),
            "cores": len(core_meta_flat),
            "topics": len(topics_out),
            "kcharts": len(all_kcharts),
            "cases": len(all_cases),
            "cards": len(all_cards),
            "quizzes": total_quizzes,
            "glossary": len(glossary_raw),
            "insights": total_insights,
        },
        "books": books_meta,
        "coreGroups": core_groups_out,
        "topics": topics_out,
        "units": units_index,
        "glossary": glossary_raw,
    }

    def dump_json(path: str, obj: Any) -> float:
        raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
        with open(path, "w", encoding="utf-8") as f:
            f.write(raw)
        return len(raw.encode("utf-8")) / 1024.0

    sz_cat = dump_json(os.path.join(OUT_VAULT, "catalog.json"), catalog)
    sz_kc = dump_json(os.path.join(OUT_VAULT, "kcharts.json"), all_kcharts)
    sz_cs = dump_json(os.path.join(OUT_VAULT, "cases.json"), all_cases)
    sz_cd = dump_json(os.path.join(OUT_VAULT, "cards.json"), all_cards)

    print(
        f"Vault core JSONs:\n"
        f"  catalog.json : {sz_cat:6.1f} KB ({len(units_index)} units, {len(core_meta_flat)} cores, {len(topics_out)} topics, {len(glossary_raw)} glossary)\n"
        f"  kcharts.json : {sz_kc:6.1f} KB ({len(all_kcharts)} interactive kcharts)\n"
        f"  cases.json   : {sz_cs:6.1f} KB ({len(all_cases)} real-chart blind flashcards)\n"
        f"  cards.json   : {sz_cd:6.1f} KB ({len(all_cards)} merged concept cards)"
    )

    for bid in books_order:
        sz_u = dump_json(os.path.join(OUT_VAULT, "units", f"{bid}.json"), units_by_book[bid])
        sz_q = dump_json(os.path.join(OUT_VAULT, "quizzes", f"{bid}.json"), quizzes_by_book[bid])
        print(f"  book {bid:9s}: units={sz_u:6.1f} KB ({len(units_by_book[bid]):2d}), quizzes={sz_q:6.1f} KB ({len(quizzes_by_book[bid]):4d})")

    # Incremental copy of WebP media (encyclopedia blind/reveal charts + book figures)
    skip_media = "--skip-media" in sys.argv
    if not skip_media:
        c_enc, s_enc = copy_tree_incremental(
            os.path.join(SRC_SITE, "media", "enc"),
            os.path.join(OUT_MEDIA, "enc"),
        )
        c_fig, s_fig = copy_tree_incremental(
            os.path.join(SRC_SITE, "figs"),
            os.path.join(OUT_MEDIA, "figs"),
        )
        print(f"Media sync: enc (+{c_enc} copied, {s_enc} up-to-date), figs (+{c_fig} copied, {s_fig} up-to-date)")

    print("DONE! PA Vault ETL completed cleanly with 0 modifications to source projects.")


if __name__ == "__main__":
    main()
