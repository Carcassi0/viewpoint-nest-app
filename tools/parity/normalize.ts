/**
 * 비교용 정규화.
 * 1. JSON 왕복: API 응답과 같은 모양으로 만든다(Date → ISO 문자열, undefined 필드 제거).
 * 2. unordered 경로의 배열을 원소의 JSON 문자열 순으로 정렬한다.
 */
export function normalize(value: unknown, unordered: string[] = []): unknown {
  const json: unknown = value === undefined ? null : JSON.parse(JSON.stringify(value));
  for (const path of unordered) sortAt(json, path.split('.'));
  return json;
}

function sortAt(node: unknown, keys: string[]): void {
  if (node === null || typeof node !== 'object') return;
  const [key, ...rest] = keys;
  if (key === '*') {
    if (Array.isArray(node)) for (const item of node) sortAt(item, rest);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (!(key in obj)) return;
  if (rest.length === 0) {
    const arr = obj[key];
    if (Array.isArray(arr)) arr.sort((a, b) => cmp(JSON.stringify(a), JSON.stringify(b)));
    return;
  }
  sortAt(obj[key], rest);
}

function cmp(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}
