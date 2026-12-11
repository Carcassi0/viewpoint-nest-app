/**
 * 정당 표시 이름·대표색과 당적 이력 파일 형식 (기존 ingest/party/colors.ts, wikitext.ts, src/lib/party/history.ts 일부)
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const INDEPENDENT = '무소속';

/** 정당 대표색 (표시 이름 기준). 목록에 없는 정당은 회색 */
export const PARTY_COLORS: Record<string, string> = {
  더불어민주당: '#152484',
  더불어시민당: '#152484',
  더불어민주연합: '#152484',
  국민의힘: '#E61E2B',
  국민의미래: '#E61E2B',
  미래통합당: '#EF426F',
  미래한국당: '#EF426F',
  자유한국당: '#C9151E',
  새누리당: '#C9252B',
  조국혁신당: '#0073CF',
  개혁신당: '#FF7210',
  진보당: '#D6001C',
  정의당: '#FFCC00',
  녹색정의당: '#FFCC00',
  기본소득당: '#00D2C3',
  새진보연합: '#00D2C3',
  사회민주당: '#F58400',
  국민의당: '#006241',
  바른정당: '#00B5E2',
  바른미래당: '#00B5E2',
  새로운보수당: '#00A7E1',
  민주평화당: '#3DB54A',
  대안신당: '#2E8B57',
  민생당: '#6CBA42',
  열린민주당: '#003E9B',
  시대전환: '#5A147E',
  우리공화당: '#C8161E',
  친박신당: '#B22222',
  민중당: '#F37022',
  새로운미래: '#45BABD',
  무소속: '#9AA0A6',
};
export const DEFAULT_PARTY_COLOR = '#9AA0A6';

/** 당적 이력 키(같은 이름의 정당을 구분하려고 붙인 창당 연도)를 뺀 표시 이름: '국민의당2016' → '국민의당' */
export function displayPartyName(key: string): string {
  return key.replace(/(19|20)\d{2}$/, '').trim();
}

export type PartyTransition = { date: string; from: string; to: string };
export type Interval = { party: string; start: string; end: string | null };
export type PersonalEvent = { party?: string | null } & Record<string, unknown>;

/** data/party/party-history-{age}.json: 위키백과에서 만든 당적 이력 (기존 npm run ingest:party가 생성) */
export type PartyHistoryFile = {
  age: number;
  source: { url: string; revid: number };
  renames: PartyTransition[];
  mergers: (PartyTransition & { count: number })[];
  members: {
    monaCd: string | null;
    name: string;
    electedParty: string;
    events: PersonalEvent[];
    intervals: Interval[];
    seatStart: string;
    seatEnd: string | null;
  }[];
};

/** apps/api/data (dist에서도 같은 곳) */
export const DATA_DIR = resolve(import.meta.dirname, '../../data');

export function readPartyHistory(age: number): PartyHistoryFile {
  return JSON.parse(
    readFileSync(join(DATA_DIR, 'party', `party-history-${age}.json`), 'utf8'),
  ) as PartyHistoryFile;
}

/** 정당 로고 목록(data/party/logos.json, 기존 npm run ingest:logos가 생성). 없으면 화면에서 이름 글자로 대신한다 */
export function readPartyLogos(): Record<string, { logo: string }> {
  const file = join(DATA_DIR, 'party', 'logos.json');
  if (!existsSync(file)) return {};
  return (
    JSON.parse(readFileSync(file, 'utf8')) as {
      logos: Record<string, { logo: string }>;
    }
  ).logos;
}
