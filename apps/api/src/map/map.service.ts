import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import {
  Bill,
  IdealPoint,
  Member,
  Party,
  RollCall,
  RollCallCutline,
  VoteMapModel,
} from '../database/entities/index.js';
import { type MapOptions, mapVariant } from '../common/dto.js';
import { NO_PARTY_COLOR, leftJoinLastParty, rcDay } from '../common/sql.js';
import { cutAtEdge2, splitsDim2 } from './cutline.js';

export type MapModel = {
  modelId: string;
  age: number;
  dims: 1 | 2;
  boycottNay: boolean;
  /** 2차원 분할선 법선에 쓰는 (w2/w1)². 1차원이면 1 */
  wr: number;
  correctClass: number;
  apre: number;
  rollCallsUsed: number;
  rollCallsTotal: number;
  legislators: number;
  computedAt: string;
};

export type MapPoint = {
  monaCd: string;
  name: string;
  partyId: number | null;
  partyName: string;
  color: string;
  logo: string | null;
  x: number;
  y: number | null;
  nVotes: number;
};

export type Cutline = {
  m1: number;
  s1: number;
  m2: number;
  s2: number;
  pre: number | null;
  correct: number;
  wrong: number;
};

export type DividingVote = {
  id: number;
  billName: string;
  date: string;
  result: string | null;
  pre: number | null;
  minority: number;
  m1: number;
  m2: number;
  s1: number;
  s2: number;
};

export type MapFitRow = {
  age: number;
  variant: string;
  dims: number;
  legislators: number;
  rollCallsUsed: number;
  rollCallsTotal: number;
  correctClass: number[];
  apre: number[];
  r1: number | null;
  r2: number | null;
};

type Fit = {
  correctclass: number[];
  apre: number[];
  rollcalls_used: number;
  rollcalls_total: number;
  legislators: number;
};

/** 모형 가중치에서 (w2/w1)². 1차원이면 1 */
function weightRatio(params: Record<string, unknown>): number {
  const w = [params.weights].flat() as number[];
  return w.length === 2 ? (w[1] / w[0]) ** 2 : 1;
}

@Injectable()
export class MapService {
  constructor(
    @InjectRepository(VoteMapModel)
    private readonly models: Repository<VoteMapModel>,
    @InjectRepository(IdealPoint)
    private readonly points: Repository<IdealPoint>,
    @InjectRepository(RollCallCutline)
    private readonly cutlines: Repository<RollCallCutline>,
  ) {}

  /** 대수별 모형과 의원 좌표. 정당은 그 대수 마지막 소속 정당 */
  async voteMap(age: number, options: MapOptions) {
    const model = await this.models.findOne({
      where: { age, variant: mapVariant(options) },
    });
    if (!model) return null;

    const qb = this.points
      .createQueryBuilder('ip')
      .innerJoin(Member, 'mb', 'mb.monaCd = ip.monaCd');
    leftJoinLastParty(qb, 'lp', 'ip.monaCd', ':age');
    const points = await qb
      .leftJoin(Party, 'pt', 'pt.id = lp.party_id')
      .select('ip.monaCd', 'monaCd')
      .addSelect('mb.name', 'name')
      .addSelect('lp.party_id', 'partyId')
      .addSelect(`coalesce(pt.name, '무소속')`, 'partyName')
      .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
      .addSelect('pt.logo', 'logo')
      .addSelect('ip.dim1', 'x')
      .addSelect('ip.dim2', 'y')
      .addSelect('ip.nVotes', 'nVotes')
      .where('ip.modelId = :modelId', { modelId: model.modelId })
      .setParameter('age', age)
      .orderBy('mb.name')
      .addOrderBy('ip.monaCd')
      .getRawMany<Omit<MapPoint, 'x'> & { x: number | null }>();

    const fit = model.fit as Fit;
    const dims = options.dims;
    // 2차원 모형의 요약 값은 2차원 값(배열 마지막)을 쓴다
    const last = (xs: number[]) => xs[xs.length - 1];
    const placed = points.filter(
      (p) => p.x !== null && (dims === 1 || p.y !== null),
    ) as MapPoint[];
    const model_: MapModel = {
      modelId: model.modelId,
      age,
      dims,
      boycottNay: options.boycottNay,
      wr: dims === 2 ? weightRatio(model.params) : 1,
      correctClass: last(fit.correctclass),
      apre: last(fit.apre),
      rollCallsUsed: fit.rollcalls_used,
      rollCallsTotal: fit.rollcalls_total,
      legislators: fit.legislators,
      computedAt: kstDate(model.createdAt),
    };
    return {
      model: model_,
      points: placed.map((p) => (dims === 1 ? { ...p, y: null } : p)),
      excluded: points.length - placed.length,
    };
  }

  /** 표결의 분할점(선) 모수. 모형에서 빠진 표결(만장일치에 가까움)이면 null */
  async cutline(
    rollCallId: number,
    age: number,
    options: MapOptions,
  ): Promise<Cutline | null> {
    const row = await this.cutlines
      .createQueryBuilder('c')
      .innerJoin(VoteMapModel, 'm', 'm.modelId = c.modelId')
      .select('c.midpoint1', 'm1')
      .addSelect('c.spread1', 's1')
      .addSelect('c.midpoint2', 'm2')
      .addSelect('c.spread2', 's2')
      .addSelect('c.pre', 'pre')
      .addSelect('c.correct', 'correct')
      .addSelect('c.wrong', 'wrong')
      .where('c.rollCallId = :rollCallId', { rollCallId })
      .andWhere('m.age = :age', { age })
      .andWhere('m.variant = :variant', { variant: mapVariant(options) })
      .getRawOne<Cutline>();
    return row ?? null;
  }

  /**
   * 의원을 가장 잘 가르는 표결: 소수 의견이 20명 이상이고 분할점(선)이 지도 안쪽에 있는 표결을 PRE·소수 의견 순으로.
   * 2차원이면 가로(1차원)로 가르는 표결과 세로(2차원)로 가르는 표결을 나눠 각각 limit건.
   */
  async dividingVotes(
    age: number,
    options: MapOptions,
    limit = 10,
  ): Promise<{ dim1: DividingVote[]; dim2: DividingVote[] }> {
    const variant = mapVariant(options);
    const model = await this.models.findOne({
      select: { modelId: true, params: true },
      where: { age, variant },
    });
    if (!model) return { dim1: [], dim2: [] };
    const rows = await this.cutlines
      .createQueryBuilder('c')
      .innerJoin(VoteMapModel, 'm', 'm.modelId = c.modelId')
      .innerJoin(RollCall, 'rc', 'rc.id = c.rollCallId')
      .innerJoin(Bill, 'b', 'b.billId = rc.billId')
      .select('c.rollCallId', 'id')
      .addSelect('b.name', 'billName')
      .addSelect(rcDay(), 'date')
      .addSelect('rc.result', 'result')
      .addSelect('c.pre', 'pre')
      .addSelect('least(rc.yea, rc.nay)', 'minority')
      .addSelect('c.midpoint1', 'm1')
      .addSelect('c.midpoint2', 'm2')
      .addSelect('c.spread1', 's1')
      .addSelect('c.spread2', 's2')
      .where('m.age = :age', { age })
      .andWhere('m.variant = :variant', { variant })
      .andWhere('least(rc.yea, rc.nay) >= 20')
      .orderBy('c.pre', 'DESC', 'NULLS LAST')
      .addOrderBy('least(rc.yea, rc.nay)', 'DESC')
      .getRawMany<DividingVote>();

    if (options.dims === 1) {
      return {
        dim1: rows.filter((r) => Math.abs(r.m1) < 0.99).slice(0, limit),
        dim2: [],
      };
    }
    const wr = weightRatio(model.params);
    const inside = rows.filter((r) => !cutAtEdge2({ ...r, wr }));
    return {
      dim1: inside.filter((r) => !splitsDim2({ ...r, wr })).slice(0, limit),
      dim2: inside.filter((r) => splitsDim2({ ...r, wr })).slice(0, limit),
    };
  }

  /** 방법론 페이지용: 대수별 모형 적합도와 민감도(기본 모형과 1차원 좌표 상관) */
  async fits(): Promise<MapFitRow[]> {
    const corr = (dim: 'dim1' | 'dim2', baseVariant: string) =>
      `(select corr(a.${dim}, b.${dim}) from ideal_points a join ideal_points b using (mona_cd)
        where a.model_id = m.model_id and b.model_id = 'wnom-' || m.age || '-${baseVariant}')`;
    return this.models
      .createQueryBuilder('m')
      .select('m.age', 'age')
      .addSelect('m.variant', 'variant')
      .addSelect(`coalesce((m.params->>'dims')::int, 1)`, 'dims')
      .addSelect(`(m.fit->>'legislators')::int`, 'legislators')
      .addSelect(`(m.fit->>'rollcalls_used')::int`, 'rollCallsUsed')
      .addSelect(`(m.fit->>'rollcalls_total')::int`, 'rollCallsTotal')
      .addSelect(
        `array(select jsonb_array_elements_text(m.fit->'correctclass')::float)`,
        'correctClass',
      )
      .addSelect(
        `array(select jsonb_array_elements_text(m.fit->'apre')::float)`,
        'apre',
      )
      .addSelect(corr('dim1', 'base'), 'r1')
      .addSelect(
        `case when m.variant like '%_2d' and m.variant <> 'base_2d' then ${corr('dim2', 'base_2d')} end`,
        'r2',
      )
      .orderBy('m.age', 'DESC')
      .addOrderBy('m.isPublic', 'DESC')
      .addOrderBy(
        `case m.variant when 'boycott_nay' then 1 when 'lop05' then 2 when 'base_2d' then 3
          when 'boycott_nay_2d' then 4 else 5 end`,
      )
      .getRawMany<MapFitRow>();
  }
}

/** 시각의 한국 날짜 'YYYY-MM-DD' */
function kstDate(d: Date): string {
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}
