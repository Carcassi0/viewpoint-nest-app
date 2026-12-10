#!/usr/bin/env node
/**
 * 두 DB의 스키마를 pg_dump로 뽑아 비교한다. 기본: 기존 앱 기준 DB(viewpoint_ref) vs TypeORM 마이그레이션 DB(viewpoint).
 *
 *   node scripts/schema-diff.mjs [기준DB] [대상DB]
 *
 * 마이그레이션 기록 테이블(__drizzle_migrations, typeorm_migrations, typeorm_metadata)과
 * Nest 쪽에서 새로 만든 테이블·타입(NEW_IN_NEST: briefings 등, 기존 앱에는 없음)은 비교에서 뺀다.
 * 문장 단위로 정규화·정렬해 비교하므로 생성 순서 차이는 무시한다. 차이가 있으면 종료 코드 1.
 */
import { execFileSync } from 'node:child_process';

const CONTAINER = process.env.PG_CONTAINER ?? 'viewpoint-nest-db';
const [refDb = 'viewpoint_ref', targetDb = 'viewpoint'] = process.argv.slice(2);
/** 이 저장소에서 새로 만든 테이블과 enum 타입 (기존 앱 스키마와 비교하지 않는다) */
const NEW_IN_NEST = {
  tables: ['briefings', 'pipeline_runs', 'job_runs', 'admin_users'],
  types: ['briefing_status', 'pipeline_status', 'pipeline_trigger', 'job_status', 'admin_role'],
  /** @nestjs/outbox 저장소 (OutboxStore 마이그레이션) */
  schemas: ['nest_outbox'],
};
const IGNORED_TABLES = ['__drizzle_migrations', 'typeorm_migrations', 'typeorm_metadata', ...NEW_IN_NEST.tables];

function dump(db) {
  const args = ['exec', CONTAINER, 'pg_dump', '-U', 'viewpoint', '-d', db, '--schema-only', '--no-owner', '--no-acl'];
  for (const t of IGNORED_TABLES) args.push(`--exclude-table=public.${t}`);
  args.push('--exclude-schema=drizzle');
  for (const n of NEW_IN_NEST.schemas) args.push(`--exclude-schema=${n}`);
  return execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function statements(sql) {
  const body = sql
    .split('\n')
    .filter((l) => !/^(--|SET |SELECT pg_catalog\.|\\(un)?restrict )/.test(l) && !/^COMMENT ON SCHEMA/.test(l))
    .join('\n');
  return body
    .split(/;\s*\n/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    // 무시한 테이블의 시퀀스 (typeorm_migrations_id_seq 등)
    .filter((s) => !IGNORED_TABLES.some((t) => s.includes(`public.${t}_`) || s.includes(`public.${t} `)))
    .filter((s) => !NEW_IN_NEST.types.some((t) => s.startsWith(`CREATE TYPE public.${t} `)))
    .sort();
}

const ref = new Set(statements(dump(refDb)));
const target = new Set(statements(dump(targetDb)));
const onlyRef = [...ref].filter((s) => !target.has(s));
const onlyTarget = [...target].filter((s) => !ref.has(s));

if (!onlyRef.length && !onlyTarget.length) {
  console.log(`스키마 일치: ${refDb} = ${targetDb} (문장 ${ref.size}개)`);
  process.exit(0);
}
for (const s of onlyRef) console.log(`- [${refDb}에만] ${s}\n`);
for (const s of onlyTarget) console.log(`+ [${targetDb}에만] ${s}\n`);
console.log(`차이 ${onlyRef.length + onlyTarget.length}건`);
process.exit(1);
