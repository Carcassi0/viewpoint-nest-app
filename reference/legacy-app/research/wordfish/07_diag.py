"""파일럿 진단(계획 4.1, 5장, 6장). 결과는 data/speech/pilot/diag.json과 표준 출력."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import spearmanr

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C  # noqa: E402

BIG = {"더불어민주당": "D", "국민의힘": "P", "미래통합당": "P"}  # 21대 두 주요 정당(미래통합당 → 국민의힘)


def eta2(y, g):
    y, g = np.asarray(y, float), pd.Series(g).fillna("?").values
    tot = ((y - y.mean()) ** 2).sum()
    btw = sum(((y[g == k].mean() - y.mean()) ** 2) * (g == k).sum() for k in set(g))
    return btw / tot if tot else np.nan


def sp(a, b):
    if len(a) < 4:
        return None
    r = spearmanr(a, b).statistic
    return round(float(r), 3)


def main():
    f = pd.read_parquet(C.DATA / "filtered.parquet", columns=["committee_n", "half", "role", "mona_cd", "subcommittee", "meeting_type"])
    report = {}
    for comm, half in C.PILOT:
        d = C.DATA / "pilot" / f"{comm}_{half}"
        g = f[(f.committee_n == comm) & (f.half == half) & (f.role == "member") & (f.meeting_type == "소위원회")]
        g = g[~g.subcommittee.fillna("").str.contains("예산|결산|기금|청원")]  # 법안심사 소위 소속 기준
        main_sub = g.groupby("mona_cd").subcommittee.agg(lambda s: s.value_counts().index[0])
        age = int(half[:2])
        nom = pd.read_csv(C.ROOT / f"data/nominate/{age}/base/legislators.csv")[["mona_cd", "dim1"]]

        th = {v: pd.read_csv(d / f"{v}_theta.csv") for v in ["A_all", "A_full", "A_odd", "A_even", "B_meet"]}
        r = {}
        oe = th["A_odd"].merge(th["A_even"], on="mona_cd")
        r["반분상관_A"] = sp(oe.theta_x, oe.theta_y)
        for v in ["A_all", "A_full", "B_meet"]:
            t = th[v].merge(nom, on="mona_cd", how="left")
            t["sub"] = t.mona_cd.map(main_sub)
            t["big"] = t.party_key.map(BIG)
            x = {"n": len(t),
                 "정당_설명비율": round(eta2(t.theta, t.party_key), 3),
                 "소위_설명비율": round(eta2(t.dropna(subset=["sub"]).theta, t.dropna(subset=["sub"])["sub"]), 3),
                 "토큰수_상관": sp(t.theta, t.n_tok) if "n_tok" in t else None,
                 "표결지도_상관": sp(t.dropna(subset=["dim1"]).theta, t.dropna(subset=["dim1"]).dim1)}
            for k in ["D", "P"]:
                s = t[(t.big == k)].dropna(subset=["dim1"])
                x[f"당내_표결상관_{k}(n={len(s)})"] = sp(s.theta, s.dim1)
            r[v] = x
        r["A_all_vs_A_full"] = sp(*th["A_all"].merge(th["A_full"], on="mona_cd")[["theta_x", "theta_y"]].T.values)
        r["A_all_vs_B"] = sp(*th["A_all"].merge(th["B_meet"], on="mona_cd")[["theta_x", "theta_y"]].T.values)

        deb = pd.read_csv(d / "B_meet_debates.csv", dtype={"meeting_id": str})
        mt = pd.read_parquet(C.DATA / "meetings.parquet", columns=["회의번호", "위원회"]).rename(columns={"회의번호": "meeting_id"})
        deb = deb.merge(mt, on="meeting_id")
        deb["소위"] = deb["위원회"].str.contains("-")
        r["B_회의적재_절댓값평균"] = {("소위" if k else "전체회의"): round(float(v), 3) for k, v in deb.groupby("소위").beta.apply(lambda b: b.abs().mean()).items()}
        r["B_회의적재_양수비율"] = {("소위" if k else "전체회의"): round(float(v), 3) for k, v in deb.groupby("소위").beta.apply(lambda b: (b > 0).mean()).items()}

        w = pd.read_csv(d / "A_all_words.csv").sort_values("beta")
        r["단어_음(-)"] = w.head(25).word.tolist()
        r["단어_양(+)"] = w.tail(25).word.tolist()[::-1]
        report[f"{comm}_{half}"] = r
    (C.DATA / "pilot" / "diag.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.exit(main())
