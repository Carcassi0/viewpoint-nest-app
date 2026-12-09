# 발언 기반 위치 추정 (Wordfish / Wordshoal)

계획과 결정: `docs/wordfish-plan.md`. 설정값: `config.py`.

## 준비

- 원자료: 국회도서관 발언 빅데이터 엑셀을 `data/raw/speech/`에 둔다(저장소 밖).
- Python: 저장소 `.venv`에 `python-calamine pyarrow kiwipiepy` 필요.
- R: 이 폴더의 renv(`renv.lock`: quanteda, quanteda.textmodels, wordshoal). 이 폴더에서 `Rscript -e 'renv::restore()'`.
- 의원·정당 기준표(DB에서 내보냄, `docker compose up -d` 상태에서):

```sh
docker exec viewpoint-db psql -U viewpoint -d viewpoint -c "\copy (select t.age, m.mona_cd, m.name, t.district, t.term_start, t.term_end from member_terms t join members m using(mona_cd) where t.age in (21,22)) to stdout with csv header" > data/speech/member_terms.csv
docker exec viewpoint-db psql -U viewpoint -d viewpoint -c "\copy (select pm.mona_cd, pm.age, p.key as party_key, p.name as party_name, pm.start_date, pm.end_date from party_memberships pm join parties p on p.id=pm.party_id where pm.age in (21,22)) to stdout with csv header" > data/speech/party_memberships.csv
```

## 실행 (저장소 루트에서)

| 단계 | 명령 | 출력(`data/speech/`) | 시간 |
| --- | --- | --- | --- |
| 적재 | `.venv/bin/python -I research/wordfish/01_import.py` | meetings, utterances.parquet | 약 6분 |
| 의원 연결 | `.venv/bin/python -I research/wordfish/02_link.py` | linked.parquet | 수십 초 |
| 거르기 | `.venv/bin/python -I research/wordfish/03_filter.py` | filtered.parquet | 수십 초 |
| 형태소 | `.venv/bin/python -I research/wordfish/04_tokenize.py` | tokens.parquet | 약 3분 |
| 파일럿 행렬 | `.venv/bin/python -I research/wordfish/05_docs.py` | pilot/*/ | 수십 초 |
| 파일럿 추정 | `cd research/wordfish && Rscript 06_fit.R` | pilot/*/*_theta.csv | 약 1분 |
| 파일럿 진단 | `.venv/bin/python -I research/wordfish/07_diag.py` | pilot/diag.json | 수 초 |

동명이인 등 수작업 판단은 `speaker_overrides.json`에 근거와 함께 둔다.

공통 척도 시험(21대, 계획 10.2): `08_common_docs.py` → `cd research/wordfish && Rscript 09_common_fit.R`(변형 6개, 약 25분) → `10_common_diag.py`. 출력은 `data/speech/common/`.
