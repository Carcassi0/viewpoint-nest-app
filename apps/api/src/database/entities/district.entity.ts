import { Column, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm';
import { Assembly } from './assembly.entity.js';

/** 선거구. district는 member_terms.district 표기. aliases: 같은 선거구의 다른 표기 */
@Entity('districts')
export class District {
  @PrimaryColumn({
    type: 'smallint',
    primaryKeyConstraintName: 'districts_age_district_pk',
  })
  @ForeignKey(() => Assembly, { name: 'districts_age_assemblies_age_fk' })
  age: number;

  @PrimaryColumn({
    type: 'text',
    primaryKeyConstraintName: 'districts_age_district_pk',
  })
  district: string;

  /** 화면 표시용 이름 (예: 동두천시·양주시·연천군 갑) */
  @Column({ type: 'text' })
  label: string;

  @Column({ type: 'text' })
  sido: string;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  aliases: string[];
}

/** 현재 행정동 (사용자가 고르는 목록) */
@Entity('dongs')
@Index('dongs_sido_sigungu_idx', ['sido', 'sigungu'])
export class Dong {
  /** admdongkor adm_cd */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'dongs_pkey' })
  code: string;

  @Column({ type: 'text' })
  sido: string;

  /** 일반구는 붙여 쓴다 (수원시장안구) */
  @Column({ type: 'text' })
  sigungu: string;

  @Column({ type: 'text' })
  emd: string;
}

const DD_PK = 'dong_districts_code_age_district_pk';

/** 현재 행정동 → 대수별 선거구. 대부분 1행. share: 겹치는 면적 비율 */
@Entity('dong_districts')
@Index('dong_districts_age_district_idx', ['age', 'district'])
export class DongDistrict {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: DD_PK })
  @ForeignKey(() => Dong, {
    name: 'dong_districts_code_dongs_code_fk',
    onDelete: 'CASCADE',
  })
  code: string;

  @PrimaryColumn({ type: 'smallint', primaryKeyConstraintName: DD_PK })
  age: number;

  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: DD_PK })
  district: string;

  @Column({ type: 'real' })
  share: number;

  /** 구역표가 이 읍면동을 나눠 적음 (예: 봉담읍 일부) */
  @Column({ type: 'boolean', default: false })
  partial: boolean;

  /** 옛 경계에 없던 땅이라 가장 가까운 선거구로 추정 */
  @Column({ type: 'boolean', default: false })
  approx: boolean;
}
