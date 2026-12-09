/**
 * 실제 DB(DATABASE_URL, 기본은 저장소 루트 .env의 viewpoint)에 붙여
 * 엔티티 매핑이 스키마와 맞고 기존 데이터를 읽을 수 있는지 확인한다.
 * 데이터 검사는 `npm run db:load-ref-data`로 기존 데이터를 넣어 둔 DB를 가정한다.
 */
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { typeOrmOptions } from '../src/database/typeorm.options.js';
import {
  Member,
  MemberStat,
  Party,
  RollCall,
  Vote,
  PartyBoycott,
} from '../src/database/entities/index.js';

const rootEnv = resolve(import.meta.dirname, '../../../.env');
if (!process.env.DATABASE_URL) process.loadEnvFile(rootEnv);

describe('database (e2e)', () => {
  let ds: DataSource;

  beforeAll(async () => {
    ds = await new DataSource(
      typeOrmOptions(process.env.DATABASE_URL!),
    ).initialize();
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('엔티티와 DB 스키마 사이에 차이가 없다 (migration:generate --check와 같은 검사)', async () => {
    const sql = await ds.driver.createSchemaBuilder().log();
    expect(sql.upQueries.map((q) => q.query)).toEqual([]);
  });

  it('관계 데코레이터 없이 외래키 컬럼으로 조인한다', async () => {
    const row = await ds
      .createQueryBuilder(Vote, 'v')
      .innerJoin(RollCall, 'rc', 'rc.id = v.rollCallId')
      .innerJoin(Member, 'm', 'm.monaCd = v.monaCd')
      .leftJoin(Party, 'p', 'p.id = v.partyIdAtVote')
      .select([
        'rc.age AS age',
        'm.name AS name',
        'p.name AS party',
        'v.choice AS choice',
      ])
      .where('rc.age = :age', { age: 22 })
      .limit(1)
      .getRawOne<{
        age: number;
        name: string;
        party: string | null;
        choice: string;
      }>();

    expect(row).toBeDefined();
    expect(row!.age).toBe(22);
    expect(['yea', 'nay', 'abstain', 'absent']).toContain(row!.choice);
  });

  it('materialized view를 ViewEntity로 읽는다', async () => {
    const stat = await ds
      .getRepository(MemberStat)
      .findOne({ where: { age: 22 } });
    expect(stat).not.toBeNull();
    expect(stat!.total).toBe(
      stat!.yea + stat!.nay + stat!.abstain + stat!.absent,
    );
    expect(stat!.deviations).toBeLessThanOrEqual(stat!.deviationBase);

    const boycotts = await ds
      .getRepository(PartyBoycott)
      .count({ where: { isBoycott: true } });
    expect(boycotts).toBeGreaterThan(0);
  });

  it('date 컬럼은 문자열, timestamptz는 Date로 돌려준다', async () => {
    const rc = await ds
      .getRepository(RollCall)
      .findOne({ where: { age: 22 }, order: { id: 'ASC' } });
    expect(rc!.procDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(rc!.votedAt === null || rc!.votedAt instanceof Date).toBe(true);
  });
});
