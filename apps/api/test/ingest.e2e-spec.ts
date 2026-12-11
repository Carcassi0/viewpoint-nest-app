/**
 * 수집 파이프라인 (e2e): 새 PostgreSQL·RabbitMQ 컨테이너에서 daily 파이프라인을 관리자 API로 시작해
 * worker가 단계를 차례로 처리하고 끝나는지 본다. 열린국회정보 응답은 녹화 재생(test/fixtures/assembly:
 * tools/ingest-parity/synthesize.mts가 기준 DB에서 만든 22대 표결 12건·위원회 의안 20건).
 * 값이 기존 ingest와 같은지는 수집 비교(npm run ingest:parity)가 본다. 여기서는 파이프라인으로 돌았을 때의 동작:
 * 단계 연결, 결과 기록, 다시 실행해도 같은 DB(멱등), 녹화에 없는 요청은 재시도 없이 실패.
 */
import type { INestApplication, INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { resolve } from 'node:path';
import request from 'supertest';
import { AdminUsersService } from '../src/admin/admin-users.service.js';
import {
  Committee,
  JobRun,
  Member,
  PipelineRun,
  RollCall,
  Vote,
} from '../src/database/entities/index.js';
import { startStack, waitFor } from './stack.e2e-helper.js';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 180_000 });

let stack: Awaited<ReturnType<typeof startStack>>;
let api: INestApplication;
let worker: INestApplicationContext;
let token: string;

const db = () => stack.db;
const runPipeline = async (runKey: string, params: object) => {
  const res = await request(api.getHttpServer())
    .post('/admin/pipelines/daily/runs')
    .set({ authorization: `Bearer ${token}` })
    .send({ runKey, params })
    .expect(201);
  return waitFor(async () => {
    const r = await db()
      .getRepository(PipelineRun)
      .findOneBy({ id: res.body.id });
    return r && r.status !== 'running' && r;
  }, 90_000);
};
/** 수집 결과 요약: 다시 실행해도 같아야 한다 */
const snapshot = async () => ({
  members: await db().getRepository(Member).count(),
  rollCalls: await db().getRepository(RollCall).count(),
  votes: await db().getRepository(Vote).count(),
  assigned: await db()
    .getRepository(Vote)
    .createQueryBuilder('v')
    .where('v.partyIdAtVote IS NOT NULL')
    .getCount(),
  committees: await db().getRepository(Committee).count(),
  summary: await db().query<{ n: number }[]>(
    'SELECT count(*)::int AS n FROM mv_roll_call_summary',
  ),
});

beforeAll(async () => {
  stack = await startStack({
    ASSEMBLY_API_FIXTURES: `replay:${resolve(import.meta.dirname, 'fixtures/assembly')}`,
  });
  const { AppModule } = await import('../src/app.module.js');
  api = (
    await Test.createTestingModule({ imports: [AppModule] }).compile()
  ).createNestApplication({
    logger: ['error'],
  });
  await api.init();
  const { WorkerModule } = await import('../src/worker/worker.module.js');
  worker = (
    await Test.createTestingModule({
      imports: [WorkerModule.forRoot(['ingest', 'finalize', 'photos'])],
    }).compile()
  ).createNestApplication({ logger: ['error'] });
  await worker.init();

  await api
    .get(AdminUsersService)
    .create('ops@e2e.test', 'ops-password-123', ['operator']);
  const res = await request(api.getHttpServer())
    .post('/admin/auth/token')
    .send({ email: 'ops@e2e.test', password: 'ops-password-123' })
    .expect(200);
  token = res.body.accessToken;
});

afterAll(async () => {
  await worker?.close().catch(() => {});
  await api?.close().catch(() => {});
  await stack?.stop();
});

describe('daily 파이프라인', () => {
  let first: Awaited<ReturnType<typeof snapshot>>;

  it('수집 → 정당 배정·집계 → 사진 주소까지 차례로 끝난다', async () => {
    const run = await runPipeline('e2e-1', { ages: [22] });
    expect(run).toMatchObject({ status: 'completed', error: null });

    const jobs = await db()
      .getRepository(JobRun)
      .find({ where: { pipelineRunId: run.id }, order: { createdAt: 'ASC' } });
    expect(jobs.map((j) => [j.step, j.status])).toEqual([
      ['ingest.base', 'succeeded'],
      ['ingest.roll-calls', 'succeeded'],
      ['ingest.votes', 'succeeded'],
      ['ingest.bill-details', 'succeeded'],
      ['ingest.committees', 'succeeded'],
      ['ingest.committee-bill-details', 'succeeded'],
      ['finalize.refresh', 'succeeded'],
      ['photos.sync', 'succeeded'],
    ]);
    // 단계 결과는 관리자 화면에서 볼 수 있게 job_runs.result에 남는다
    const finalize = jobs.find((j) => j.step === 'finalize.refresh')!;
    expect(finalize.result).toMatchObject({
      22: { rollCalls: 12, withVotes: 12, unassigned: 0, mismatches: [] },
    });

    first = await snapshot();
    expect(first).toMatchObject({
      rollCalls: 12,
      committees: 17,
      summary: [{ n: 12 }],
    });
    expect(first.votes).toBeGreaterThan(12 * 250);
    expect(first.assigned).toBe(first.votes);
    expect(first.members).toBeGreaterThan(300);
  });

  it('다시 실행해도 같은 DB가 된다', async () => {
    const run = await runPipeline('e2e-2', { ages: [22], force: true });
    expect(run.status).toBe('completed');
    expect(await snapshot()).toEqual(first);
  });

  it('녹화에 없는 대수를 받으려 하면 재시도 없이 실패하고 파이프라인이 멈춘다', async () => {
    const run = await runPipeline('e2e-3', { ages: [21] });
    expect(run.status).toBe('failed');
    expect(run.error).toMatch(/^ingest\.base: 녹화된 응답이 없어요/);
    const job = await db()
      .getRepository(JobRun)
      .findOneByOrFail({ pipelineRunId: run.id, step: 'ingest.base' });
    expect(job.attempts).toBe(1);
  });
});
