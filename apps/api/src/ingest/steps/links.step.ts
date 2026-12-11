import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Member } from '../../database/entities/index.js';
import { type JobHandler, JobStep } from '../../jobs/job-step.js';
import { AssemblyApi } from '../assembly-api.js';
import { mergeLinks } from '../links.js';

const s = (v: string | number | null | undefined) =>
  v == null ? null : String(v);

/**
 * 의원의 외부 소통 경로: 블로그·X·페이스북·유튜브·홈페이지 (기존 ingest links)
 * 국회의원 SNS정보(negnlnyvatsjwocar)와 인적사항(nwvrqwxyaytdsfvhu)의 HOMEPAGE. 둘 다 현직 의원만 준다.
 * 응답에 없는 의원의 기존 값은 그대로 둔다.
 */
@Injectable()
@JobStep('ingest.links')
export class LinksStep implements JobHandler {
  private readonly logger = new Logger('ingest.links');

  constructor(
    private readonly ds: DataSource,
    private readonly api: AssemblyApi,
  ) {}

  async run() {
    const sns = await this.api.fetchAll('negnlnyvatsjwocar', {});
    const info = await this.api.fetchAll('nwvrqwxyaytdsfvhu', {});
    const raws = new Map<string, (string | null)[]>();
    for (const r of sns)
      raws.set(String(r.MONA_CD), [
        s(r.B_URL),
        s(r.T_URL),
        s(r.F_URL),
        s(r.Y_URL),
      ]);
    for (const r of info) {
      const id = String(r.MONA_CD);
      raws.set(id, [...(raws.get(id) ?? []), s(r.HOMEPAGE)]);
    }
    let updated = 0;
    let withLinks = 0;
    const members = this.ds.getRepository(Member);
    for (const [monaCd, values] of raws) {
      const links = mergeLinks(values);
      const res = await members.update({ monaCd }, { links });
      updated += res.affected ?? 0;
      if (res.affected && links.length) withLinks++;
    }
    this.logger.log(
      `API ${raws.size}명 · 갱신 ${updated}명 · 링크 있는 의원 ${withLinks}명`,
    );
    return { api: raws.size, updated, withLinks };
  }
}
