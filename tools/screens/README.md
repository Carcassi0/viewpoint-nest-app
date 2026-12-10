# 화면 비교

기존 앱과 새 web이 같은 화면을 내는지 주소마다 비교한다(설계 문서 6장 4번, 4단계 완료 기준).

```bash
npm run infra:up                       # postgres(5434)
npm run build -w @viewpoint/api && npm run start:prod -w @viewpoint/api   # 4000
npm run build -w @viewpoint/web && npm run start -w @viewpoint/web   # 3100 (API가 떠 있어야 빌드된다)
npm run screens:legacy                 # 3200: reference/legacy-app 사본(.legacy-ref/)을 viewpoint_ref에 붙여 빌드·실행
npm run screens:compare                # 상세 페이지는 종류마다 25개
PER_GROUP=0 npm run screens:compare    # sitemap 전체
```

- legacy-ref는 `REF_DATABASE_URL`(새 compose의 `viewpoint_ref`)에만 붙는다. 기존 DB(5433)면 멈춘다.
  `reference/legacy-app`은 수정 금지라 직접 실행하지 않고 사본을 만든다(next가 `.next`·`next-env.d.ts`를 쓰기 때문).
- 비교 대상: 상태 코드, `<title>`, meta description, 화면 글자. 결과는 `.screens/report.json`.
- **순서만 다름**: 글자는 다르지만 낱말 묶음이 같은 화면. 실패로 보지 않는다.
  - Suspense 스트리밍 조각은 끝난 순서대로 붙어서 요청마다 순서가 바뀐다.
  - 의석수가 같은 정당처럼 기존 쿼리가 정하지 않은 순서(`tools/parity/README.md`의 같은 순위). 데이터 순서는 조회 비교가 검사한다.
- 일부러 다르게 만든 화면은 `compare.mts`의 `ALLOWED`에 이유와 함께 적는다(지금은 없음).
