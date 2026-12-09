import { Column, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm';
import { Member } from './member.entity.js';
import { Party } from './party.entity.js';
import { RollCall } from './roll-call.entity.js';

export const VOTE_CHOICES = ['yea', 'nay', 'abstain', 'absent'] as const;
export type VoteChoice = (typeof VOTE_CHOICES)[number];

const PK = 'votes_roll_call_id_mona_cd_pk';

/** 의원 한 명의 표 한 건 */
@Entity('votes')
@Index('votes_member_idx', ['monaCd'])
export class Vote {
  @PrimaryColumn({ type: 'integer', primaryKeyConstraintName: PK })
  @ForeignKey(() => RollCall, {
    name: 'votes_roll_call_id_roll_calls_id_fk',
    onDelete: 'CASCADE',
  })
  rollCallId: number;

  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: PK })
  @ForeignKey(() => Member, { name: 'votes_mona_cd_members_mona_cd_fk' })
  monaCd: string;

  @Column({ type: 'enum', enum: VOTE_CHOICES, enumName: 'vote_choice' })
  choice: VoteChoice;

  /** 표결 당시 정당 (finalize 단계가 채운다) */
  @Column({ type: 'integer', nullable: true })
  @ForeignKey(() => Party, { name: 'votes_party_id_at_vote_parties_id_fk' })
  partyIdAtVote: number | null;

  /** API의 POLY_NM(현재 정당). 참고용 */
  @Column({ type: 'text', nullable: true })
  apiPartyName: string | null;
}
