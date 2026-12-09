import { Column, Entity, PrimaryColumn } from 'typeorm';

/** 국회 대수 (20, 21, 22 ...) */
@Entity('assemblies')
export class Assembly {
  @PrimaryColumn({
    type: 'smallint',
    primaryKeyConstraintName: 'assemblies_pkey',
  })
  age: number;

  /** 열린국회정보 대별코드, 예: 100022 */
  @Column({ type: 'text' })
  unitCd: string;

  @Column({ type: 'date' })
  startDate: string;

  @Column({ type: 'date', nullable: true })
  endDate: string | null;
}
