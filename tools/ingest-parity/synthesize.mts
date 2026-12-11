/**
 * 열린국회정보 응답 녹화를 기준 DB(viewpoint_ref, 기존 덤프)에서 만들어 낸다.
 * 실제 API 키 없이 수집 비교·수집 e2e를 돌리려는 것: 기존 ingest와 새 수집 단계에 "같은 입력"을 주는 것이 목적이라
 * 응답이 실제와 똑같을 필요는 없고, 두 구현이 읽는 필드를 모두 갖추면 된다.
 * 실제 응답으로 비교하려면 run.mts --record(ASSEMBLY_API_KEY 필요).
 *
 *   node tools/ingest-parity/synthesize.mts --out .ingest-fixtures/synthetic [--roll-calls 150] [--committee-bills 200]
 *
 * 일부러 넣는 경우: 같은 의안 두 번(투표 수가 큰 쪽), 역대 목록에 없고 현직 목록에만 있는 의원, 'None' 값,
 * 상임위원회가 아닌 위원회, 계류·처리 두 목록에 다 있는 의안, 표결 기록이 있는 위원회 의안.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import pg from 'pg';

const require = createRequire(import.meta.url);
const { fixturePath } = require('./fixture-path.cjs') as {
  fixturePath: (dir: string, service: string, params: Record<string, string>) => string;
};

const { values: args } = parseArgs({
  options: {
    out: { type: 'string', default: '.ingest-fixtures/synthetic' },
    'roll-calls': { type: 'string', default: '150' },
    'committee-bills': { type: 'string', default: '200' },
    age: { type: 'string', default: '22' },
  },
});
const OUT = resolve(args.out!);
const AGE = Number(args.age);
const K = Number(args['roll-calls']);
const M = Number(args['committee-bills']);

const url = process.env.REF_DATABASE_URL ?? 'postgres://viewpoint:viewpoint@localhost:5434/viewpoint_ref';
if (!/:5434\/viewpoint_ref\b/.test(url)) throw new Error('기준 DB는 새 compose의 viewpoint_ref(5434)만 읽어요');
// date 열은 문자열 그대로 (JS Date로 바꾸면 시간대 때문에 하루가 밀린다)
pg.types.setTypeParser(1082, (v: string) => v);
const db = new pg.Client({ connectionString: url });
await db.connect();
const q = async <T = Record<string, unknown>,>(text: string, values: unknown[] = []) =>
  (await db.query(text, values)).rows as T[];

type Row = Record<string, string | number | null>;
let files = 0;
function write(service: string, params: Record<string, string | number>, body: unknown) {
  const p = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const file = fixturePath(OUT, service, p);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ service, params: p, body }));
  files++;
}
/** 한 페이지 응답. 행이 없으면 INFO-200 */
function page(service: string, rows: Row[], total = rows.length) {
  if (!rows.length) return { RESULT: { CODE: 'INFO-200', MESSAGE: '해당하는 데이터가 없습니다.' } };
  return {
    [service]: [
      { head: [{ list_total_count: total }, { RESULT: { CODE: 'INFO-000', MESSAGE: '정상 처리되었습니다.' } }] },
      { row: rows },
    ],
  };
}
/** fetchAll이 부르는 대로 1,000행씩 나눠 쓴다 */
function all(service: string, params: Record<string, string | number>, rows: Row[]) {
  if (!rows.length) {
    write(service, { Type: 'json', pIndex: 1, pSize: 1000, ...params }, page(service, []));
    return;
  }
  for (let i = 0; i < rows.length; i += 1000) {
    write(
      service,
      { Type: 'json', pIndex: i / 1000 + 1, pSize: 1000, ...params },
      page(service, rows.slice(i, i + 1000), rows.length),
    );
  }
}
const d = (v: unknown) => (v == null ? null : String(v instanceof Date ? v.toISOString().slice(0, 10) : v));
/** 빈 값 몇 개는 API처럼 'None'으로 */
let noneTick = 0;
const maybeNone = (v: string | null) => (v == null && noneTick++ % 3 === 0 ? 'None' : v);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// ---------- 의원 ----------
const members = await q<{
  mona_cd: string; name: string; name_hanja: string | null; name_en: string | null; birth_date: string | null;
  sex: string | null; photo_url: string | null; links: { kind: string; url: string }[] | null;
  district: string | null; elect_type: string | null; reelection: string | null; term_end: string | null;
}>(
  `select m.mona_cd, m.name, m.name_hanja, m.name_en, m.birth_date, m.sex, m.photo_url, m.links,
     t.district, t.elect_type, t.reelection, t.term_end::text
   from members m join member_terms t on t.mona_cd = m.mona_cd and t.age = $1
   order by m.mona_cd`,
  [AGE],
);
const memberRow = (m: (typeof members)[number]): Row => ({
  MONA_CD: m.mona_cd,
  HG_NM: m.name,
  HJ_NM: m.name_hanja,
  ENG_NM: m.name_en,
  BTH_DATE: m.birth_date,
  SEX_GBN_NM: m.sex,
  ORIG_NM: m.district,
  ELECT_GBN_NM: m.elect_type,
  REELE_GBN_NM: m.reelection,
});
// 현직: 임기가 아직 끝나지 않은 의원
const today = new Date().toISOString().slice(0, 10);
const current = members.filter((m) => m.term_end == null || m.term_end > today);
// 현직 몇 명은 역대 목록에서 빼서 현직 목록으로만 들어오게 한다
const onlyCurrent = new Set(current.slice(0, 3).map((m) => m.mona_cd));
all('npffdutiapkzbfyvr', { UNIT_CD: `1000${AGE}` }, members.filter((m) => !onlyCurrent.has(m.mona_cd)).map(memberRow));
const homepage = (m: (typeof members)[number]) => m.links?.find((l) => l.kind === 'homepage')?.url ?? null;
all('nwvrqwxyaytdsfvhu', {}, current.map((m) => ({ ...memberRow(m), HOMEPAGE: homepage(m) })));

// 링크 (현직만), 사진
const link = (m: (typeof members)[number], kind: string) => m.links?.find((l) => l.kind === kind)?.url ?? null;
all(
  'negnlnyvatsjwocar',
  {},
  current.map((m) => ({
    MONA_CD: m.mona_cd,
    B_URL: link(m, 'blog'),
    T_URL: link(m, 'x'),
    F_URL: link(m, 'facebook'),
    Y_URL: link(m, 'youtube'),
  })),
);
all(
  'ALLNAMEMBER',
  {},
  members.filter((m) => m.photo_url).map((m) => ({ NAAS_CD: m.mona_cd, NAAS_PIC: m.photo_url })),
);

// ---------- 표결·의안 ----------
type Bill = Record<string, string | null> & { bill_id: string; bill_no: string | null; name: string };
const rollCalls = await q<
  Bill & {
    id: number; kind: string | null; committee: string | null; proc_result: string | null; detail_url: string | null;
    proposer: string | null; proposed_at: string | null; proc_date: string | null; result: string | null;
    member_total: number | null; vote_total: number | null; yea: number | null; nay: number | null; abstain: number | null;
    voted_at: Date | null; session_cd: number | null; currents_cd: number | null;
  }
>(
  `select rc.id, rc.proc_date::text, rc.result, rc.member_total, rc.vote_total, rc.yea, rc.nay, rc.abstain,
     rc.voted_at, rc.session_cd, rc.currents_cd, b.*,
     b.proposed_at::text proposed_at
   from roll_calls rc join bills b on b.bill_id = rc.bill_id
   where rc.age = $1 order by rc.proc_date, rc.id limit $2`,
  [AGE, K],
);
const summaryRow = (r: (typeof rollCalls)[number]): Row => ({
  BILL_ID: r.bill_id,
  BILL_NO: r.bill_no,
  BILL_NAME: r.name,
  BILL_KIND_CD: r.kind,
  CURR_COMMITTEE: r.committee,
  PROC_RESULT_CD: r.result,
  LINK_URL: r.detail_url,
  PROC_DT: r.proc_date,
  MEMBER_TCNT: r.member_total,
  VOTE_TCNT: r.vote_total,
  YES_TCNT: r.yea,
  NO_TCNT: r.nay,
  BLANK_TCNT: r.abstain,
});
const summary = rollCalls.map(summaryRow);
// 같은 의안이 두 번(투표 수가 작은 쪽이 뒤에): 큰 쪽이 남아야 한다
if (summary.length > 2) summary.splice(2, 0, { ...summary[1], VOTE_TCNT: Number(summary[1].VOTE_TCNT ?? 0) - 7 });
all('ncocpgfiaoituanbr', { AGE }, summary);
all(
  'nzmimeepazxkubdpn',
  { AGE },
  rollCalls.map((r) => ({ BILL_ID: r.bill_id, PROPOSER: r.proposer, PROPOSE_DT: r.proposed_at, DETAIL_LINK: r.detail_url })),
);

// 의원별 표결
const CHOICE: Record<string, string> = { yea: '찬성', nay: '반대', abstain: '기권', absent: '불참' };
const pad = (n: number) => String(n).padStart(2, '0');
const voteDate = (t: Date | null) => {
  if (!t) return null;
  const k = new Date(t.getTime() + 9 * 3_600_000);
  return `${k.getUTCFullYear()}${pad(k.getUTCMonth() + 1)}${pad(k.getUTCDate())} ${pad(k.getUTCHours())}${pad(k.getUTCMinutes())}${pad(k.getUTCSeconds())}`;
};
for (const rc of rollCalls) {
  const votes = await q<{ mona_cd: string; choice: string; api_party_name: string | null; name: string; name_hanja: string | null }>(
    `select v.mona_cd, v.choice, v.api_party_name, m.name, m.name_hanja
     from votes v join members m on m.mona_cd = v.mona_cd where v.roll_call_id = $1 order by v.mona_cd`,
    [rc.id],
  );
  write(
    'nojepdqqaweusdfbi',
    { Type: 'json', pIndex: 1, pSize: 1000, AGE, BILL_ID: rc.bill_id },
    page(
      'nojepdqqaweusdfbi',
      votes.map((v) => ({
        MONA_CD: v.mona_cd,
        HG_NM: v.name,
        HJ_NM: v.name_hanja,
        RESULT_VOTE_MOD: CHOICE[v.choice],
        POLY_NM: v.api_party_name,
        VOTE_DATE: voteDate(rc.voted_at),
        SESSION_CD: rc.session_cd,
        CURRENTS_CD: rc.currents_cd,
      })),
    ),
  );
}

// 의안 상세·주요내용 (표결 의안은 bills, 위원회 의안은 bill_details에서)
const detailRow = (b: Record<string, unknown>): Row => ({
  PPSR: d(b.proposer),
  PPSR_KIND: d(b.proposer_kind),
  PPSL_DT: d(b.proposed_at),
  JRCMIT_NM: maybeNone(d(b.committee)),
  JRCMIT_CMMT_DT: d(b.committee_referred_at),
  JRCMIT_PRSNT_DT: d(b.committee_presented_at),
  JRCMIT_PROC_DT: d(b.committee_processed_at),
  JRCMIT_PROC_RSLT: maybeNone(d(b.committee_result)),
  LAW_CMMT_DT: d(b.law_referred_at),
  LAW_PRSNT_DT: d(b.law_presented_at),
  LAW_PROC_DT: d(b.law_processed_at),
  LAW_PROC_RSLT: d(b.law_result),
  RGS_PRSNT_DT: d(b.plenary_presented_at),
  RGS_RSLN_DT: d(b.plenary_resolved_at),
  RGS_CONF_NM: d(b.plenary_conf_name),
  RGS_CONF_RSLT: d(b.plenary_result),
  GVRN_TRSF_DT: d(b.gov_transferred_at),
  PROM_DT: d(b.promulgated_at),
  PROM_NO: d(b.promulgation_no),
  PROM_LAW_NM: d(b.promulgated_law_name),
});
const details = (b: Record<string, unknown> & { bill_id: string; bill_no: string | null; summary?: unknown }, hasDetail: boolean) => {
  write(
    'BILLINFODETAIL',
    { Type: 'json', pIndex: 1, pSize: 5, BILL_ID: b.bill_id },
    page('BILLINFODETAIL', hasDetail ? [detailRow(b)] : []),
  );
  if (b.bill_no) {
    write(
      'BPMBILLSUMMARY',
      { Type: 'json', pIndex: 1, pSize: 5, BILL_NO: b.bill_no },
      page('BPMBILLSUMMARY', b.summary == null ? [] : [{ BILL_ID: b.bill_id, SUMMARY: String(b.summary) }]),
    );
  }
};
for (const rc of rollCalls) details(rc, rc.details_fetched_at != null);

// ---------- 위원회 ----------
const committees = await q<{ committee_id: string; name: string; seats_limit: number | null; seats_current: number | null }>(
  `select committee_id, name, seats_limit, seats_current from committees where age = $1 order by sort`,
  [AGE],
);
all('nxrvzonlafugpqjuh', {}, [
  ...committees.map((c) => ({
    HR_DEPT_CD: c.committee_id,
    COMMITTEE_NAME: c.name,
    CMT_DIV_NM: '상임위원회',
    LIMIT_CNT: c.seats_limit,
    CURR_CNT: c.seats_current,
  })),
  { HR_DEPT_CD: '9999999', COMMITTEE_NAME: '가상 특별위원회', CMT_DIV_NM: '특별위원회', LIMIT_CNT: 10, CURR_CNT: 9 },
]);
const roster = await q<{ committee_id: string; mona_cd: string; name: string; role: string; party_name: string | null }>(
  `select cm.* from committee_members cm join committees c using (committee_id) where c.age = $1
   order by c.sort, cm.mona_cd`,
  [AGE],
);
all('nktulghcadyhmiqxi', {}, [
  ...roster.map((r) => ({ DEPT_CD: r.committee_id, MONA_CD: r.mona_cd, HG_NM: r.name, JOB_RES_NM: r.role, POLY_NM: r.party_name })),
  // 같은 자리 두 번, 특별위원회 위원: 둘 다 걸러져야 한다
  ...roster.slice(0, 1).map((r) => ({ DEPT_CD: r.committee_id, MONA_CD: r.mona_cd, HG_NM: r.name, JOB_RES_NM: '간사', POLY_NM: r.party_name })),
  { DEPT_CD: '9999999', MONA_CD: roster[0]?.mona_cd ?? null, HG_NM: roster[0]?.name ?? null, JOB_RES_NM: '위원', POLY_NM: null },
]);

const committeeBills = await q<Record<string, unknown> & { bill_id: string; bill_no: string | null; status: string }>(
  `(select cb.*, cb.proposed_at::text proposed_at, cb.referred_at::text referred_at,
      cb.committee_processed_at::text cb_processed, cb.processed_at::text processed_at
    from committee_bills cb where cb.age = $1 and cb.status = 'pending'
    order by coalesce(cb.referred_at, cb.proposed_at) desc nulls last, cb.bill_id limit $2)
   union all
   (select cb.*, cb.proposed_at::text, cb.referred_at::text, cb.committee_processed_at::text, cb.processed_at::text
    from committee_bills cb where cb.age = $1 and cb.status = 'processed'
    order by cb.processed_at desc nulls last, cb.bill_id limit $2)`,
  [AGE, Math.ceil(M / 2)],
);
// 표결 기록이 있는 위원회 의안(상세 단계가 건너뛰어야 함)
const withRollCall = rollCalls.slice(0, 3).map((r) => r.bill_id);
const cbRow = (b: Record<string, unknown>): Row => ({
  BILL_ID: d(b.bill_id),
  BILL_NO: d(b.bill_no),
  BILL_NAME: d(b.name),
  PROPOSER: d(b.proposer),
  PROPOSER_KIND: d(b.proposer_kind),
  PROPOSE_DT: d(b.proposed_at),
  CURR_COMMITTEE_ID: d(b.committee_id),
  CURR_COMMITTEE: d(b.committee_name),
  COMMITTEE_DT: d(b.referred_at),
  CMT_PROC_DT: d(b.cb_processed),
  CMT_PROC_RESULT_CD: d(b.committee_result),
  PROC_DT: d(b.processed_at),
  PROC_RESULT_CD: d(b.result),
  LINK_URL: d(b.detail_url),
});
const pending = committeeBills.filter((b) => b.status === 'pending');
const processed = committeeBills.filter((b) => b.status === 'processed');
const voteBills = rollCalls.filter((r) => withRollCall.includes(r.bill_id));
all('nwbqublzajtcqpdae', { AGE }, [
  ...pending.map(cbRow),
  // 처리 목록에도 있는 의안(처리 쪽이 이긴다)
  ...processed.slice(0, 1).map(cbRow),
  ...voteBills.map((r) => ({ ...summaryRow(r), BILL_NAME: r.name, PROPOSER: r.proposer, PROPOSE_DT: r.proposed_at })),
]);
all('nzpltgfqabtcpsmai', { AGE }, processed.map(cbRow));

const cbDetails = await q<Record<string, unknown> & { bill_id: string }>(
  `select d.*, cb.bill_no from bill_details d join committee_bills cb using (bill_id) where d.bill_id = any($1)`,
  [committeeBills.map((b) => b.bill_id)],
);
const cbDetail = new Map(cbDetails.map((x) => [x.bill_id, x]));
for (const b of committeeBills) {
  const x = cbDetail.get(b.bill_id);
  details({ ...(x ?? {}), bill_id: b.bill_id, bill_no: b.bill_no }, !!x);
}

await db.end();
console.log(
  `녹화 ${files}개 → ${OUT}\n  의원 ${members.length}(현직 ${current.length}) · 표결 ${rollCalls.length} · 위원회 ${committees.length} · 위원회 의안 ${committeeBills.length}`,
);
