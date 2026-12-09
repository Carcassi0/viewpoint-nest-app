"""공통 척도(모형 B, 21대) 진단(계획 5·6·10장). 출력: data/speech/common/diag.json"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import spearmanr

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C  # noqa: E402

D = C.DATA / "common"
BIG = {"더불어민주당": "D", "국민의힘": "P", "미래통합당": "P"}
rng = np.random.default_rng(C.SEED)


def eta2(y, g):
    y, g = np.asarray(y, float), np.asarray(g)
    m = y.mean()
    return float(sum(((y[g == k].mean() - m) ** 2) * (g == k).sum() for k in set(g)) / ((y - m) ** 2).sum())


def sp_ci(a, b, n_boot=2000):
    a, b = np.asarray(a), np.asarray(b)
    r = spearmanr(a, b).statistic
    bs = [spearmanr(a[i], b[i]).statistic for i in (rng.integers(0, len(a), len(a)) for _ in range(n_boot))]
    lo, hi = np.nanpercentile(bs, [2.5, 97.5])
    return {"r": round(float(r), 3), "ci": [round(float(lo), 3), round(float(hi), 3)], "n": int(len(a))}


def main_committee(docs):
    s = docs[docs.meeting_type != "예산결산특별위원회"]
    s = s[s.committee_n != "예산결산특별위원회"]
    return s.groupby("mona_cd").committee_n.agg(lambda x: x.value_counts().index[0])


def main():
    nom = pd.read_csv(C.ROOT / f"data/nominate/{C.COMMON_AGE}/base/legislators.csv")[["mona_cd", "dim1"]]
    rep = {}
    th = {v: pd.read_csv(D / f"{v}_theta.csv") for v in ["B_all", "B_full", "B_odd", "B_even", "B_21a", "B_21b"]
          if (D / f"{v}_theta.csv").exists()}
    for v in ["B_all", "B_full"]:
        docs = pd.read_parquet(D / f"{v}_docs.parquet")
        t = th[v].merge(nom, on="mona_cd", how="left")
        t["comm"] = t.mona_cd.map(main_committee(docs))
        t["big"] = t.party_key.map(BIG)
        t = t.dropna(subset=["comm"])
        resid = t.theta - t.groupby("party_key").theta.transform("mean")
        x = {"의원": len(t),
             "정당_설명비율": round(eta2(t.theta, t.party_key), 3),
             "위원회_설명비율": round(eta2(t.theta, t.comm), 3),
             "위원회_설명비율_정당내": round(eta2(resid, t.comm), 3),
             "회의수_상관": round(float(spearmanr(t.theta, t.n_debates).statistic), 3),
             "표결지도_상관": sp_ci(*t.dropna(subset=["dim1"])[["theta", "dim1"]].T.values)}
        for k in ["D", "P"]:
            s = t[t.big == k].dropna(subset=["dim1"])
            x[f"당내_표결상관_{k}"] = sp_ci(s.theta, s.dim1)
        x["정당별_평균"] = t.groupby("party_key").theta.agg(["mean", "size"]).round(2).query("size>=3").to_dict("index")
        deb = pd.read_csv(D / f"{v}_debates.csv", dtype={"meeting_id": str}).merge(
            docs.drop_duplicates("meeting_id")[["meeting_id", "committee_n", "meeting_type"]], on="meeting_id")
        deb["구분"] = np.where(deb.meeting_type == "소위원회", "소위", "전체회의")
        x["회의적재_구분별"] = deb.groupby("구분").beta.agg(평균="mean", 절댓값평균=lambda b: b.abs().mean(), 양수비율=lambda b: (b > 0).mean()).round(3).to_dict("index")
        x["회의적재_위원회별"] = deb.groupby("committee_n").beta.agg(회의="size", 평균="mean", 양수비율=lambda b: (b > 0).mean()).round(3).sort_values("평균").to_dict("index")
        rep[v] = x

    if "B_odd" in th and "B_even" in th:
        oe = th["B_odd"].merge(th["B_even"], on="mona_cd")
        rep["반분상관_B_all"] = round(float(spearmanr(oe.theta_x, oe.theta_y).statistic), 3)
        for k in ["D", "P"]:
            s = oe[oe.party_key_x.map(BIG) == k]
            rep[f"반분상관_당내_{k}"] = round(float(spearmanr(s.theta_x, s.theta_y).statistic), 3)

    if "B_21a" in th and "B_21b" in th:
        ab = th["B_21a"].merge(th["B_21b"], on="mona_cd", suffixes=("_a", "_b"))
        per = {"같은의원_상관": round(float(spearmanr(ab.theta_a, ab.theta_b).statistic), 3), "n": len(ab)}
        for k in ["D", "P"]:
            s = ab[ab.party_key_b.map(BIG) == k]
            per[f"당내_상관_{k}"] = round(float(spearmanr(s.theta_a, s.theta_b).statistic), 3)
        for p, v in [("21a(문재인)", "B_21a"), ("21b(윤석열)", "B_21b")]:
            t = th[v]
            g = t.groupby("party_key").theta.agg(["mean", "size"])
            dm, pm = g.loc["더불어민주당", "mean"], t[t.party_key.map(BIG) == "P"].theta.mean()
            row = {"민주_평균": round(dm, 2), "국힘계_평균": round(pm, 2)}
            if "정의당" in g.index:
                j = g.loc["정의당", "mean"]
                row["정의당_평균"] = round(j, 2)
                row["정의당_위치(0=국힘계,1=민주)"] = round((j - pm) / (dm - pm), 2)
            per[p] = row
        rep["시기별(여야 진단)"] = per

    # 파일럿 위원회별 척도와 비교
    pc = {}
    for comm, half in C.PILOT:
        p = C.DATA / "pilot" / f"{comm}_{half}" / "A_full_theta.csv"
        if p.exists() and "B_all" in th:
            m = pd.read_csv(p).merge(th["B_all"], on="mona_cd")
            pc[f"{comm}_{half}"] = round(float(spearmanr(m.theta_x, m.theta_y).statistic), 3)
    rep["파일럿_A_full과의_상관"] = pc
    (D / "diag.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1))
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.exit(main())
