"""열린국회정보 Open API 클라이언트 (표준 라이브러리만 사용)."""
import json
import os
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://open.assembly.go.kr/portal/openapi/"
UA = "Mozilla/5.0 (viewpoint-research)"  # UA 없으면 400 반환


def load_key() -> str:
    key = os.environ.get("ASSEMBLY_API_KEY")
    if key:
        return key
    for line in (ROOT / ".env").read_text().splitlines():
        if line.startswith("ASSEMBLY_API_KEY="):
            return line.split("=", 1)[1].strip()
    raise RuntimeError("ASSEMBLY_API_KEY not set")


KEY = load_key()


def call(service: str, p_index: int = 1, p_size: int = 1000, retries: int = 4, **params):
    """한 페이지 호출. (total_count, rows) 반환. 데이터 없음(INFO-200)은 (0, [])."""
    q = {"KEY": KEY, "Type": "json", "pIndex": p_index, "pSize": p_size, **params}
    url = BASE + service + "?" + urllib.parse.urlencode(q)
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.loads(r.read().decode("utf-8"))
            break
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(2 ** attempt)
    if service not in d:  # 오류/데이터없음 응답은 {"RESULT": {...}} 형태
        code = d.get("RESULT", {}).get("CODE", "")
        if code == "INFO-200":
            return 0, []
        raise RuntimeError(f"{service} {params}: {d}")
    head, body = d[service][0]["head"], d[service][1]
    return head[0]["list_total_count"], body.get("row", [])


def fetch_all(service: str, p_size: int = 1000, **params):
    total, rows = call(service, 1, p_size, **params)
    out = list(rows)
    page = 2
    while len(out) < total:
        _, rows = call(service, page, p_size, **params)
        if not rows:
            break
        out.extend(rows)
        page += 1
    return out
