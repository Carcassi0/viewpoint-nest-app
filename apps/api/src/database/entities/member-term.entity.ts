import { Column, Entity, ForeignKey, PrimaryColumn } from 'typeorm';
import { Assembly } from './assembly.entity.js';
import { Member } from './member.entity.js';
import { Party } from './party.entity.js';

const PK = 'member_terms_mona_cd_age_pk';

/** 대수별 의원 임기 정보 */
@Entity('member_terms')
export class MemberTerm {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: PK })
  @ForeignKey(() => Member, { name: 'member_terms_mona_cd_members_mona_cd_fk' })
  monaCd: string;

  @PrimaryColumn({ type: 'smallint', primaryKeyConstraintName: PK })
  @ForeignKey(() => Assembly, { name: 'member_terms_age_assemblies_age_fk' })
  age: number;

  @Column({ type: 'text', nullable: true })
  district: string | null;

  /** 지역구 | 비례대표 */
  @Column({ type: 'text', nullable: true })
  electType: string | null;

  @Column({ type: 'integer', nullable: true })
  @ForeignKey(() => Party, {
    name: 'member_terms_elected_party_id_parties_id_fk',
  })
  electedPartyId: number | null;

  /** 초선, 재선 ... */
  @Column({ type: 'text', nullable: true })
  reelection: string | null;

  @Column({ type: 'date', nullable: true })
  termStart: string | null;

  @Column({ type: 'date', nullable: true })
  termEnd: string | null;
}
