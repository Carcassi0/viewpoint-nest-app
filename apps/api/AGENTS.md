# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project, `src/main.ts` creates the app and listens on `PORT` (4000 by default), `src/app.module.ts` is the root module that imports the others. Unit tests sit beside the code as `*.spec.ts` and the e2e test is in `test/`; Vitest runs them (`npm test`, `npm run test:e2e`).

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.

## ViewPoint 프로젝트 규칙

설계: 저장소 루트 `docs/design.md`.

- **기존 앱은 건드리지 않는다.** `~/viewpoint-app`과 그 DB(5433)는 읽기 전용이다. 이 저장소의 DB는 `docker/compose.yml`(5434)만 쓴다.
- **TypeORM 엔티티에 관계 데코레이터를 쓰지 않는다** (`@ManyToOne`·`@OneToMany` 등). 외래키는 값 컬럼으로 두고 `@ForeignKey(() => Target, { name })`로 제약만 선언한다. 조인은 QueryBuilder에서 `.innerJoin(Entity, 'alias', '조건')`으로 직접 쓴다.
- 모든 `@Column`에 `type`을 명시한다. CLI는 컴파일된 `dist`로 돌고, 테스트 변환기가 데코레이터 메타데이터에 기대지 않게 하려는 것이다.
- PK·FK·인덱스·유니크 이름은 기존 DB 이름 그대로 엔티티에 적는다.
- 스키마 변경은 마이그레이션으로만 한다(`synchronize: false`). 엔티티를 바꾸면 `npm run migration:generate -- src/database/migrations/<이름>`으로 만들고 `npm run migration:check`로 차이가 없는지 확인한다.
- materialized view 정의식은 지표 기준이다. 바꾸면 기존 앱과 숫자가 달라지므로 `npm run db:load-ref-data`(루트)로 해시 비교를 다시 돌린다.
- 조회는 Repository 또는 QueryBuilder로 쓴다. 공통 SQL 조각은 `src/common/sql.ts`(`rcDate`, `leftJoinLastParty`, `DEVIATED` 등).
  - 식 안의 `별칭.속성`은 TypeORM이 컬럼 이름으로 바꾸지만 바로 뒤에 `::`가 오면 바꾸지 않는다. `(rc.procDate)::text`처럼 괄호로 감싼다.
  - 목록 정렬에는 끝까지 순서가 정해지도록 보조 키(ID 등)를 붙인다.
- 응답 모양을 바꾸면 조회 비교가 깨진다. 기존 앱과 같은 응답이 기준이다(`npm run parity:check`, 루트).
- 날짜: `date` 컬럼은 `'YYYY-MM-DD'` 문자열, `timestamptz`는 `Date`, `bigint`는 문자열로 받는다.

### 작업 처리 (`src/jobs`)

- 작업을 만들 때는 `JobsService.enqueue(manager, …)`를 **업무 데이터와 같은 트랜잭션** 안에서 부르고, 트랜잭션 뒤 `outbox.notify()`. 브로커에 직접 publish하지 않는다(outbox가 발행).
- 단계 처리기는 `@JobStep('<큐>.<이름>')`을 붙인 provider(`JobHandler.run(ctx)`). 큐 이름(ingest·finalize·briefing·photos·analysis)이 앞에 와야 한다.
  같은 메시지가 다시 올 수 있으니 처리기는 다시 돌려도 결과가 같게(upsert) 쓴다. 다시 해도 소용없는 오류는 `NonRetryableJobError`.
- 파이프라인 단계 차례는 `src/jobs/pipelines.ts`. worker는 `npm run start:worker`(`WORKER_QUEUES`).
- 관리자 컨트롤러는 `@AdminRoute()` + 핸들러마다 `@Can(AdminPolicy, '…')`. 응답 캐시에서 빠진다.
- 작업 e2e(`test/jobs.e2e-spec.ts`)는 Docker가 필요하다(Testcontainers).

### 수집 (`src/ingest`)

- 기존 `reference/legacy-app/ingest/steps/*`를 옮긴 것이다. 동작을 바꾸면 `npm run ingest:parity`(루트)로 기존 ingest와 같은 DB가 되는지 다시 확인한다.
- 열린국회정보 호출은 `AssemblyApi`로만 한다(직접 fetch하지 않는다): 녹화·재생(`ASSEMBLY_API_FIXTURES`)이 그 계층에서 된다.
- 단계 하나를 브로커 없이 돌리려면 `npm run step -- <단계> '<JSON 인자>'`.
