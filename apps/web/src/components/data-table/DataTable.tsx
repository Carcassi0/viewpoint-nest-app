import type { ReactNode } from "react";
import styles from "./DataTable.module.scss";
import { Scroller } from "@/components/scroll/Scroller";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "start" | "end" | "center";
  /** 모바일 카드에서 제목 줄로 쓸 칸 */
  primary?: boolean;
  /** 모바일 카드에서 숨김 */
  hideOnMobile?: boolean;
  width?: string;
};

/**
 * SEED에 데이터 표가 없어 만든 커스텀 표.
 * md(768px) 이상은 표, 미만은 같은 행을 카드 목록으로 보여 준다(CSS만 사용, 서버 렌더링).
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty = "찾는 항목이 없어요.",
  caption,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  empty?: ReactNode;
  caption?: string;
}) {
  if (!rows.length) return <p className={styles.empty}>{empty}</p>;
  return (
    <Scroller axis="x" className={styles.wrap}>
      <table className={styles.table}>
        {caption && <caption className={styles.caption}>{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" data-align={c.align ?? "start"} style={c.width ? { width: c.width } : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c) => (
                <td
                  key={c.key}
                  data-align={c.align ?? "start"}
                  data-primary={c.primary || undefined}
                  data-hide-mobile={c.hideOnMobile || undefined}
                  data-label={typeof c.header === "string" ? c.header : undefined}
                >
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Scroller>
  );
}
