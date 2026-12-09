import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type Repository } from 'typeorm';
import {
  Bill,
  Member,
  MemberTerm,
  Party,
  PartyBoycott,
  PartyMembership,
  PartyRollCallStat,
  RollCall,
  RollCallSummary,
  Vote,
} from '../database/entities/index.js';
import { rcDay } from '../common/sql.js';
import { QUIZ_V1, type QuizItemSource } from './quiz-v1.js';

export type QuizParty = {
  id: number;
  name: string;
  color: string;
  logo: string | null;
};
export type PartyVote = {
  partyId: number;
  majority: 'yea' | 'nay' | null;
  boycott: boolean;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
};
export type QuizItem = QuizItemSource & {
  /** 표결 ID (rollCall과 같다) */
  id: number;
  billName: string;
  date: string;
  result: string | null;
  yea: number;
  nay: number;
  abstain: number;
  absent: number;
  parties: PartyVote[];
};
export type QuizMember = {
  monaCd: string;
  name: string;
  partyId: number | null;
  district: string | null;
  photo: string | null;
  /** 문항 순서대로 한 글자: y 찬성, n 반대, a 기권, x 불참, b 정당 집단 불참, - 당시 의원 아님 */
  choices: string;
};
export type QuizData = {
  version: number;
  status: 'draft' | 'published';
  items: QuizItem[];
  parties: QuizParty[];
  members: QuizMember[];
};

const AGE = 22;
/** 정당 일치도에 넣는 정당: 문항 표결 당시 소속 의원이 이만큼 이상인 정당 */
const MIN_PARTY_MEMBERS = 3;

/**
 * 성향 테스트 데이터. 22대 현직 의원(임기가 끝나지 않은 의원)의 문항별 선택과 표결 당시 정당별 다수 의견.
 * 계산은 브라우저에서 하고, 이 데이터는 페이지에 그대로 실린다.
 */
@Injectable()
export class QuizService {
  constructor(
    @InjectRepository(RollCall)
    private readonly rollCalls: Repository<RollCall>,
    @InjectRepository(PartyRollCallStat)
    private readonly partyStats: Repository<PartyRollCallStat>,
    @InjectRepository(Party) private readonly parties: Repository<Party>,
    @InjectRepository(MemberTerm)
    private readonly terms: Repository<MemberTerm>,
  ) {}

  async data(): Promise<QuizData> {
    const src = QUIZ_V1.items;
    const ids = src.map((i) => i.rollCall);

    const [rcs, pvs] = await Promise.all([
      this.rollCalls
        .createQueryBuilder('rc')
        .innerJoin(Bill, 'b', 'b.billId = rc.billId')
        .innerJoin(RollCallSummary, 's', 's.rollCallId = rc.id')
        .select('rc.id', 'id')
        .addSelect('b.name', 'billName')
        .addSelect(rcDay(), 'date')
        .addSelect('rc.result', 'result')
        .addSelect('s.yea', 'yea')
        .addSelect('s.nay', 'nay')
        .addSelect('s.abstain', 'abstain')
        .addSelect('s.absent', 'absent')
        .where('rc.id = any(:ids)', { ids })
        .getRawMany<{
          id: number;
          billName: string;
          date: string;
          result: string | null;
          yea: number;
          nay: number;
          abstain: number;
          absent: number;
        }>(),
      this.partyStats
        .createQueryBuilder('p')
        .innerJoin(Party, 'pt', 'pt.id = p.partyId')
        .leftJoin(
          PartyBoycott,
          'pb',
          'pb.rollCallId = p.rollCallId AND pb.partyId = p.partyId',
        )
        .select('p.rollCallId', 'rollCallId')
        .addSelect('p.partyId', 'partyId')
        .addSelect('p.members', 'members')
        .addSelect('p.majority', 'majority')
        .addSelect('coalesce(pb.isBoycott, false)', 'boycott')
        .addSelect('p.yea', 'yea')
        .addSelect('p.nay', 'nay')
        .addSelect('p.abstain', 'abstain')
        .addSelect('p.absent', 'absent')
        .where('p.rollCallId = any(:ids)', { ids })
        .andWhere(`pt.key <> '무소속'`)
        // 기존 쿼리는 순서를 정하지 않았다. 문항 안에서 소속 의원이 많은 정당부터
        .orderBy('p.rollCallId')
        .addOrderBy('p.members', 'DESC')
        .addOrderBy('p.partyId')
        .getRawMany<
          PartyVote & {
            rollCallId: number;
            members: number;
            majority: string | null;
          }
        >(),
    ]);

    const partyIds = [
      ...new Set(
        pvs.filter((p) => p.members >= MIN_PARTY_MEMBERS).map((p) => p.partyId),
      ),
    ];
    const [parties, members] = await Promise.all([
      this.parties.find({
        select: { id: true, name: true, color: true, logo: true },
        where: { id: In(partyIds) },
      }),
      this.currentMembers(ids),
    ]);

    const byId = new Map(rcs.map((r) => [r.id, r]));
    const items: QuizItem[] = src.map((s) => {
      const rc = byId.get(s.rollCall);
      if (!rc)
        throw new Error(`성향 테스트 문항의 표결 ${s.rollCall}이 DB에 없어요`);
      return {
        ...s,
        ...rc,
        parties: pvs
          .filter(
            (p) => p.rollCallId === s.rollCall && partyIds.includes(p.partyId),
          )
          .map((p) => ({
            partyId: p.partyId,
            majority:
              p.majority === 'yea' || p.majority === 'nay' ? p.majority : null,
            boycott: p.boycott,
            yea: p.yea,
            nay: p.nay,
            abstain: p.abstain,
            absent: p.absent,
          })),
      };
    });

    // 정당은 마지막 문항 기준 의원 수 순서로 (같으면 ID 순)
    const size = new Map(pvs.map((p) => [p.partyId, p.members]));
    return {
      version: QUIZ_V1.version,
      status: QUIZ_V1.status,
      items,
      parties: (parties as QuizParty[]).sort(
        (a, b) => (size.get(b.id) ?? 0) - (size.get(a.id) ?? 0) || a.id - b.id,
      ),
      members: members.map(({ votes, ...m }) => ({
        ...m,
        choices: ids.map((id) => votes?.[String(id)] ?? '-').join(''),
      })),
    };
  }

  /** 22대 현직 의원과 문항 표결별 선택 한 글자 */
  private currentMembers(ids: number[]) {
    const qb = this.terms.createQueryBuilder('t');
    const lastParty = qb
      .subQuery()
      .select('pm.partyId')
      .from(PartyMembership, 'pm')
      .where('pm.monaCd = m.monaCd')
      .andWhere('pm.age = :age')
      .orderBy('pm.startDate', 'DESC')
      .limit(1)
      .getQuery();
    const votes = qb
      .subQuery()
      .select(
        `jsonb_object_agg((v.rollCallId)::text,
          case when v.choice = 'yea' then 'y' when v.choice = 'nay' then 'n' when v.choice = 'abstain' then 'a'
               when coalesce(pb.isBoycott, false) then 'b' else 'x' end)`,
      )
      .from(Vote, 'v')
      .leftJoin(
        PartyBoycott,
        'pb',
        'pb.rollCallId = v.rollCallId AND pb.partyId = v.partyIdAtVote',
      )
      .where('v.monaCd = m.monaCd')
      .andWhere('v.rollCallId = any(:ids)')
      .getQuery();
    return qb
      .innerJoin(Member, 'm', 'm.monaCd = t.monaCd')
      .select('m.monaCd', 'monaCd')
      .addSelect('m.name', 'name')
      .addSelect('m.photo', 'photo')
      .addSelect('t.district', 'district')
      .addSelect(lastParty, 'partyId')
      .addSelect(votes, 'votes')
      .where('t.age = :age')
      .andWhere('(t.termEnd IS NULL OR t.termEnd >= current_date)')
      .setParameters({ age: AGE, ids })
      .orderBy('m.name')
      .addOrderBy('m.monaCd')
      .getRawMany<
        Omit<QuizMember, 'choices'> & { votes: Record<string, string> | null }
      >();
  }
}
