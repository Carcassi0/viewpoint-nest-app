import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { MigrationInterface, QueryRunner } from 'typeorm';

/** 시드 파일 위치: apps/api/seed/briefings (src·dist 어디서 돌아도 세 단계 위가 apps/api) */
const SEED_DIR = resolve(import.meta.dirname, '../../../seed/briefings');

type Seed = {
  week: string;
  from: string;
  to: string;
  data: unknown;
  meta: {
    title: string;
    summary: string;
    week: string;
    date: string;
    asOf: string;
    authors: string[];
    status: 'draft' | 'published';
    draftedBy: string;
    corrections?: { date: string; text: string }[];
  } | null;
  body: string | null;
};

/**
 * 기존 앱의 주간 브리핑(2026-W38 ~ W48)을 넣는다. 시드 파일은 scripts/export-briefing-seed.mjs로 만들었다.
 * MDX가 없는 주는 데이터만 모은 상태(collected)다.
 */
export class SeedBriefings1796826059391 implements MigrationInterface {
  name = 'SeedBriefings1796826059391';

  private seeds(): Seed[] {
    return readdirSync(SEED_DIR)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map(
        (f) => JSON.parse(readFileSync(resolve(SEED_DIR, f), 'utf8')) as Seed,
      );
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const s of this.seeds()) {
      const m = s.meta;
      if (m && (m.week !== s.week || m.asOf !== s.to)) {
        throw new Error(`${s.week}: meta의 week·asOf가 시드와 달라요`);
      }
      await queryRunner.query(
        `INSERT INTO "briefings" ("week", "from_date", "to_date", "status", "data", "title", "summary", "body",
           "published_on", "authors", "drafted_by", "corrections")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          s.week,
          s.from,
          s.to,
          m?.status ?? 'collected',
          JSON.stringify(s.data),
          m?.title ?? null,
          m?.summary ?? null,
          s.body,
          m?.date ?? null,
          m?.authors ?? [],
          m?.draftedBy ?? null,
          JSON.stringify(m?.corrections ?? []),
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "briefings" WHERE "week" = ANY($1)`, [
      this.seeds().map((s) => s.week),
    ]);
  }
}
