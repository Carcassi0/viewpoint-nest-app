"""21·22대 의원발의 법안 목록과 의원 인적사항 수집 → data/raw/"""
import json
import sys

from assembly import ROOT, fetch_all

RAW = ROOT / "data" / "raw"
RAW.mkdir(parents=True, exist_ok=True)

UNIT_CD = {"21": "100021", "22": "100022"}


def dump(name, rows):
    with open(RAW / name, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"{name}: {len(rows)}", file=sys.stderr)


for age in ("21", "22"):
    dump(f"bills_{age}.jsonl", fetch_all("nzmimeepazxkubdpn", AGE=age))
    dump(f"members_{age}.jsonl", fetch_all("npffdutiapkzbfyvr", UNIT_CD=UNIT_CD[age]))

dump("members_current.jsonl", fetch_all("nwvrqwxyaytdsfvhu"))
