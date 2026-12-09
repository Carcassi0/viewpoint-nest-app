import { DefaultNamingStrategy, type NamingStrategyInterface } from 'typeorm';

/** camelCase 속성 → snake_case 컬럼 (예: monaCd → mona_cd, nVotes → n_votes) */
export function toSnake(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

/**
 * 엔티티 속성은 camelCase, DB 컬럼은 기존 스키마대로 snake_case.
 * 제약·인덱스 이름은 엔티티에서 기존 DB 이름 그대로 직접 적는다(이 전략이 만들지 않는다).
 */
export class SnakeNamingStrategy
  extends DefaultNamingStrategy
  implements NamingStrategyInterface
{
  override columnName(
    propertyName: string,
    customName: string | undefined,
    prefixes: string[],
  ): string {
    return customName ?? toSnake([...prefixes, propertyName].join('_'));
  }
}
