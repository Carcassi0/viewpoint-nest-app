"""파일럿 표본 추출 + 제안이유 수집 → data/pilot/bills.jsonl

표본: 21·22대, 이질적인 쟁점 영역을 가진 상임위 3곳.
  - 외교통일위 (안보·대북)    : 전수
  - 환경노동위 (노동·환경)    : 대수별 300건
  - 법제사법위 (형사·사법)    : 대수별 250건
22대의 '기후에너지환경노동위원회'는 2025년 개편된 환노위 후신이라 같은 그룹으로 묶음.
"""
import json
import random
import sys
from concurrent.futures import ThreadPoolExecutor

from assembly import ROOT, call

RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "pilot"
OUT.mkdir(parents=True, exist_ok=True)

GROUPS = {
    "외교통일": ({"외교통일위원회"}, None),
    "환경노동": ({"환경노동위원회", "기후에너지환경노동위원회"}, 300),
    "법제사법": ({"법제사법위원회"}, 250),
}
SEED = 20261202

rng = random.Random(SEED)
sample = []
for age in ("21", "22"):
    bills = [json.loads(l) for l in open(RAW / f"bills_{age}.jsonl", encoding="utf-8")]
    for g, (cmts, n) in GROUPS.items():
        pool = sorted((b for b in bills if b["COMMITTEE"] in cmts), key=lambda b: b["BILL_NO"])
        picked = pool if n is None or n >= len(pool) else rng.sample(pool, n)
        for b in picked:
            b["GROUP"] = g
        sample += picked
        print(age, g, len(pool), "->", len(picked), file=sys.stderr)


def summary(b):
    _, rows = call("BPMBILLSUMMARY", 1, 5, BILL_NO=b["BILL_NO"])
    b["SUMMARY"] = rows[0]["SUMMARY"] if rows else None
    return b


with ThreadPoolExecutor(8) as ex:
    sample = list(ex.map(summary, sample))

with open(OUT / "bills.jsonl", "w", encoding="utf-8") as f:
    for b in sample:
        f.write(json.dumps(b, ensure_ascii=False) + "\n")
missing = sum(1 for b in sample if not b["SUMMARY"])
print(f"total {len(sample)}, summary missing {missing}", file=sys.stderr)
