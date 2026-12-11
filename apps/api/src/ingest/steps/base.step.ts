import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  Assembly,
  Member,
  MemberTerm,
  Party,
  PartyLineage,
  PartyMembership,
} from '../../database/entities/index.js';
import {
  type JobContext,
  type JobHandler,
  JobStep,
} from '../../jobs/job-step.js';
import { AssemblyApi, type Row, unitCd } from '../assembly-api.js';
import { ALL_AGES, TERMS, chunks, parseParams, str } from '../ingest.util.js';
import {
  DEFAULT_PARTY_COLOR,
  INDEPENDENT,
  PARTY_COLORS,
  displayPartyName,
  readPartyHistory,
  readPartyLogos,
} from '../party.js';

/**
 * 기본 데이터: 대수, 정당, 정당 계보, 의원, 대수별 임기, 소속 정당 구간 (기존 ingest base)
 * 입력: 열린국회정보 의원 API(역대·현직) + data/party/party-history-{age}.json
 */
@Injectable()
@JobStep('ingest.base')
export class BaseStep implements JobHandler {
  private readonly logger = new Logger('ingest.base');

  constructor(
    private readonly ds: DataSource,
    private readonly api: AssemblyApi,
  ) {}

  async run(ctx: JobContext) {
    const ages = parseParams(ctx.payload).ages ?? ALL_AGES;
    const histories = ages.map(readPartyHistory);

    // 1. 대수
    await this.ds.getRepository(Assembly).upsert(
      ages.map((age) => ({
        age,
        unitCd: unitCd(age),
        startDate: TERMS[age].start,
        endDate: TERMS[age].end,
      })),
      ['age'],
    );

    // 2. 정당: 당적 이력에 나오는 모든 키
    const keys = new Set<string>([INDEPENDENT]);
    for (const h of histories) {
      for (const t of [...h.renames, ...h.mergers]) keys.add(t.from).add(t.to);
      for (const m of h.members) {
        keys.add(m.electedParty);
        m.intervals.forEach((i) => keys.add(i.party));
        m.events.forEach((e) => e.party && keys.add(e.party));
      }
    }
    const logos = readPartyLogos();
    const parties = this.ds.getRepository(Party);
    const partyRows = [...keys].map((key) => {
      const name = displayPartyName(key);
      return {
        key,
        name,
        color: PARTY_COLORS[name] ?? DEFAULT_PARTY_COLOR,
        logo: logos[key]?.logo ?? null,
      };
    });
    await parties.upsert(partyRows, ['key']);
    const partyId = new Map(
      (await parties.find({ select: { id: true, key: true } })).map((p) => [
        p.key,
        p.id,
      ]),
    );

    // 3. 정당 계보 (당명 변경 + 합당)
    const lineage = new Map<string, Partial<PartyLineage>>();
    for (const h of histories) {
      const add = (
        t: { date: string; from: string; to: string },
        kind: string,
      ) =>
        lineage.set(`${t.date}|${t.from}|${t.to}`, {
          fromPartyId: partyId.get(t.from)!,
          toPartyId: partyId.get(t.to)!,
          date: t.date,
          kind,
          sourceUrl: h.source.url,
        });
      h.renames.forEach((t) => add(t, '당명변경'));
      h.mergers.forEach((t) => add(t, '합당'));
    }
    if (lineage.size) {
      await this.ds
        .getRepository(PartyLineage)
        .upsert([...lineage.values()], ['fromPartyId', 'toPartyId', 'date']);
    }

    // 4. 의원 + 임기, 5. 소속 정당 구간
    const today = new Date().toISOString().slice(0, 10);
    const counts: Record<
      number,
      { members: number; terms: number; memberships: number }
    > = {};
    for (const h of histories) {
      const age = h.age;
      const past = await this.api.fetchAll('npffdutiapkzbfyvr', {
        UNIT_CD: unitCd(age),
      });
      const seen = new Set(past.map((r) => String(r.MONA_CD)));
      // 임기 중인 대수는 현직 의원 목록에서 빠진 의원을 보탠다
      const current =
        TERMS[age].end > today
          ? (await this.api.fetchAll('nwvrqwxyaytdsfvhu', {})).filter(
              (r) => !seen.has(String(r.MONA_CD)),
            )
          : [];
      const api = new Map<string, Row>(
        [...past, ...current].map((r) => [String(r.MONA_CD), r]),
      );

      const memberRows = [...api.values()].map((r) => ({
        monaCd: String(r.MONA_CD),
        name: String(r.HG_NM),
        nameHanja: str(r.HJ_NM),
        nameEn: str(r.ENG_NM),
        birthDate: str(r.BTH_DATE),
        sex: str(r.SEX_GBN_NM),
      }));
      for (const part of chunks(memberRows)) {
        await this.ds.getRepository(Member).upsert(part, ['monaCd']);
      }

      const inApi = h.members.filter((m) => m.monaCd && api.has(m.monaCd));
      const termRows = inApi.map((m) => {
        const r = api.get(m.monaCd!)!;
        return {
          monaCd: m.monaCd!,
          age,
          district: str(r.ORIG_NM),
          electType: str(r.ELECT_GBN_NM),
          electedPartyId: partyId.get(m.electedParty) ?? null,
          reelection: str(r.REELE_GBN_NM),
          termStart: m.seatStart,
          termEnd: m.seatEnd,
        };
      });
      for (const part of chunks(termRows)) {
        await this.ds.getRepository(MemberTerm).upsert(part, ['monaCd', 'age']);
      }

      // 대수 단위로 지우고 다시 넣는다
      const pmRows = inApi.flatMap((m) =>
        m.intervals.map((i) => ({
          monaCd: m.monaCd!,
          age,
          partyId: partyId.get(i.party)!,
          startDate: i.start,
          endDate: i.end,
          source: 'wikipedia',
          sourceUrl: h.source.url,
        })),
      );
      await this.ds.transaction(async (m) => {
        await m.delete(PartyMembership, { age });
        for (const part of chunks(pmRows))
          await m.insert(PartyMembership, part);
      });

      counts[age] = {
        members: memberRows.length,
        terms: termRows.length,
        memberships: pmRows.length,
      };
      this.logger.log(
        `${age}대 의원 ${memberRows.length} · 임기 ${termRows.length} · 정당 구간 ${pmRows.length}`,
      );
    }
    return { parties: partyRows.length, lineage: lineage.size, ages: counts };
  }
}
