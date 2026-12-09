"""Kiwi 형태소 분석 → 발언별 토큰(docs/wordfish-plan.md 3.5).

입력: data/speech/filtered.parquet, member_terms.csv, party_memberships.csv
출력: data/speech/tokens.parquet (utt_id, toks: 공백으로 이은 토큰, n_tok)
의원·정당 이름, 지역구 시군구 이름, 호칭은 지운다(남기면 소속 식별기가 된다).
"""
import re
import sys
from pathlib import Path

import pandas as pd
from kiwipiepy import Kiwi

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C  # noqa: E402


def identity_words():
    terms = pd.read_csv(C.DATA / "member_terms.csv")
    pm = pd.read_csv(C.DATA / "party_memberships.csv")
    words = set(terms.name)
    words |= {n[1:] for n in terms.name if len(n) == 3}  # '호영'처럼 성을 뺀 이름 부르기
    for p in pm.party_name.unique():
        words.add(p)
        words |= set(re.findall(r"[가-힣]{2,}", p))
    words |= {"민주당", "국힘", "통합당", "정의당", "혁신당", "여당", "야당"}  # 여당·야당은 역할어라 지운다(민감도 대상)
    for d in terms.district.dropna():
        if d == "비례대표":
            continue
        # '영주시영천시예천군' 같은 붙은 이름도 시군구 단위로 자른다
        body = re.sub(r"(갑|을|병|정)$", "", d.split()[-1] if " " in d else d)
        for w in re.findall(r"[가-힣]+?(?:시|군|구)|[가-힣]+$", body):
            stem = re.sub(r"(시|군|구)$", "", w)
            if len(stem) >= 2:
                words.add(stem)
    # 시도 이름은 정책 내용(예: 부산 엑스포)이 많아 남긴다
    words -= {"서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남",
              "전북", "전남", "경북", "경남", "제주"}
    return words


def main():
    u = pd.read_parquet(C.DATA / "filtered.parquet", columns=["utt_id", "text"])
    kiwi = Kiwi(num_workers=-1)  # -1 = 코어 수만큼
    for w in ["최저임금", "공수처", "검수완박", "중대재해처벌법", "노란봉투법", "전세사기", "의대정원", "탈원전", "종부세"]:
        kiwi.add_user_word(w, "NNP", 0)  # 정책 복합어(계획 3.5). PMI bigram은 다음 단계
    drop = identity_words() | C.STOP_WORDS
    toks, n = [], 0
    for res in kiwi.tokenize(u.text.tolist()):
        out = []
        for t in res:
            if (t.form, t.tag) in C.NEGATION:
                out.append("NEG_" + t.form)
            elif t.tag in C.KEEP_TAGS:
                w = t.form + "다" if t.tag.startswith(("VV", "VA")) else t.form
                if len(w) >= 2 and w not in drop:
                    out.append(w)
        toks.append(" ".join(out))
        n += 1
        if n % 100000 == 0:
            print(f"  {n:,}", flush=True)
    u["toks"] = toks
    u["n_tok"] = [len(s.split()) for s in toks]
    u[["utt_id", "toks", "n_tok"]].to_parquet(C.DATA / "tokens.parquet", index=False)
    print(f"발언 {len(u):,}, 토큰 {u.n_tok.sum():,}, 지운 이름·호칭 사전 {len(drop):,}개")


if __name__ == "__main__":
    sys.exit(main())
