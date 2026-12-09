import type { BillDetail } from "@/lib/bill/queries";
import type { CommitteeDetail } from "@/lib/committee/queries";
import { pct } from "@/lib/format";
import type { MemberProfile, PartyDetail, RollCallDetail } from "@/lib/queries";
import { absoluteUrl, clip, SITE_URL } from "@/lib/seo/site";

/**
 * 상세 페이지의 메타 설명과 구조화 데이터(schema.org).
 * 문장은 라이팅 원칙(docs/writing-principles.md)을 따른다: 해요체, 기록에 있는 사실과 숫자만.
 */

const n = (v: number) => v.toLocaleString("ko-KR");

/** 마지막 글자에 받침이 있으면 "이에요", 없으면 "예요" (한글이 아니면 받침 없는 것으로 본다) */
export function ieyo(word: string): string {
  const last = word.trim().replace(/[」』)\]]+$/, "").slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 !== 0 ? `${word}이에요` : `${word}예요`;
}

/** 문장 안 날짜: 2026-11-20 → 2026년 11월 20일 (라이팅 원칙 3.4) */
export function krDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}
const ASSEMBLY = { "@type": "GovernmentOrganization", name: "대한민국 국회", url: "https://www.assembly.go.kr" };

// ---------- 의원 ----------

export function memberDescription(m: MemberProfile): string {
  const t = m.terms[0];
  const ages = m.terms.map((x) => `${x.age}대`).join("·");
  const head = `${m.name} 국회의원(${ages}${t?.district ? `, ${t.district}` : ""})의 본회의 표결 기록이에요.`;
  const voted = t ? t.yea + t.nay + t.abstain : 0;
  const stat = t && t.total > 0 ? ` ${t.age}대 표결 ${n(t.total)}건 중 ${n(voted)}건에 참여했어요(${pct(t.participation)}).` : "";
  return clip(`${head}${stat} 찬성·반대·기권·불참과 정당 이탈률을 볼 수 있어요.`);
}

export function memberLd(m: MemberProfile) {
  const url = absoluteUrl(`/members/${m.monaCd}`);
  return {
    "@type": "Person",
    "@id": `${url}#person`,
    name: m.name,
    alternateName: [m.nameHanja, m.nameEn].filter(Boolean),
    url,
    ...(m.photo ? { image: absoluteUrl(m.photo) } : {}),
    // 화면에는 태어난 해만 보여 주므로 해만 적는다
    ...(m.birthDate ? { birthDate: m.birthDate.slice(0, 4) } : {}),
    jobTitle: "국회의원",
    nationality: { "@type": "Country", name: "대한민국" },
    memberOf: [
      ...m.terms.map((t) => ({
        "@type": "OrganizationRole",
        roleName: `${t.age}대 국회의원${t.district ? ` (${t.district})` : ""}`,
        ...(t.termStart ? { startDate: t.termStart } : {}),
        ...(t.termEnd ? { endDate: t.termEnd } : {}),
        memberOf: ASSEMBLY,
      })),
      ...m.memberships.map((p) => ({
        "@type": "OrganizationRole",
        roleName: "소속 의원",
        startDate: p.start,
        ...(p.end ? { endDate: p.end } : {}),
        memberOf: { "@type": "PoliticalParty", name: p.partyName, url: absoluteUrl(`/parties/${p.partyId}`) },
      })),
    ],
    sameAs: m.links.map((l) => l.url),
  };
}

// ---------- 표결 ----------

export function voteTitle(d: RollCallDetail): string {
  return `${d.billName} 본회의 표결`;
}

export function voteDescription(d: RollCallDetail): string {
  const counts =
    d.apiYea !== null && d.apiNay !== null && d.apiAbstain !== null
      ? ` 찬성 ${n(d.apiYea)}표, 반대 ${n(d.apiNay)}표, 기권 ${n(d.apiAbstain)}표였어요.`
      : "";
  const result = d.result ? ` 결과는 ${ieyo(d.result)}.` : "";
  return clip(
    `${krDate(d.date)} ${d.age}대 국회 본회의에서 표결한 ${ieyo(`「${d.billName}」`)}.${result}${counts} 의원별·정당별 표결을 볼 수 있어요.`,
  );
}

// ---------- 의안 ----------

export function billDescription(d: BillDetail): string {
  const who = d.proposer ? `${d.proposer} 제안` : "";
  const when = d.proposedAt ? krDate(d.proposedAt) : "";
  const meta = [who, when].filter(Boolean).join(", ");
  const head = `${d.age}대 국회 의안 「${d.billName}」${meta ? `(${meta})` : ""}의 처리 경과예요.`;
  const status = d.pending ? " 위원회에 계류 중이에요." : d.finalResult || d.result ? ` 결과는 ${ieyo((d.finalResult ?? d.result)!)}.` : "";
  const summary = d.summary ? ` ${d.summary}` : "";
  return clip(`${head}${status}${summary}`);
}

export function billLd(d: BillDetail) {
  const url = absoluteUrl(`/bills/${d.billId}`);
  return {
    "@type": "Legislation",
    "@id": `${url}#legislation`,
    name: d.billName,
    url,
    ...(d.billNo ? { legislationIdentifier: d.billNo } : {}),
    ...(d.proposedAt ? { legislationDate: d.proposedAt } : {}),
    ...(d.kind ? { legislationType: d.kind } : {}),
    ...(d.summary ? { abstract: clip(d.summary, 500) } : {}),
    legislationJurisdiction: { "@type": "Country", name: "대한민국" },
    legislationPassedBy: ASSEMBLY,
    ...(d.detailUrl ? { sameAs: [d.detailUrl] } : {}),
  };
}

/** 표결 페이지가 다루는 의안 (의안 페이지와 같은 @id) */
export function voteBillLd(d: RollCallDetail) {
  const url = absoluteUrl(`/bills/${d.billId}`);
  return {
    "@type": "Legislation",
    "@id": `${url}#legislation`,
    name: d.billName,
    url,
    ...(d.billNo ? { legislationIdentifier: d.billNo } : {}),
  };
}

// ---------- 정당 ----------

export function partyDescription(d: PartyDetail): string {
  const latest = d.ages[0];
  const stat = latest
    ? ` ${latest.age}대에는 의원 ${n(latest.members)}명(누적)이 표결 ${n(latest.rollCalls)}건에 참여했어요.`
    : "";
  return clip(`${d.party.name}의 국회 본회의 표결 기록이에요.${stat} 정당 결집도, 정당 간 일치율, 소속 의원을 볼 수 있어요.`);
}

export function partyLd(d: PartyDetail) {
  const url = absoluteUrl(`/parties/${d.party.id}`);
  return {
    "@type": "PoliticalParty",
    "@id": `${url}#party`,
    name: d.party.name,
    url,
    ...(d.party.logo ? { logo: absoluteUrl(d.party.logo) } : {}),
  };
}

// ---------- 위원회 ----------

export function committeeDescription(d: CommitteeDetail): string {
  return clip(
    `${d.age}대 국회 ${d.name}의 위원 ${n(d.members.length)}명과 안건이에요. 계류 중인 안건 ${n(d.pendingTotal)}건, 처리한 안건 ${n(d.processedTotal)}건을 볼 수 있어요.`,
  );
}

export function committeeLd(d: CommitteeDetail) {
  const url = absoluteUrl(`/committees/${d.id}`);
  return {
    "@type": "GovernmentOrganization",
    "@id": `${url}#committee`,
    name: d.name,
    url,
    parentOrganization: ASSEMBLY,
  };
}

// ---------- 글 ----------

export function articleLd(p: {
  path: string;
  title: string;
  summary: string;
  date: string;
  modified?: string;
  authors: string[];
  type?: "Article" | "NewsArticle";
}) {
  const url = absoluteUrl(p.path);
  return {
    "@type": p.type ?? "Article",
    "@id": `${url}#article`,
    headline: p.title,
    description: p.summary,
    url,
    mainEntityOfPage: url,
    datePublished: p.date,
    dateModified: p.modified ?? p.date,
    inLanguage: "ko-KR",
    image: absoluteUrl("/opengraph-image"),
    author: p.authors.map((name) =>
      name === "ViewPoint" ? { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name } : { "@type": "Person", name },
    ),
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}
