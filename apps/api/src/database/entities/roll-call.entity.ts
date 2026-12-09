import {
  Column,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Assembly } from './assembly.entity.js';
import { Bill } from './bill.entity.js';

/** 표결 한 건. 지금은 API가 의안당 1건만 주므로 kind='본회의'로 통일한다. */
@Entity('roll_calls')
@Index('roll_calls_bill_kind_uq', ['billId', 'kind'], { unique: true })
@Index('roll_calls_age_date_idx', ['age', 'procDate'])
export class RollCall {
  @PrimaryGeneratedColumn({
    type: 'integer',
    primaryKeyConstraintName: 'roll_calls_pkey',
  })
  id: number;

  @Column({ type: 'text' })
  @ForeignKey(() => Bill, { name: 'roll_calls_bill_id_bills_bill_id_fk' })
  billId: string;

  @Column({ type: 'smallint' })
  @ForeignKey(() => Assembly, { name: 'roll_calls_age_assemblies_age_fk' })
  age: number;

  @Column({ type: 'text', default: '본회의' })
  kind: string;

  @Column({ type: 'timestamptz', nullable: true })
  votedAt: Date | null;

  @Column({ type: 'date', nullable: true })
  procDate: string | null;

  @Column({ type: 'integer', nullable: true })
  sessionCd: number | null;

  @Column({ type: 'integer', nullable: true })
  currentsCd: number | null;

  /** 원안가결 | 수정가결 | 부결 */
  @Column({ type: 'text', nullable: true })
  result: string | null;

  @Column({ type: 'integer', nullable: true })
  memberTotal: number | null;

  @Column({ type: 'integer', nullable: true })
  voteTotal: number | null;

  @Column({ type: 'integer', nullable: true })
  yea: number | null;

  @Column({ type: 'integer', nullable: true })
  nay: number | null;

  @Column({ type: 'integer', nullable: true })
  abstain: number | null;

  @Column({ type: 'integer', nullable: true })
  absent: number | null;
}
