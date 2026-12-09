"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import styles from "./ChartTooltip.module.scss";

type Point = { month: string; cohesion: number; rollCalls: number };

/** 월별 정당 결집도 선 그래프. 값이 100% 근처에 몰려 있어 축을 데이터 범위에 맞춘다. 표결이 없는 달은 건너뛴다(점으로 실제 달 표시). */
export function CohesionTrend({ data, color }: { data: Point[]; color: string }) {
  const min = Math.min(...data.map((d) => d.cohesion));
  const lower = Math.max(0, Math.floor((min - 0.02) * 20) / 20);
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--seed-color-stroke-neutral-muted)" />
        <XAxis dataKey="month" tickLine={false} axisLine={false} minTickGap={24}
          tick={{ fill: "var(--seed-color-fg-neutral-muted)", fontSize: 12 }} />
        <YAxis domain={[lower, 1]} tickFormatter={(v: number) => `${Number((v * 100).toFixed(1))}%`} width={44}
          tickLine={false} axisLine={false} tick={{ fill: "var(--seed-color-fg-neutral-muted)", fontSize: 12 }} />
        <Tooltip
          cursor={{ stroke: "var(--seed-color-stroke-neutral-weak)" }}
          content={({ active, payload }) => {
            const p = payload?.[0]?.payload as Point | undefined;
            if (!active || !p) return null;
            return (
              <div className={styles.tooltip} role="tooltip">
                <div className={styles.title}>{p.month}</div>
                <div className="tabular-nums">
                  결집도 {(p.cohesion * 100).toFixed(1)}% · 표결 {p.rollCalls}건
                </div>
              </div>
            );
          }}
        />
        <Line type="linear" dataKey="cohesion" stroke={color} strokeWidth={2} dot={{ r: 3, fill: color, strokeWidth: 0 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
