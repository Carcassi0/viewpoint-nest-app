import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Outbox } from '@nestjs/outbox';
import { InjectRepository } from '@nestjs/typeorm';
import type { Cache } from 'cache-manager';
import { DataSource, type EntityManager, In, type Repository } from 'typeorm';
import {
  Briefing,
  Member,
  RollCall,
  type BriefingCorrection,
  type BriefingStatus,
} from '../database/entities/index.js';
import { EVENTS, eventTopic } from '../jobs/jobs.constants.js';
import { checkBriefing } from './check.js';

export type BriefingPatch = {
  title?: string;
  summary?: string;
  body?: string;
  authors?: string[];
  draftedBy?: string;
  corrections?: BriefingCorrection[];
  publishedOn?: string;
  /** draft: 검토 중으로 / published: 공개 (검사를 통과해야 함) */
  status?: Exclude<BriefingStatus, 'collected'>;
};

export type BriefingProblems = {
  /** 공개에 필요한 값이 없거나 규칙에 어긋남 */
  missing: string[];
  /** 본문 숫자 중 그 주 data에 없는 것 */
  unknownNumbers: { value: string; context: string }[];
  /** 본문이 가리키는 표결·의원 중 DB에 없는 것 */
  missingRollCalls: number[];
  missingMembers: string[];
};

const ESM_RE = /^\s*(import|export)\s/m;

/** 오늘(한국 날짜) */
export function kstToday(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * 브리핑 검토·공개(관리자). 기존 앱의 `npm run briefing -- check`와 MDX meta 검사를 옮겼다.
 * 공개 조건: 제목·요약·본문·글쓴이, 게시일은 그 주가 끝난 뒤, 본문에 import·export 없음,
 * 본문 숫자가 모두 그 주 data에 있음, 링크한 표결·의원이 DB에 있음.
 * 공개 상태가 바뀌거나 공개된 글을 고치면 응답 캐시를 비우고 briefing.published 이벤트를 낸다(web revalidate는 8단계).
 */
@Injectable()
export class BriefingsAdminService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Briefing)
    private readonly briefings: Repository<Briefing>,
    @InjectRepository(RollCall)
    private readonly rollCalls: Repository<RollCall>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    private readonly outbox: Outbox<EntityManager>,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  list() {
    return this.briefings.find({
      select: {
        week: true,
        fromDate: true,
        toDate: true,
        status: true,
        title: true,
        publishedOn: true,
        updatedAt: true,
      },
      order: { week: 'DESC' },
    });
  }

  async get(week: string): Promise<Briefing> {
    const b = await this.briefings.findOneBy({ week });
    if (!b) throw new NotFoundException('브리핑이 없어요');
    return b;
  }

  /** 지금 내용(또는 바꿀 내용)으로 공개 검사만 한다 */
  async check(
    week: string,
    patch: BriefingPatch = {},
  ): Promise<BriefingProblems & { ok: boolean }> {
    const next = this.apply(await this.get(week), patch);
    const problems = await this.problems(next);
    return { ok: isClean(problems), ...problems };
  }

  async update(week: string, patch: BriefingPatch): Promise<Briefing> {
    const saved = await this.dataSource.transaction(async (m) => {
      const current = await m.findOne(Briefing, {
        where: { week },
        lock: { mode: 'pessimistic_write' },
      });
      if (!current) throw new NotFoundException('브리핑이 없어요');
      const wasPublished = current.status === 'published';
      const next = this.apply(current, patch);
      if (next.status === 'draft' && !next.body) {
        throw new ConflictException('본문이 없으면 초안으로 둘 수 없어요');
      }
      if (next.status === 'published') {
        const problems = await this.problems(next);
        if (!isClean(problems))
          throw new UnprocessableEntityException(describe(problems));
      }
      const saved = await m.save(next);
      if (wasPublished || saved.status === 'published') {
        await this.outbox.add(m, {
          topic: eventTopic(EVENTS.briefingPublished),
          key: `briefing:${week}`,
          payload: { week, status: saved.status },
        });
      }
      return {
        saved,
        touchedPublic: wasPublished || saved.status === 'published',
      };
    });
    if (saved.touchedPublic) {
      this.outbox.notify();
      // 공개 목록·본문 응답이 1시간 캐시에 남지 않도록
      await this.cache.clear();
    }
    return saved.saved;
  }

  private apply(current: Briefing, patch: BriefingPatch): Briefing {
    const next = this.briefings.merge(
      this.briefings.merge(this.briefings.create(), current),
      {
        ...(patch.title !== undefined && { title: patch.title.trim() }),
        ...(patch.summary !== undefined && { summary: patch.summary.trim() }),
        ...(patch.body !== undefined && {
          body: patch.body.replace(/^\n+/, ''),
        }),
        ...(patch.authors !== undefined && { authors: patch.authors }),
        ...(patch.draftedBy !== undefined && { draftedBy: patch.draftedBy }),
        ...(patch.corrections !== undefined && {
          corrections: patch.corrections,
        }),
        ...(patch.publishedOn !== undefined && {
          publishedOn: patch.publishedOn,
        }),
        ...(patch.status !== undefined && { status: patch.status }),
      },
    );
    // 처음 공개할 때 게시일을 비웠으면 오늘
    if (next.status === 'published' && !next.publishedOn)
      next.publishedOn = kstToday();
    return next;
  }

  private async problems(b: Briefing): Promise<BriefingProblems> {
    const missing: string[] = [];
    if (!b.title) missing.push('제목');
    if (!b.summary) missing.push('요약');
    if (!b.body) missing.push('본문');
    if (!b.authors.length) missing.push('글쓴이');
    if (b.publishedOn && b.publishedOn < b.toDate) {
      missing.push(`게시일은 그 주가 끝난 뒤(${b.toDate} 이후)여야 해요`);
    }
    if (b.body && ESM_RE.test(b.body))
      missing.push('본문에 import·export를 쓸 수 없어요');
    for (const c of b.corrections) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date) || !c.text?.trim())
        missing.push('정정 항목 형식');
    }

    const result = b.body
      ? checkBriefing(b.body, b.data)
      : { unknown: [], voteIds: [], monaCds: [] };
    const [rcs, ms] = await Promise.all([
      result.voteIds.length
        ? this.rollCalls.find({
            select: { id: true },
            where: { id: In(result.voteIds) },
          })
        : [],
      result.monaCds.length
        ? this.members.find({
            select: { monaCd: true },
            where: { monaCd: In(result.monaCds) },
          })
        : [],
    ]);
    const haveRc = new Set(rcs.map((r) => r.id));
    const haveM = new Set(ms.map((m) => m.monaCd));
    return {
      missing,
      unknownNumbers: result.unknown,
      missingRollCalls: result.voteIds.filter((id) => !haveRc.has(id)),
      missingMembers: result.monaCds.filter((id) => !haveM.has(id)),
    };
  }
}

function isClean(p: BriefingProblems): boolean {
  return (
    !p.missing.length &&
    !p.unknownNumbers.length &&
    !p.missingRollCalls.length &&
    !p.missingMembers.length
  );
}

function describe(p: BriefingProblems): string {
  const parts: string[] = [];
  if (p.missing.length) parts.push(`확인 필요: ${p.missing.join(', ')}`);
  if (p.unknownNumbers.length) {
    parts.push(
      `data에 없는 숫자: ${p.unknownNumbers.map((u) => `${u.value}(…${u.context}…)`).join(', ')}`,
    );
  }
  if (p.missingRollCalls.length)
    parts.push(`없는 표결: ${p.missingRollCalls.join(', ')}`);
  if (p.missingMembers.length)
    parts.push(`없는 의원: ${p.missingMembers.join(', ')}`);
  return `공개할 수 없어요. ${parts.join(' / ')}`;
}
