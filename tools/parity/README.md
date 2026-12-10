# 조회 비교(parity) 도구

기존 앱의 조회 함수 결과를 기준으로 Nest API의 응답이 같은지 확인한다 (설계 문서 6장 1번).

| 파일 | 역할 |
|---|---|
| `cases.ts` | 케이스 목록: 기존 함수 이름 + 인자(순수 데이터). 3단계에서 API 호출에도 그대로 쓴다 |
| `capture.test.ts` | 기존 함수를 기준 DB(`viewpoint_ref`)에 실행해 `snapshots/<id>.json`을 만든다 |
| `normalize.ts` | 비교용 정규화: JSON 왕복 + `unordered` 경로 배열 정렬 |
| `routes.ts` | `packages/contracts/src/routes.ts`를 다시 내보낸다: 기존 함수 호출 → Nest API 주소, 응답 규칙(200·404·400). web도 같은 파일을 쓴다 |
| `ties.ts` | 동순위 정렬: ORDER BY 키가 같은 행의 순서만 무시하는 규칙 |
| `stubs/` | Next 밖에서 돌리기 위한 가짜 `server-only`, `next/cache` |
| `snapshots/` | 캡처 결과와 `_manifest.json`(캡처 시각, 기존 사본 커밋, 흔들린 케이스) |

## 실행

```sh
npm run infra:up            # 새 compose (Postgres 5434)
npm run db:restore-ref      # 기준 DB가 없을 때만
npm run legacy:install      # reference/legacy-app 의존성, 처음 한 번
npm run parity:capture      # 스냅샷 다시 만들기
npm run parity:check        # Nest API와 비교 (apps/api/test/parity.e2e-spec.ts)
```

비교(3단계)는 Nest 앱을 테스트 안에서 띄워(supertest) 케이스마다 `routes.ts`의 주소를 부르고 스냅샷과 비교한다.
DB는 `DATABASE_URL`(기본 `viewpoint`, `db:load-ref-data`로 기준 DB와 해시가 같게 채운 DB)이고 `PARITY_DATABASE_URL`로 바꿀 수 있다.
일부만: `PARITY_ONLY=rollCall,members npm run parity:check`.

- 응답 → 기존 반환값: 200은 본문, 404는 `null`, 400은 `{ "__error": message }`.
- 실수는 상대 오차 1e-12까지 같다고 본다. `avg()` 같은 실수 집계는 더하는 순서(실행 계획)에 따라 마지막 자리가 달라진다.

- 기존 사본(`reference/legacy-app`)의 vitest로 돌리고, 별칭·가짜 모듈은 `vitest.capture.config.mts`에서만 붙인다. 사본 폴더에는 파일을 더하지 않는다.
- DB는 항상 `viewpoint_ref`(`REF_DATABASE_URL`로 바꿀 수 있음). 기존 앱의 DB(5433)에는 붙지 않는다.
- 케이스마다 두 번 실행해 결과가 다르면 실패한다. 그런 배열은 `unordered`에 경로를 적는다.
- 함수가 던진 오류는 `{ "__error": 메시지 }`로 기록한다. 새 API도 같은 입력에 오류로 응답해야 한다.

## 기존 쿼리에서 순서가 정해지지 않은 곳

| 케이스 | 경로 | 이유 |
|---|---|---|
| `placeOptions.*` | `sidos` | `select distinct sido from dongs`에 ORDER BY 없음 |
| `quiz` | `items.*.parties`, `parties` | 정당별 집계를 ORDER BY 없이 읽음, 정당 목록은 의원 수로만 정렬(동수 순서 미정) |

## 동순위 (ties.ts)

기존 쿼리 몇 곳은 ORDER BY 키가 같은 행의 순서를 정하지 않았다. 이 순서는 힙 스캔 순서와 불안정 정렬에서 나와서,
같은 결과를 내는 다른 SQL(TypeORM QueryBuilder)로는 재현할 수 없다. 새 API는 보조 정렬 키를 더해 순서를 고정했고,
비교에서는 정렬 키가 같은 연속 구간 안의 순서만 무시한다(키 순서 자체는 그대로 비교).

| 함수 | 배열 | 기존 정렬 키 | 새 API 보조 키 |
|---|---|---|---|
| getRollCall, storyRollCall | `parties` | 소속 의원 수 | 정당 ID |
| getRollCall, storyRollCall | `members` | 이름(동명이인) | 의원 코드 |
| getVoteMap | `points` | 이름 | 의원 코드 |
| getMembers | `rows` | 이름(정렬 기준이 같을 때) | 의원 코드 |
| getQuizData | `members` | 이름 | 의원 코드 |
| getParties, getPartyOptions | 목록 | 의원 수, 이름 (우리공화당이 둘) | 정당 ID |

`unordered`로 표시한 곳(지역 시도 목록, 성향 테스트 정당 집계)도 새 API에서는 정렬 기준을 정했다(시도 이름 순, 문항 안 소속 의원 많은 순).

`dateDependent: true` 케이스(의원·정당 상세, 성향 테스트)는 `current_date`에 따라 결과가 바뀔 수 있다. 비교가 캡처일과 다른 날이면 다시 캡처하고 비교한다.
