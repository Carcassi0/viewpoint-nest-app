import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { Briefing } from '../database/entities/index.js';
import type { BriefingCorrection } from '../database/entities/briefing.entity.js';

/** 기존 앱 MDX의 meta와 같은 모양 (내부 기록용 draftedBy는 공개하지 않는다) */
export type BriefingMeta = {
  title: string;
  summary: string;
  week: string;
  /** 게시일 */
  date: string;
  /** 기준일 (그 주 일요일) */
  asOf: string;
  authors: string[];
  status: 'published';
  corrections: BriefingCorrection[];
};

export type BriefingSummary = { week: string; meta: BriefingMeta };
/** 데이터를 모은 주 (브리핑이 없는 주 포함). 목록 페이지가 "본회의 없음"을 보여 줄 때 쓴다 (기존 weeks.json) */
export type BriefingWeek = {
  week: string;
  rollCalls: number;
  plenaryDays: string[];
};

/** body: MDX 본문. 웹이 기존 MDX 컴포넌트로 렌더링한다 */
export type BriefingDocument = BriefingSummary & { body: string };

function toMeta(b: Briefing): BriefingMeta {
  return {
    title: b.title!,
    summary: b.summary!,
    week: b.week,
    date: b.publishedOn!,
    asOf: b.toDate,
    authors: b.authors,
    status: 'published',
    corrections: b.corrections,
  };
}

@Injectable()
export class BriefingsService {
  constructor(
    @InjectRepository(Briefing)
    private readonly briefings: Repository<Briefing>,
  ) {}

  /** 공개된 브리핑, 최신 주가 먼저 */
  async list(): Promise<BriefingSummary[]> {
    const rows = await this.briefings.find({
      select: {
        week: true,
        toDate: true,
        title: true,
        summary: true,
        publishedOn: true,
        authors: true,
        corrections: true,
      },
      where: { status: 'published' },
      order: { week: 'DESC' },
    });
    return rows.map((b) => ({ week: b.week, meta: toMeta(b) }));
  }

  /** 모든 상태의 주, 최신 주가 먼저. 값은 수집한 data(jsonb)에서 읽는다 */
  weeks(): Promise<BriefingWeek[]> {
    return this.briefings
      .createQueryBuilder('b')
      .select('b.week', 'week')
      .addSelect("(b.data -> 'summary' ->> 'rollCalls')::int", 'rollCalls')
      .addSelect("b.data -> 'plenaryDays'", 'plenaryDays')
      .orderBy('b.week', 'DESC')
      .getRawMany<BriefingWeek>();
  }

  async get(week: string): Promise<BriefingDocument | null> {
    const b = await this.briefings.findOneBy({ week, status: 'published' });
    return b ? { week: b.week, meta: toMeta(b), body: b.body! } : null;
  }
}
