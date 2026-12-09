# ViewPoint 구현 계획 (v1, 2026-12-02)

한국판 Voteview. 국회 본회의 표결을 의원·법안·정당 단위로 탐색하는 웹 서비스.
이념 지도(NOMINATE 등)는 이번 범위에서 제외하되, 나중에 붙일 수 있도록 데이터 모델은 미리 맞춰 둔다.

## 0. 확정된 결정

| 항목 | 결정 |
| --- | --- |
| 수집 범위 | 20대 ~ 22대 국회 본회의 표결 |
| MVP 화면 | 의원 목록·상세, 표결(법안) 목록·상세, 정당 페이지 |
| 화면 대상 | 데스크톱과 모바일 모두. SEED의 mobile-first 성격을 따르되 데스크톱에서 표 중심 화면 제공 |
| 배포 | 미정. 로컬 Docker Postgres로 시작하고, 수집기는 배포 환경과 무관한 CLI로 만든다 |
| 스택 | Next.js(App Router, TypeScript), PostgreSQL, SCSS Modules, SEED Design |
| UI 정책 | SEED 컴포넌트를 기본으로 쓰고, 없거나 맞지 않을 때만 커스텀 컴포넌트를 만든다 |
| 테마 | 라이트 모드만. 흰 배경 + 브랜드 색 #2ba6ff, Wanted Sans |
| 헤더 | 로고를 가운데, 그 아래에 메뉴(표결·의원·정당) |

## 1. 데이터 소스

### 1.1 열린국회정보 Open API

- 형식: `https://open.assembly.go.kr/portal/openapi/{서비스코드}?KEY=...&Type=json&pIndex=1&pSize=1000`
- 키는 `.env.local`에 둔다. 키가 없으면 `ERROR-300`이 돌아온다.
- **브라우저 User-Agent 헤더가 필요하다.** curl·Python 기본 UA로 호출하면 키와 무관하게 `HTTP 400 Bad Request.`가 돌아온다(2026-12-02 확인).
- `pSize`는 최대 1,000(`ERROR-336`). 일일 호출 한도는 서비스당 200,000회(`ERROR-337`).
- 응답은 `{svc: [{head: [...]}, {row: [...]}]}` 구조이고, 결과가 한 건이면 `row`가 배열이 아니라 객체일 수 있다. 결과가 없으면 `INFO-200`.
- 이용 조건은 모든 서비스가 **출처표시**.
- 서비스 코드는 카탈로그(`OPENSRVAPI`)의 `DDC_URL` 명세서(xlsx) 안 요청주소에 있다.
- 2026-12-03에는 TCP 연결 수립에만 약 20초가 걸렸다(서버 IP 1개). Node 기본 연결 제한(10초)에 걸리므로 수집기는 undici `Agent`로 연결 제한을 늘리고 keep-alive 연결 몇 개를 재사용한다(연결 후 요청은 0.2~0.3초).

| 용도 | 서비스 코드 | 주요 파라미터 | 주요 필드 |
| --- | --- | --- | --- |
| 현직 의원 인적사항 | `nwvrqwxyaytdsfvhu` | `UNIT_CD` | `MONA_CD`, `HG_NM`, `HJ_NM`, `POLY_NM`, `ORIG_NM`, `ELECT_GBN_NM`, `UNITS`, `CMITS` |
| 역대 의원 인적사항 | `npffdutiapkzbfyvr` | `UNIT_CD`(필수, 예: 100020) | 위와 비슷 + `UNIT_CD`, `UNIT_NM`. 20대는 320명(승계 포함) |
| 의원 이력 | `nexgtxtmaamffofof` | `MONA_CD` | `FRTO_DATE`(임기), `PROFILE_SJ`(예: "제20대 더불어민주당 경기 광명시을") |
| 의안 검색 | `nzmimeepazxkubdpn` | `AGE` | `BILL_ID`, `BILL_NO`, `BILL_NAME`, `COMMITTEE`, `PROPOSER`, `PROC_RESULT`, `DETAIL_LINK` |
| 의안별 표결 집계 | `ncocpgfiaoituanbr` | `AGE` | `BILL_ID`, `PROC_DT`, `BILL_KIND_CD`, `PROC_RESULT_CD`, `MEMBER_TCNT`, `VOTE_TCNT`, `YES_TCNT`, `NO_TCNT`, `BLANK_TCNT`, `CURR_COMMITTEE` |
| 의원별 표결 | `nojepdqqaweusdfbi` | `AGE`, `BILL_ID`(둘 다 필수) | `MONA_CD`, `HG_NM`, `POLY_NM`, `POLY_CD`, `ORIG_NM`, `RESULT_VOTE_MOD`, `VOTE_DATE`(예: "20241210 154910"), `SESSION_CD`, `CURRENTS_CD` |
| 의안 상세정보 | `BILLINFODETAIL` | `BILL_ID`(필수) | `PPSR_KIND`, `PPSR`, `PPSL_DT`, 소관위(`JRCMIT_*`)·법사위(`LAW_*`)·본회의(`RGS_*`) 회부·상정·처리일과 결과, `GVRN_TRSF_DT`, `PROM_DT`, `PROM_NO`, `PROM_LAW_NM`. 빈 값이 문자열 `"None"`으로 온다 |
| 법률안 제안이유 및 주요내용 | `BPMBILLSUMMARY` | `BILL_NO`(필수, 대수만으로는 조회 불가) | `SUMMARY`(원문), `BILL_ID`, `AGE`. 법률안·청원만 있고 결의안·동의안·예산안 등은 없음 |
| 공동발의자 | `BILLINFOPPSR` | `BILL_ID` | `PPSR_NM` (미확인) |
| 정당·교섭단체 의석수 | `nepjpxkkabqiqpbvk` | — | 현재 시점 의석수 |

### 1.2 API 검증 결과 (2026-12-02, 실제 키로 확인)

| 대수 | 표결 집계 건수 | 기간 | 의원별 표결 |
| --- | --- | --- | --- |
| 20대 | 3,492 | 2016-06-09 ~ 2020-05-20 | 있음 |
| 21대 | 3,272 | 2020-06-08 ~ 2024-05-28 | 있음 |
| 22대 | 1,918 | 2024-07-04 ~ 2026-11-20 | 있음 |

1. **의원별 표결은 20~22대 모두 API로 받을 수 있다.** 표본 6건 모두 응답 행 수가 재적 의원 수와 같았다.
2. `RESULT_VOTE_MOD` 값은 `찬성`, `반대`, `기권`, `불참` 네 가지. **불참도 행으로 온다**(차집합 계산 불필요). 표본 6건에서 `MONA_CD` 누락 없음.
3. 표결 집계는 의안당 1행이다(20대에 중복 `BILL_ID` 1건). 수정안 표결과 원안 표결이 따로 나뉘지 않으므로 **MVP는 표결 1건 = 의안 1건**으로 간다. 모델은 `roll_calls`를 분리해 두어 나중에 크롤링으로 수정안 표결을 추가할 수 있게 한다.
4. **`POLY_NM`·`ORIG_NM`은 표결 당시가 아니라 현재 값이다.** 2016년 표결에 국민의힘·개혁신당·조국혁신당이, 2020년 표결에 조국혁신당이 나온다. 정당 지표에 그대로 쓰면 틀린다(1.3 참고).
5. 의안 종류는 법률안이 90% 이상이고 예산안·결의안·동의안·승인안 등이 섞여 있다. 처리 결과는 원안가결·수정가결·부결 세 가지. 체포동의안처럼 무기명 투표인 안건은 이 목록에 없다.
6. 예상 호출 수: 대수당 표결 약 3,500건 × 1회 = 20~22대 전체 약 8,700회. 일일 한도 안에서 하루에 끝난다.

### 1.3 표결 당시 정당 (당적 변동) ✅

API에는 임기 중 당적 변동 이력이 없다(서비스 목록 281개 확인). 한국어 위키백과 「대한민국 제N대 국회의원 목록」의 당선시 정당·종료시 정당·날짜별 비고(탈당·입당·제명·합당 등)를 파싱해 의원별 소속 정당 구간을 만들었다.

- 결과: `data/party/party-history-{20,21,22}.json`. 의원은 MONA_CD로 963명 전원 연결.
- 검증: 계산한 최종 정당이 위키 「종료시 정당」과 963명 중 960명 일치. 불일치 3건과 원문 오기 보정 3건은 `data/party/README.md`에 근거와 함께 기록.
- 라이선스: 위키백과 CC BY-SA 4.0. 파생 데이터도 같은 조건으로 배포하고 화면에 출처를 표시한다.
- 재생성: `npx tsx --tsconfig tsconfig.json ingest/party/build.ts`

### 1.4 크롤링 후보 (필요할 때만)

- 의안정보시스템(likms.assembly.go.kr): 수정안·원안 표결 구분.
- 크롤링 전 robots.txt와 이용약관을 확인하고, 요청 간격을 둔다. 원본은 저장해 두고 파싱만 다시 돌릴 수 있게 한다.

### 1.5 데이터 범위의 한계 (화면에 명시)

- 인사 안건 등 **무기명 투표**는 의원별 기록이 없다. 집계만 보여 준다.
- 위원회 표결은 범위 밖이다.
- 공공데이터 출처 표시(공공누리 조건)를 푸터와 데이터 다운로드에 넣는다.

## 2. 데이터 모델 (PostgreSQL)

```
assemblies        (age PK, start_date, end_date)
members           (id PK, mona_cd UNIQUE, name, name_hanja, birth_date, ...)
member_terms      (member_id, age, district, elect_type, committees, PK(member_id, age))
parties           (id PK, name, short_name, color_token, founded, dissolved)
party_lineage     (from_party_id, to_party_id, date, kind[합당|당명변경|분당])
party_memberships (member_id, party_id, start_date, end_date)   -- 당적 변동
bills             (id PK = BILL_ID, age, bill_no, name, committee, proposer, proc_result, proposed_at)
roll_calls        (id PK, bill_id FK, age, voted_at, kind[원안|수정안|...], is_secret,
                   yes, no, abstain, absent, result)            -- 표결 한 건
votes             (roll_call_id, member_id, choice ENUM[yea,nay,abstain,absent], party_id_at_vote,
                   PK(roll_call_id, member_id))
raw_responses     (id, source, request_params jsonb, body jsonb, fetched_at)  -- 재처리용 원본
```

- 의안(`bills`)과 표결(`roll_calls`)을 분리한다. Voteview도 roll call이 기본 단위이고, 이후 이념 지도도 이 단위로 계산한다.
- `votes.party_id_at_vote`는 `party_memberships`(1.3, `data/party/`에서 적재)로 계산해 고정한다. 정당 지표는 모두 이 값을 쓴다. API의 `POLY_NM`은 현재 정당이므로 `votes`에는 원본 참고용으로만 남긴다.
- 의원 식별은 반드시 `MONA_CD`. 이름은 동명이인이 있다.
- 집계 지표는 materialized view로 두고 수집 후 `REFRESH`한다.

## 3. 지표 정의

| 지표 | 정의 |
| --- | --- |
| 표결 참여율 | (찬성+반대+기권) ÷ 재적 중 표결 건수 |
| 당 다수 이탈률 | 본인이 찬성·반대한 표결 중 표결 당시 소속 정당 다수 의견(찬성/반대 중 다수)과 다른 비율. **기권·불참·무소속 기간·정당 찬반 동수는 분모에서 제외** (구현: `mv_member_stats`) |
| 정당 결집도 (Rice index) | 표결별 \|찬성 − 반대\| ÷ (찬성 + 반대), 정당·대수별 평균. 찬반 투표자 2명 이상인 표결만 |
| 정당 간 일치율 | 두 정당의 다수 의견이 같은 표결의 비율 |
| 박빙 표결 | 찬성률이 일정 구간(예: 40~60%)인 표결, 또는 정당 간 다수 의견이 갈린 표결 |

지표 계산은 순수 함수(`lib/metrics`)와 SQL 두 군데에 생기기 쉽다. **SQL을 기준**으로 삼고, 단위 테스트는 작은 고정 데이터셋으로 SQL 결과를 검증한다.

## 4. 수집 파이프라인

- 위치: `ingest/` (같은 저장소, Node 22 + TypeScript CLI). Next.js 앱과 DB 스키마·타입을 공유한다.
- HTTP 클라이언트는 브라우저 User-Agent를 보내고, `pSize=1000`, 요청 간격 0.3초, `ERROR-337`(일일 한도)·`ERROR-500` 시 재시도·중단 규칙을 둔다.
- 명령 예: `pnpm ingest members --age 22`, `pnpm ingest bills --age 22`, `pnpm ingest votes --age 22 [--since 2026-11-01]`, `pnpm ingest refresh-stats`.
- 단계: 원본 저장(`raw_responses`) → zod로 검증 → 정규화 upsert → 통계 갱신. 단계마다 다시 돌려도 결과가 같아야 한다(멱등).
- 증분 수집: 마지막 표결일 이후 의안만 다시 조회한다. 국회가 열리는 기간에는 하루 한 번이면 충분하다.
- 스케줄(2026-12-06): db 서버의 systemd 타이머가 매일 05:00(KST) 22대 증분 수집(`base → roll-calls → votes → bill-details → committees → committee-bill-details → finalize`), 매주 일요일 07:00 `links`와 표결 지도 재계산(`analysis:nominate 22 → ingest ideal-points 22`)을 돌린다. 실행기는 `deploy/server/jobs/run-job.sh`, 상태는 `deploy/jobs.sh`. 서버 DB가 원본이고, 맥에서 분석·브리핑하기 전에 `deploy/pull-db.sh`로 받아 온다.
- 예상 규모: 20~22대 표결 약 8,700건 × 의원 약 300명 → `votes` 약 260만 행. Postgres로 충분하다.

## 5. 화면 (App Router)

| 경로 | 내용 |
| --- | --- |
| `/` | 대수 선택, 최근 표결, 의원·법안 통합 검색 |
| `/votes` | 표결 목록. 필터: 대수, 기간, 결과(가결/부결), 위원회, 박빙 여부. 정렬·페이지네이션 |
| `/votes/[id]` | 찬성/반대/기권/불참 집계, 정당별 분포 막대, 의석 배치도(반원), 의원별 표 명단(정당별 그룹, 이탈자 강조), 원문 링크 |
| `/members` | 의원 목록. 필터: 대수, 정당, 지역, 선거 구분. 컬럼: 참여율, 이탈률 |
| `/members/[monaCd]` | 프로필, 대수별 경력·당적 변동, 지표, 표결 이력(당 다수와 다르게 투표한 표결 먼저 보기) |
| `/parties` | 대수별 정당 목록, 의석수, 결집도 |
| `/parties/[id]` | 결집도 추이, 다른 정당과의 일치율, 이탈이 많은 의원, 정당이 갈린 표결 |

- 필터·정렬·페이지는 모두 URL 쿼리에 둔다. 링크 공유가 곧 상태 공유가 된다.
- 데이터 조회는 Server Component에서 DB를 직접 읽는다. 별도 API는 클라이언트 상호작용(검색 자동완성 등)에 필요한 것만 만든다.
- 데이터 다운로드(CSV)는 MVP 범위 밖이지만, `/votes/[id]`·`/members/[monaCd]`의 조회 쿼리를 재사용할 수 있게 만든다.

## 6. UI: SEED 사용 정책

### 6.1 원칙

1. SEED 컴포넌트가 있으면 그대로 쓴다(`npx @seed-design/cli add ui:...`로 `seed-design/ui/*`에 스니펫 생성).
2. 없으면 커스텀 컴포넌트를 `src/components/`에 만든다. 이때 **색·간격·타이포·radius는 SEED CSS 변수(`--seed-*`)만** 쓴다. 하드코딩한 색은 금지한다.
3. SEED 스니펫은 직접 수정하지 않는다. 바꿔야 하면 감싸는 컴포넌트를 만든다(CLI로 스니펫을 업데이트할 때 충돌을 피하기 위함).
4. 반응형 기준점은 SEED와 같게 맞춘다: `sm 480`, `md 768`, `lg 1280`, `xl 1440`. SCSS 믹스인으로 같은 값을 정의한다.

### 6.2 컴포넌트 매핑

| 필요한 것 | SEED | 비고 |
| --- | --- | --- |
| 버튼, 칩, 배지 | Action Button, Chip, Badge | 그대로 |
| 탭, 세그먼트 | Tabs, Chip Tabs, Segmented Control | 대수 전환, 상세 페이지 섹션 |
| 선택 | Select | 필터 |
| 검색 입력 | Search Input (`ui:search-input`) | 목록 필터·통합 검색 입력창. Enter로 검색 결과 페이지 이동 |
| 툴팁 | Help Bubble Tooltip (`ui:help-bubble-tooltip`) | 지표 설명(ⓘ), 아이콘 버튼, 표 헤더 설명. hover·focus로 열림. 트리거는 포커스 가능한 요소여야 함 |
| 페이지네이션 | Pagination, Table Pagination | 그대로 |
| 다이얼로그, 패널 | Dialog, Side Panel, Bottom Sheet | 모바일 필터는 Bottom Sheet |
| 로딩 | Skeleton | 그대로 |
| 레이아웃 | Layout·Side Navigation 블록, Flex/Grid/VStack | 그대로 |
| 메뉴, 팝오버 | Menu, Popover | 그대로 |
| **데이터 표** | 없음 | **커스텀 `DataTable`**. 데스크톱은 표, `md` 미만은 SEED List 기반 카드 목록으로 전환 |
| **검색 자동완성** | Search Input에 제안 목록 기능은 없음 | Search Input + Popover로 감싼 `SearchSuggest`. MVP는 Enter → 검색 결과 페이지로 시작하고 자동완성은 나중에 |
| **차트 툴팁** | 차트 데이터 포인트용은 없음 | Recharts `Tooltip`의 `content`에 SEED 토큰으로 스타일한 `ChartTooltip`을 넣는다 |
| **차트** | 없음 | **Recharts**(6.4 참고). 의석 배치도(반원)는 Recharts에 없어 커스텀 SVG |
| **정당 색** | 없음 | 커스텀 토큰 `--vp-party-*`. 라이트/다크 대비 확인 |
| **표결 선택지 색** | 없음 | 찬성/반대/기권/불참을 SEED 시맨틱 색에 매핑한 `--vp-vote-*` 토큰 |

### 6.3 Next.js 통합 리스크

SEED 공식 문서에는 Next.js 설치 가이드가 없다(Vite·Rsbuild·Webpack만 있음). Phase 1에서 다음을 먼저 확인한다.

- `seed-design.json`의 `rsc: true` 설정과 스니펫의 `"use client"` 처리
- `@seed-design/css/base.css` 전역 import와 SCSS Modules의 우선순위 충돌 여부(필요 시 cascade layer)
- `<html data-seed-color-mode>` 설정과 다크 모드 깜빡임 방지
- SSR에서 `BreakpointProvider defaultBreakpoint`
- 라이선스: SEED는 Apache-2.0이라 NOTICE를 포함해야 하고, 당근 로고·브랜드 자산은 쓰지 않는다

### 6.4 브랜드 색 · 폰트 · 차트

**브랜드 색 `#2ba6ff`** · **라이트 모드 전용** (2026-12-02 결정)
- 흰 배경 기반 라이트 모드만 운영한다. `<html data-seed-color-mode="light-only">`.
- SEED의 brand 시맨틱 토큰 8개(`--seed-color-bg-brand-solid`, `-weak`, `fg-brand`, `stroke-brand-*` 등, 기본값은 carrot 팔레트)를 `src/styles/theme.scss`에서 `--vp-brand-100~1000` 팔레트로 덮어쓴다.
- `#2ba6ff` 위의 흰 글자는 2.6:1로 기준 미달이라 역할을 나눈다.

| 역할 | 색 | 명암비 |
| --- | --- | --- |
| 브랜드 강조(로고 포인트, 차트, 장식, 활성 메뉴 밑줄) `--vp-brand-primary` | `#2ba6ff` | — |
| 흰 글자가 올라가는 버튼 배경 `bg-brand-solid` | `#0a72c2` | 흰 글자 5.0:1 |
| 브랜드 색 글자·링크 `fg-brand` | `#0a72c2` | 흰 배경 5.0:1 |
| 옅은 배경 `bg-brand-weak` | `#eef7ff` | 위 글자 4.6:1 |

**폰트 Wanted Sans**
- SIL OFL 라이선스. 가변 폰트(woff2)를 `public/fonts`에 두고 `next/font/local`로 불러온다.
- SEED는 폰트를 자동 적용하지 않는다. `body { font-family: var(--font-wanted-sans), var(--seed-font-family); }`처럼 SEED 기본 스택을 대체 폰트로 둔다. html이 아니라 body에 선언한다(SEED 문서 권장).
- 숫자가 많은 표·차트에는 `font-variant-numeric: tabular-nums`를 적용한다.

**차트: Recharts**
- React 차트 라이브러리 중 사용량이 가장 많고, SVG 기반이라 색·글꼴을 CSS 변수(`var(--seed-color-...)`, `var(--vp-party-...)`)로 줄 수 있어 SEED 토큰 체계에 맞춘다.
- 쓰는 차트: 찬반 누적 막대, 정당별 분포 막대, 결집도 추이 선, 정당 간 일치율 히트맵(커스텀 셀). 의석 배치도는 커스텀 SVG.
- Recharts 컴포넌트는 클라이언트 컴포넌트이므로 `src/components/charts/*`에 `"use client"` 래퍼로 모으고, 데이터는 Server Component에서 넘긴다.

## 7. 프로젝트 구조

```
viewpoint-app/
  src/app/              # 라우트
  src/components/       # 커스텀 컴포넌트 (DataTable, Combobox, charts/...)
  src/styles/           # _breakpoints.scss, _tokens.scss(--vp-*), theme.scss(브랜드 색 덮어쓰기), globals.scss
  public/fonts/         # Wanted Sans woff2
  data/                 # party-switches.csv 등 수작업 보정 데이터
  src/lib/db/           # 스키마, 쿼리
  src/lib/metrics/      # 지표 SQL·테스트
  seed-design/ui/       # SEED CLI 스니펫 (직접 수정 금지)
  ingest/               # 수집 CLI
  db/migrations/
  docker-compose.yml    # 로컬 Postgres
```

보조 도구: npm(pnpm 미설치 환경이라 npm 사용), Node 22(SEED CLI 요구사항), Drizzle ORM(집계 SQL을 쓰기 편함), zod, Recharts, Vitest, Playwright(나중에).

## 8. 단계별 진행

| 단계 | 할 일 | 완료 기준 |
| --- | --- | --- |
| **0. API 검증** ✅ | 실제 키로 20~22대 확인 (1.2) | 완료: 세 대수 모두 의원별 표결 제공, 당적 변동만 API 밖 |
| **1. 기반 세팅** ✅ | Next.js 16·SCSS·SEED 3.5 통합, 브랜드 색·Wanted Sans 적용, Docker Postgres, 스키마·마이그레이션, 당적 이력 데이터 | SEED 버튼·Tabs·Select·Search Input·Help Bubble Tooltip이 SSR 페이지에서 정상 렌더, 브랜드 색 적용(라이트 전용) |
| **2. 22대 수집** ✅ | 의원 → 의안 → 표결 → 의원별 표, 통계 뷰 | 22대 전체 적재, 집계가 API 합계(`YES_TCNT` 등)와 일치 |
| **3. 화면** ✅ | 표결 목록·상세 → 의원 목록·상세 → 정당 페이지, 커스텀 DataTable·차트 | 세 화면 모두 데스크톱·모바일에서 동작 |
| **4. 20·21대 확장** ✅ | 20·21대 적재(API 동일), 정당 계보·당적 변동 보정 파일 작성 | 세 대수 모두 적재, 표결 당시 정당 기준 지표 |
| **4-1. 의안 내용** (20대 일부 남음) | 의안 상세(`BILLINFODETAIL`)·제안이유 및 주요내용(`BPMBILLSUMMARY`) 수집, 표결 상세에 주요내용·처리 경과 표시 | 21·22대 완료(법률안 98%에 주요내용). 20대는 3,491건 중 2,164건 — API 서버 장애로 중단, `npm run ingest -- bill-details 20`으로 이어 받기 |
| **5. 배포** | 배포처 결정, 정기 수집 스케줄, 모니터링 | 공개 URL, 매일 증분 수집 |

## 9. 열린 질문

- 수정안·원안 표결 구분이 필요한지(필요하면 의안정보시스템 크롤링)
- 의원 사진 사용 여부(초상·출처 표시 문제)
