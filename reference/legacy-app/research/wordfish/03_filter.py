"""분석 대상 발언만 남긴다(docs/wordfish-plan.md 3.4).

입력: data/speech/linked.parquet
출력: data/speech/filtered.parquet (+ committee_n, half, period 열)
"""
import re
import sys

from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))  # python -I에서도 config를 찾도록
import config as C  # noqa: E402

STAGE = re.compile(r"\([^)]{0,40}\)")  # '(손을 듦)', '(소위원장석 옆에서)' 같은 회의록 지문


def main():
    u = pd.read_parquet(C.DATA / "linked.parquet")
    n0 = len(u)
    u = u[u.meeting_type.isin(C.MEETING_TYPES) & u.role.isin(C.ROLES)].copy()
    n1 = len(u)
    u["text"] = u.text.str.replace(STAGE, " ", regex=True).str.replace(r"\s+", " ", regex=True).str.strip()
    u = u[u.text.str.len() >= C.MIN_CHARS]
    n2 = len(u)

    u["committee_n"] = u.committee.replace(C.COMMITTEE_ALIAS)
    split = u.age.map(lambda a: pd.Timestamp(C.HALF_SPLIT[a]))
    u["half"] = u.age.astype(str) + (u.date >= split).map({False: "전", True: "후"})
    u["period"] = None
    for name, a, b in C.PERIODS:
        u.loc[(u.date >= a) & (u.date <= b), "period"] = name

    u.to_parquet(C.DATA / "filtered.parquet", index=False)
    print(f"전체 {n0:,} → 회의구분·역할 {n1:,} → 길이 {C.MIN_CHARS}자 이상 {n2:,}")
    print(u.groupby(["half", "meeting_type"]).agg(발언=("utt_id", "size"), 의원=("mona_cd", "nunique"),
                                                   만자=("text", lambda s: s.str.len().sum() // 10000)).to_string())
    print("시기:", u.period.value_counts().sort_index().to_dict())


if __name__ == "__main__":
    sys.exit(main())
