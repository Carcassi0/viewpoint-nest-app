"""발언자를 의원(MONA_CD)에 잇고, 발언 당시 정당과 발언 역할을 붙인다.

입력: data/speech/utterances.parquet, meetings.parquet (01_import)
      data/speech/member_terms.csv, party_memberships.csv (DB에서 내보냄, README 참고)
      research/wordfish/speaker_overrides.json (동명이인 수작업 대응)
출력: data/speech/linked.parquet
"""
import json
import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
D = ROOT / "data/speech"
HERE = Path(__file__).resolve().parent

CHAIR = re.compile(r"(위원장|의장)(대리|직무대리|직무대행)?$")
EMPTY = {"", "nan", "None"}


def parse_speaker(s: str):
    """'위원장 윤호중' / '백혜련 위원' / '위원장대리 김영진' → (직위, 이름)."""
    t = s.split()
    if len(t) == 1:
        return "", clean(t[0])
    if t[-1] in ("위원", "의원"):  # '의원'은 소속 위원이 아닌 의원이 출석해 발언한 경우
        return t[-1], clean(" ".join(t[:-1]))
    return " ".join(t[:-1]), clean(t[-1])


def clean(name: str):
    return re.sub(r"\(.*?\)$", "", name).strip()  # '이수진(비)' → '이수진'


HANGUL = re.compile(r"^[가-힣]+$")


def role_of(title: str, has_id: bool):
    if not has_id:
        return "other"  # 정부 측·전문위원·증인·진술인 등
    if title in ("", "위원"):
        return "member"
    if title == "의원":
        return "guest"
    if CHAIR.search(title):
        return "chair"
    return "other"  # 의원ID가 붙었지만 공무원 직함인 행(원자료 오류로 보임)


def main():
    u = pd.read_parquet(D / "utterances.parquet")
    m = pd.read_parquet(D / "meetings.parquet")[["회의번호", "date"]]
    u = u.merge(m, on="회의번호", how="left")
    u["age"] = u["대수"].astype(int)

    parsed = u["발언자"].map(parse_speaker)
    u["title"] = parsed.str[0]
    u["name"] = parsed.str[1]
    u["nanet_id"] = u["의원ID"].where(~u["의원ID"].isin(EMPTY))
    u["role"] = [role_of(t, pd.notna(i)) for t, i in zip(u["title"], u["nanet_id"])]

    comm = u["위원회"].str.split("-", n=1)
    u["committee"] = comm.str[0]
    u["subcommittee"] = comm.str[1]

    # --- 의원 연결: (대수, 이름) + 발언일이 임기 안 → MONA_CD. 동명이인은 overrides(국회도서관 의원ID 기준)
    terms = pd.read_csv(D / "member_terms.csv", parse_dates=["term_start", "term_end"])
    over = json.loads((HERE / "speaker_overrides.json").read_text())["by_nanet_id"]
    over = {(int(k.split(":")[0]), k.split(":")[1]): v["mona_cd"] for k, v in over.items()}

    ids = u.loc[u["nanet_id"].notna(), ["age", "nanet_id", "name", "date"]]
    # 의원ID마다 이름은 가장 많이 쓰인 것을 대표로 (직함 붙은 변형 제거 후)
    # 한글 이름을 우선한다('李憲昇' 같은 한자 표기 행이 섞여 있음)
    def rep(s):
        h = s[s.str.match(HANGUL)]
        return (h if len(h) else s).value_counts().index[0]
    keyname = ids.groupby(["age", "nanet_id"])["name"].agg(rep).reset_index()
    span = ids.groupby(["age", "nanet_id"])["date"].agg(["min", "max"]).reset_index()
    keyname = keyname.merge(span, on=["age", "nanet_id"])

    rows = []
    for r in keyname.itertuples():
        if (r.age, r.nanet_id) in over:
            rows.append((r.age, r.nanet_id, over[(r.age, r.nanet_id)], "override"))
            continue
        c = terms[(terms.age == r.age) & (terms.name == r.name)
                  & (terms.term_start <= r.max) & (terms.term_end.fillna(pd.Timestamp.max) >= r.min)]
        if len(c) == 1:
            rows.append((r.age, r.nanet_id, c.mona_cd.iloc[0], "name"))
        else:
            rows.append((r.age, r.nanet_id, None, f"unmatched:{len(c)}"))
    link = pd.DataFrame(rows, columns=["age", "nanet_id", "mona_cd", "link_how"])
    u = u.merge(link, on=["age", "nanet_id"], how="left")

    # --- 발언 당시 정당
    pm = pd.read_csv(D / "party_memberships.csv", parse_dates=["start_date", "end_date"])
    pm["end_date"] = pm["end_date"].fillna(pd.Timestamp("2100-01-01"))
    key = u.loc[u.mona_cd.notna(), ["mona_cd", "date"]].drop_duplicates()
    j = key.merge(pm, on="mona_cd")
    j = j[(j.start_date <= j.date) & (j.date < j.end_date)]
    j = j.sort_values("start_date").drop_duplicates(["mona_cd", "date"], keep="last")
    u = u.merge(j[["mona_cd", "date", "party_key"]], on=["mona_cd", "date"], how="left")

    out = u.rename(columns={"회의번호": "meeting_id", "회의구분": "meeting_type", "발언자": "speaker_raw", "안건1": "agenda"})
    out["utt_id"] = out["meeting_id"] + ":" + out["seq"].astype(str)
    cols = ["utt_id", "age", "meeting_id", "date", "meeting_type", "committee", "subcommittee", "agenda",
            "seq", "speaker_raw", "title", "name", "nanet_id", "mona_cd", "link_how", "role", "party_key", "text"]
    out[cols].to_parquet(D / "linked.parquet", index=False)

    # --- 보고
    mem = out[out.role.isin(["member", "guest", "chair"])]
    print("역할별 발언 수:", out.role.value_counts().to_dict())
    print(f"의원 발언 연결률: {mem.mona_cd.notna().mean():.4f} ({mem.mona_cd.isna().sum():,}건 미연결)")
    print("연결 방법:", link.link_how.value_counts().to_dict())
    miss = link[link.mona_cd.isna()].merge(keyname, on=["age", "nanet_id"])
    if len(miss):
        print("미연결 의원ID:\n", miss[["age", "nanet_id", "name", "link_how"]].to_string(index=False))
    print(f"정당 붙은 의원 발언: {mem.party_key.notna().mean():.4f}")
    print("기타(의원ID 있음) 직함:", out[(out.role == 'other') & out.nanet_id.notna()].title.value_counts().to_dict())


if __name__ == "__main__":
    sys.exit(main())
