# ViewPoint Nest 전환 설계

기존 ViewPoint(`~/viewpoint-app`, Next.js + postgres.js + drizzle)의 백엔드를 NestJS + TypeORM으로 다시 구현한다.
프론트(Next)는 최대한 그대로 쓰고, 데이터 조회·수집·분석·브리핑을 Nest가 맡는다.

## 0. 원칙

- **기존 앱과 완전히 분리한다.** `~/viewpoint-app`은 읽기만 한다(코드 복사, 덤프 파일 읽기).
  그 폴더에서 `npm install`·`next dev`·마이그레이션을 돌리지 않고, 기존 DB 컨테이너(`viewpoint-db`, 5433)에도 접속하지 않는다.
- 이 저장소에서 만드는 것은 모두 새로 띄운다(compose 프로젝트 `viewpoint-nest`, 볼륨·포트 별도).
- 지표 숫자는 기존 앱과 같아야 한다. 비교 테스트(5장)로 보증한다.

## 1. 구성

| 서비스 | 포트 | 역할 |
|---|---|---|
| postgres | 5434 | `viewpoint`: TypeORM 마이그레이션 + 새 파이프라인으로 채움 · `viewpoint_ref`: 기존 덤프를 복원한 기준 DB |
| rabbitmq | 5673 · 관리 15673 | 작업 메시지 |
| api | 4000 | HTTP API + 스케줄러(Cron) + outbox 릴레이 |
| worker | – | 수집·finalize·브리핑·사진 미리 받기 소비자 |
| analysis-worker | – | R(W-NOMINATE) 전용 별도 이미지 |
| web | 3100 | 새 프론트 |
| legacy-ref | 3200 | 비교용 기존 앱 사본(수정 금지), 테스트 때만 |

```
viewpoint-nest-app/
├─ apps/api              Nest. 진입점 main.ts(api) · main.worker.ts · main.analysis.ts
├─ apps/web              기존 web 사본 + 조회 함수·브리핑·사진 부분만 수정
├─ packages/contracts    응답 타입·상수·메시지 스키마
├─ reference/legacy-app  기존 앱 사본(수정 금지): 스냅샷 생성·화면 비교·수집 비교
└─ docker/               compose.yml · api/analysis/web Dockerfile · 초기화 스크립트
```

## 2. 데이터 계층 (TypeORM)

- 관계 데코레이터(`@ManyToOne`·`@OneToMany`)는 쓰지 않는다. 엔티티는 외래키 값을 컬럼으로만 가진다(`@Column() partyId: number`).
- 조인은 QueryBuilder에서 엔티티와 조건을 직접 쓴다: `.innerJoin(Party, 'p', 'p.id = m.partyId')`.
- FK 제약은 `@ForeignKey()` 데코레이터로 선언한다(관계 없이 제약만). 버전에 없으면 FK는 마이그레이션에서만 관리하고 스키마 비교는 자체 검사로 한다.
  이유: 메타데이터에 없는 FK는 `migration:generate`가 DROP하려 한다.
- 기존 테이블 20개 → Entity, materialized view 5개 → `@ViewEntity({ materialized: true })`.
- `synchronize: false`. 기존 SQL 12개를 합친 `InitialSchema` 기준선 마이그레이션 하나, 이후 변경은 TypeORM 마이그레이션으로만.
- 스키마 검사: 기준선을 적용한 DB에 `migration:generate`를 돌려 변경분이 비어야 한다(CI).
- 1단계 결과(2026-12-09): TypeORM 1.1.4 `@ForeignKey`로 FK 26개를 선언. 기준선은 빈 DB에서 TypeORM이 생성(`InitialSchema`).
  - `npm run schema:diff`(apps/api): `viewpoint_ref`와 pg_dump 문장 102개 일치.
  - `npm run db:load-ref-data`(루트): 덤프 데이터를 새 스키마에 넣고 `@ViewEntity` 정의로 materialized view를 다시 계산해
    테이블·뷰 25개의 행 수와 md5가 기준 DB와 일치.
  - 이후 단계의 개발 DB는 이 방법으로 채운 `viewpoint`를 쓴다(수집 파이프라인이 생기기 전까지).
- 참고: Nest에 `@nestjs/outbox`(공식)가 있다. 5단계에서 직접 구현과 비교해 고른다.
- 조회: 목록·상세·필터·페이지는 Repository/QueryBuilder. 윈도 함수·CTE가 많은 집계는 QueryBuilder 서브쿼리, 그래도 무리면 Repository 안에서 `dataSource.query()`.
- 쓰기: `repository.upsert`, `dataSource.transaction`/QueryRunner로 단계별 트랜잭션.
- 새 엔티티: `Briefing`, `JobRun`, `PipelineRun`, `OutboxMessage`, `AdminUser`.

## 3. 조회 API

| 모듈 | 엔드포인트 | 기존 함수 |
|---|---|---|
| roll-calls | `GET /roll-calls`, `/roll-calls/kinds`, `/roll-calls/:id`, `/roll-calls/:id/cutline` | getRollCalls, getBillKinds, getRollCall, getCutline |
| members | `GET /members`, `/members/:monaCd`, `/members/:monaCd/votes`, `/members/:monaCd/photo` | getMembers, getMember, getMemberVotes, (사진 중개) |
| parties | `GET /parties`, `/parties/options`, `/parties/:id` | getParties, getPartyOptions, getParty |
| map | `GET /map`, `/map/dividing-votes`, `/map/fits` | getVoteMap, getDividingVotes, getMapFits |
| districts | `GET /districts/places`, `/districts`, `/districts/examples`, `/districts/search` | getPlaceOptions, getPlaceDistricts, getDistrictExamples, searchPlaces |
| bills · committees | `GET /bills/:id`, `/committees`, `/committees/:id` | getBill, getCommittees, getCommittee |
| stories | `GET /stories/*` | story/queries.ts 11개 |
| quiz · stats · seo | `/quiz/data`, `/overview`, `/methodology/stats`, `/seo/sitemap-ids` | getQuizData, getOverview, getMethodologyStats, getSitemapIds |
| briefings | `GET /briefings`, `/briefings/:week` (공개된 것만) | content/briefings |

공통: DTO + `ValidationPipe`, 전역 예외 필터, 메모리 `CacheInterceptor`(1시간), Swagger, Terminus health(DB·RabbitMQ).

### 사진 중개
- 국회 이미지 서버는 브라우저 User-Agent가 없으면 400, 연결에 20초 가까이 걸릴 때가 있다.
- `GET /members/:monaCd/photo`: UA를 붙여 원본을 받고 sharp로 폭 480px WebP로 줄여 응답. 메모리 LRU 캐시 + `Cache-Control`·`ETag`.
- worker의 `photos.sync`가 원본 주소를 갱신하고, `API_INTERNAL_URL`이 있으면 바뀐 사진을 api에 요청해 캐시를 미리 채운다(6단계). `members.photo`는 기존 값(`/member-photos/{id}.webp`)을 그대로 두고,
  web이 그 주소를 API 사진 중개로 rewrite한다(4단계 결과 참고).

### 3단계 결과 (2026-12-09)
- 모듈 13개: roll-calls, members, parties, stats(overview·methodology), map, districts, bills, committees, stories, quiz, seo, briefings, health.
  주소는 `tools/parity/routes.ts`(4단계에서 `packages/contracts/src/routes.ts`로 옮김)가 기준(기획 글용은 `/stories/roll-calls`, `/stories/deviations/*`, `/stories/boycotts/*`, `/stories/members/:monaCd`).
- 조회는 모두 TypeORM: Repository(`find`·`findOneBy`·`existsBy`)와 QueryBuilder(FK 컬럼 조인, `subQuery()`, `distinctOn`,
  `addCommonTableExpression`). 기존 `left join lateral`(그 대수 마지막 정당)은 DISTINCT ON 서브쿼리 조인(`leftJoinLastParty`)으로 바꿨다.
- 응답: 기존 함수 반환값과 같은 JSON. null → 404, 기존 예외(기준일 형식) → 400(같은 메시지). 오류 본문은 `{ statusCode, error, message, path }`.
- 공통: class-validator DTO + 전역 `ValidationPipe`(정의 안 된 쿼리 값 거부), 전역 예외 필터, `@nestjs/cache-manager` 1시간 GET 캐시(`@NoCache()`로 제외), Swagger.
- 조회 비교: 107케이스 모두 일치(`npm run parity:check`). 비교 규칙 두 가지를 더했다(tools/parity/README.md):
  실수는 상대 오차 1e-12(avg 합산 순서), ORDER BY 키가 같은 행의 순서는 무시(기존 쿼리가 정하지 않은 순서. 새 API는 보조 키로 고정).
- 브리핑: `briefings` 테이블(`Briefing` 엔티티, 상태 collected → draft → published). `SeedBriefings` 마이그레이션이 기존 11주(본문 4편)를 넣는다.
  `GET /briefings`, `/briefings/:week`는 공개된 것만, meta는 기존 MDX meta와 같은 모양(내부용 draftedBy 제외), body는 MDX 본문 그대로(e2e로 파일과 대조).
- 사진 중개: `GET /members/:monaCd/photo`. `members.photo_url`(국회 서버 https만 허용)을 받아 sharp로 줄이고 LRU(64MB, 24시간), 동시 요청은 원본 한 번, 5xx 재시도,
  `ETag`·`Cache-Control`, `If-None-Match`면 304.
- 기존 단위 테스트 이전: cutline(순수 함수는 단위, DB 대조는 e2e).

## 4. 작업 처리 (RabbitMQ)

라이브러리: `@golevelup/nestjs-rabbitmq` (exchange·DLX·routing key 세밀 제어).

- **Outbox**: 작업 생성 시 `job_runs`와 `outbox_messages`를 한 트랜잭션에 넣고, 릴레이가 publisher confirm 뒤 발행 완료로 표시.
- **토폴로지**: exchange `jobs`(topic). `ingest.*`·`finalize.*`·`briefing.*`·`photos.*` → worker, `analysis.*` → analysis-worker.
  큐마다 retry 큐 3개(30초·2분·10분 TTL, 만료 시 원래 큐로 DLX), `x-attempt` 한도 초과 시 `*.dlq`.
  prefetch: ingest 2, finalize·analysis 1.
- **이벤트**: exchange `events`: `job.completed`, `job.failed`, `pipeline.completed`.
- **오케스트레이터**: 이전 단계 완료 이벤트를 받아 다음 단계를 발행. 실패하면 멈추고, 관리자가 실패 단계부터 재개.
  - daily: base → roll-calls → votes → bill-details → committees → committee-bill-details → finalize → photos.sync
  - weekly: links → analysis(export → Rscript → ideal-points 적재) → briefing.data → briefing.draft
- **멱등성**: `pipeline_runs(pipeline, run_key)` unique(예: `daily:2026-12-09`). 소비자는 `job_runs.status`로 끝난 메시지를 무시.
- **스케줄러**: api의 `@nestjs/schedule` Cron은 파이프라인 생성만 한다.
- **완료 후**: `pipeline.completed` → api 캐시 비우기 + web `/api/revalidate` 호출.
- **관리자 API** (JWT + RolesGuard): `POST /admin/pipelines/:name`, `GET /admin/pipelines`, `GET /admin/jobs`,
  `POST /admin/jobs/:id/retry`, `GET/PATCH /admin/briefings/:week`(초안 수정·검증·공개).
- **analysis-worker**: Node + R + renv 이미지. 같은 코드베이스의 `main.analysis.ts`로 `analysis.*`만 소비.

### 5단계 결과 (2026-12-10)
- **라이브러리**: RabbitMQ `@golevelup/nestjs-rabbitmq`, 트랜잭셔널 outbox `@nestjs/outbox`(Postgres 저장소, 스키마 `nest_outbox`는 TypeORM 마이그레이션),
  인증 `@nestjs/authentication`(비밀번호 → JWT access token 1시간, refresh 없음), 권한 `@nestjs/authorization`(`AdminPolicy`). 두 모듈의 전역 가드는 끄고 관리자 컨트롤러에만 `@AdminRoute()`.
- **테이블**: `pipeline_runs`(unique `pipeline, run_key`), `job_runs`(시도 수·한도·오류 기록·결과), `admin_users`(역할 admin·operator·editor).
- **발행**: 작업 행과 outbox 메시지를 한 트랜잭션에 넣고, 릴레이(api·worker 모두, 임대로 나눔)가 publisher confirm으로 발행한다. 토픽은 `교환기:routing key`.
- **소비**(`JobRunner`, `src/jobs`): 큐마다 채널을 따로 두어 prefetch를 다르게. `@JobStep('ingest.votes')`를 붙인 provider를 Discovery로 찾는다.
  - 선점: `UPDATE … SET status='running', attempts+1 WHERE status IN (queued, retrying)`. 다시 배달된 메시지만 running도 다시 선점(죽은 worker).
    결과·오류는 선점한 시도(attempts)가 그대로일 때만 기록한다(늦게 끝난 옛 시도는 버림).
  - 실패: 시도가 남았으면 retrying + `<큐>.retry.N`(TTL 뒤 원래 큐), 다 썼거나 `NonRetryableJobError`면 failed + `job.failed` + `<큐>.dlq`.
    재시도 한도 = `JOB_RETRY_DELAYS` 개수 + 1(기본 30s·2m·10m → 4번).
  - DB·브로커 오류로 결과를 기록하지 못하면 nack(requeue).
- **오케스트레이터**(api): `job.completed`·`job.failed`를 받아 파이프라인 행을 잠그고 다음 단계 발행 / 완료(`pipeline.completed`) / 실패로 멈춤(`pipeline.failed`).
  같은 이벤트는 outbox inbox로 한 번만 반영. 처리 못 한 이벤트는 `orchestrator.dlq`.
- **관리자 API**: `POST /admin/auth/token`, `GET /admin/me`, `GET /admin/pipelines`, `POST /admin/pipelines/:name/runs`(같은 runKey는 409),
  `GET /admin/pipeline-runs[/:id]`, `POST /admin/pipeline-runs/:id/resume`, `GET /admin/jobs[/:id]`, `POST /admin/jobs`(단계 하나만),
  `POST /admin/jobs/:id/retry`(failed만, 한도를 한 바퀴 늘리고 멈춘 파이프라인은 이어서), `GET /admin/outbox`, `POST /admin/outbox/dead-letters/:id/requeue`,
  `GET /admin/briefings[/:week]`, `POST /admin/briefings/:week/check`, `PATCH /admin/briefings/:week`(공개는 검사 통과 필요 → 422).
  권한: 조회는 역할 아무거나, 실행·재시도는 operator, 브리핑 수정·공개는 editor, admin은 전부.
- **브리핑 공개**: 필수 값(제목·요약·본문·글쓴이), 게시일 ≥ 주 끝, import·export 금지, 본문 숫자가 data에 있음, 링크한 표결·의원이 DB에 있음.
  공개 상태가 바뀌면 응답 캐시를 비우고 `briefing.published` 이벤트(web revalidate 연결은 8단계).
- **프로세스**: api(`main.ts`, 오케스트레이터 포함), worker(`main.worker.ts`, `WORKER_QUEUES` 기본은 analysis 뺀 전부). `/health`에 rabbitmq 추가.
  관리자 계정: `ADMIN_PASSWORD=… npm run admin -- create <email> <역할,…>`(비밀번호는 명령줄에 쓰지 않는다).
- **테스트**: `test/jobs.e2e-spec.ts`가 Testcontainers로 새 PostgreSQL·RabbitMQ를 띄워 마이그레이션 후 api·worker를 따로 올린다.
  연쇄 실행·일시 실패 재시도, 재시도 소진 → DLQ·파이프라인 실패 → 관리자 재시도로 완료, 재시도 없는 실패, 중복 배달, worker 연결 끊김 뒤 재배달과 늦은 결과 무시,
  트랜잭션 롤백 시 메시지 없음, 인증(401)·역할(403)·비활성 계정, 브리핑 공개 검사(422)·공개 후 캐시·이벤트.
- 남은 것이던 사진 미리 받기는 6단계에서 `photos.sync`가 api에 HTTP로 요청하는 방식으로 정리했다.

### 6단계 결과 (2026-12-11)
- **수집 단계**(`apps/api/src/ingest`): 기존 `ingest/steps/*`를 `@JobStep` provider 9개로 옮겼다.
  `ingest.base`·`roll-calls`·`votes`·`bill-details`·`committees`·`committee-bill-details`·`links`, `finalize.refresh`, `photos.sync`.
  인자는 파이프라인 params(`{ ages?, limit?, force? }`, zod 검사·잘못되면 재시도 없이 실패). ages 기본: base는 20~22대, 나머지는 지금 대수(22).
  당적 이력·로고 파일은 `apps/api/data/party`로 복사했다.
- **TypeORM**: upsert는 `Repository.upsert`·`InsertQueryBuilder.orUpdate`, 정당 배정은 상관 서브쿼리 `UpdateQueryBuilder`.
  기존 `coalesce(excluded.proposer, bills.proposer)`는 같은 트랜잭션에서 기존 값을 읽어 채운다. `REFRESH MATERIALIZED VIEW`만 TypeORM API가 없어 `query()`로 쓴다.
  기존 `UPDATE … FROM`은 겹치는 당적 구간에서 아무 행이나 골랐다. 새 쪽은 늦게 시작한 구간을 고른다(지금 데이터에는 겹침 없음).
- **열린국회정보 클라이언트**(`AssemblyApi`): 기존 규칙(브라우저 UA, 요청 간격 예약, ERROR-500·600과 연결 오류만 4번까지 재시도, keep-alive·긴 연결 제한).
  응답 계층을 바꿔 끼울 수 있다: `ASSEMBLY_API_FIXTURES=record:<폴더>`(녹화) / `replay:<폴더>`(재생, 녹화에 없는 요청은 재시도 없이 실패).
- **큐**: 작업 큐 5개를 quorum 큐로 바꿨다. 한 단계가 한 시간을 넘길 수 있어(22대 의원별 표결 전체 약 8,700회 호출) 큐마다 `x-consumer-timeout`을 둔다
  (ingest 6시간, finalize·analysis 2시간). classic 큐는 이 인자를 거부한다. 큐 종류는 바꿀 수 없어 기존 큐는 지우고 다시 만들었다.
- **사진**: `photos.sync`는 원본 주소(`photo_url`)와 화면 주소만 갱신하고, `API_INTERNAL_URL`이 있으면 바뀐 사진을 api에 요청해 메모리 캐시를 채운다.
- **단계 CLI**: `npm run step -w @viewpoint/api -- ingest.votes '{"ages":[22],"limit":50}'`(브로커 없이 바로 실행, job_runs에 남기지 않음).
- **수집 비교**(`tools/ingest-parity`, `npm run ingest:parity`): 같은 녹화 응답으로 기존 ingest(사본 `.legacy-ingest/`, undici를 재생용으로 바꿔 끼움)와
  새 단계를 빈 DB 두 개(5434의 `viewpoint_ingest_legacy`·`_nest`)에서 각각 두 번 돌리고(두 번째는 limit 두 배로 이어 받기),
  public 스키마의 테이블·materialized view 30개를 행 묶음으로 비교한다. **결과: 30개 모두 같음**
  (22대 표결 150건 중 120건의 의원별 표 36,000행, 의안 상세 120건, 위원회 17곳·의안 203건, 의원 321명, 지표 뷰 5개).
  - 녹화는 실제 API 키 없이 기준 DB(`viewpoint_ref`)에서 만든다(`synthesize.mts`): 같은 입력을 주는 것이 목적이라 두 구현이 읽는 필드만 갖춘다.
    같은 의안 두 번, 현직 목록에만 있는 의원, `'None'` 값, 상임위원회가 아닌 위원회, 두 목록에 다 있는 의안을 일부러 넣었다.
  - 실제 응답: `--record`(ASSEMBLY_API_KEY 필요)로 새 단계가 실제 API를 녹화한 뒤 같은 비교를 돈다.
    2026-12-12 실행: 응답 656개 녹화, **30개 모두 같음**(22대 표결 1,969건·의안 1,969건, 위원회 의안 23,313건, 의원별 표 36,000행, 의안 상세 120건).
    녹화는 `.ingest-fixtures/live`(gitignore, 인증키는 파일에 남지 않는다).
- **테스트**: 단위(클라이언트 페이지·재시도·녹화 경로 규칙, 값 다듬기, 링크), e2e `test/ingest.e2e-spec.ts`(Testcontainers + 커밋한 작은 녹화
  `test/fixtures/assembly`): daily 파이프라인을 관리자 API로 시작해 8단계가 끝까지 돌고, 다시 돌려도 같은 DB, 녹화에 없는 요청은 재시도 없이 파이프라인 실패.

## 5. 프론트 변경 (apps/web 사본만)

1. `lib/*queries.ts`는 시그니처를 유지하고 안쪽만 API 호출로 교체. `"use cache"`는 유지. web에서 DB 의존성 제거.
2. 브리핑: MDX import 대신 API에서 받은 MDX 문자열을 RSC에서 렌더링(기존 MDX 컴포넌트 재사용). 기존 브리핑은 시드 마이그레이션으로 DB에.
3. 사진: `remotePatterns`에 api 주소 추가, `public/member-photos` 의존 제거.
4. `/api/revalidate` 라우트(비밀 토큰 확인).

### 4단계 결과 (2026-12-10)
- 조회 함수 34개(`lib/queries.ts`, `bill`·`committee`·`seo`·`story`·`quiz`)는 이름·인자·반환 타입을 그대로 두고 본문만 API 호출로 바꿨다.
  주소는 `packages/contracts/src/routes.ts` 하나를 조회 비교 테스트와 web이 함께 쓴다. `"use cache"`는 그대로, 태그 `api`를 붙였다(`apiCache`).
  - `src/lib/api.ts`: 200 → 본문, 404 → null, 400 → 같은 메시지로 예외. 상세 페이지 조회는 주소의 id가 잘못된 400도 null(기존처럼 404 화면).
  - web에서 DB 연결(`lib/db`, drizzle, postgres)과 ingest·분석 스크립트 의존성을 뺐다. 계산 코드가 API로 옮겨 간 파일(`committee/lineage.ts`, `content/quiz/v1.ts`)도 지웠다.
- 브리핑: `content/briefings`(MDX·data.json·weeks.json)를 지우고 API에서 받는다. 본문 MDX 문자열은 RSC에서 `@mdx-js/mdx` `evaluate`로 컴파일해
  기존 `storyComponents(asOf)`로 그린다. 본문에 import·export가 있으면 거부한다(임의 코드 실행 방지).
  목록의 "본회의 없음" 주는 새 `GET /briefings/weeks`(briefings.data에서 계산, 기존 weeks.json과 e2e로 대조)로 받는다.
- 사진: `public/member-photos`(약 650장)를 지우고 `next.config.ts`의 rewrite로 `/member-photos/:monaCd.webp` → API `/members/:monaCd/photo`.
  DB 값과 화면 코드는 그대로라 `next/image` 최적화 결과도 기존과 같은 바이트였다.
- `/api/revalidate`: `POST`, `Authorization: Bearer $REVALIDATE_SECRET`(timingSafeEqual). `revalidateTag('api', 'max')`. 비밀값이 없으면 503.
- 테스트 이전: story 기준일 규칙(DB) → `apps/api/test/stories-asof.e2e-spec.ts`, briefing 숫자 검사(`check.ts`)와 브리핑 파일 검사 →
  `apps/api/src/briefings/check.spec.ts`·`seed.spec.ts`, cutline DB 대조는 3단계에서 이미 옮김. web에는 순수 함수 테스트만 남았다.
  옮기다 찾은 차이: 기획 글 `limit` 상한(100)이 기존 글이 쓰는 값보다 작아 10,000으로 올렸다.
- 화면 비교(`tools/screens`): legacy-ref는 `reference/legacy-app`을 건드리지 않도록 `.legacy-ref/`에 복사해 `viewpoint_ref`에 붙여 띄운다.
  둘 다 production 빌드로 sitemap 전체(18,107) + 쿼리·없는 주소 21개를 비교했다: 주소 18,128개 중 **다름 0**,
  글자가 같음 12,348, 순서만 다름 5,780(표결 5,773 — 의석수가 같은 정당의 배치도 범례 순서, 나머지는 Suspense 조각 도착 순서).
  `next/image`로 줄인 의원 사진도 두 앱이 같은 바이트.

## 6. 테스트

1. **조회 비교**: `reference/legacy-app`의 조회 함수와 새 api를 같은 `viewpoint_ref`에 붙여 스냅샷 deep-equal.
   legacy 함수는 vitest에서 `server-only`·`next/cache`를 가짜 모듈로 alias해 Next 밖에서 실행. JSON 직렬화 후 값끼리 비교.
   2단계 결과(2026-12-09): `tools/parity`에 케이스 107개(모든 조회 함수, 기획 글·브리핑이 실제로 쓰는 인자 포함)와 스냅샷.
   두 번 실행해 흔들린 케이스 없음. 기존 쿼리에서 순서가 정해지지 않은 배열은 `unordered`로 표시(tools/parity/README.md).
2. **수집 비교**: 열린국회 API 응답을 녹화·재생하는 HTTP 계층을 두고, 같은 녹화 응답으로 기존 ingest(사본)와 새 소비자를 각각 빈 DB에서 돌려 두 DB를 비교한다.
   `raw_responses`에는 표결 요약 3건만 있어(votes 원본은 저장하지 않음, 0단계 확인) 재생 원본으로 쓸 수 없다.
   덤프 이후 API 데이터가 바뀌어도 영향이 없도록 기준은 덤프가 아니라 "같은 입력에 대한 기존 구현의 출력"이다. 범위는 `--limit`으로 22대 일부.
3. **메시징**: Testcontainers(Postgres·RabbitMQ)로 재시도 지연·DLQ, 실패 시 뒤 단계 중단, Cron 중복 방지, outbox 재발행, worker 강제 종료 시 재전달.
4. **화면 비교**: legacy-ref(3200)와 web(3100)의 sitemap URL을 크롤링해 상태 코드·본문 비교. 사진 주소·브리핑 렌더링 차이는 예외 목록.
5. **기존 단위 테스트 이전**: cutline, quiz, party history, briefing check·week 등.

## 7. 단계

| # | 할 일 | 완료 기준 |
|---|---|---|
| 0 | 모노레포, 새 compose, legacy 사본, 덤프 → `viewpoint_ref`, `raw_responses` 범위 확인 | 기존 폴더·DB 변화 없음 |
| 1 | Nest 골격, Entity·ViewEntity(FK 컬럼만), 기준선 마이그레이션 | 스키마 비교 통과 |
| 2 | 조회 스냅샷 캡처 | |
| 3 | 조회 API 모듈, 사진 중개, 브리핑 조회 | 조회 비교 통과 |
| 4 | 프론트 전환(조회·브리핑 MDX·사진·revalidate) | 화면 비교 통과 |
| 5 | RabbitMQ 토폴로지, outbox, JobRun·PipelineRun, 관리자 인증·API | 수동 실행·재시도 동작 |
| 6 | ingest 단계 → 소비자, daily 파이프라인 | 수집 비교 통과 |
| 7 | analysis-worker(R 이미지), briefing 작업·검토 흐름 | weekly 파이프라인 끝까지 동작 |
| 8 | Cron, 완료 이벤트로 캐시 비우기·revalidate | 자동 실행 확인 |
| 9 | Dockerfile 3개, compose, CI(서비스 컨테이너 e2e) | 새 환경 전체 기동 |
