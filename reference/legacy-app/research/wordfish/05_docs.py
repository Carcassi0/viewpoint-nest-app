"""파일럿 위원회의 문서-단어 행렬을 만든다(계획 4.1).

출력: data/speech/pilot/{위원회}_{반기}/{variant}_dtm.csv (doc,word,n), {variant}_docs.csv
variant
  A_all   : 의원 1명 = 문서 1개, 전체회의+소위 합침
  A_full  : 의원 1명 = 문서 1개, 전체회의만
  A_odd / A_even : A_all을 회의 순번 홀·짝으로 나눈 것(반분 신뢰도)
  B_meet  : 의원×회의 = 문서 1개(Wordshoal)
"""
import sys
from collections import Counter
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C  # noqa: E402


def write(df, keys, out, name, min_tok):
    rows, docs = [], []
    for k, g in df.groupby(keys):
        c = Counter(w for s in g.toks for w in s.split())
        n = sum(c.values())
        if n < min_tok:
            continue
        doc = "|".join(map(str, k if isinstance(k, tuple) else (k,)))
        docs.append({"doc": doc, **dict(zip(keys, k if isinstance(k, tuple) else (k,))), "n_tok": n,
                     "party_key": g.party_key.mode().iloc[0], "n_utt": len(g),
                     "sub_share": (g.meeting_type == "소위원회").mean()})
        rows += [(doc, w, v) for w, v in c.items()]
    pd.DataFrame(rows, columns=["doc", "word", "n"]).to_csv(out / f"{name}_dtm.csv", index=False)
    d = pd.DataFrame(docs)
    d.to_csv(out / f"{name}_docs.csv", index=False)
    return d


def main():
    f = pd.read_parquet(C.DATA / "filtered.parquet",
                        columns=["utt_id", "meeting_id", "date", "meeting_type", "committee_n", "subcommittee",
                                 "half", "role", "mona_cd", "party_key"])
    t = pd.read_parquet(C.DATA / "tokens.parquet", columns=["utt_id", "toks"])
    u = f[f.role == "member"].merge(t, on="utt_id")
    for comm, half in C.PILOT:
        g = u[(u.committee_n == comm) & (u.half == half)].copy()
        out = C.DATA / "pilot" / f"{comm}_{half}"
        out.mkdir(parents=True, exist_ok=True)
        order = g.drop_duplicates("meeting_id").sort_values(["date", "meeting_id"]).meeting_id.tolist()
        g["odd"] = g.meeting_id.map({m: i % 2 for i, m in enumerate(order)})
        a = write(g, ["mona_cd"], out, "A_all", C.MIN_TOK_MEMBER)
        write(g[g.meeting_type == "상임위원회"], ["mona_cd"], out, "A_full", C.MIN_TOK_MEMBER)
        write(g[g.odd == 1], ["mona_cd"], out, "A_odd", C.MIN_TOK_MEMBER // 2)
        write(g[g.odd == 0], ["mona_cd"], out, "A_even", C.MIN_TOK_MEMBER // 2)
        b = write(g, ["mona_cd", "meeting_id"], out, "B_meet", C.MIN_TOK_DEBATE)
        nb = b.groupby("meeting_id").size()
        keep = nb[nb >= C.MIN_MEMBERS_DEBATE].index
        b = b[b.meeting_id.isin(keep)]
        b.to_csv(out / "B_meet_docs.csv", index=False)
        sub = g.drop_duplicates("meeting_id").set_index("meeting_id").subcommittee.reindex(keep)
        print(f"{comm} {half}: 의원 {g.mona_cd.nunique()} → A_all 문서 {len(a)}, "
              f"B 회의 {len(keep)}(소위 {sub.notna().sum()}) 문서 {len(b)}")


if __name__ == "__main__":
    sys.exit(main())
