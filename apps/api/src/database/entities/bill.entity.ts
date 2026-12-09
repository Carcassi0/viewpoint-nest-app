import { Column, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm';
import { Assembly } from './assembly.entity.js';

/** 본회의 표결이 있는 의안. 상세(BILLINFODETAIL)·제안이유 및 주요내용(BPMBILLSUMMARY)을 같이 담는다. */
@Entity('bills')
@Index('bills_age_idx', ['age'])
export class Bill {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'bills_pkey' })
  billId: string;

  @Column({ type: 'smallint' })
  @ForeignKey(() => Assembly, { name: 'bills_age_assemblies_age_fk' })
  age: number;

  @Column({ type: 'text', nullable: true })
  billNo: string | null;

  @Column({ type: 'text' })
  name: string;

  /** 법률안, 예산안, 결의안 ... */
  @Column({ type: 'text', nullable: true })
  kind: string | null;

  @Column({ type: 'text', nullable: true })
  committee: string | null;

  @Column({ type: 'text', nullable: true })
  proposer: string | null;

  @Column({ type: 'date', nullable: true })
  proposedAt: string | null;

  @Column({ type: 'text', nullable: true })
  procResult: string | null;

  @Column({ type: 'text', nullable: true })
  detailUrl: string | null;

  /** 제안이유 및 주요내용 원문. 법률안·청원만 제공된다 */
  @Column({ type: 'text', nullable: true })
  summary: string | null;

  /** 의원, 정부, 위원장 ... */
  @Column({ type: 'text', nullable: true })
  proposerKind: string | null;

  @Column({ type: 'date', nullable: true })
  committeeReferredAt: string | null;

  @Column({ type: 'date', nullable: true })
  committeePresentedAt: string | null;

  @Column({ type: 'date', nullable: true })
  committeeProcessedAt: string | null;

  @Column({ type: 'text', nullable: true })
  committeeResult: string | null;

  /** 법사위 체계자구심사 */
  @Column({ type: 'date', nullable: true })
  lawReferredAt: string | null;

  @Column({ type: 'date', nullable: true })
  lawPresentedAt: string | null;

  @Column({ type: 'date', nullable: true })
  lawProcessedAt: string | null;

  @Column({ type: 'text', nullable: true })
  lawResult: string | null;

  @Column({ type: 'date', nullable: true })
  plenaryPresentedAt: string | null;

  @Column({ type: 'date', nullable: true })
  plenaryResolvedAt: string | null;

  @Column({ type: 'text', nullable: true })
  plenaryConfName: string | null;

  @Column({ type: 'text', nullable: true })
  plenaryResult: string | null;

  @Column({ type: 'date', nullable: true })
  govTransferredAt: string | null;

  @Column({ type: 'date', nullable: true })
  promulgatedAt: string | null;

  @Column({ type: 'text', nullable: true })
  promulgationNo: string | null;

  @Column({ type: 'text', nullable: true })
  promulgatedLawName: string | null;

  /** 상세 수집 시각. null이면 아직 받지 않은 의안 */
  @Column({ type: 'timestamptz', nullable: true })
  detailsFetchedAt: Date | null;
}
