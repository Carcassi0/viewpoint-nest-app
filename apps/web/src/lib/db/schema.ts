import type { MemberLink } from "../member/links";
import {
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/** 국회 대수 (20, 21, 22 ...) */
export const assemblies = pgTable("assemblies", {
  age: smallint("age").primaryKey(),
  unitCd: text("unit_cd").notNull(), // 열린국회정보 대별코드, 예: 100022
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
});

/** 의원. 열린국회정보 MONA_CD로 식별한다(동명이인 있음). */
export const members = pgTable("members", {
  monaCd: text("mona_cd").primaryKey(),
  name: text("name").notNull(),
  nameHanja: text("name_hanja"),
  nameEn: text("name_en"),
  birthDate: date("birth_date"),
  sex: text("sex"),
  /** 국회의원 정보 통합 API(ALLNAMEMBER)의 NAAS_PIC 원본 주소. 의원별 가장 최근 공식 사진 */
  photoUrl: text("photo_url"),
  /** 내려받아 줄인 사진 경로(public 기준, 예: /member-photos/XXXX.webp). 화면은 이것만 쓴다 */
  photo: text("photo"),
  /** 외부 소통 경로(블로그·X 등). 현직 의원만 제공된다 */
  links: jsonb("links").$type<MemberLink[]>(),
});

export const parties = pgTable("parties", {
  id: serial("id").primaryKey(),
  /** 같은 이름의 다른 정당을 구분하는 키 (예: 국민의당2016, 국민의당2020). 위키백과 정당 템플릿 이름을 따른다. */
  key: text("key").notNull().unique(),
  name: text("name").notNull(), // 표시 이름 (예: 국민의당)
  shortName: text("short_name"),
  color: text("color"), // 정당 대표색 hex. 화면에서 대비 보정 후 사용
  /** 로고 파일 경로(public 기준, 예: /party-logos/ppp.svg). 출처는 data/party/logos.json */
  logo: text("logo"),
  founded: date("founded"),
  dissolved: date("dissolved"),
});

/** 합당·당명 변경·분당 같은 정당 단위 변화. 의원 개인의 당적 변동과 구분한다. */
export const partyLineage = pgTable(
  "party_lineage",
  {
    fromPartyId: integer("from_party_id")
      .notNull()
      .references(() => parties.id),
    toPartyId: integer("to_party_id")
      .notNull()
      .references(() => parties.id),
    date: date("date").notNull(),
    kind: text("kind").notNull(), // 합당 | 당명변경 | 분당
    sourceUrl: text("source_url"),
  },
  (t) => [primaryKey({ columns: [t.fromPartyId, t.toPartyId, t.date] })],
);

/** 대수별 의원 임기 정보 */
export const memberTerms = pgTable(
  "member_terms",
  {
    monaCd: text("mona_cd")
      .notNull()
      .references(() => members.monaCd),
    age: smallint("age")
      .notNull()
      .references(() => assemblies.age),
    district: text("district"),
    electType: text("elect_type"), // 지역구 | 비례대표
    electedPartyId: integer("elected_party_id").references(() => parties.id),
    reelection: text("reelection"), // 초선, 재선 ...
    termStart: date("term_start"),
    termEnd: date("term_end"),
  },
  (t) => [primaryKey({ columns: [t.monaCd, t.age] })],
);

/** 의원의 소속 정당 구간. 표결 당시 정당을 계산하는 기준. */
export const partyMemberships = pgTable(
  "party_memberships",
  {
    id: serial("id").primaryKey(),
    monaCd: text("mona_cd")
      .notNull()
      .references(() => members.monaCd),
    age: smallint("age")
      .notNull()
      .references(() => assemblies.age), // 어느 대수 임기의 구간인지 (재적재 시 대수 단위로 교체)
    partyId: integer("party_id")
      .notNull()
      .references(() => parties.id),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"), // null이면 현재까지
    source: text("source").notNull(), // elected | lineage | switch-file | ...
    sourceUrl: text("source_url"),
  },
  (t) => [index("party_memberships_member_idx").on(t.monaCd, t.startDate)],
);

export const bills = pgTable(
  "bills",
  {
    billId: text("bill_id").primaryKey(),
    age: smallint("age")
      .notNull()
      .references(() => assemblies.age),
    billNo: text("bill_no"),
    name: text("name").notNull(),
    kind: text("kind"), // 법률안, 예산안, 결의안 ...
    committee: text("committee"),
    proposer: text("proposer"),
    proposedAt: date("proposed_at"),
    procResult: text("proc_result"),
    detailUrl: text("detail_url"),
    // ---- 의안 상세(BILLINFODETAIL)·제안이유 및 주요내용(BPMBILLSUMMARY) ----
    /** 제안이유 및 주요내용 원문. 법률안·청원만 제공된다 */
    summary: text("summary"),
    proposerKind: text("proposer_kind"), // 의원, 정부, 위원장 ...
    committeeReferredAt: date("committee_referred_at"),
    committeePresentedAt: date("committee_presented_at"),
    committeeProcessedAt: date("committee_processed_at"),
    committeeResult: text("committee_result"),
    lawReferredAt: date("law_referred_at"), // 법사위 체계자구심사
    lawPresentedAt: date("law_presented_at"),
    lawProcessedAt: date("law_processed_at"),
    lawResult: text("law_result"),
    plenaryPresentedAt: date("plenary_presented_at"),
    plenaryResolvedAt: date("plenary_resolved_at"),
    plenaryConfName: text("plenary_conf_name"),
    plenaryResult: text("plenary_result"),
    govTransferredAt: date("gov_transferred_at"),
    promulgatedAt: date("promulgated_at"),
    promulgationNo: text("promulgation_no"),
    promulgatedLawName: text("promulgated_law_name"),
    /** 상세 수집 시각. null이면 아직 받지 않은 의안 */
    detailsFetchedAt: timestamp("details_fetched_at", { withTimezone: true }),
  },
  (t) => [index("bills_age_idx").on(t.age)],
);

/** 표결 한 건. 지금은 API가 의안당 1건만 주므로 kind='본회의'로 통일한다. */
export const rollCalls = pgTable(
  "roll_calls",
  {
    id: serial("id").primaryKey(),
    billId: text("bill_id")
      .notNull()
      .references(() => bills.billId),
    age: smallint("age")
      .notNull()
      .references(() => assemblies.age),
    kind: text("kind").notNull().default("본회의"),
    votedAt: timestamp("voted_at", { withTimezone: true }),
    procDate: date("proc_date"),
    sessionCd: integer("session_cd"),
    currentsCd: integer("currents_cd"),
    result: text("result"), // 원안가결 | 수정가결 | 부결
    memberTotal: integer("member_total"),
    voteTotal: integer("vote_total"),
    yea: integer("yea"),
    nay: integer("nay"),
    abstain: integer("abstain"),
    absent: integer("absent"),
  },
  (t) => [uniqueIndex("roll_calls_bill_kind_uq").on(t.billId, t.kind), index("roll_calls_age_date_idx").on(t.age, t.procDate)],
);

export const voteChoice = pgEnum("vote_choice", ["yea", "nay", "abstain", "absent"]);

export const votes = pgTable(
  "votes",
  {
    rollCallId: integer("roll_call_id")
      .notNull()
      .references(() => rollCalls.id, { onDelete: "cascade" }),
    monaCd: text("mona_cd")
      .notNull()
      .references(() => members.monaCd),
    choice: voteChoice("choice").notNull(),
    partyIdAtVote: integer("party_id_at_vote").references(() => parties.id),
    apiPartyName: text("api_party_name"), // API의 POLY_NM(현재 정당). 참고용
  },
  (t) => [primaryKey({ columns: [t.rollCallId, t.monaCd] }), index("votes_member_idx").on(t.monaCd)],
);

/** API 원본 응답. 파싱 규칙이 바뀌면 다시 호출하지 않고 재처리한다. */
export const rawResponses = pgTable(
  "raw_responses",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    service: text("service").notNull(),
    params: jsonb("params").notNull(),
    body: jsonb("body").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("raw_responses_service_idx").on(t.service, t.fetchedAt)],
);

// ---------- 지역구 찾기 (docs/plan-v2.md 3장, data/district/districts.json에서 적재) ----------

/** 선거구. district는 member_terms.district 표기. aliases: 같은 선거구의 다른 표기(시도 통합 전 이름 등) */
export const districts = pgTable(
  "districts",
  {
    age: smallint("age")
      .notNull()
      .references(() => assemblies.age),
    district: text("district").notNull(),
    /** 화면 표시용 이름 (예: 동두천시·양주시·연천군 갑) */
    label: text("label").notNull(),
    sido: text("sido").notNull(),
    aliases: text("aliases").array().notNull().default([]),
  },
  (t) => [primaryKey({ columns: [t.age, t.district] })],
);

/** 현재 행정동 (사용자가 고르는 목록) */
export const dongs = pgTable(
  "dongs",
  {
    code: text("code").primaryKey(), // admdongkor adm_cd
    sido: text("sido").notNull(),
    sigungu: text("sigungu").notNull(), // 일반구는 붙여 쓴다 (수원시장안구)
    emd: text("emd").notNull(),
  },
  (t) => [index("dongs_sido_sigungu_idx").on(t.sido, t.sigungu)],
);

/** 현재 행정동 → 대수별 선거구. 대부분 1행. share: 겹치는 면적 비율 */
export const dongDistricts = pgTable(
  "dong_districts",
  {
    code: text("code")
      .notNull()
      .references(() => dongs.code, { onDelete: "cascade" }),
    age: smallint("age").notNull(),
    district: text("district").notNull(),
    share: real("share").notNull(),
    /** 구역표가 이 읍면동을 나눠 적음 (예: 봉담읍 일부) */
    partial: boolean("partial").notNull().default(false),
    /** 옛 경계에 없던 땅이라 가장 가까운 선거구로 추정 */
    approx: boolean("approx").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.code, t.age, t.district] }), index("dong_districts_age_district_idx").on(t.age, t.district)],
);

// ---------- 표결 지도 (docs/plan-v2.md 4장, data/nominate/{age}/{variant}/에서 적재) ----------

/** 추정 모형. model_id 예: "wnom-22-base". is_public: 화면에 쓰는 모형(대수별 base) */
export const models = pgTable("models", {
  modelId: text("model_id").primaryKey(),
  kind: text("kind").notNull(), // wnominate
  age: smallint("age")
    .notNull()
    .references(() => assemblies.age),
  variant: text("variant").notNull(), // base | boycott_nay | lop05
  params: jsonb("params").notNull(),
  fit: jsonb("fit").notNull(),
  isPublic: boolean("is_public").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

/** 의원 좌표. 추정에서 빠진 의원(유효 표 20건 미만)은 dim1이 null */
export const idealPoints = pgTable(
  "ideal_points",
  {
    modelId: text("model_id")
      .notNull()
      .references(() => models.modelId, { onDelete: "cascade" }),
    monaCd: text("mona_cd")
      .notNull()
      .references(() => members.monaCd),
    dim1: real("dim1"),
    dim2: real("dim2"),
    se1: real("se1"),
    se2: real("se2"),
    nVotes: integer("n_votes").notNull(),
  },
  (t) => [primaryKey({ columns: [t.modelId, t.monaCd] })],
);

/** 표결 모수. 모형에서 빠진 표결(소수 의견 기준 미달)은 행이 없다 */
export const rollCallCutlines = pgTable(
  "roll_call_cutlines",
  {
    modelId: text("model_id")
      .notNull()
      .references(() => models.modelId, { onDelete: "cascade" }),
    rollCallId: integer("roll_call_id")
      .notNull()
      .references(() => rollCalls.id, { onDelete: "cascade" }),
    midpoint1: real("midpoint1").notNull(),
    spread1: real("spread1").notNull(),
    midpoint2: real("midpoint2").notNull(),
    spread2: real("spread2").notNull(),
    pre: real("pre"),
    correct: integer("correct").notNull(),
    wrong: integer("wrong").notNull(),
  },
  (t) => [primaryKey({ columns: [t.modelId, t.rollCallId] }), index("roll_call_cutlines_rc_idx").on(t.rollCallId)],
);

// ---------- 위원회 ----------

/**
 * 위원회. 열린국회정보 위원회 현황(nxrvzonlafugpqjuh)의 HR_DEPT_CD로 식별한다.
 * API는 지금 구성만 주므로 수집할 때마다 통째로 바꾼다(지금은 상임위원회만 싣는다).
 */
export const committees = pgTable("committees", {
  committeeId: text("committee_id").primaryKey(),
  age: smallint("age")
    .notNull()
    .references(() => assemblies.age),
  name: text("name").notNull(),
  kind: text("kind").notNull(), // 상임위원회
  /** API에 나온 차례(국회 공식 순서) */
  sort: integer("sort").notNull(),
  seatsLimit: integer("seats_limit"),
  seatsCurrent: integer("seats_current"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});

/** 위원회 위원 명단(nktulghcadyhmiqxi). 지금 구성 */
export const committeeMembers = pgTable(
  "committee_members",
  {
    committeeId: text("committee_id")
      .notNull()
      .references(() => committees.committeeId, { onDelete: "cascade" }),
    monaCd: text("mona_cd").notNull(),
    name: text("name").notNull(),
    role: text("role").notNull(), // 위원장 | 간사 | 위원
    /** 명단에 적힌 정당 이름. 의원 정보가 아직 없을 때만 쓴다 */
    partyName: text("party_name"),
  },
  (t) => [primaryKey({ columns: [t.committeeId, t.monaCd] }), index("committee_members_mona_idx").on(t.monaCd)],
);

/**
 * 위원회 의안: 계류의안(nwbqublzajtcqpdae)과 처리의안(nzpltgfqabtcpsmai).
 * 본회의 표결이 있는 의안만 담는 bills와 따로 둔다. committee_id는 의안의 지금 소관위원회이며,
 * 이름이 바뀌기 전 위원회의 코드일 수도 있다.
 */
export const committeeBills = pgTable(
  "committee_bills",
  {
    billId: text("bill_id").primaryKey(),
    age: smallint("age")
      .notNull()
      .references(() => assemblies.age),
    billNo: text("bill_no"),
    name: text("name").notNull(),
    proposer: text("proposer"),
    proposerKind: text("proposer_kind"),
    proposedAt: date("proposed_at"),
    committeeId: text("committee_id"),
    committeeName: text("committee_name"),
    /** pending: 계류 중, processed: 처리됨 */
    status: text("status").notNull(),
    referredAt: date("referred_at"),
    committeeProcessedAt: date("committee_processed_at"),
    committeeResult: text("committee_result"),
    processedAt: date("processed_at"),
    result: text("result"),
    detailUrl: text("detail_url"),
  },
  (t) => [index("committee_bills_committee_idx").on(t.committeeId, t.status)],
);

/**
 * 본회의 표결이 없는 의안의 상세(BILLINFODETAIL)와 제안이유 및 주요내용(BPMBILLSUMMARY).
 * 표결이 있는 의안은 bills에 같은 값이 있다. committee_bills를 다시 받아도 남도록 따로 둔다.
 */
export const billDetails = pgTable("bill_details", {
  billId: text("bill_id").primaryKey(),
  kind: text("kind"),
  summary: text("summary"),
  proposer: text("proposer"),
  proposerKind: text("proposer_kind"),
  proposedAt: date("proposed_at"),
  committee: text("committee"),
  committeeReferredAt: date("committee_referred_at"),
  committeePresentedAt: date("committee_presented_at"),
  committeeProcessedAt: date("committee_processed_at"),
  committeeResult: text("committee_result"),
  lawReferredAt: date("law_referred_at"),
  lawPresentedAt: date("law_presented_at"),
  lawProcessedAt: date("law_processed_at"),
  lawResult: text("law_result"),
  plenaryPresentedAt: date("plenary_presented_at"),
  plenaryResolvedAt: date("plenary_resolved_at"),
  plenaryConfName: text("plenary_conf_name"),
  plenaryResult: text("plenary_result"),
  govTransferredAt: date("gov_transferred_at"),
  promulgatedAt: date("promulgated_at"),
  promulgationNo: text("promulgation_no"),
  promulgatedLawName: text("promulgated_law_name"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});
