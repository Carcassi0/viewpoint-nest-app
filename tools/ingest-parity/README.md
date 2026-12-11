# 수집 비교 (ingest parity)

같은 열린국회정보 응답으로 기존 ingest(`reference/legacy-app`의 사본)와 새 수집 단계(`apps/api/src/ingest`)를 각각 빈 DB에서 돌려
두 DB가 같은지 본다. 기준은 덤프가 아니라 "같은 입력에 대한 기존 구현의 출력"이다.

```bash
npm run legacy:install            # 처음 한 번 (기존 앱 의존성)
npm run ingest:parity             # 기준 DB에서 만든 녹화로 비교
npm run ingest:parity -- --limit 60
npm run ingest:parity -- --record --fixtures .ingest-fixtures/live   # 실제 API 녹화 후 비교 (ASSEMBLY_API_KEY 필요)
```

- `synthesize.mts`: 기준 DB(`viewpoint_ref`, 5434)에서 API 모양의 응답을 만든다. 두 구현이 읽는 필드만 갖춘 "같은 입력"이다.
  `--out`, `--roll-calls`, `--committee-bills`. `apps/api/test/fixtures/assembly`(e2e용, 표결 12건)도 이것으로 만들었다.
- `run.mts`: DB 두 개(`viewpoint_ingest_legacy`·`viewpoint_ingest_nest`, 5434)를 매번 새로 만들어 마이그레이션 → 새 단계(`dist/cli/step.js`) →
  기존 ingest(`.legacy-ingest/` 사본에서 `tsx ingest/run.ts`) → 비교. 단계 묶음을 두 번 돈다(두 번째는 limit 두 배: 이어 받기).
  결과는 `.ingest-fixtures/report.json`.
- `register.cjs` + `undici-replay.cjs`: 기존 ingest가 쓰는 `undici`를 `require.cache`에서 재생용으로 바꿔 끼운다. 기존 코드는 고치지 않는다.
  사진 원본 요청에는 8×8 JPEG를 준다.
- `fixture-path.cjs`: 녹화 파일 이름 규칙(서비스/인자 해시). `apps/api`의 `fixturePath`와 같은지 단위 테스트가 확인한다.

비교에서 빼는 열: 받은 시각(`bills.details_fetched_at`, `committees.fetched_at`, `bill_details.fetched_at`, `raw_responses.fetched_at`)과
브리핑 시드 시각. 기존 DB(5433)와 `viewpoint`·`viewpoint_ref`는 건드리지 않는다.
