"""공통 척도(모형 B) 입력: 의원×회의 문서-단어 행렬(계획 4장, 10장).

출력: data/speech/common/{variant}_dtm.parquet (doc, word, n), {variant}_docs.parquet
variant
  B_all   : 상임위 전체회의 + 소위 + 예결위
  B_full  : 상임위 전체회의 + 예결위 전체회의(소위 제외)
  B_odd / B_even : B_all의 회의를 날짜순 홀·짝으로 나눔(반분 신뢰도)
  B_21a / B_21b  : B_all을 대통령 시기로 나눔(여야 역할 진단)
"""
import sys
from collections import Counter
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C  # noqa: E402

OUT = C.DATA / "common"


def build(g, name, vocab):
    rows, docs = [], []
    for (mona, mid), h in g.groupby(["mona_cd", "meeting_id"], sort=False):
        c = Counter(w for s in h.toks for w in s.split() if w in vocab)
        n = sum(c.values())
        if n < C.MIN_TOK_DEBATE:
            continue
        doc = f"{mona}|{mid}"
        docs.append((doc, mona, mid, h.committee_n.iloc[0], h.meeting_type.iloc[0], h.party_key.iloc[0], h.period.iloc[0], n))
        rows += [(doc, w, v) for w, v in c.items()]
    d = pd.DataFrame(docs, columns=["doc", "mona_cd", "meeting_id", "committee_n", "meeting_type", "party_key", "period", "n_tok"])
    nm = d.groupby("meeting_id").size()
    d = d[d.meeting_id.isin(nm[nm >= C.MIN_MEMBERS_DEBATE].index)]
    t = pd.DataFrame(rows, columns=["doc", "word", "n"])
    t = t[t.doc.isin(d.doc)]
    t.to_parquet(OUT / f"{name}_dtm.parquet", index=False)
    d.to_parquet(OUT / f"{name}_docs.parquet", index=False)
    print(f"{name}: 회의 {d.meeting_id.nunique():,}, 의원 {d.mona_cd.nunique()}, 문서 {len(d):,}, 단어 {t.word.nunique():,}")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    f = pd.read_parquet(C.DATA / "filtered.parquet",
                        columns=["utt_id", "age", "meeting_id", "date", "meeting_type", "committee_n", "role", "mona_cd", "party_key", "period"])
    t = pd.read_parquet(C.DATA / "tokens.parquet", columns=["utt_id", "toks"])
    u = f[(f.age == C.COMMON_AGE) & (f.role == "member")].merge(t, on="utt_id")

    # 어휘: 10명 이상이 쓰고 전체 10회 이상
    users, freq = {}, Counter()
    for mona, s in zip(u.mona_cd, u.toks):
        for w in s.split():
            freq[w] += 1
            users.setdefault(w, set()).add(mona)
    vocab = {w for w, n in freq.items() if n >= C.COMMON_MIN_TERMFREQ and len(users[w]) >= C.COMMON_MIN_MEMBERS_WORD}
    print(f"어휘 {len(vocab):,} / 전체 {len(freq):,}")

    order = u.drop_duplicates("meeting_id").sort_values(["date", "meeting_id"]).meeting_id.tolist()
    odd = {m: i % 2 for i, m in enumerate(order)}
    build(u, "B_all", vocab)
    build(u[u.meeting_type != "소위원회"], "B_full", vocab)
    build(u[u.meeting_id.map(odd) == 1], "B_odd", vocab)
    build(u[u.meeting_id.map(odd) == 0], "B_even", vocab)
    build(u[u.period == "21a"], "B_21a", vocab)
    build(u[u.period == "21b"], "B_21b", vocab)


if __name__ == "__main__":
    sys.exit(main())
