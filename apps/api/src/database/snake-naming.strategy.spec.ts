import { SnakeNamingStrategy, toSnake } from './snake-naming.strategy.js';

describe('toSnake', () => {
  it.each([
    ['monaCd', 'mona_cd'],
    ['partyIdAtVote', 'party_id_at_vote'],
    ['nVotes', 'n_votes'],
    ['midpoint1', 'midpoint1'],
    ['se2', 'se2'],
    ['isPublic', 'is_public'],
    ['age', 'age'],
  ])('%s → %s', (input, expected) => {
    expect(toSnake(input)).toBe(expected);
  });
});

describe('SnakeNamingStrategy.columnName', () => {
  const s = new SnakeNamingStrategy();

  it('직접 준 이름을 그대로 쓴다', () => {
    expect(s.columnName('rollCallId', 'roll_call_id', [])).toBe('roll_call_id');
  });

  it('임베디드 접두어를 붙여 snake_case로 만든다', () => {
    expect(s.columnName('startDate', undefined, ['term'])).toBe(
      'term_start_date',
    );
  });
});
