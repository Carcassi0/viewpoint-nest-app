import { PostgresOutboxStore } from '@nestjs/outbox/postgres';
import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * @nestjs/outbox의 저장소(nest_outbox 스키마: messages·dead_letters·inbox).
 * 앱은 migrate: false로 띄우고, 스키마는 이 마이그레이션으로만 만든다.
 * 버전을 고정(0 → 1)해서 패키지를 올려도 이 파일의 결과는 바뀌지 않는다. 올린 버전은 새 마이그레이션(from 1)으로.
 */
export class OutboxStore1796908119237 implements MigrationInterface {
  name = 'OutboxStore1796908119237';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      PostgresOutboxStore.migrationSql({ from: 0, to: 1 }),
    );
  }

  // 패키지 마이그레이션은 되돌리기가 없다. 스키마째 지운다
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP SCHEMA IF EXISTS "nest_outbox" CASCADE');
  }
}
