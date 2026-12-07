#!/usr/bin/env python3
"""
Builds a verified local asset catalog (`scripts/curriculum_assets_map.json`)
grouping all 39 Core PA Capabilities with real existing `public/media/enc/` charts
and `public/data/vault/kcharts.json` interactive diagrams, so our 60 original
independent chapters reference ONLY 100% verified local visual assets.
"""
import json
import os
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VAULT = ROOT / "public" / "data" / "vault"
MEDIA = ROOT / "public" / "media"

catalog = json.loads((VAULT / "catalog.json").read_text(encoding="utf-8"))
cases = json.loads((VAULT / "cases.json").read_text(encoding="utf-8"))
kcharts = json.loads((VAULT / "kcharts.json").read_text(encoding="utf-8"))

cases_by_core = defaultdict(list)
seen_enc = set()
for c in cases:
    img = c["img"]
    rev_path = MEDIA / "enc" / f"{img}.webp"
    blind_path = MEDIA / "enc" / f"{img}m.webp"
    if not rev_path.exists():
        continue
    key = (c["coreId"], img)
    if key in seen_enc:
        continue
    seen_enc.add(key)
    cases_by_core[c["coreId"]].append({
        "imgPath": f"enc/{img}.webp",
        "blindPath": f"enc/{img}m.webp" if blind_path.exists() else None,
        "encTitle": c.get("encTitle", ""),
        "hint": c.get("q", "")[:80],
    })

kcharts_by_core = defaultdict(list)
for kc in kcharts:
    for cid in kc.get("coreIds", []):
        kcharts_by_core[cid].append({
            "id": kc["id"],
            "title": kc["title"],
            "steps": len(kc.get("steps", [])),
        })

cores_out = []
for grp in catalog["coreGroups"]:
    for core in grp["cores"]:
        cid = core["id"]
        cores_out.append({
            "id": cid,
            "name": core["name"],
            "group": grp["group"],
            "realm": core["realm"],
            "desc": core["desc"],
            "encCharts": cases_by_core[cid][:8],
            "kcharts": kcharts_by_core[cid][:6],
        })

out_path = ROOT / "scripts" / "curriculum_assets_map.json"
out_path.write_text(json.dumps({"cores": cores_out}, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Wrote {out_path} with {len(cores_out)} cores.")
for c in cores_out:
    print(f"  [{c['realm']}境] {c['id']:<18} | {c['name']:<14} | enc={len(c['encCharts'])} | kc={len(c['kcharts'])}")
