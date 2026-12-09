import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** API 원본 응답. 파싱 규칙이 바뀌면 다시 호출하지 않고 재처리한다. */
@Entity('raw_responses')
@Index('raw_responses_service_idx', ['service', 'fetchedAt'])
export class RawResponse {
  /** bigint는 pg 드라이버가 문자열로 돌려준다 */
  @PrimaryGeneratedColumn({
    type: 'bigint',
    primaryKeyConstraintName: 'raw_responses_pkey',
  })
  id: string;

  @Column({ type: 'text' })
  service: string;

  @Column({ type: 'jsonb' })
  params: Record<string, unknown>;

  @Column({ type: 'jsonb' })
  body: unknown;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  fetchedAt: Date;
}
