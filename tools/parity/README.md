# 조회 비교(parity) 도구

기존 앱의 조회 함수 결과를 기준으로 Nest API의 응답이 같은지 확인한다 (설계 문서 6장 1번).

| 파일 | 역할 |
|---|---|
| `cases.ts` | 케이스 목록: 기존 함수 이름 + 인자(순수 데이터). 3단계에서 API 호출에도 그대로 쓴다 |
| `capture.test.ts` | 기존 함수를 기준 DB(`viewpoint_ref`)에 실행해 `snapshots/<id>.json`을 만든다 |
| `normalize.ts` | 비교용 정규화: JSON 왕복 + `unordered` 경로 배열 정렬 |
| `stubs/` | Next 밖에서 돌리기 위한 가짜 `server-only`, `next/cache` |
| `snapshots/` | 캡처 결과와 `_manifest.json`(캡처 시각, 기존 사본 커밋, 흔들린 케이스) |

## 실행

```sh
npm run infra:up            # 새 compose (Postgres 5434)
npm run db:restore-ref      # 기준 DB가 없을 때만
npm run legacy:install      # reference/legacy-app 의존성, 처음 한 번
npm run parity:capture      # 스냅샷 다시 만들기
```

- 기존 사본(`reference/legacy-app`)의 vitest로 돌리고, 별칭·가짜 모듈은 `vitest.capture.config.mts`에서만 붙인다. 사본 폴더에는 파일을 더하지 않는다.
- DB는 항상 `viewpoint_ref`(`REF_DATABASE_URL`로 바꿀 수 있음). 기존 앱의 DB(5433)에는 붙지 않는다.
- 케이스마다 두 번 실행해 결과가 다르면 실패한다. 그런 배열은 `unordered`에 경로를 적는다.
- 함수가 던진 오류는 `{ "__error": 메시지 }`로 기록한다. 새 API도 같은 입력에 오류로 응답해야 한다.

## 기존 쿼리에서 순서가 정해지지 않은 곳

| 케이스 | 경로 | 이유 |
|---|---|---|
| `placeOptions.*` | `sidos` | `select distinct sido from dongs`에 ORDER BY 없음 |
| `quiz` | `items.*.parties`, `parties` | 정당별 집계를 ORDER BY 없이 읽음, 정당 목록은 의원 수로만 정렬(동수 순서 미정) |

`dateDependent: true` 케이스(의원·정당 상세, 성향 테스트)는 `current_date`에 따라 결과가 바뀔 수 있다. 비교가 캡처일과 다른 날이면 다시 캡처하고 비교한다.
