import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import {
  Committee,
  MemberTerm,
  PartyRollCallStat,
  RollCall,
} from '../database/entities/index.js';
import { rcDate, rcDay } from '../common/sql.js';

export type SitemapIds = {
  rollCalls: { id: number; date: string | null }[];
  bills: { billId: string; date: string | null }[];
  members: { monaCd: string }[];
  parties: { id: number }[];
  committees: { id: string }[];
};

/** sitemap.xml에 넣을 상세 페이지 목록. 표결·의안은 표결일을 lastmod로 쓴다. */
@Injectable()
export class SeoService {
  constructor(
    @InjectRepository(RollCall)
    private readonly rollCalls: Repository<RollCall>,
    @InjectRepository(MemberTerm)
    private readonly terms: Repository<MemberTerm>,
    @InjectRepository(PartyRollCallStat)
    private readonly partyStats: Repository<PartyRollCallStat>,
    @InjectRepository(Committee)
    private readonly committees: Repository<Committee>,
  ) {}

  async sitemapIds(): Promise<SitemapIds> {
    const [rollCalls, bills, members, parties, committees] = await Promise.all([
      this.rollCalls
        .createQueryBuilder('rc')
        .select('rc.id', 'id')
        .addSelect(rcDay(), 'date')
        .orderBy('rc.id')
        .getRawMany<SitemapIds['rollCalls'][number]>(),
      this.rollCalls
        .createQueryBuilder('rc')
        .select('rc.billId', 'billId')
        .addSelect(`to_char(max(${rcDate()}), 'YYYY-MM-DD')`, 'date')
        .groupBy('rc.billId')
        .orderBy('rc.billId')
        .getRawMany<SitemapIds['bills'][number]>(),
      this.terms
        .createQueryBuilder('mt')
        .select('mt.monaCd', 'monaCd')
        .distinct(true)
        .orderBy('mt.monaCd')
        .getRawMany<SitemapIds['members'][number]>(),
      this.partyStats
        .createQueryBuilder('p')
        .select('p.partyId', 'id')
        .distinct(true)
        .where('p.partyId IS NOT NULL')
        .orderBy('p.partyId')
        .getRawMany<SitemapIds['parties'][number]>(),
      this.committees
        .find({
          select: { committeeId: true },
          order: { age: 'DESC', sort: 'ASC' },
        })
        .then((rows) => rows.map((c) => ({ id: c.committeeId }))),
    ]);
    return { rollCalls, bills, members, parties, committees };
  }
}
