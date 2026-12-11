import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { Env } from '../../config/env.js';
import { Member } from '../../database/entities/index.js';
import {
  type JobContext,
  type JobHandler,
  JobStep,
} from '../../jobs/job-step.js';
import { AssemblyApi } from '../assembly-api.js';
import { parseParams, pool } from '../ingest.util.js';

/**
 * 의원 사진 주소 (국회의원 정보 통합 API, ALLNAMEMBER: NAAS_CD = MONA_CD) (기존 ingest photos)
 * 기존 앱은 사진을 내려받아 public/member-photos에 WebP로 두었다. 지금은 api가 원본을 받아 줄여 중개하므로
 * (GET /members/:monaCd/photo) 여기서는 원본 주소(photo_url)와 화면 주소(photo)만 갱신한다.
 * API_INTERNAL_URL이 있으면 바뀐 사진을 api에 한 번씩 요청해 api 캐시에 미리 올려 둔다
 * (원본 서버 연결이 20초 가까이 걸릴 때가 있어 첫 방문자가 기다리지 않게).
 */
@Injectable()
@JobStep('photos.sync')
export class PhotosStep implements JobHandler {
  private readonly logger = new Logger('photos.sync');

  constructor(
    private readonly ds: DataSource,
    private readonly api: AssemblyApi,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async run(ctx: JobContext) {
    const { force } = parseParams(ctx.payload);
    const rows = await this.api.fetchAll('ALLNAMEMBER', {});
    const pics = new Map(
      rows
        .map(
          (r) =>
            [String(r.NAAS_CD ?? ''), String(r.NAAS_PIC ?? '').trim()] as const,
        )
        .filter(([cd, url]) => cd && /^https?:\/\//.test(url)),
    );

    const repo = this.ds.getRepository(Member);
    const members = await repo.find({
      select: { monaCd: true, photoUrl: true, photo: true },
    });
    const todo = members.filter((m) => {
      const url = pics.get(m.monaCd);
      return !!url && (force || url !== m.photoUrl || !m.photo);
    });
    this.logger.log(
      `API ${rows.length}명 · 우리 의원 ${members.length}명 · 바뀐 사진 ${todo.length}장`,
    );

    for (const m of todo) {
      await repo.update(
        { monaCd: m.monaCd },
        {
          photoUrl: pics.get(m.monaCd)!,
          photo: `/member-photos/${m.monaCd}.webp`,
        },
      );
    }

    const base = this.config.get('API_INTERNAL_URL', { infer: true });
    const problems: string[] = [];
    let warmed = 0;
    if (base) {
      await pool(todo, 4, async (m) => {
        try {
          const res = await fetch(
            new URL(
              `members/${m.monaCd}/photo`,
              base.endsWith('/') ? base : `${base}/`,
            ),
            {
              signal: AbortSignal.timeout(90_000),
            },
          );
          await res.arrayBuffer();
          if (res.ok) warmed++;
          else problems.push(`${m.monaCd}: HTTP ${res.status}`);
        } catch (e) {
          problems.push(`${m.monaCd}: ${(e as Error).message}`);
        }
      });
    }
    const noPhoto = await repo
      .createQueryBuilder('m')
      .where('m.photo IS NULL')
      .getCount();
    this.logger.log(
      `완료 · 사진 없는 의원 ${noPhoto}명 · 미리 받음 ${warmed} · 문제 ${problems.length}건`,
    );
    return {
      api: rows.length,
      updated: todo.length,
      warmed,
      noPhoto,
      problems: problems.slice(0, 50),
    };
  }
}
