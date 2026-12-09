import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BRIEFING_STATUSES = ['collected', 'draft', 'published'] as const;
/**
 * collected: 그 주 데이터(data)만 모음 → draft: 본문 초안이 있음(검토 전) → published: 공개
 */
export type BriefingStatus = (typeof BRIEFING_STATUSES)[number];

export type BriefingCorrection = { date: string; text: string };

/**
 * 주간 브리핑. 기존 앱은 content/briefings/{week}.mdx와 .data.json 파일이었고, 여기서는 한 행이다.
 * body는 MDX 본문(meta export 없이), data는 초안 작성과 숫자 검사에 쓰는 그 주 집계다.
 */
@Entity('briefings')
export class Briefing {
  /** ISO 주, 예: 2026-W47 */
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'briefings_pkey' })
  week: string;

  /** 그 주 월요일 */
  @Column({ type: 'date' })
  fromDate: string;

  /** 그 주 일요일. 본문 내장 컴포넌트의 기준일(asOf) */
  @Column({ type: 'date' })
  toDate: string;

  @Column({
    type: 'enum',
    enum: BRIEFING_STATUSES,
    enumName: 'briefing_status',
    default: 'collected',
  })
  status: BriefingStatus;

  @Column({ type: 'jsonb' })
  data: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  title: string | null;

  @Column({ type: 'text', nullable: true })
  summary: string | null;

  @Column({ type: 'text', nullable: true })
  body: string | null;

  /** 게시일 (그 주가 끝난 뒤) */
  @Column({ type: 'date', nullable: true })
  publishedOn: string | null;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  authors: string[];

  /** 초안을 만든 방법. 내부 기록용 */
  @Column({ type: 'text', nullable: true })
  draftedBy: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  corrections: BriefingCorrection[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
