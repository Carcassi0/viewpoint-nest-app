/**
 * 의원 사진 (국회의원 정보 통합 API, ALLNAMEMBER)
 * - NAAS_CD가 다른 서비스의 MONA_CD와 같다(2026-12-03 확인).
 * - 의원마다 가장 최근 공식 사진 한 장이다(예: 20대만 지낸 의원도 마지막 임기 사진). 원본은 771×1080 JPEG 약 250KB.
 * - 국회 이미지 서버는 브라우저 User-Agent가 없으면 400을 주고 연결 수립이 20초 가까이 걸릴 때가 있어
 *   next/image가 직접 가져오지 못한다(최적화 제한 7초). 그래서 수집 때 내려받아 폭 480px WebP로 줄여
 *   public/member-photos/{MONA_CD}.webp에 둔다. 이미 받은 사진은 원본 주소가 바뀌었을 때만 다시 받는다.
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { fetch } from "undici";
import { dispatcher, fetchAll, UA } from "../lib/assembly-api";
import { sql } from "../lib/db";

const OUT_DIR = path.join(process.cwd(), "public/member-photos");
const WIDTH = 480;

export async function loadPhotos(opts: { force?: boolean } = {}) {
  const rows = await fetchAll("ALLNAMEMBER", {});
  const pics = new Map(
    rows
      .map((r) => [String(r.NAAS_CD ?? ""), String(r.NAAS_PIC ?? "").trim()] as const)
      .filter(([cd, url]) => cd && /^https?:\/\//.test(url)),
  );

  const members = await sql<{ mona_cd: string; photo_url: string | null; photo: string | null }[]>`
    select mona_cd, photo_url, photo from members`;
  const todo = members.filter((m) => {
    const url = pics.get(m.mona_cd);
    if (!url) return false;
    const file = path.join(OUT_DIR, `${m.mona_cd}.webp`);
    return opts.force || url !== m.photo_url || !m.photo || !existsSync(file);
  });
  console.log(`[photos] API ${rows.length}명 · 우리 의원 ${members.length}명 · 받을 사진 ${todo.length}장`);
  await mkdir(OUT_DIR, { recursive: true });

  const problems: string[] = [];
  let done = 0;
  let next = 0;
  async function work() {
    while (next < todo.length) {
      const m = todo[next++];
      const url = pics.get(m.mona_cd)!;
      try {
        let buf: Buffer | null = null;
        for (let attempt = 0; attempt < 3 && !buf; attempt++) {
          const res = await fetch(url, { headers: { "User-Agent": UA }, dispatcher });
          if (res.ok) buf = Buffer.from(await res.arrayBuffer());
          else if (res.status < 500) throw new Error(`HTTP ${res.status}`);
          else await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        }
        if (!buf) throw new Error("다시 시도했지만 실패");
        const webp = await sharp(buf).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
        await writeFile(path.join(OUT_DIR, `${m.mona_cd}.webp`), webp);
        await sql`update members set photo_url = ${url}, photo = ${`/member-photos/${m.mona_cd}.webp`} where mona_cd = ${m.mona_cd}`;
      } catch (e) {
        problems.push(`${m.mona_cd}: ${(e as Error).message}`);
      }
      done++;
      if (done % 100 === 0 || done === todo.length) console.log(`[photos] ${done}/${todo.length}`);
    }
  }
  await Promise.all(Array.from({ length: 4 }, work));

  const [{ missing }] = await sql<{ missing: number }[]>`select count(*) filter (where photo is null)::int missing from members`;
  console.log(`[photos] 완료 · 사진 없는 의원 ${missing}명 · 문제 ${problems.length}건`);
  problems.slice(0, 20).forEach((p) => console.log("   - " + p));
}
