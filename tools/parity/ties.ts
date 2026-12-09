/**
 * 동순위 정렬.
 * 기존 쿼리 중에는 ORDER BY 키가 같은 행(동명이인, 소속 의원 수가 같은 정당 등)의 순서를 정하지 않은 곳이 있다.
 * 이런 행의 순서는 실행 계획과 테이블의 물리적 순서에서 나오므로, 같은 결과를 내는 다른 SQL로 재현할 수 없다.
 * 새 API는 이런 곳에 보조 정렬 키를 더해 순서를 정했고, 비교할 때는 정렬 키가 같은 연속 구간 안의 순서만 무시한다.
 * (정렬 키 자체의 순서는 그대로 비교한다. 순서가 아예 없는 배열은 cases.ts의 unordered.)
 */
type Item = Record<string, unknown>;
export type TieRule = { path: string; key: (item: Item) => unknown };

const votesTotal = (p: Item) => Number(p.yea) + Number(p.nay) + Number(p.abstain) + Number(p.absent);

/** 함수 이름 → 동순위가 생길 수 있는 배열과 그 정렬 키 */
export const TIES: Record<string, TieRule[]> = {
  // order by p.members desc (정당 소속 의원 수 = 그 표결의 정당 표 합계)
  getRollCall: [
    { path: 'parties', key: votesTotal },
    { path: 'members', key: (m) => m.name },
  ],
  storyRollCall: [
    { path: 'parties', key: votesTotal },
    { path: 'members', key: (m) => m.name },
  ],
  // order by members desc, pt.name (이름이 같은 다른 정당이 있다: 우리공화당)
  getParties: [{ path: '', key: (p) => [p.members, p.name] }],
  getPartyOptions: [{ path: '', key: (p) => [p.members, p.name] }],
  // order by m.name (동명이인)
  getQuizData: [{ path: 'members', key: (m) => m.name }],
  getMembers: [{ path: 'rows', key: (m) => m.name }],
  // order by mb.name
  getVoteMap: [{ path: 'points', key: (p) => p.name }],
};

export function sortTies(value: unknown, rules: TieRule[] = []): unknown {
  for (const r of rules) walk(value, r.path.split('.'), r.key);
  return value;
}

function walk(node: unknown, keys: string[], key: TieRule['key']): void {
  if (node === null || typeof node !== 'object') return;
  const [k, ...rest] = keys;
  if (k === '*') {
    if (Array.isArray(node)) for (const item of node) walk(item, rest, key);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (rest.length) return walk(obj[k], rest, key);
  const arr = k === '' ? node : obj[k]; // 빈 경로: 값 자체가 배열
  if (!Array.isArray(arr)) return;
  let start = 0;
  for (let i = 1; i <= arr.length; i++) {
    if (i < arr.length && JSON.stringify(key(arr[i] as Item)) === JSON.stringify(key(arr[start] as Item))) continue;
    if (i - start > 1) {
      const run = arr.slice(start, i).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
      arr.splice(start, run.length, ...run);
    }
    start = i;
  }
}
