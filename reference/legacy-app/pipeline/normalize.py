"""추출된 쟁점 질문 → 정규 쟁점으로 묶기 (상임위 그룹별 1회 호출).

입력: data/pilot/extractions.jsonl, data/pilot/bills.jsonl
출력: data/pilot/issues.json        정규 쟁점 목록 {cid: question}
      data/pilot/issue_map.jsonl   (BILL_ID, idx, cid, flip)
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

import envload  # noqa: F401  (.env 의 ANTHROPIC_API_KEY 로드)
import anthropic

ROOT = Path(__file__).resolve().parent.parent
PILOT = ROOT / "data" / "pilot"
MODEL = "claude-opus-5-5"
SYSTEM = (Path(__file__).parent / "prompts" / "normalize_v1.md").read_text(encoding="utf-8")

SCHEMA = {
    "type": "object",
    "properties": {
        "canonical": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"cid": {"type": "string"}, "question": {"type": "string"}},
                "required": ["cid", "question"], "additionalProperties": False,
            },
        },
        "mapping": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"id": {"type": "string"}, "cid": {"type": "string"}, "flip": {"type": "boolean"}},
                "required": ["id", "cid", "flip"], "additionalProperties": False,
            },
        },
    },
    "required": ["canonical", "mapping"], "additionalProperties": False,
}


def main():
    client = anthropic.Anthropic()
    group = {json.loads(l)["BILL_ID"]: json.loads(l)["GROUP"] for l in open(PILOT / "bills.jsonl", encoding="utf-8")}
    items = defaultdict(list)  # group -> [(id, domain, question)]
    for line in open(PILOT / "extractions.jsonl", encoding="utf-8"):
        e = json.loads(line)
        for k, iss in enumerate(e.get("issues", [])):
            items[group[e["BILL_ID"]]].append((f"{e['BILL_ID']}#{k}", iss["domain"], iss["issue"]))

    canonical, mapping = {}, []
    for g, rows in items.items():
        rows.sort(key=lambda r: (r[1], r[2]))  # 영역별로 모아 보여주면 묶기가 쉬움
        # 긴 id 대신 짧은 번호로 보내 출력 토큰 절약
        short = {f"q{n}": r for n, r in enumerate(rows)}
        listing = "\n".join(f"{sid} | {d} | {q}" for sid, (_, d, q) in short.items())
        with client.messages.stream(
            model=MODEL, max_tokens=128000,
            system=SYSTEM,
            messages=[{"role": "user", "content": listing}],
            output_config={"effort": "high", "format": {"type": "json_schema", "schema": SCHEMA}},
        ) as s:
            msg = s.get_final_message()
        if msg.stop_reason != "end_turn":
            sys.exit(f"{g}: stop_reason={msg.stop_reason}")
        out = json.loads(next(b.text for b in msg.content if b.type == "text"))
        for c in out["canonical"]:
            canonical[f"{g}:{c['cid']}"] = c["question"]
        seen = set()
        for m in out["mapping"]:
            if m["id"] not in short:
                continue
            seen.add(m["id"])
            bill_id, idx = short[m["id"]][0].split("#")
            mapping.append({"BILL_ID": bill_id, "idx": int(idx), "cid": f"{g}:{m['cid']}", "flip": m["flip"]})
        print(g, len(rows), "->", len(out["canonical"]), "missing", len(set(short) - seen), msg.usage, file=sys.stderr)

    (PILOT / "issues.json").write_text(json.dumps(canonical, ensure_ascii=False, indent=1), encoding="utf-8")
    with open(PILOT / "issue_map.jsonl", "w", encoding="utf-8") as f:
        for m in mapping:
            f.write(json.dumps(m, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
