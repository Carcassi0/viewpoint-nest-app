"""LLM 쟁점·입장 추출 (Claude).

사용법:
  python extract.py try N          # 앞에서 N건을 동기 호출로 시험 (결과: data/pilot/extract_try.jsonl)
  python extract.py submit         # 전체를 Message Batches로 제출
  python extract.py collect        # 배치 결과 수집 → data/pilot/extractions.jsonl
"""
import json
import random
import re
import sys
import time
from pathlib import Path

import envload  # noqa: F401  (.env 의 ANTHROPIC_API_KEY 로드)
import anthropic
from anthropic.types.message_create_params import MessageCreateParamsNonStreaming
from anthropic.types.messages.batch_create_params import Request

ROOT = Path(__file__).resolve().parent.parent
PILOT = ROOT / "data" / "pilot"
RAW = ROOT / "data" / "raw"
PROMPT_VERSION = "extract_v1"
MODEL = "claude-opus-5-5"
EFFORT = "medium"

SYSTEM = (Path(__file__).parent / "prompts" / f"{PROMPT_VERSION}.md").read_text(encoding="utf-8")

SCHEMA = {
    "type": "object",
    "properties": {
        "substantive": {"type": "boolean"},
        "issues": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "issue": {"type": "string"},
                    "stance": {"type": "string", "enum": ["support", "oppose"]},
                    "strength": {"type": "integer", "enum": [1, 2]},
                    "contested": {"type": "integer", "enum": [0, 1, 2]},
                    "evidence": {"type": "string"},
                    "domain": {"type": "string"},
                },
                "required": ["issue", "stance", "strength", "contested", "evidence", "domain"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["substantive", "issues"],
    "additionalProperties": False,
}

# ---------- 익명화 ----------
PARTIES = [
    "더불어민주당", "민주당", "국민의힘", "미래통합당", "자유한국당", "조국혁신당", "개혁신당",
    "정의당", "진보당", "기본소득당", "사회민주당", "새로운미래", "열린민주당", "시대전환",
    "더불어시민당", "미래한국당", "국민의당", "자유통일당",
]


def _names():
    names = set()
    for f in RAW.glob("members_*.jsonl"):
        for line in open(f, encoding="utf-8"):
            n = json.loads(line)["HG_NM"]
            if len(n) >= 2:
                names.add(n)
    return sorted(names, key=len, reverse=True)


_NAME_RE = re.compile("|".join(map(re.escape, _names())))
_NAME3_RE = re.compile("|".join(map(re.escape, [n for n in _names() if len(n) >= 3])))
_PARTY_RE = re.compile("|".join(map(re.escape, sorted(PARTIES, key=len, reverse=True))))


def anonymize(text: str) -> str:
    text = _PARTY_RE.sub("[정당]", text)
    # 이름 앞이 한글이면 단어 일부이므로 제외(예: '평화협력위원회').
    # 2글자 이름은 일반 단어와 겹치기 쉬워 호칭이 붙은 경우만, 3글자 이상은 단어 경계면 가림.
    text = re.sub(rf"(?<![가-힣])({_NAME_RE.pattern})(\s*)(의원|대표|위원장|위원)", r"[의원]\2\3", text)
    text = re.sub(rf"(?<![가-힣])({_NAME3_RE.pattern})(?![가-힣])", "[의원]", text)
    return text


def bill_title(name: str) -> str:
    return re.sub(r"\(.*?의원.*?\)", "", name).strip()


def user_msg(b) -> str:
    return f"법률안명: {bill_title(b['BILL_NAME'])}\n\n{anonymize(b['SUMMARY'])}"


def params(b) -> dict:
    return dict(
        model=MODEL,
        max_tokens=16000,
        system=[{"type": "text", "text": SYSTEM, "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": user_msg(b)}],
        output_config={"effort": EFFORT, "format": {"type": "json_schema", "schema": SCHEMA}},
    )


def load_bills():
    bills = [json.loads(l) for l in open(PILOT / "bills.jsonl", encoding="utf-8")]
    return [b for b in bills if b.get("SUMMARY")]


def parse(msg):
    if msg.stop_reason != "end_turn":
        return {"error": f"stop_reason={msg.stop_reason}"}
    text = next(b.text for b in msg.content if b.type == "text")
    return json.loads(text)


def record(b, out, usage=None):
    return {
        "BILL_ID": b["BILL_ID"], "BILL_NO": b["BILL_NO"], "AGE": b["AGE"],
        "model": MODEL, "prompt": PROMPT_VERSION, "effort": EFFORT, **out,
        **({"usage": usage} if usage else {}),
    }


def cmd_try(n: int):
    client = anthropic.Anthropic()
    bills = load_bills()
    random.Random(0).shuffle(bills)
    with open(PILOT / "extract_try.jsonl", "w", encoding="utf-8") as f:
        for b in bills[:n]:
            msg = client.messages.create(**params(b))
            u = msg.usage
            rec = record(b, parse(msg), {"in": u.input_tokens, "out": u.output_tokens,
                                          "cache_read": u.cache_read_input_tokens,
                                          "cache_write": u.cache_creation_input_tokens})
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            print(b["BILL_NAME"], "→", json.dumps(rec.get("issues", rec), ensure_ascii=False)[:300], u, "\n")


def cmd_submit():
    client = anthropic.Anthropic()
    bills = load_bills()
    reqs = [Request(custom_id=b["BILL_ID"], params=MessageCreateParamsNonStreaming(**params(b)))
            for b in bills]
    batch = client.messages.batches.create(requests=reqs)
    (PILOT / "batch_id.txt").write_text(batch.id)
    print("submitted", batch.id, len(reqs))


def cmd_collect():
    client = anthropic.Anthropic()
    bid = (PILOT / "batch_id.txt").read_text().strip()
    while True:
        batch = client.messages.batches.retrieve(bid)
        if batch.processing_status == "ended":
            break
        print(batch.processing_status, batch.request_counts, file=sys.stderr)
        time.sleep(60)
    by_id = {b["BILL_ID"]: b for b in load_bills()}
    ok = err = 0
    tot = {"in": 0, "out": 0, "cache_read": 0, "cache_write": 0}
    with open(PILOT / "extractions.jsonl", "w", encoding="utf-8") as f:
        for r in client.messages.batches.results(bid):
            b = by_id[r.custom_id]
            if r.result.type == "succeeded":
                m = r.result.message
                out = parse(m)
                tot["in"] += m.usage.input_tokens
                tot["out"] += m.usage.output_tokens
                tot["cache_read"] += m.usage.cache_read_input_tokens or 0
                tot["cache_write"] += m.usage.cache_creation_input_tokens or 0
            else:
                out = {"error": r.result.type}
            ok += "error" not in out
            err += "error" in out
            f.write(json.dumps(record(b, out), ensure_ascii=False) + "\n")
    print(f"ok {ok} err {err} usage {tot}")


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "try":
        cmd_try(int(sys.argv[2]) if len(sys.argv) > 2 else 5)
    elif cmd == "submit":
        cmd_submit()
    elif cmd == "collect":
        cmd_collect()
