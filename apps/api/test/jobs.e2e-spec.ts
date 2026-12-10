/**
 * 작업 파이프라인 (e2e): 새 PostgreSQL·RabbitMQ 컨테이너(Testcontainers)에 마이그레이션을 돌리고
 * api(AppModule: 오케스트레이터·관리자 API)와 worker(WorkerModule)를 따로 띄운다.
 * 단계 처리기는 테스트용(@JobStep)이고, 재시도 지연은 짧게(300ms) 둔다.
 */
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import {
  RabbitMQContainer,
  type StartedRabbitMQContainer,
} from '@testcontainers/rabbitmq';
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import {
  Injectable,
  Module,
  type INestApplication,
  type INestApplicationContext,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import amqplib from 'amqplib';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { DataSource, type FindOptionsWhere } from 'typeorm';
import { AdminUsersService } from '../src/admin/admin-users.service.js';
import {
  Briefing,
  JobRun,
  PipelineRun,
} from '../src/database/entities/index.js';
import { typeOrmOptions } from '../src/database/typeorm.options.js';
import {
  type JobContext,
  JobStep,
  NonRetryableJobError,
} from '../src/jobs/job-step.js';
import { JobsService } from '../src/jobs/jobs.service.js';
import {
  PIPELINE_DEFINITIONS,
  type PipelineDefinitions,
} from '../src/jobs/pipelines.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

// ---------- 테스트용 단계 ----------

const calls: Record<string, number> = {};
const control = {
  flakyFailures: 1,
  fixed: false,
  slow: undefined as undefined | (() => Promise<unknown>),
};
const count = (step: string) => (calls[step] = (calls[step] ?? 0) + 1);

@Injectable()
@JobStep('ingest.t-ok')
class OkStep {
  run(ctx: JobContext) {
    count(ctx.step);
    return { ok: true, payload: ctx.payload };
  }
}

@Injectable()
@JobStep('finalize.t-flaky')
class FlakyStep {
  run(ctx: JobContext) {
    if (count(ctx.step) <= control.flakyFailures) throw new Error('잠깐 실패');
    return { attempt: ctx.attempt };
  }
}

@Injectable()
@JobStep('photos.t-fixable')
class FixableStep {
  run(ctx: JobContext) {
    count(ctx.step);
    if (!control.fixed) throw new Error('고쳐질 때까지 실패');
    return 'fixed';
  }
}

@Injectable()
@JobStep('photos.t-fatal')
class FatalStep {
  run(ctx: JobContext) {
    count(ctx.step);
    throw new NonRetryableJobError('다시 해도 소용없음');
  }
}

@Injectable()
@JobStep('briefing.t-slow')
class SlowStep {
  run(ctx: JobContext) {
    count(ctx.step);
    return control.slow ? control.slow() : 'fast';
  }
}

@Module({ providers: [OkStep, FlakyStep, FixableStep, FatalStep, SlowStep] })
class TestStepsModule {}

const PIPELINES: PipelineDefinitions = {
  chain: {
    description: '성공·일시 실패',
    steps: ['ingest.t-ok', 'finalize.t-flaky'],
  },
  broken: {
    description: '재시도 소진',
    steps: ['ingest.t-ok', 'photos.t-fixable'],
  },
  fatal: { description: '재시도 없는 실패', steps: ['photos.t-fatal'] },
};

// ---------- 환경 ----------

let pg: StartedPostgreSqlContainer;
let mq: StartedRabbitMQContainer;
let api: INestApplication;
let worker: INestApplicationContext;
let db: DataSource;
let events: {
  routingKey: string;
  body: { payload: Record<string, unknown> };
}[] = [];
let tap: amqplib.ChannelModel;
const tokens: Record<string, string> = {};

async function startWorker() {
  const { WorkerModule } = await import('../src/worker/worker.module.js');
  const ref = await Test.createTestingModule({
    imports: [
      WorkerModule.forRoot(['ingest', 'finalize', 'photos', 'briefing']),
      TestStepsModule,
    ],
  })
    .overrideProvider(PIPELINE_DEFINITIONS)
    .useValue(PIPELINES)
    .compile();
  const ctx = ref.createNestApplication({ logger: ['error'] });
  await ctx.init();
  return ctx;
}

async function waitFor<T>(
  fn: () => Promise<T | null | undefined | false>,
  ms = 20_000,
): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('기다리다 시간이 지났어요');
    await new Promise((r) => setTimeout(r, 100));
  }
}

const runStatus = (id: string, ...status: PipelineRun['status'][]) =>
  waitFor(async () => {
    const r = await db.getRepository(PipelineRun).findOneBy({ id });
    return r && status.includes(r.status) && r;
  });
const jobStatus = (
  where: FindOptionsWhere<JobRun>,
  ...status: JobRun['status'][]
) =>
  waitFor(async () => {
    const j = await db.getRepository(JobRun).findOneBy(where);
    return j && status.includes(j.status) && j;
  });
const queueDepth = async (queue: string) => {
  const ch = await tap.createChannel();
  const { messageCount } = await ch.checkQueue(queue);
  await ch.close();
  return messageCount;
};
const auth = (role: string) => ({ authorization: `Bearer ${tokens[role]}` });

beforeAll(async () => {
  [pg, mq] = await Promise.all([
    new PostgreSqlContainer('postgres:17').start(),
    new RabbitMQContainer('rabbitmq:4-management').start(),
  ]);
  Object.assign(process.env, {
    DATABASE_URL: pg.getConnectionUri(),
    RABBITMQ_URL: mq.getAmqpUrl(),
    JOB_RETRY_DELAYS: '300ms,300ms,300ms',
    JWT_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e-secret',
  });

  // 마이그레이션 (src의 .ts를 그대로)
  const dir = resolve(import.meta.dirname, '../src/database/migrations');
  const migrations = await Promise.all(
    readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .map(
        async (f) =>
          Object.values(await import(`${dir}/${f}`))[0] as new () => unknown,
      ),
  );
  db = new DataSource({
    ...typeOrmOptions(pg.getConnectionUri()),
    migrations: migrations as never,
  });
  await db.initialize();
  await db.runMigrations();

  const { AppModule } = await import('../src/app.module.js');
  const ref = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PIPELINE_DEFINITIONS)
    .useValue(PIPELINES)
    .compile();
  api = ref.createNestApplication({ logger: ['error'] });
  await api.init();
  worker = await startWorker();

  // events 교환기에 나가는 것을 엿본다(outbox가 실제로 발행했는지)
  tap = await amqplib.connect(mq.getAmqpUrl());
  const ch = await tap.createChannel();
  const { queue } = await ch.assertQueue('', { exclusive: true });
  await ch.bindQueue(queue, 'events', '#');
  await ch.consume(
    queue,
    (m) => {
      if (m)
        events.push({
          routingKey: m.fields.routingKey,
          body: JSON.parse(m.content.toString()),
        });
    },
    { noAck: true },
  );

  const users = api.get(AdminUsersService);
  for (const role of ['admin', 'operator', 'editor'] as const) {
    const email = `${role}@e2e.test`;
    await users.create(email, `${role}-password-123`, [role]);
    const res = await request(api.getHttpServer())
      .post('/admin/auth/token')
      .send({ email, password: `${role}-password-123` })
      .expect(200);
    tokens[role] = res.body.accessToken;
  }
});

afterAll(async () => {
  await tap?.close().catch(() => {});
  await worker?.close().catch(() => {});
  await api?.close().catch(() => {});
  await db?.destroy().catch(() => {});
  await Promise.all([pg?.stop(), mq?.stop()]);
});

beforeEach(() => {
  events = [];
});

// ---------- 시나리오 ----------

describe('파이프라인 실행', () => {
  it('단계를 차례로 실행하고, 일시 실패는 재시도해서 완료한다', async () => {
    control.flakyFailures = (calls['finalize.t-flaky'] ?? 0) + 1;
    const res = await request(api.getHttpServer())
      .post('/admin/pipelines/chain/runs')
      .set(auth('operator'))
      .send({ runKey: 'chain-1', params: { ages: [22] } })
      .expect(201);
    const run = await runStatus(res.body.id, 'completed');
    expect(run.requestedBy).toBe('operator@e2e.test');

    const jobs = await db
      .getRepository(JobRun)
      .find({ where: { pipelineRunId: run.id }, order: { createdAt: 'ASC' } });
    expect(jobs.map((j) => [j.step, j.status, j.attempts])).toEqual([
      ['ingest.t-ok', 'succeeded', 1],
      ['finalize.t-flaky', 'succeeded', 2],
    ]);
    expect(jobs[0].result).toEqual({ ok: true, payload: { ages: [22] } });
    expect(jobs[1].errors).toHaveLength(1);
    expect(jobs[1].errors[0]).toMatchObject({
      attempt: 1,
      message: '잠깐 실패',
    });

    await waitFor(async () =>
      events.some((e) => e.routingKey === 'pipeline.completed'),
    );
    expect(events.filter((e) => e.routingKey === 'job.completed')).toHaveLength(
      2,
    );

    const detail = await request(api.getHttpServer())
      .get(`/admin/pipeline-runs/${run.id}`)
      .set(auth('editor'))
      .expect(200);
    expect(detail.body.status).toBe('completed');
  });

  it('같은 runKey로는 다시 실행하지 않는다 (409)', async () => {
    await request(api.getHttpServer())
      .post('/admin/pipelines/chain/runs')
      .set(auth('operator'))
      .send({ runKey: 'chain-1' })
      .expect(409);
  });

  it('재시도를 다 쓰면 DLQ로 보내고 파이프라인을 멈춘다. 고친 뒤 재시도하면 이어서 끝낸다', async () => {
    control.fixed = false;
    const before = calls['photos.t-fixable'] ?? 0;
    const res = await request(api.getHttpServer())
      .post('/admin/pipelines/broken/runs')
      .set(auth('operator'))
      .send({ runKey: 'broken-1' })
      .expect(201);
    const run = await runStatus(res.body.id, 'failed');
    expect(run.error).toBe('photos.t-fixable: 고쳐질 때까지 실패');

    const job = await jobStatus(
      { pipelineRunId: run.id, step: 'photos.t-fixable' },
      'failed',
    );
    expect(job.attempts).toBe(4); // 처음 1번 + 재시도 3번
    expect(job.errors).toHaveLength(4);
    expect(calls['photos.t-fixable'] - before).toBe(4);
    await waitFor(async () => (await queueDepth('photos.dlq')) === 1);
    await waitFor(async () =>
      events.some((e) => e.routingKey === 'pipeline.failed'),
    );

    // 실패하지 않은 작업은 재시도할 수 없다
    const ok = await db
      .getRepository(JobRun)
      .findOneByOrFail({ pipelineRunId: run.id, step: 'ingest.t-ok' });
    await request(api.getHttpServer())
      .post(`/admin/jobs/${ok.id}/retry`)
      .set(auth('operator'))
      .expect(409);

    control.fixed = true;
    await request(api.getHttpServer())
      .post(`/admin/jobs/${job.id}/retry`)
      .set(auth('operator'))
      .expect(202);
    await runStatus(run.id, 'completed');
    const retried = await jobStatus({ id: job.id }, 'succeeded');
    expect(retried.attempts).toBe(5);
    expect(retried.maxAttempts).toBe(8);
  });

  it('다시 해도 소용없는 오류는 재시도하지 않는다', async () => {
    const res = await request(api.getHttpServer())
      .post('/admin/pipelines/fatal/runs')
      .set(auth('admin'))
      .send({})
      .expect(201);
    await runStatus(res.body.id, 'failed');
    const job = await jobStatus({ pipelineRunId: res.body.id }, 'failed');
    expect(job.attempts).toBe(1);
  });
});

describe('메시지 전달', () => {
  it('같은 메시지가 두 번 와도 한 번만 처리한다', async () => {
    const jobs = api.get(JobsService);
    const job = await jobs.runStep('ingest.t-ok', { n: 1 });
    await jobStatus({ id: job.id }, 'succeeded');
    const before = calls['ingest.t-ok'];

    const amqp = api.get(AmqpConnection);
    for (let i = 0; i < 2; i++) {
      await amqp.publish('jobs', 'ingest.t-ok', {
        id: `dup-${i}`,
        topic: 'jobs:ingest.t-ok',
        payload: { jobRunId: job.id, step: 'ingest.t-ok' },
      });
    }
    await new Promise((r) => setTimeout(r, 1000));
    expect(calls['ingest.t-ok']).toBe(before);
    expect(
      (await db.getRepository(JobRun).findOneByOrFail({ id: job.id })).attempts,
    ).toBe(1);
  });

  it('처리 중 worker가 죽으면 브로커가 다시 배달하고 다른 worker가 끝낸다', async () => {
    let started!: () => void;
    let releaseStale!: () => void;
    const running = new Promise<void>((r) => (started = r));
    control.slow = () => {
      started();
      // 죽은 worker의 처리: 테스트 끝에 풀어 준다(늦게 끝난 결과는 기록되지 않아야 한다)
      return new Promise((r) => (releaseStale = () => r('stale')));
    };
    const job = await api.get(JobsService).runStep('briefing.t-slow');
    await running;
    await jobStatus({ id: job.id }, 'running');

    // 연결을 끊는다(프로세스가 죽은 것과 같다: ack하지 않은 메시지는 브로커가 다시 배달).
    // 같은 worker가 다시 연결해서 받아도 '다른 시도'로 처리된다
    control.slow = undefined;
    const amqp = worker.get(AmqpConnection);
    (
      amqp.connection as unknown as {
        connection: { stream: { destroy(): void } };
      }
    ).connection.stream.destroy();

    const done = await jobStatus({ id: job.id }, 'succeeded');
    expect(done.attempts).toBe(2);
    expect(done.result).toBe('fast');

    releaseStale();
    await new Promise((r) => setTimeout(r, 500));
    const after = await db
      .getRepository(JobRun)
      .findOneByOrFail({ id: job.id });
    expect(after).toMatchObject({
      status: 'succeeded',
      attempts: 2,
      result: 'fast',
    });
  });

  it('트랜잭션이 되돌려지면 작업도 메시지도 남지 않는다', async () => {
    const jobs = api.get(JobsService);
    const before = calls['ingest.t-ok'];
    const rows = await db.getRepository(JobRun).count();
    await expect(
      db.transaction(async (m) => {
        await jobs.enqueue(m, { step: 'ingest.t-ok' });
        throw new Error('되돌림');
      }),
    ).rejects.toThrow('되돌림');
    await new Promise((r) => setTimeout(r, 1500));
    expect(await db.getRepository(JobRun).count()).toBe(rows);
    expect(calls['ingest.t-ok']).toBe(before);
  });
});

describe('관리자 인증·권한', () => {
  it('토큰이 없거나 잘못되면 401', async () => {
    const http = request(api.getHttpServer());
    await http.get('/admin/jobs').expect(401);
    await http
      .get('/admin/jobs')
      .set({ authorization: 'Bearer nope' })
      .expect(401);
    await http
      .post('/admin/auth/token')
      .send({ email: 'admin@e2e.test', password: 'wrong-password' })
      .expect(401);
  });

  it('역할마다 할 수 있는 일이 다르다', async () => {
    const http = request(api.getHttpServer());
    await http
      .post('/admin/pipelines/chain/runs')
      .set(auth('editor'))
      .send({})
      .expect(403);
    await http
      .patch('/admin/briefings/2020-W01')
      .set(auth('operator'))
      .send({})
      .expect(403);
    await http.get('/admin/pipelines').set(auth('editor')).expect(200);
    await http
      .get('/admin/me')
      .set(auth('admin'))
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({
          email: 'admin@e2e.test',
          roles: ['admin'],
        }),
      );
  });

  it('비활성화한 관리자의 토큰은 바로 거부한다', async () => {
    const users = api.get(AdminUsersService);
    const u = await users.create('gone@e2e.test', 'gone-password-123', [
      'operator',
    ]);
    const { body } = await request(api.getHttpServer())
      .post('/admin/auth/token')
      .send({ email: 'gone@e2e.test', password: 'gone-password-123' })
      .expect(200);
    await db.query('UPDATE admin_users SET disabled = true WHERE id = $1', [
      u.id,
    ]);
    await request(api.getHttpServer())
      .get('/admin/me')
      .set({ authorization: `Bearer ${body.accessToken}` })
      .expect(401);
  });
});

describe('브리핑 공개', () => {
  beforeAll(async () => {
    await db.getRepository(Briefing).save({
      week: '2020-W01',
      fromDate: '2019-12-30',
      toDate: '2020-01-05',
      status: 'collected',
      data: { summary: { rollCalls: 3 } },
    });
  });

  it('검사를 통과하지 못하면 공개하지 않는다 (422)', async () => {
    const http = request(api.getHttpServer());
    const check = await http
      .post('/admin/briefings/2020-W01/check')
      .set(auth('editor'))
      .send({ body: '표결은 7건이에요. [보기](/votes/123)' })
      .expect(200);
    expect(check.body).toMatchObject({
      ok: false,
      missing: ['제목', '요약', '글쓴이'],
      unknownNumbers: [{ value: '7' }],
      missingRollCalls: [123],
    });
    await http
      .patch('/admin/briefings/2020-W01')
      .set(auth('editor'))
      .send({
        title: '제목',
        summary: '요약',
        authors: ['ViewPoint'],
        body: '표결은 7건이에요.',
        status: 'published',
      })
      .expect(422);
    expect(
      (await db.getRepository(Briefing).findOneByOrFail({ week: '2020-W01' }))
        .status,
    ).toBe('collected');
  });

  it('통과하면 공개하고 공개 API에 바로 보이며 briefing.published를 낸다', async () => {
    const http = request(api.getHttpServer());
    await http.get('/briefings/2020-W01').expect(404); // 공개 전 (응답 캐시에도 남는다)
    const res = await http
      .patch('/admin/briefings/2020-W01')
      .set(auth('editor'))
      .send({
        title: '제목',
        summary: '요약',
        authors: ['ViewPoint'],
        body: '표결은 3건이에요.',
        status: 'published',
      })
      .expect(200);
    expect(res.body.status).toBe('published');
    expect(res.body.publishedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await http.get('/briefings/2020-W01').expect(200); // 캐시를 비웠다
    const ev = await waitFor(async () =>
      events.find((e) => e.routingKey === 'briefing.published'),
    );
    expect(ev.body.payload).toEqual({ week: '2020-W01', status: 'published' });
  });
});
