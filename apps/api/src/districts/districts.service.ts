import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import {
  District,
  Dong,
  DongDistrict,
  Member,
  MemberTerm,
  Party,
} from '../database/entities/index.js';
import { NO_PARTY_COLOR, day, leftJoinLastParty } from '../common/sql.js';
import { sigunguLabel } from './district-labels.js';

export type PlaceOptions = {
  sidos: string[];
  sigungus: string[];
  dongs: { code: string; emd: string }[];
};

export type PlaceMember = {
  monaCd: string;
  name: string;
  photo: string | null;
  partyName: string;
  color: string;
  partyLogo: string | null;
  termStart: string | null;
  termEnd: string | null;
};

export type PlaceDistrict = {
  age: number;
  district: string;
  label: string;
  /** 고른 곳과 겹치는 면적 비율 (시군구 단위로 고른 경우 1) */
  share: number;
  partial: boolean;
  approx: boolean;
  members: PlaceMember[];
};

export type PlaceResult = {
  /** 읍면동을 더 골라야 하는지 (시군구 안에서 선거구가 나뉨) */
  needsDong: boolean;
  /** 시군구 안의 선거구 수 (대수별) */
  districtsByAge: Record<number, number>;
  dong: { code: string; sido: string; sigungu: string; emd: string } | null;
  results: PlaceDistrict[];
};

/** 지역 찾기의 이동 대상. 화면 URL(sido, sigungu, dong)에 그대로 넣는다 */
export type PlaceTarget = {
  sido: string;
  sigungu: string;
  dong: string | null;
};
export type DistrictExample = PlaceTarget & { key: string; label: string };
export type PlaceHit =
  | (PlaceTarget & { kind: 'place'; label: string })
  | (PlaceTarget & {
      kind: 'member';
      label: string;
      name: string;
      partyName: string;
      color: string;
      partyLogo: string | null;
    });

/** 지역구 찾기의 기준 대수 (예시·검색은 지금 선거구로) */
const CURRENT_AGE = 22;

@Injectable()
export class DistrictsService {
  constructor(
    @InjectRepository(Dong) private readonly dongs: Repository<Dong>,
    @InjectRepository(DongDistrict)
    private readonly dongDistricts: Repository<DongDistrict>,
    @InjectRepository(District)
    private readonly districts: Repository<District>,
    @InjectRepository(MemberTerm)
    private readonly terms: Repository<MemberTerm>,
  ) {}

  /** 선택 단계별 목록. sido를 주면 그 시도의 시군구, sigungu까지 주면 그 시군구의 읍면동 */
  async placeOptions(sido?: string, sigungu?: string): Promise<PlaceOptions> {
    const [sidos, sigungus, dongs] = await Promise.all([
      this.dongs
        .createQueryBuilder('d')
        .select('d.sido', 'sido')
        .distinct(true)
        .orderBy('d.sido')
        .getRawMany<{ sido: string }>(),
      sido
        ? this.dongs
            .createQueryBuilder('d')
            .select('d.sigungu', 'sigungu')
            .distinct(true)
            .where('d.sido = :sido', { sido })
            .orderBy('d.sigungu')
            .getRawMany<{ sigungu: string }>()
        : [],
      sido && sigungu
        ? this.dongs.find({
            select: { code: true, emd: true },
            where: { sido, sigungu },
            order: { emd: 'ASC' },
          })
        : [],
    ]);
    return {
      sidos: sidos.map((r) => r.sido),
      sigungus: sigungus.map((r) => r.sigungu),
      dongs: dongs.map((d) => ({ code: d.code, emd: d.emd })),
    };
  }

  /** 고른 곳(시군구 또는 읍면동)의 대수별 선거구와 의원 */
  async placeDistricts(
    sido: string,
    sigungu: string,
    code?: string,
  ): Promise<PlaceResult | null> {
    const counts = await this.dongDistricts
      .createQueryBuilder('dd')
      .innerJoin(Dong, 'd', 'd.code = dd.code')
      .select('dd.age', 'age')
      .addSelect('count(distinct dd.district)::int', 'n')
      .where('d.sido = :sido AND d.sigungu = :sigungu', { sido, sigungu })
      .groupBy('dd.age')
      .getRawMany<{ age: number; n: number }>();
    if (!counts.length) return null;
    const districtsByAge = Object.fromEntries(counts.map((c) => [c.age, c.n]));
    const needsDong = counts.some((c) => c.n > 1);

    const dong = code
      ? await this.dongs.findOne({
          select: { code: true, sido: true, sigungu: true, emd: true },
          where: { code, sido, sigungu },
        })
      : null;
    if (needsDong && !dong)
      return { needsDong, districtsByAge, dong: null, results: [] };

    const picked = dong
      ? await this.dongDistricts
          .createQueryBuilder('dd')
          .innerJoin(
            District,
            'ds',
            'ds.age = dd.age AND ds.district = dd.district',
          )
          .select('dd.age', 'age')
          .addSelect('dd.district', 'district')
          .addSelect('ds.label', 'label')
          .addSelect('dd.share', 'share')
          .addSelect('dd.partial', 'partial')
          .addSelect('dd.approx', 'approx')
          .where('dd.code = :code', { code: dong.code })
          .orderBy('dd.age', 'DESC')
          .addOrderBy('dd.share', 'DESC')
          .getRawMany<Omit<PlaceDistrict, 'members'>>()
      : // 시군구 안의 선거구가 대수마다 하나뿐인 경우
        await this.dongDistricts
          .createQueryBuilder('dd')
          .innerJoin(Dong, 'd', 'd.code = dd.code')
          .innerJoin(
            District,
            'ds',
            'ds.age = dd.age AND ds.district = dd.district',
          )
          .select('dd.age', 'age')
          .addSelect('dd.district', 'district')
          .addSelect('ds.label', 'label')
          .addSelect('1::real', 'share')
          .addSelect('false', 'partial')
          .addSelect('false', 'approx')
          .distinctOn(['dd.age'])
          .where('d.sido = :sido AND d.sigungu = :sigungu', { sido, sigungu })
          .orderBy('dd.age', 'DESC')
          .getRawMany<Omit<PlaceDistrict, 'members'>>();

    const qb = this.terms
      .createQueryBuilder('mt')
      .innerJoin(
        District,
        'ds',
        'mt.age = ds.age AND (mt.district = ds.district OR mt.district = any(ds.aliases))',
      )
      .innerJoin(Member, 'm', 'm.monaCd = mt.monaCd');
    const members = await leftJoinLastParty(qb, 'lp', 'mt.monaCd', 'mt.age')
      .leftJoin(Party, 'pt', 'pt.id = lp.party_id')
      .select('ds.age', 'age')
      .addSelect('ds.district', 'district')
      .addSelect('mt.monaCd', 'monaCd')
      .addSelect('m.name', 'name')
      .addSelect('m.photo', 'photo')
      .addSelect(`coalesce(pt.name, '무소속')`, 'partyName')
      .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
      .addSelect('pt.logo', 'partyLogo')
      .addSelect(day('mt.termStart'), 'termStart')
      .addSelect(day('mt.termEnd'), 'termEnd')
      .where(
        '(ds.age, ds.district) IN (SELECT * FROM unnest(cast(:ages as int[]), cast(:districts as text[])))',
        {
          ages: picked.map((p) => p.age),
          districts: picked.map((p) => p.district),
        },
      )
      .orderBy('ds.age', 'DESC')
      .addOrderBy('mt.termStart', 'ASC', 'NULLS FIRST')
      .getRawMany<PlaceMember & { age: number; district: string }>();

    return {
      needsDong,
      districtsByAge,
      dong: dong
        ? {
            code: dong.code,
            sido: dong.sido,
            sigungu: dong.sigungu,
            emd: dong.emd,
          }
        : null,
      results: picked.map((p) => ({
        ...p,
        share: Number(p.share),
        members: members
          .filter((m) => m.age === p.age && m.district === p.district)
          .map((m): PlaceMember => ({
            monaCd: m.monaCd,
            name: m.name,
            photo: m.photo,
            partyName: m.partyName,
            color: m.color,
            partyLogo: m.partyLogo,
            termStart: m.termStart,
            termEnd: m.termEnd,
          })),
      })),
    };
  }

  /**
   * 선거구(22대 키)마다 대표 행정동 하나를 찾는다: 그 선거구에 통째로 들어가는 동 중 면적 비율이 가장 큰 곳.
   * 시군구 안에서 선거구가 나뉘지 않으면 동은 비운다(시군구까지만 고른 화면과 같게).
   */
  private async targets(keys: string[]): Promise<Map<string, PlaceTarget>> {
    if (!keys.length) return new Map();
    const rows = await this.dongDistricts
      .createQueryBuilder('dd')
      .innerJoin(Dong, 'd', 'd.code = dd.code')
      .select('dd.district', 'district')
      .addSelect('d.sido', 'sido')
      .addSelect('d.sigungu', 'sigungu')
      .addSelect('d.code', 'code')
      .addSelect(
        `exists (select 1 from dong_districts x join dongs y using (code)
          where y.sido = d.sido and y.sigungu = d.sigungu
          group by x.age having count(distinct x.district) > 1)`,
        'split',
      )
      .distinctOn(['dd.district'])
      .where('dd.age = :age', { age: CURRENT_AGE })
      .andWhere('dd.district = any(:keys)', { keys })
      .andWhere('NOT dd.partial AND NOT dd.approx')
      .orderBy('dd.district')
      .addOrderBy('dd.share', 'DESC')
      .addOrderBy('d.code')
      .getRawMany<{
        district: string;
        sido: string;
        sigungu: string;
        code: string;
        split: boolean;
      }>();
    return new Map(
      rows.map((r) => [
        r.district,
        { sido: r.sido, sigungu: r.sigungu, dong: r.split ? r.code : null },
      ]),
    );
  }

  /** 예시 선거구 버튼. keys는 22대 선거구 키(districts.district) */
  async examples(keys: string[]): Promise<DistrictExample[]> {
    const [targets, labels] = await Promise.all([
      this.targets(keys),
      this.districts
        .createQueryBuilder('ds')
        .select(['ds.district', 'ds.sido', 'ds.label'])
        .where('ds.age = :age', { age: CURRENT_AGE })
        .andWhere('ds.district = any(:keys)', { keys })
        .getMany(),
    ]);
    return keys.flatMap((key) => {
      const t = targets.get(key);
      const l = labels.find((x) => x.district === key);
      return t && l ? [{ key, label: `${l.sido} ${l.label}`, ...t }] : [];
    });
  }

  /** 지역 이름(시도·시군구·읍면동)과 22대 지역구 의원 이름으로 찾는다. 띄어쓰기는 무시한다 */
  async search(q: string): Promise<PlaceHit[]> {
    const s = q.replace(/\s+/g, '');
    if (!s) return [];

    const qb = this.terms
      .createQueryBuilder('mt')
      .innerJoin(Member, 'm', 'm.monaCd = mt.monaCd')
      .innerJoin(
        District,
        'ds',
        'ds.age = :age AND (mt.district = ds.district OR mt.district = any(ds.aliases))',
      );
    const [members, sigungus, dongs] = await Promise.all([
      leftJoinLastParty(qb, 'lp', 'mt.monaCd', ':age')
        .leftJoin(Party, 'pt', 'pt.id = lp.party_id')
        .select('m.name', 'name')
        .addSelect('ds.district', 'district')
        .addSelect('ds.sido', 'sido')
        .addSelect('ds.label', 'label')
        .addSelect(`coalesce(pt.name, '무소속')`, 'partyName')
        .addSelect(`coalesce(pt.color, '${NO_PARTY_COLOR}')`, 'color')
        .addSelect('pt.logo', 'partyLogo')
        .where('mt.age = :age', { age: CURRENT_AGE })
        .andWhere('strpos(m.name, :s) > 0', { s })
        .orderBy('(m.name = :s)', 'DESC')
        .addOrderBy('mt.termStart', 'DESC')
        .addOrderBy('m.name')
        .limit(5)
        .getRawMany<{
          name: string;
          district: string;
          sido: string;
          label: string;
          partyName: string;
          color: string;
          partyLogo: string | null;
        }>(),
      this.dongs
        .createQueryBuilder('d')
        .select('d.sido', 'sido')
        .addSelect('d.sigungu', 'sigungu')
        .where('strpos(d.sido || d.sigungu, :s) > 0', { s })
        .groupBy('d.sido')
        .addGroupBy('d.sigungu')
        .orderBy('length(d.sigungu)')
        .addOrderBy('d.sido')
        .addOrderBy('d.sigungu')
        .limit(5)
        .getRawMany<{ sido: string; sigungu: string }>(),
      this.dongs
        .createQueryBuilder('d')
        .select(['d.code', 'd.sido', 'd.sigungu', 'd.emd'])
        .where(
          `strpos(replace(d.sido || d.sigungu || d.emd, ' ', ''), :s) > 0`,
          { s },
        )
        .andWhere('strpos(d.sido || d.sigungu, :s) = 0')
        .orderBy('(d.emd = :s)', 'DESC')
        .addOrderBy('length(d.emd)')
        .addOrderBy('d.sido')
        .addOrderBy('d.sigungu')
        .addOrderBy('d.emd')
        .limit(8)
        .getMany(),
    ]);
    const targets = await this.targets(members.map((m) => m.district));

    return [
      ...members.flatMap((m): PlaceHit[] => {
        const t = targets.get(m.district);
        return t
          ? [
              {
                kind: 'member',
                ...t,
                name: m.name,
                label: `${m.sido} ${m.label}`,
                partyName: m.partyName,
                color: m.color,
                partyLogo: m.partyLogo,
              },
            ]
          : [];
      }),
      ...sigungus.map((g): PlaceHit => ({
        kind: 'place',
        sido: g.sido,
        sigungu: g.sigungu,
        dong: null,
        label: `${g.sido} ${sigunguLabel(g.sigungu)}`,
      })),
      ...dongs.map((d): PlaceHit => ({
        kind: 'place',
        sido: d.sido,
        sigungu: d.sigungu,
        dong: d.code,
        label: `${d.sido} ${sigunguLabel(d.sigungu)} ${d.emd}`,
      })),
    ];
  }
}
