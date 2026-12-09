import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('parties')
@Unique('parties_key_unique', ['key'])
export class Party {
  @PrimaryGeneratedColumn({
    type: 'integer',
    primaryKeyConstraintName: 'parties_pkey',
  })
  id: number;

  /** 같은 이름의 다른 정당을 구분하는 키 (예: 국민의당2016). 위키백과 정당 템플릿 이름을 따른다. */
  @Column({ type: 'text' })
  key: string;

  /** 표시 이름 (예: 국민의당) */
  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text', nullable: true })
  shortName: string | null;

  /** 정당 대표색 hex. 화면에서 대비 보정 후 사용 */
  @Column({ type: 'text', nullable: true })
  color: string | null;

  @Column({ type: 'date', nullable: true })
  founded: string | null;

  @Column({ type: 'date', nullable: true })
  dissolved: string | null;

  /** 로고 파일 경로(web public 기준, 예: /party-logos/ppp.svg) */
  @Column({ type: 'text', nullable: true })
  logo: string | null;
}
