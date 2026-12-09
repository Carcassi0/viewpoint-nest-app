import Link from "next/link";
import { VoteMap } from "@/components/charts/VoteMap";
import { mapHref, MUTED_FILL, partyMedians } from "@/lib/map/view";
import { getVoteMap, type MapOptions } from "@/lib/queries";

/**
 * 정당·의원 상세의 표결 지도. 강조할 의원만 정당 색으로, 나머지는 회색으로 그린다.
 * - 정당: 그 대수에 이 정당 소속이었던 적이 있는 의원
 * - 의원: 이 의원(크게, 이름 표시)과 같은 당(마지막 소속) 의원
 */
export async function ContextMap({
  age,
  options,
  mode,
}: {
  age: number;
  options: MapOptions;
  mode: { kind: "party"; partyName: string; memberIds: string[] } | { kind: "member"; monaCd: string };
}) {
  const map = await getVoteMap(age, options);
  if (!map) return null;
  const self = mode.kind === "member" ? map.points.find((p) => p.monaCd === mode.monaCd) : undefined;
  if (mode.kind === "member" && !self) {
    return <p>찬반을 누른 표결이 20건이 안 돼서 {age}대 표결 지도에는 없어요.</p>;
  }
  const inParty = mode.kind === "party" ? new Set(mode.memberIds) : null;
  const highlighted = (id: string, partyId: number | null) => (inParty ? inParty.has(id) : partyId !== null && partyId === self!.partyId);

  const medians = partyMedians(map.points);
  const focusParty = mode.kind === "party" ? mode.partyName : self!.partyName;

  return (
    <VoteMap
      label={mode.kind === "party" ? `${mode.partyName} 의원의 표결 지도 위치` : `${self!.name} 의원의 표결 지도 위치`}
      points={map.points.map((p) => {
        const on = highlighted(p.monaCd, p.partyId);
        const isSelf = mode.kind === "member" && p.monaCd === mode.monaCd;
        return {
          id: p.monaCd,
          name: p.name,
          party: { name: p.partyName, color: p.color, logo: p.logo },
          detail: "",
          href: `/members/${p.monaCd}?age=${age}`,
          x: p.x,
          y: p.y,
          fill: on || isSelf ? p.color : MUTED_FILL,
          tone: isSelf ? "focus" : on ? "normal" : "muted",
          flagged: isSelf,
        };
      })}
      legend={[
        {
          label: mode.kind === "party" ? `${mode.partyName} (${age}대 중 소속)` : `${focusParty} (마지막 소속)`,
          fill: medians.find((m) => m.label === focusParty)?.color ?? MUTED_FILL,
          party:
            medians.find((m) => m.label === focusParty)?.party ??
            (self ? { name: self.partyName, color: self.color, logo: self.logo } : undefined),
          note: mode.kind === "party" ? `(${age}대 중 소속)` : "(마지막 소속)",
        },
        { label: "다른 의원", fill: MUTED_FILL },
      ]}
      markers={medians}
      options={options}
      labelIds={mode.kind === "member" ? [mode.monaCd] : []}
      note={`좌표는 ${age}대 본회의 표결로 계산해서 다른 대수와 비교할 수 없어요.`}
      aside={<Link href={mapHref(age, options)}>전체 표결 지도</Link>}
    />
  );
}
