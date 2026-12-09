"""국회도서관 발언 빅데이터 엑셀 → parquet.

입력: data/raw/speech/*.xlsx (시트 '회의록목록' + 회의마다 '{회의번호}_발언내용')
출력: data/speech/meetings.parquet, data/speech/utterances.parquet
같은 (회의번호, 발언순번)이 여러 파일에 있으면 하나만 남긴다(파일 출처는 source에 기록).
"""
import sys
from pathlib import Path

import pandas as pd
import python_calamine as pc

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data/raw/speech"
OUT = ROOT / "data/speech"

META = ["회의번호", "회의록구분", "대수", "회의구분", "위원회", "회수", "차수", "기타 정보", "회의일자", "안건1", "안건2"]
UTT = META + ["발언자", "의원ID", "발언순번"]


def rows_to_df(rows, header_name):
    # 앞쪽 제목·빈 줄을 건너뛰고 '회의번호'로 시작하는 줄을 머리로 쓴다
    for i, r in enumerate(rows):
        if r and str(r[0]).strip() == "회의번호":
            head = [str(c).strip() for c in r]
            body = [list(x) + [""] * (len(head) - len(x)) for x in rows[i + 1 :]]
            return pd.DataFrame(body, columns=head, dtype=str)
    raise ValueError(f"머리 줄 없음: {header_name}")


def read_book(path: Path):
    wb = pc.CalamineWorkbook.from_path(str(path))
    meetings = rows_to_df(wb.get_sheet_by_name("회의록목록").to_python(), "회의록목록")
    utts = []
    for name in wb.sheet_names:
        if not name.endswith("_발언내용"):
            continue
        df = rows_to_df(wb.get_sheet_by_name(name).to_python(), name)
        text_cols = [c for c in df.columns if c.startswith("발언내용")]
        df["text"] = df[text_cols].fillna("").agg("".join, axis=1)
        df["sheet"] = name
        utts.append(df[UTT + ["text", "sheet"]])
    u = pd.concat(utts, ignore_index=True) if utts else pd.DataFrame(columns=UTT + ["text", "sheet"])
    meetings["source"] = path.name
    u["source"] = path.name
    return meetings, u


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ms, us = [], []
    for p in sorted(RAW.glob("*.xlsx")):
        m, u = read_book(p)
        print(f"{p.name}: 회의 {len(m):,} / 시트 {u['sheet'].nunique():,} / 발언 {len(u):,}", flush=True)
        ms.append(m)
        us.append(u)
    m = pd.concat(ms, ignore_index=True)
    u = pd.concat(us, ignore_index=True)

    for col in ["회의번호", "발언자", "의원ID", "발언순번"]:
        u[col] = u[col].astype(str).str.strip()
    u["seq"] = pd.to_numeric(u["발언순번"], errors="coerce").astype("Int64")
    m["date"] = pd.to_datetime(m["회의일자"].str.extract(r"(\d{4})년(\d{2})월(\d{2})일").agg("-".join, axis=1), errors="coerce")

    # 파일 간 중복 진단 후 제거
    dup_m = m.duplicated("회의번호", keep=False)
    print(f"\n회의 행 {len(m):,}, 고유 회의 {m['회의번호'].nunique():,}, 여러 파일에 있는 회의 {m.loc[dup_m,'회의번호'].nunique():,}")
    key = ["회의번호", "seq"]
    dup_u = u.duplicated(key, keep=False)
    same_text = u[dup_u].groupby(key)["text"].nunique().eq(1).mean() if dup_u.any() else float("nan")
    print(f"발언 행 {len(u):,}, 중복 키 행 {dup_u.sum():,}, 중복 키 중 본문까지 같은 비율 {same_text:.3f}")
    m = m.drop_duplicates("회의번호", keep="first")
    u = u.drop_duplicates(key, keep="first")
    m.to_parquet(OUT / "meetings.parquet", index=False)
    u.to_parquet(OUT / "utterances.parquet", index=False)
    print(f"저장: 회의 {len(m):,}, 발언 {len(u):,}")


if __name__ == "__main__":
    sys.exit(main())
