import Link from "next/link";
import { PointDetail, VoteMap, type VoteMapLegendItem, type VoteMapPoint } from "@/components/charts/VoteMap";
import { CHOICE_LABEL } from "@/lib/format";
import { cutAtEdge, cutAtEdge2, cutView, cutView2, predictsYea, predictsYea2 } from "@/lib/map/cutline";
import { mapHref } from "@/lib/map/view";
import { getCutline, getVoteMap, type Choice, type MapOptions, type MemberVote } from "@/lib/queries";
import styles from "./MapParts.module.scss";

const FILL: Record<Choice | "boycott", string> = {
  yea: "var(--vp-vote-yea)",
  nay: "var(--vp-vote-nay)",
  abstain: "var(--vp-vote-abstain)",
  absent: "var(--vp-vote-absent)",
  boycott: "var(--vp-vote-boycott)",
};

/**
 * 표결 상세의 표결 지도. 점 색은 이 표결에서의 선택, 고리는 표결 당시 정당 색.
 * 모형에 쓰인 표결이면 분할점을 긋고, 분할점 예측과 다르게 투표한 의원을 강조한다.
 */
export async function RollCallMap({
  rollCallId,
  age,
  members,
  options,
}: {
  rollCallId: number;
  age: number;
  members: MemberVote[];
  options: MapOptions;
}) {
  const [map, cut] = await Promise.all([getVoteMap(age, options), getCutline(rollCallId, age, options)]);
  if (!map) return null;
  const d2 = options.dims === 2;
  const c2 = cut ? { ...cut, wr: map.model.wr } : null;
  const predicts = (x: number, y: number | null) => (d2 ? predictsYea2(c2!, x, y ?? 0) : predictsYea(cut!, x));
  const atEdge = cut ? (d2 ? cutAtEdge2(c2!) : cutAtEdge(cut)) : false;
  const vote = new Map(members.map((m) => [m.monaCd, m]));

  const points: VoteMapPoint[] = [];
  const present = new Set<Choice | "boycott">();
  for (const p of map.points) {
    const v = vote.get(p.monaCd);
    if (!v) continue; // 이 표결 때 의원이 아니었음
    const key = v.boycott ? "boycott" : v.choice;
    present.add(key);
    // 집단 불참을 반대로 본 모형에서는 집단 불참도 반대 표로 견준다(모형의 정분류 집계와 같은 기준)
    const counted = v.boycott && options.boycottNay ? "nay" : v.choice;
    const flagged = !!cut && (counted === "yea" || counted === "nay") && predicts(p.x, p.y) !== (counted === "yea");
    points.push({
      id: p.monaCd,
      name: p.name,
      party: { name: v.partyName, color: v.color, logo: v.logo },
      detail: `${v.boycott ? "집단 불참" : CHOICE_LABEL[v.choice]}${flagged ? " · 예측과 다름" : ""}`,
      href: `/members/${p.monaCd}?age=${age}`,
      x: p.x,
      y: p.y,
      fill: FILL[key],
      ring: v.color,
      flagged,
    });
  }
  const flagged = points.filter((p) => p.flagged);
  const legend: VoteMapLegendItem[] = (["yea", "nay", "abstain", "absent", "boycott"] as const)
    .filter((k) => present.has(k))
    .map((k) => ({ label: k === "boycott" ? "집단 불참" : CHOICE_LABEL[k], fill: FILL[k] }));

  return (
    <div className={styles.block}>
      <VoteMap
        label="표결 지도: 이 표결에서 의원별 선택"
        points={points}
        legend={legend}
        cut={cut && !d2 ? cutView(cut) : null}
        cut2={c2 && d2 ? cutView2(c2) : null}
        options={options}
        note={`점 색은 이 표결에서의 선택, 테두리는 표결 당시 정당 색이에요. 좌표는 ${age}대 전체 표결로 계산했어요.`}
        aside={<Link href={mapHref(age, options)}>전체 표결 지도</Link>}
      />
      {cut ? (
        <div className={styles.cutInfo}>
          <p>
            {atEdge ? (
              <>모형은 이 표결에서 모든 의원이 같은 쪽에 투표한다고 예측했어요({d2 ? "분할선" : "분할점"}이 지도 끝에 있음). </>
            ) : d2 ? (
              <>가로지르는 선(분할선)은 이 표결에서 찬성과 반대가 나뉜다고 모형이 추정한 위치예요. </>
            ) : (
              <>세로선(분할점)은 이 표결에서 찬성과 반대가 나뉜다고 모형이 추정한 위치예요. </>
            )}
            찬반 투표 의원{options.boycottNay && "(집단 불참은 반대로 셈)"}의{" "}
            <strong>{((cut.correct / (cut.correct + cut.wrong)) * 100).toFixed(1)}%</strong>가 예측한 쪽에 투표했어요
            {cut.pre !== null && <> (PRE {cut.pre.toFixed(2)})</>}.
          </p>
          {flagged.length > 0 && (
            <>
              <h3>예측과 다르게 투표한 의원 {flagged.length}명</h3>
              <ul className={styles.flagged}>
                {flagged.map((p) => (
                  <li key={p.id}>
                    <Link href={p.href}>{p.name}</Link>{" "}
                    <span>
                      <PointDetail p={{ party: p.party, detail: p.detail.replace(" · 예측과 다름", "") }} />
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : (
        <p className={styles.cutInfo}>
          만장일치에 가까운 표결이라(소수 의견 2.5% 미만) 지도 계산에 쓰지 않았고, 분할점도 그리지 않았어요. 본회의 표결 대부분이 그래요.
        </p>
      )}
    </div>
  );
}
