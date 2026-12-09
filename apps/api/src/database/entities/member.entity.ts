import { Column, Entity, PrimaryColumn } from 'typeorm';

export type LinkKind =
  'blog' | 'x' | 'facebook' | 'instagram' | 'youtube' | 'homepage';
/** 외부 소통 경로 한 줄 (블로그·X 등) */
export type MemberLink = { kind: LinkKind; url: string };

/** 의원. 열린국회정보 MONA_CD로 식별한다(동명이인 있음). */
@Entity('members')
export class Member {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'members_pkey' })
  monaCd: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text', nullable: true })
  nameHanja: string | null;

  @Column({ type: 'text', nullable: true })
  nameEn: string | null;

  @Column({ type: 'date', nullable: true })
  birthDate: string | null;

  @Column({ type: 'text', nullable: true })
  sex: string | null;

  /** 국회의원 정보 통합 API(ALLNAMEMBER)의 NAAS_PIC 원본 주소 */
  @Column({ type: 'text', nullable: true })
  photoUrl: string | null;

  /** 화면이 쓰는 사진 주소 */
  @Column({ type: 'text', nullable: true })
  photo: string | null;

  /** 외부 소통 경로. 현직 의원만 제공된다 */
  @Column({ type: 'jsonb', nullable: true })
  links: MemberLink[] | null;
}
