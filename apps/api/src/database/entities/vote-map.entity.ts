import { Column, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm';
import { Assembly } from './assembly.entity.js';
import { Member } from './member.entity.js';
import { RollCall } from './roll-call.entity.js';

/** 표결 지도 추정 모형. model_id 예: "wnom-22-base". is_public: 화면에 쓰는 모형 */
@Entity('models')
export class VoteMapModel {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'models_pkey' })
  modelId: string;

  /** wnominate */
  @Column({ type: 'text' })
  kind: string;

  @Column({ type: 'smallint' })
  @ForeignKey(() => Assembly, { name: 'models_age_assemblies_age_fk' })
  age: number;

  /** base | boycott_nay | lop05 | base_2d | boycott_nay_2d */
  @Column({ type: 'text' })
  variant: string;

  @Column({ type: 'jsonb' })
  params: Record<string, unknown>;

  @Column({ type: 'jsonb' })
  fit: Record<string, unknown>;

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'timestamptz' })
  createdAt: Date;
}

const IP_PK = 'ideal_points_model_id_mona_cd_pk';

/** 의원 좌표. 추정에서 빠진 의원(유효 표 20건 미만)은 dim1이 null */
@Entity('ideal_points')
export class IdealPoint {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: IP_PK })
  @ForeignKey(() => VoteMapModel, {
    name: 'ideal_points_model_id_models_model_id_fk',
    onDelete: 'CASCADE',
  })
  modelId: string;

  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: IP_PK })
  @ForeignKey(() => Member, { name: 'ideal_points_mona_cd_members_mona_cd_fk' })
  monaCd: string;

  @Column({ type: 'real', nullable: true })
  dim1: number | null;

  @Column({ type: 'real', nullable: true })
  dim2: number | null;

  @Column({ type: 'real', nullable: true })
  se1: number | null;

  @Column({ type: 'real', nullable: true })
  se2: number | null;

  @Column({ type: 'integer' })
  nVotes: number;
}

const RCC_PK = 'roll_call_cutlines_model_id_roll_call_id_pk';

/** 표결 모수. 모형에서 빠진 표결(소수 의견 기준 미달)은 행이 없다 */
@Entity('roll_call_cutlines')
@Index('roll_call_cutlines_rc_idx', ['rollCallId'])
export class RollCallCutline {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: RCC_PK })
  @ForeignKey(() => VoteMapModel, {
    name: 'roll_call_cutlines_model_id_models_model_id_fk',
    onDelete: 'CASCADE',
  })
  modelId: string;

  @PrimaryColumn({ type: 'integer', primaryKeyConstraintName: RCC_PK })
  @ForeignKey(() => RollCall, {
    name: 'roll_call_cutlines_roll_call_id_roll_calls_id_fk',
    onDelete: 'CASCADE',
  })
  rollCallId: number;

  @Column({ type: 'real' })
  midpoint1: number;

  @Column({ type: 'real' })
  spread1: number;

  @Column({ type: 'real' })
  midpoint2: number;

  @Column({ type: 'real' })
  spread2: number;

  @Column({ type: 'real', nullable: true })
  pre: number | null;

  @Column({ type: 'integer' })
  correct: number;

  @Column({ type: 'integer' })
  wrong: number;
}
