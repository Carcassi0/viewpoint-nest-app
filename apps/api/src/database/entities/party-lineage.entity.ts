import { Column, Entity, ForeignKey, PrimaryColumn } from 'typeorm';
import { Party } from './party.entity.js';

const PK = 'party_lineage_from_party_id_to_party_id_date_pk';

/** 합당·당명 변경·분당 같은 정당 단위 변화. 의원 개인의 당적 변동과 구분한다. */
@Entity('party_lineage')
export class PartyLineage {
  @PrimaryColumn({ type: 'integer', primaryKeyConstraintName: PK })
  @ForeignKey(() => Party, {
    name: 'party_lineage_from_party_id_parties_id_fk',
  })
  fromPartyId: number;

  @PrimaryColumn({ type: 'integer', primaryKeyConstraintName: PK })
  @ForeignKey(() => Party, { name: 'party_lineage_to_party_id_parties_id_fk' })
  toPartyId: number;

  @PrimaryColumn({ type: 'date', primaryKeyConstraintName: PK })
  date: string;

  /** 합당 | 당명변경 | 분당 */
  @Column({ type: 'text' })
  kind: string;

  @Column({ type: 'text', nullable: true })
  sourceUrl: string | null;
}
