/**
 * 수집 비교: 같은 열린국회정보 응답(녹화)으로 기존 ingest(사본)와 새 수집 단계를 각각 빈 DB에서 돌려 두 DB를 비교한다.
 *
 *   npm run ingest:parity                         # 녹화 .ingest-fixtures/synthetic (없으면 synthesize.mts로 만든다)
 *   npm run ingest:parity -- --fixtures <폴더>
 *   npm run ingest:parity -- --record --fixtures .ingest-fixtures/live   # 실제 API로 새로 녹화한 뒤 비교 (ASSEMBLY_API_KEY 필요)
 *   npm run ingest:parity -- --limit 60           # votes·bill-details·committee-bill-details의 --limit
 *
 * DB: 새 compose(5434)에 viewpoint_ingest_legacy·viewpoint_ingest_nest를 매번 새로 만든다(다른 DB는 건드리지 않음).
 * 둘 다 이 저장소의 TypeORM 마이그레이션으로 만든다(기존 스키마와 같음은 1단계 스키마 비교로 확인).
 * 기존 ingest는 reference/legacy-app을 .legacy-ingest/에 복사해 실행하고, undici를 재생용으로 바꿔 끼운다(register.cjs).
 * 새 쪽은 apps/api의 단계 CLI(dist/cli/step.js)로 실행한다: 단계 처리기 자체는 worker가 쓰는 것과 같다.
 * 비교: public 스키마의 모든 테이블과 materialized view의 행 묶음(순서 무시). 받은 시각 열만 뺀다.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import pg from 'pg';

const ROOT = resolve(import.meta.dirname, '../..');
const { values: args } = parseArgs({
  options: {
    fixtures: { type: 'string', default: '.ingest-fixtures/synthetic' },
    record: { type: 'boolean', default: false },
    limit: { type: 'string', default: '40' },
    age: { type: 'string', default: '22' },
    'skip-legacy': { type: 'boolean', default: false },
  },
});
const FIXTURES = resolve(ROOT, args.fixtures!);
const LIMIT = Number(args.limit);
if (!(LIMIT > 0)) throw new Error('--limit은 1 이상');
const AGE = Number(args.age);

const ADMIN_URL = 'postgres://viewpoint:viewpoint@localhost:5434/viewpoint';
const DBS = { legacy: 'viewpoint_ingest_legacy', nest: 'viewpoint_ingest_nest' } as const;
const dbUrl = (name: string) => ADMIN_URL.replace(/\/viewpoint$/, `/${name}`);
// 새 compose(5434)의 이 두 DB만 쓴다
for (const name of Object.values(DBS)) {
  if (!/^postgres:\/\/[^@]+@localhost:5434\/viewpoint_ingest_(legacy|nest)$/.test(dbUrl(name))) {
    throw new Error(`쓰면 안 되는 DB예요: ${dbUrl(name)}`);
  }
}

/**
 * [새 단계, 인자, 기존 CLI 인자] — 기존 `npm run ingest -- all`의 차례에 committees·links·photos를 더한 것.
 * 두 번 돈다: 두 번째는 limit을 두 배로 해서 이미 채운 DB에 이어 받는 경우(건너뛰기·upsert·기존 값 보존)를 본다.
 */
const steps = (LIMIT: number): [string, Record<string, unknown>, string[]][] => [
  ['ingest.base', { ages: [AGE] }, ['base', String(AGE)]],
  ['ingest.roll-calls', { ages: [AGE] }, ['roll-calls', String(AGE)]],
  ['ingest.votes', { ages: [AGE], limit: LIMIT }, ['votes', String(AGE), `--limit=${LIMIT}`]],
  ['ingest.bill-details', { ages: [AGE], limit: LIMIT }, ['bill-details', String(AGE), `--limit=${LIMIT}`]],
  ['ingest.committees', { ages: [AGE] }, ['committees', String(AGE)]],
  ['ingest.committee-bill-details', { limit: LIMIT }, ['committee-bill-details', `--limit=${LIMIT}`]],
  ['ingest.links', {}, ['links']],
  ['photos.sync', {}, ['photos']],
  ['finalize.refresh', { ages: [AGE] }, ['finalize', String(AGE)]],
];
const PASSES = [steps(LIMIT), steps(LIMIT * 2)];

/** 받은 시각처럼 실행할 때마다 달라지는 열 */
const VOLATILE: Record<string, string[]> = {
  bills: ['details_fetched_at'],
  committees: ['fetched_at'],
  bill_details: ['fetched_at'],
  raw_responses: ['fetched_at'],
  // 브리핑 시드 마이그레이션이 넣은 시각
  briefings: ['created_at', 'updated_at'],
};

function sh(cmd: string, argv: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) {
  const r = spawnSync(cmd, argv, { stdio: 'inherit', cwd: opts.cwd ?? ROOT, env: { ...process.env, ...opts.env } });
  if (r.status !== 0) throw new Error(`실패: ${cmd} ${argv.join(' ')}`);
}

async function recreate(name: string) {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  const { typeOrmOptions } = (await import(`${ROOT}/apps/api/dist/database/typeorm.options.js`)) as {
    typeOrmOptions: (url: string) => import('typeorm').DataSourceOptions;
  };
  const { DataSource } = await import('typeorm');
  const ds = new DataSource(typeOrmOptions(dbUrl(name)));
  await ds.initialize();
  await ds.runMigrations();
  await ds.destroy();
}

function runNest(mode: 'record' | 'replay') {
  for (const [step, payload] of PASSES.flat()) {
    console.log(`\n[nest] ${step} ${JSON.stringify(payload)}`);
    sh('node', ['apps/api/dist/cli/step.js', step, JSON.stringify(payload)], {
      env: { DATABASE_URL: dbUrl(DBS.nest), ASSEMBLY_API_FIXTURES: `${mode}:${FIXTURES}` },
    });
  }
}

function prepareLegacy(): string {
  const src = resolve(ROOT, 'reference/legacy-app');
  const dest = resolve(ROOT, '.legacy-ingest');
  if (!existsSync(resolve(src, 'node_modules'))) throw new Error('먼저 npm run legacy:install');
  mkdirSync(dest, { recursive: true });
  execFileSync('rsync', ['-a', '--delete', '--exclude', 'node_modules', '--exclude', '.next', '--exclude', '.env*', '--exclude', 'public/member-photos', `${src}/`, `${dest}/`]);
  if (!existsSync(resolve(dest, 'node_modules'))) {
    try {
      execFileSync('cp', ['-cR', resolve(src, 'node_modules'), resolve(dest, 'node_modules')]);
    } catch {
      execFileSync('cp', ['-R', resolve(src, 'node_modules'), resolve(dest, 'node_modules')]);
    }
  }
  return dest;
}

function runLegacy(dir: string) {
  for (const [, , cli] of PASSES.flat()) {
    console.log(`\n[legacy] ingest ${cli.join(' ')}`);
    sh('node_modules/.bin/tsx', ['--tsconfig', 'tsconfig.json', 'ingest/run.ts', ...cli], {
      cwd: dir,
      env: {
        DATABASE_URL: dbUrl(DBS.legacy),
        ASSEMBLY_API_KEY: 'replay',
        ASSEMBLY_API_FIXTURES: FIXTURES,
        NODE_OPTIONS: `--require ${resolve(import.meta.dirname, 'register.cjs')}`,
      },
    });
  }
}

type Diff = { relation: string; legacy: number; nest: number; onlyLegacy: string[]; onlyNest: string[] };

async function compare(): Promise<Diff[]> {
  const [a, b] = [new pg.Client({ connectionString: dbUrl(DBS.legacy) }), new pg.Client({ connectionString: dbUrl(DBS.nest) })];
  await Promise.all([a.connect(), b.connect()]);
  const relations = (
    await a.query<{ name: string }>(
      `select relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'm') and relname <> 'typeorm_migrations' order by 1`,
    )
  ).rows.map((r) => r.name);
  const diffs: Diff[] = [];
  for (const rel of relations) {
    const drop = (VOLATILE[rel] ?? []).map((c) => ` - '${c}'`).join('');
    const sql = `select (to_jsonb(t)${drop})::text as j from ${rel} t`;
    const [ra, rb] = await Promise.all([a.query<{ j: string }>(sql), b.query<{ j: string }>(sql)]);
    const count = (rows: { j: string }[]) => {
      const m = new Map<string, number>();
      for (const { j } of rows) m.set(j, (m.get(j) ?? 0) + 1);
      return m;
    };
    const [ca, cb] = [count(ra.rows), count(rb.rows)];
    const only = (x: Map<string, number>, y: Map<string, number>) =>
      [...x].flatMap(([k, n]) => Array<string>(Math.max(0, n - (y.get(k) ?? 0))).fill(k));
    diffs.push({ relation: rel, legacy: ra.rowCount ?? 0, nest: rb.rowCount ?? 0, onlyLegacy: only(ca, cb), onlyNest: only(cb, ca) });
  }
  await Promise.all([a.end(), b.end()]);
  return diffs;
}

// ---------- 실행 ----------
if (!existsSync(resolve(ROOT, 'apps/api/dist/cli/step.js'))) sh('npm', ['run', 'build', '-w', '@viewpoint/api']);

if (args.record) {
  console.log(`실제 API로 녹화: ${FIXTURES}`);
  await recreate(DBS.nest);
  runNest('record');
} else if (!existsSync(FIXTURES)) {
  sh('node', ['tools/ingest-parity/synthesize.mts', '--out', FIXTURES, '--age', String(AGE)]);
}

await recreate(DBS.nest);
runNest('replay');
if (!args['skip-legacy']) {
  await recreate(DBS.legacy);
  runLegacy(prepareLegacy());
}

const diffs = await compare();
mkdirSync(resolve(ROOT, '.ingest-fixtures'), { recursive: true });
writeFileSync(resolve(ROOT, '.ingest-fixtures/report.json'), JSON.stringify(diffs, null, 2));
let failed = 0;
console.log('\n관계                         기존     새   차이');
for (const d of diffs) {
  const n = d.onlyLegacy.length + d.onlyNest.length;
  if (n) failed++;
  console.log(`${d.relation.padEnd(28)} ${String(d.legacy).padStart(6)} ${String(d.nest).padStart(6)} ${n ? `  ✗ ${n}` : '  ='}`);
}
for (const d of diffs.filter((x) => x.onlyLegacy.length || x.onlyNest.length).slice(0, 5)) {
  console.log(`\n${d.relation}`);
  d.onlyLegacy.slice(0, 3).forEach((r) => console.log(`  기존만: ${r.slice(0, 400)}`));
  d.onlyNest.slice(0, 3).forEach((r) => console.log(`  새만:   ${r.slice(0, 400)}`));
}
console.log(failed ? `\n다른 관계 ${failed}개 (.ingest-fixtures/report.json)` : '\n모든 테이블·뷰가 같아요');
process.exitCode = failed ? 1 : 0;
