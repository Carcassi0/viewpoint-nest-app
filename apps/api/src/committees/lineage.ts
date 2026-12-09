/** (기존 앱 src/lib/committee/lineage.ts)
 * 이름이 바뀌어 코드가 달라진 상임위원회: 지금 위원회 코드 → 이전 위원회 코드.
 * 계류 의안은 새 위원회로 옮겨졌지만, 이전 위원회가 처리한 의안은 이전 코드로 남아 있다(2026-12-06 확인).
 */
export const COMMITTEE_PREDECESSORS: Record<
  string,
  { id: string; name: string }[]
> = {
  '9700590': [{ id: '9700300', name: '기획재정위원회' }], // 재정경제기획위원회
  '9700585': [{ id: '9700038', name: '환경노동위원회' }], // 기후에너지환경노동위원회
  '9700586': [{ id: '9700342', name: '여성가족위원회' }], // 성평등가족위원회
};

/** 이 위원회와 이전 위원회의 코드 */
export function committeeLineageIds(id: string): string[] {
  return [id, ...(COMMITTEE_PREDECESSORS[id] ?? []).map((p) => p.id)];
}

/** 표시 차례: 위원장, 간사, 위원 */
export const ROLE_ORDER = ['위원장', '간사', '위원'];
export const roleRank = (role: string) => {
  const i = ROLE_ORDER.indexOf(role);
  return i < 0 ? ROLE_ORDER.length : i;
};

/** 가결로 셀 처리 결과 */
export const PASSED_RESULTS = ['원안가결', '수정가결'];

/** 이전 위원회 코드면 지금 위원회 코드로 바꾼다 */
export function currentCommitteeId(id: string): string {
  for (const [now, olds] of Object.entries(COMMITTEE_PREDECESSORS))
    if (olds.some((o) => o.id === id)) return now;
  return id;
}
