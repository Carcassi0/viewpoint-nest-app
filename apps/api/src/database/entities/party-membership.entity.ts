import {
  Column,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Assembly } from './assembly.entity.js';
import { Member } from './member.entity.js';
import { Party } from './party.entity.js';

/** 의원의 소속 정당 구간. 표결 당시 정당을 계산하는 기준. */
@Entity('party_memberships')
@Index('party_memberships_member_idx', ['monaCd', 'startDate'])
export class PartyMembership {
  @PrimaryGeneratedColumn({
    type: 'integer',
    primaryKeyConstraintName: 'party_memberships_pkey',
  })
  id: number;

  @Column({ type: 'text' })
  @ForeignKey(() => Member, {
    name: 'party_memberships_mona_cd_members_mona_cd_fk',
  })
  monaCd: string;

  @Column({ type: 'integer' })
  @ForeignKey(() => Party, { name: 'party_memberships_party_id_parties_id_fk' })
  partyId: number;

  @Column({ type: 'date' })
  startDate: string;

  /** null이면 현재까지 */
  @Column({ type: 'date', nullable: true })
  endDate: string | null;

  /** elected | lineage | switch-file | ... */
  @Column({ type: 'text' })
  source: string;

  @Column({ type: 'text', nullable: true })
  sourceUrl: string | null;

  /** 어느 대수 임기의 구간인지 (재적재 시 대수 단위로 교체) */
  @Column({ type: 'smallint' })
  @ForeignKey(() => Assembly, {
    name: 'party_memberships_age_assemblies_age_fk',
  })
  age: number;
}
