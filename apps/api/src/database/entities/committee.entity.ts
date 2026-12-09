import { Column, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm';
import { Assembly } from './assembly.entity.js';

/**
 * 위원회. 열린국회정보 위원회 현황(nxrvzonlafugpqjuh)의 HR_DEPT_CD로 식별한다.
 * API는 지금 구성만 주므로 수집할 때마다 통째로 바꾼다(지금은 상임위원회만 싣는다).
 */
@Entity('committees')
export class Committee {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'committees_pkey' })
  committeeId: string;

  @Column({ type: 'smallint' })
  @ForeignKey(() => Assembly, { name: 'committees_age_assemblies_age_fk' })
  age: number;

  @Column({ type: 'text' })
  name: string;

  /** 상임위원회 */
  @Column({ type: 'text' })
  kind: string;

  /** API에 나온 차례(국회 공식 순서) */
  @Column({ type: 'integer' })
  sort: number;

  @Column({ type: 'integer', nullable: true })
  seatsLimit: number | null;

  @Column({ type: 'integer', nullable: true })
  seatsCurrent: number | null;

  @Column({ type: 'timestamptz' })
  fetchedAt: Date;
}

const CM_PK = 'committee_members_committee_id_mona_cd_pk';

/** 위원회 위원 명단(nktulghcadyhmiqxi). 지금 구성. mona_cd는 members에 아직 없을 수 있어 FK를 두지 않는다 */
@Entity('committee_members')
@Index('committee_members_mona_idx', ['monaCd'])
export class CommitteeMember {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: CM_PK })
  @ForeignKey(() => Committee, {
    name: 'committee_members_committee_id_committees_committee_id_fk',
    onDelete: 'CASCADE',
  })
  committeeId: string;

  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: CM_PK })
  monaCd: string;

  @Column({ type: 'text' })
  name: string;

  /** 위원장 | 간사 | 위원 */
  @Column({ type: 'text' })
  role: string;

  /** 명단에 적힌 정당 이름. 의원 정보가 아직 없을 때만 쓴다 */
  @Column({ type: 'text', nullable: true })
  partyName: string | null;
}

/**
 * 위원회 의안: 계류의안(nwbqublzajtcqpdae)과 처리의안(nzpltgfqabtcpsmai).
 * 본회의 표결이 있는 의안만 담는 bills와 따로 둔다. committee_id는 의안의 지금 소관위원회이며
 * 이름이 바뀌기 전 위원회의 코드일 수도 있어 FK를 두지 않는다.
 */
@Entity('committee_bills')
@Index('committee_bills_committee_idx', ['committeeId', 'status'])
export class CommitteeBill {
  @PrimaryColumn({
    type: 'text',
    primaryKeyConstraintName: 'committee_bills_pkey',
  })
  billId: string;

  @Column({ type: 'smallint' })
  @ForeignKey(() => Assembly, { name: 'committee_bills_age_assemblies_age_fk' })
  age: number;

  @Column({ type: 'text', nullable: true })
  billNo: string | null;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text', nullable: true })
  proposer: string | null;

  @Column({ type: 'text', nullable: true })
  proposerKind: string | null;

  @Column({ type: 'date', nullable: true })
  proposedAt: string | null;

  @Column({ type: 'text', nullable: true })
  committeeId: string | null;

  @Column({ type: 'text', nullable: true })
  committeeName: string | null;

  /** pending: 계류 중, processed: 처리됨 */
  @Column({ type: 'text' })
  status: string;

  @Column({ type: 'date', nullable: true })
  referredAt: string | null;

  @Column({ type: 'date', nullable: true })
  committeeProcessedAt: string | null;

  @Column({ type: 'text', nullable: true })
  committeeResult: string | null;

  @Column({ type: 'date', nullable: true })
  processedAt: string | null;

  @Column({ type: 'text', nullable: true })
  result: string | null;

  @Column({ type: 'text', nullable: true })
  detailUrl: string | null;
}

/**
 * 본회의 표결이 없는 의안의 상세(BILLINFODETAIL)와 제안이유 및 주요내용(BPMBILLSUMMARY).
 * 표결이 있는 의안은 bills에 같은 값이 있다. committee_bills를 다시 받아도 남도록 따로 둔다.
 */
@Entity('bill_details')
export class BillDetail {
  @PrimaryColumn({
    type: 'text',
    primaryKeyConstraintName: 'bill_details_pkey',
  })
  billId: string;

  @Column({ type: 'text', nullable: true })
  kind: string | null;

  @Column({ type: 'text', nullable: true })
  summary: string | null;

  @Column({ type: 'text', nullable: true })
  proposer: string | null;

  @Column({ type: 'text', nullable: true })
  proposerKind: string | null;

  @Column({ type: 'date', nullable: true })
  proposedAt: string | null;

  @Column({ type: 'text', nullable: true })
  committee: string | null;

  @Column({ type: 'date', nullable: true })
  committeeReferredAt: string | null;

  @Column({ type: 'date', nullable: true })
  committeePresentedAt: string | null;

  @Column({ type: 'date', nullable: true })
  committeeProcessedAt: string | null;

  @Column({ type: 'text', nullable: true })
  committeeResult: string | null;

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

  @Column({ type: 'timestamptz' })
  fetchedAt: Date;
}
