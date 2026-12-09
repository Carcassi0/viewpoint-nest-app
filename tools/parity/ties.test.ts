import { sortTies } from './ties';

describe('sortTies', () => {
  const key = (p: Record<string, unknown>) => p.name;

  it('정렬 키가 같은 연속 구간 안에서만 순서를 맞춘다', () => {
    const a = { rows: [{ name: 'a', id: 2 }, { name: 'b', id: 9 }, { name: 'b', id: 3 }, { name: 'c', id: 1 }] };
    const b = { rows: [{ name: 'a', id: 2 }, { name: 'b', id: 3 }, { name: 'b', id: 9 }, { name: 'c', id: 1 }] };
    const rules = [{ path: 'rows', key }];
    expect(sortTies(a, rules)).toEqual(sortTies(b, rules));
  });

  it('정렬 키 자체의 순서가 다르면 여전히 다르다', () => {
    const rules = [{ path: '', key }];
    expect(sortTies([{ name: 'a' }, { name: 'b' }], rules)).not.toEqual(sortTies([{ name: 'b' }, { name: 'a' }], rules));
  });
});
