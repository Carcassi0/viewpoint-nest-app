"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { PartyMark } from "@/components/party/PartyMark";
import { Scroller } from "@/components/scroll/Scroller";
import { MapOptionsControl } from "@/components/map/MapOptionsControl";
import type { MapOptions } from "@/lib/queries";
import styles from "./VoteMap.module.scss";
import { InfoTip } from "@/components/help/InfoTip";

/**
 * 표결 지도 (W-NOMINATE 의원 좌표). /map, 표결·정당·의원 상세에서 모드만 바꿔 쓴다.
 * - 1차원: 가로 위치만 뜻이 있고, 세로는 점이 겹치지 않게 쌓은 것이다(점 그림).
 * - 2차원: 가로·세로 모두 좌표다(산점도). 지도 범위는 반지름 1인 원이다.
 * 축 이름은 해석을 붙이지 않고 1차원·2차원으로만 쓴다. 기본은 1차원이고 2차원은 고를 때만 보인다(docs/plan-v2.md 4.4).
 * SEED에 이런 차트가 없어 SVG로 직접 그린다. hover는 가장 가까운 점(14px 안)을 잡는다.
 */

export type MapParty = { name: string; color: string; logo: string | null };

export type VoteMapPoint = {
  id: string;
  name: string;
  /** 정당. 툴팁·표에서 detail 앞에 로고로 그린다 */
  party?: MapParty;
  /** 툴팁 둘째 줄 (선택 등). party가 있으면 정당 이름은 넣지 않는다 */
  detail: string;
  href: string;
  x: number;
  /** 2차원 좌표. 2차원 지도에서만 */
  y?: number | null;
  /** 채움 색 (CSS 색 또는 var()) */
  fill: string;
  /** 바깥 고리 색. 표결 모드에서 표결 당시 정당 색 */
  ring?: string;
  tone?: "focus" | "normal" | "muted";
  /** 분할점 예측과 다르게 투표한 의원 / 의원 상세의 본인 */
  flagged?: boolean;
};

/** label은 키·낭독용. party가 있으면 화면에는 로고 + note로 그린다 */
export type VoteMapLegendItem = {
  label: string;
  fill: string;
  party?: MapParty;
  note?: string;
};
export type VoteMapMarker = {
  label: string;
  color: string;
  x: number;
  /** 2차원 지도에서 세로 좌표 */
  y?: number;
  party?: MapParty;
};

/** 정당 중앙값 이름 자리 폭(px, 확대 전). 로고는 고정 폭 */
const MARKER_LOGO_W = 60;
const MARKER_LOGO_H = 14;
const markerWidth = (m: VoteMapMarker) => (m.party?.logo ? MARKER_LOGO_W : m.label.length * 12);
/** 1차원 분할점: 이 좌표를 기준으로 yeaLeft면 왼쪽이 찬성 예측 */
export type VoteMapCut = { x: number; yeaLeft: boolean };
/** 2차원 분할선: 단위원 안의 두 끝점과 찬성 예측 쪽 방향(단위 벡터) */
export type VoteMapCut2 = { a: [number, number]; b: [number, number]; yea: [number, number] };

const W = 640;
const PAD = 24;
const R = 4.5;
const GAP = 1.5;
const HIT = 14;
const TOP = 52; // 정당 중앙값 이름 두 줄
const AXIS = 34;
/** 한 칸에 쌓는 최대 점 수 (세로 높이 상한) */
const MAX_ROWS = 21;

const toPx = (v: number) => PAD + ((v + 1) / 2) * (W - PAD * 2);

// 2차원 지도 틀: 왼쪽에 세로축 눈금, 아래에 가로축 눈금.
// 화면에 그려지는 실제 폭(w)으로 좌표를 잡아 글자·여백이 휴대폰에서도 줄어들지 않게 한다(1단위 = 1px).
const L2 = 40;
const R2 = 16;
const T2 = 28;
type Geo2 = { w: number; s: number; h: number; x: (v: number) => number; y: (v: number) => number };
const geo2 = (w: number): Geo2 => {
  const s = w - L2 - R2;
  return { w, s, h: T2 + s + 44, x: (v) => L2 + ((v + 1) / 2) * s, y: (v) => T2 + ((1 - v) / 2) * s };
};

/**
 * 점 배치: 가로를 점 지름 크기의 칸으로 나누고 각 의원을 가장 가까운 칸에 가운데부터 위아래 번갈아 쌓는다.
 * 칸이 차면(같은 좌표의 의원이 많으면) 이웃 칸으로 넘긴다. 그래서 점의 가로 위치는 실제 좌표와 조금 다를 수 있고,
 * 정확한 값은 툴팁과 표에 있다.
 */
function dotLayout(xs: { id: string; px: number }[], rows: number): Map<string, { cx: number; dy: number }> {
  const step = R * 2 + GAP;
  const fill = new Map<number, number>();
  const out = new Map<string, { cx: number; dy: number }>();
  for (const p of [...xs].sort((a, b) => a.px - b.px || a.id.localeCompare(b.id))) {
    const home = Math.round((p.px - PAD) / step);
    for (let k = 0; ; k++) {
      const col = home + (k === 0 ? 0 : Math.ceil(k / 2) * (k % 2 ? 1 : -1));
      const n = fill.get(col) ?? 0;
      if (n >= rows) continue;
      fill.set(col, n + 1);
      out.set(p.id, {
        cx: PAD + col * step,
        dy: (n === 0 ? 0 : Math.ceil(n / 2) * (n % 2 ? -1 : 1)) * step,
      });
      break;
    }
  }
  return out;
}

export function VoteMap({
  points,
  legend,
  markers = [],
  cut,
  cut2,
  options,
  searchable = false,
  labelIds = [],
  label,
  note,
  aside,
}: {
  points: VoteMapPoint[];
  legend: VoteMapLegendItem[];
  /** 정당 중앙값 */
  markers?: VoteMapMarker[];
  cut?: VoteMapCut | null;
  cut2?: VoteMapCut2 | null;
  /** 지금 지도 설정. 주면 1차원·2차원, 집단 불참을 반대로 고르는 단추를 보인다 */
  options?: MapOptions;
  searchable?: boolean;
  /** 항상 이름을 붙일 의원 (의원 상세의 본인 등) */
  labelIds?: string[];
  label: string;
  /** 지도 설명·읽는 법. 범례 끝 ⓘ 툴팁에 들어간다 (글만, 링크 없이) */
  note?: React.ReactNode;
  /** 늘 보이는 덧붙임 (링크 등) */
  aside?: React.ReactNode;
}) {
  const router = useRouter();
  const svgRef = useRef<SVGSVGElement>(null);
  const tableId = useId();
  const [hover, setHover] = useState<{
    p: VoteMapPoint;
    left: number;
    top: number;
  } | null>(null);
  const [q, setQ] = useState("");
  const d2 = options?.dims === 2;
  // 2차원 지도는 실제 폭에 맞춰 그린다. 서버 렌더와 첫 화면은 최대 폭(W)
  const plotRef = useRef<HTMLDivElement>(null);
  const [plotW, setPlotW] = useState(W);
  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setPlotW(Math.max(280, Math.min(W, Math.round(e.contentRect.width)))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const g = geo2(plotW);
  const PW = d2 ? g.w : W;
  // 좁은 화면에서는 점이 겹치지 않게 조금 작게 그린다
  const r = d2 ? R * Math.max(0.75, g.w / W) : R;

  const layout = useMemo(
    () =>
      d2
        ? null
        : dotLayout(
            points.map((p) => ({ id: p.id, px: toPx(p.x) })),
            MAX_ROWS,
          ),
    [points, d2],
  );
  const spread = layout ? Math.max(R, ...[...layout.values()].map((v) => Math.abs(v.dy))) + R + 4 : 0;
  const mid = TOP + spread;
  const bottom = AXIS + (cut ? 22 : 0); // 분할점 이름은 눈금 아래 줄에 둔다
  const H = d2 ? g.h : mid + spread + bottom;
  const pos = (p: VoteMapPoint) => {
    if (d2) return { cx: g.x(p.x), cy: g.y(p.y ?? 0) };
    const l = layout?.get(p.id);
    return { cx: l?.cx ?? toPx(p.x), cy: mid + (l?.dy ?? 0) };
  };

  // 확대: 1차원은 가로로만, 2차원은 가로·세로 함께
  const [zoom, setZoom] = useState({ k: 1, cx: PW / 2, cy: H / 2 });
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  const viewW = PW / zoom.k;
  const viewH = d2 ? H / zoom.k : H;
  const viewBox = `${zoom.cx - viewW / 2} ${d2 ? zoom.cy - viewH / 2 : 0} ${viewW} ${viewH}`;
  const clamp = (c: number, k: number, size: number) => Math.min(size - size / k / 2, Math.max(size / k / 2, c));
  const reset = { k: 1, cx: PW / 2, cy: H / 2 };

  const query = q.trim();
  const matches = useMemo(() => (query ? new Set(points.filter((p) => p.name.includes(query)).map((p) => p.id)) : null), [points, query]);
  const toneOf = (p: VoteMapPoint) => (matches ? (matches.has(p.id) ? "focus" : "muted") : (p.tone ?? "normal"));
  const top = (p: VoteMapPoint) => toneOf(p) === "focus" || !!p.flagged;

  const svgPoint = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM()!.inverse());
  };
  const scale = () => svgRef.current!.getScreenCTM()!.a;

  const nearest = (e: React.PointerEvent) => {
    const s = svgPoint(e);
    let best: VoteMapPoint | null = null;
    let bestD = HIT / scale();
    for (const p of points) {
      if (matches && !matches.has(p.id)) continue;
      const { cx, cy } = pos(p);
      const d = Math.hypot(cx - s.x, cy - s.y);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  };

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current) {
      const dx = (e.clientX - drag.current.x) / scale();
      const dy = (e.clientY - drag.current.y) / scale();
      if (Math.hypot(dx, dy) > 2) drag.current.moved = true;
      const start = drag.current;
      setZoom((z) => ({
        ...z,
        cx: clamp(start.cx - dx, z.k, PW),
        cy: d2 ? clamp(start.cy - dy, z.k, H) : z.cy,
      }));
      setHover(null);
      return;
    }
    const p = nearest(e);
    if (!p) return setHover(null);
    const box = e.currentTarget.parentElement!.getBoundingClientRect();
    setHover({ p, left: e.clientX - box.left, top: e.clientY - box.top });
  };
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (zoom.k === 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cx: zoom.cx, cy: zoom.cy, moved: false };
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const moved = drag.current?.moved;
    drag.current = null;
    if (moved) return;
    const p = nearest(e);
    if (p) router.push(p.href);
  };
  const zoomBy = (f: number) =>
    setZoom((z) => {
      const k = Math.min(8, Math.max(1, z.k * f));
      return k === 1 ? reset : { k, cx: clamp(z.cx, k, PW), cy: d2 ? clamp(z.cy, k, H) : z.cy };
    });

  // 지도 설정(1차원 ↔ 2차원)이나 그리는 폭이 바뀌면 확대를 처음으로 되돌린다. 렌더 중에 이전 값과 견줘 바꾼다
  const zoomKey = `${d2}:${PW}`;
  const [zoomFor, setZoomFor] = useState(zoomKey);
  if (zoomFor !== zoomKey) {
    setZoomFor(zoomKey);
    setZoom(reset);
  }

  const labeled = points.filter((p) => labelIds.includes(p.id) || (matches && matches.size <= 6 && matches.has(p.id)));
  // 1차원 정당 중앙값 이름: 가까우면 두 줄로 엇갈려 놓는다
  const markerRows = useMemo(() => {
    const rows: number[] = [];
    const sorted = [...markers].sort((a, b) => a.x - b.x);
    const last = [-Infinity, -Infinity];
    for (const m of sorted) {
      const px = toPx(m.x);
      const w = markerWidth(m) + 8;
      const row = px - last[0] > w ? 0 : px - last[1] > w ? 1 : 0;
      last[row] = px;
      rows.push(row);
    }
    return new Map(sorted.map((m, i) => [m.label, rows[i]]));
  }, [markers]);

  const dot = (p: VoteMapPoint) => {
    const tone = toneOf(p);
    const { cx, cy } = pos(p);
    return (
      <circle
        key={p.id}
        cx={cx}
        cy={cy}
        r={top(p) ? r * 1.3 : r}
        className={styles.dot}
        data-tone={tone}
        data-flagged={p.flagged || undefined}
        data-hover={hover?.p.id === p.id || undefined}
        data-ring={p.ring ? "party" : undefined}
        style={{ fill: p.fill, ...(p.ring ? { stroke: p.ring } : {}) }}
      />
    );
  };
  const k = Math.sqrt(zoom.k);

  /** 정당 이름(로고) 한 자리. (x, y)가 아래쪽 가운데 */
  const markerName = (m: VoteMapMarker, x: number, y: number) =>
    m.party?.logo ? (
      <g>
        <title>{m.label}</title>
        <rect
          x={x - MARKER_LOGO_W / 2 / k}
          y={y - MARKER_LOGO_H / k}
          width={MARKER_LOGO_W / k}
          height={(MARKER_LOGO_H + 2) / k}
          className={styles.markerLogoBg}
        />
        <image
          href={m.party.logo}
          x={x - MARKER_LOGO_W / 2 / k}
          y={y - MARKER_LOGO_H / k + 1 / k}
          width={MARKER_LOGO_W / k}
          height={MARKER_LOGO_H / k}
          preserveAspectRatio="xMidYMid meet"
        />
      </g>
    ) : (
      <text x={x} y={y} textAnchor="middle" className={styles.markerLabel} style={{ fontSize: 12 / k }}>
        {m.label}
      </text>
    );

  const ticks = [-1, -0.5, 0, 0.5, 1];
  const tick = (t: number) => (t === 0 ? "0" : t.toFixed(1));

  const frame1 = (
    <>
      {/* 축: −1 ~ 1, 0에 눈금 */}
      <line x1={toPx(-1)} x2={toPx(1)} y1={H - bottom + 6} y2={H - bottom + 6} className={styles.axis} />
      {ticks.map((t) => (
        <g key={t}>
          <line x1={toPx(t)} x2={toPx(t)} y1={TOP - 4} y2={H - bottom + 10} className={t === 0 ? styles.zero : styles.grid} />
          <text x={toPx(t)} y={H - bottom + 24} textAnchor="middle" className={styles.axisLabel} style={{ fontSize: 11 / k }}>
            {tick(t)}
          </text>
        </g>
      ))}
      {cut && (
        <g className={styles.cutGroup}>
          <line x1={toPx(cut.x)} x2={toPx(cut.x)} y1={TOP - 8} y2={H - 2} className={styles.cut} />
          <text x={toPx(cut.x) - 6} y={H - 6} textAnchor="end" className={styles.cutLabel} style={{ fontSize: 12 / k }}>
            ← {cut.yeaLeft ? "찬성" : "반대"} 예측
          </text>
          <text x={toPx(cut.x) + 6} y={H - 6} className={styles.cutLabel} style={{ fontSize: 12 / k }}>
            {cut.yeaLeft ? "반대" : "찬성"} 예측 →
          </text>
        </g>
      )}
    </>
  );

  const frame2 = (
    <>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={g.x(t)} x2={g.x(t)} y1={g.y(1)} y2={g.y(-1)} className={t === 0 ? styles.zero : styles.grid} />
          <line x1={g.x(-1)} x2={g.x(1)} y1={g.y(t)} y2={g.y(t)} className={t === 0 ? styles.zero : styles.grid} />
          <text x={g.x(t)} y={g.y(-1) + 18} textAnchor="middle" className={styles.axisLabel} style={{ fontSize: 11 / k }}>
            {tick(t)}
          </text>
          <text x={g.x(-1) - 8} y={g.y(t) + 4} textAnchor="end" className={styles.axisLabel} style={{ fontSize: 11 / k }}>
            {tick(t)}
          </text>
        </g>
      ))}
      <circle cx={g.x(0)} cy={g.y(0)} r={g.s / 2} className={styles.frame} />
      <text x={g.x(1)} y={g.y(-1) + 36} textAnchor="end" className={styles.axisTitle} style={{ fontSize: 11 / k }}>
        1차원 →
      </text>
      <text x={4} y={g.y(1) - 12} className={styles.axisTitle} style={{ fontSize: 11 / k }}>
        ↑ 2차원
      </text>
      {cut2 && <Cut2View c={cut2} k={k} g={g} part="line" />}
    </>
  );

  const markers1 = markers.map((m) => {
    const row = markerRows.get(m.label) ?? 0;
    return (
      <g key={`${m.label}-${m.party?.logo ?? ""}`} className={styles.marker}>
        <line x1={toPx(m.x)} x2={toPx(m.x)} y1={TOP - 6} y2={H - bottom + 6} style={{ stroke: m.color }} />
        {markerName(m, toPx(m.x), TOP - 10 - row * 18)}
      </g>
    );
  });

  // 2차원 정당 중앙값: 정당 색 십자와 그 위 로고. 십자는 점 위에, 로고는 맨 위에 그린다
  const markers2 = markers.map((m) => {
    const x = g.x(m.x);
    const y = g.y(m.y ?? 0);
    const s = 7 / k;
    return (
      <g key={`${m.label}-${m.party?.logo ?? ""}`} className={styles.marker}>
        <path d={`M${x - s},${y}H${x + s}M${x},${y - s}V${y + s}`} style={{ stroke: m.color }} />
        {markerName(m, x, y - 10 / k)}
      </g>
    );
  });

  return (
    <figure className={styles.figure}>
      <div className={styles.toolbar}>
        {options && <MapOptionsControl options={options} />}
        {searchable && (
          <input
            className={styles.search}
            type="search"
            placeholder="의원 이름으로 찾기"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="지도에서 의원 찾기"
          />
        )}
        {matches && <span className={styles.count}>{matches.size}명</span>}
        <div className={styles.zoom}>
          <button type="button" onClick={() => zoomBy(1.6)} aria-label="확대">
            +
          </button>
          <button type="button" onClick={() => zoomBy(1 / 1.6)} aria-label="축소" disabled={zoom.k === 1}>
            −
          </button>
          {zoom.k > 1 && (
            <button type="button" onClick={() => setZoom(reset)}>
              원래대로
            </button>
          )}
        </div>
      </div>

      <div ref={plotRef} className={styles.plot} data-dims={d2 ? 2 : 1}>
        <svg
          ref={svgRef}
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          className={styles.svg}
          data-zoomed={zoom.k > 1 || undefined}
          style={{ aspectRatio: `${PW} / ${H}` }}
          role="img"
          aria-label={label}
          aria-describedby={tableId}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onPointerDown={onDown}
          onPointerUp={onUp}
        >
          {d2 ? frame2 : frame1}

          {points.filter((p) => !top(p)).map(dot)}

          {d2 ? markers2 : markers1}

          {/* 강조 점은 정당 중앙값 위에 그린다 */}
          {points.filter(top).map(dot)}

          {/* 분할선 이름은 점에 가리지 않게 점 위에 그린다 */}
          {d2 && cut2 && <Cut2View c={cut2} k={k} g={g} part="labels" />}

          {labeled.map((p) => {
            const { cx, cy } = pos(p);
            return (
              <text key={p.id} x={cx + 8} y={cy - 8} className={styles.nameLabel} style={{ fontSize: 12 / k }}>
                {p.name}
              </text>
            );
          })}
        </svg>

        {hover && (
          <div className={styles.tooltip} style={{ left: hover.left, top: hover.top }} role="tooltip">
            <strong>{hover.p.name}</strong>
            <span>
              <PointDetail p={hover.p} />
            </span>
            <span className={styles.coord}>
              1차원 {hover.p.x.toFixed(2)}
              {d2 && hover.p.y != null && <> · 2차원 {hover.p.y.toFixed(2)}</>}
            </span>
          </div>
        )}
      </div>

      <figcaption>
        <ul className={styles.legend}>
          {legend.map((l) => (
            <li key={l.label}>
              <i style={{ background: l.fill }} aria-hidden />
              {l.party ? (
                <>
                  <PartyMark name={l.party.name} logo={l.party.logo} color={l.party.color} size="xs" />
                  {l.note && <span className="tabular-nums">{l.note}</span>}
                </>
              ) : (
                l.label
              )}
            </li>
          ))}
          {markers.length > 0 && (
            <li>
              <b aria-hidden>{d2 ? "+" : "|"}</b>정당 중앙값
            </li>
          )}
          <li>
            <InfoTip title="지도 읽는 법">
              {note}
              {note ? " " : ""}
              {d2
                ? "가로(1차원)와 세로(2차원) 위치 모두 좌표예요. 2차원은 1차원이 설명하지 못한 차이를 잡는 축인데, 1차원보다 설명해 주는 몫이 훨씬 작고 계산 가정(집단 불참을 어떻게 볼지 등)을 조금만 바꿔도 크게 달라질 수 있어요. 정당 중앙값은 가로·세로를 따로 잰 가운데 값이에요."
                : "같은 좌표의 의원이 많으면 옆 칸으로 넘겨 쌓아서, 점이 실제보다 조금 넓게 퍼져 보여요. 정확한 값은 점에 마우스를 올리거나 표에서 볼 수 있어요."}
              {options?.boycottNay && " 이 지도는 정당 집단 불참을 반대표로 넣어 다시 계산했어요. 기본 지도는 집단 불참을 계산에서 빼요."}
            </InfoTip>
          </li>
        </ul>
        {aside && <div className={styles.note}>{aside}</div>}
      </figcaption>

      <details className={styles.table} id={tableId}>
        <summary>표로 보기 ({points.length}명)</summary>
        <Scroller axis="y" maxHeight={420} label="의원별 좌표 표">
          <table>
            <thead>
              <tr>
                <th>의원</th>
                <th>구분</th>
                <th>1차원</th>
                {d2 && <th>2차원</th>}
              </tr>
            </thead>
            <tbody>
              {[...points]
                .sort((a, b) => a.x - b.x)
                .map((p) => (
                  <tr key={p.id}>
                    <td>
                      <a href={p.href}>{p.name}</a>
                    </td>
                    <td>
                      <PointDetail p={p} />
                    </td>
                    <td className="tabular-nums">{p.x.toFixed(3)}</td>
                    {d2 && <td className="tabular-nums">{p.y?.toFixed(3) ?? "–"}</td>}
                  </tr>
                ))}
            </tbody>
          </table>
        </Scroller>
      </details>
    </figure>
  );
}

/** 2차원 분할선과 양쪽 예측 이름. 이름은 선 가운데에서 양쪽으로 조금 떨어뜨린다 */
function Cut2View({ c, k, g, part }: { c: VoteMapCut2; k: number; g: Geo2; part: "line" | "labels" }) {
  const [ax, ay] = [g.x(c.a[0]), g.y(c.a[1])];
  const [bx, by] = [g.x(c.b[0]), g.y(c.b[1])];
  // 화면 좌표에서 찬성 쪽 방향 (세로축은 뒤집힘)
  const ux = c.yea[0];
  const uy = -c.yea[1];
  // 이름은 선의 위쪽 끝 가까이에 둔다(가운데는 점이 몰려 있어서)
  const [tx, ty] = ay < by ? [ax, ay] : [bx, by];
  const [ox, oy] = [ax + bx - tx, ay + by - ty];
  const px = tx + (ox - tx) * 0.12;
  const py = ty + (oy - ty) * 0.12;
  const off = 40 / k;
  if (part === "line")
    return (
      <g className={styles.cutGroup}>
        <line x1={ax} y1={ay} x2={bx} y2={by} className={styles.cut} />
      </g>
    );
  return (
    <g className={styles.cutGroup}>
      <text x={px + ux * off} y={py + uy * off + 4} textAnchor="middle" className={styles.cutLabel} style={{ fontSize: 12 / k }}>
        찬성 예측
      </text>
      <text x={px - ux * off} y={py - uy * off + 4} textAnchor="middle" className={styles.cutLabel} style={{ fontSize: 12 / k }}>
        반대 예측
      </text>
    </g>
  );
}

/** 정당 로고 + 나머지 설명 */
export function PointDetail({ p }: { p: Pick<VoteMapPoint, "party" | "detail"> }) {
  if (!p.party) return <>{p.detail}</>;
  return (
    <>
      <PartyMark name={p.party.name} logo={p.party.logo} color={p.party.color} size="xs" />
      {p.detail && <> · {p.detail}</>}
    </>
  );
}
