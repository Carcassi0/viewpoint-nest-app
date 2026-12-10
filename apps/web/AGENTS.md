<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 문장 쓰기 (UI·글 전체)

화면 문구, 차트 설명, 방법론, 기획 글, 오류 메시지를 쓰거나 고칠 때는 먼저 `docs/writing-principles.md`를 읽고 따른다.

- 문장은 해요체, 제목·버튼·라벨·표 머리는 짧은 명사형으로 쓴다.
- 기록에 있는 사실만 쓰고, 이유를 단정하거나 평가하는 말을 쓰지 않는다. 정당은 같은 형식, 같은 기준으로 다룬다.
- 정당 이름은 본문 문장 안에서만 글자로 쓴다. 표·목록·카드·제목·차트·필터에서는 로고(`PartyMark`/`PartyMarks`)로 보여 준다 (원칙 문서 3.5).
- 작업을 마치기 전에 바꾼 문장을 그 문서의 점검표(4장)로 다시 읽는다.

## 화면 구성 규칙

- 주 메뉴는 넓은 화면에서 SEED Segmented Control(`src/components/site-header/NavLinks.tsx`), 모바일에서 ☰ 단추로 여는 SEED Side Panel + List(`MobileMenu.tsx`)다. 둘 다 `NAV` 하나를 쓰니 메뉴를 더하면 `NAV`에 한 줄(`group` 포함) 추가한다.
- 넘쳐서 스크롤되는 영역(표, 그림, 긴 목록, 가로 메뉴)은 `overflow: auto`를 직접 쓰지 않고 `Scroller`(`src/components/scroll/Scroller.tsx`, SEED Scroll Fog)로 감싼다. 더 볼 내용이 남은 쪽에만 안개가 깔린다. 헤더와 본문도 선 없이 Scroll Fog(`HeaderFog`)로만 나눈다.
- 데이터 설명·해석 팁(지표 정의, 집계 기준, 그림·지도 읽는 법)은 화면에 늘어놓지 않고 `InfoTip`(`src/components/help/InfoTip.tsx`, SEED Help Bubble Tooltip)으로 보여 준다. `Section`·`Stat`은 `help`로 넘긴다. 툴팁 안에는 글만 넣고 링크는 밖에 둔다. 페이지 제목(표결·의원·정당 등)에는 설명 부제목도 툴팁도 붙이지 않는다. 빈 상태 안내, 입력 안내, 기획 글 본문, 방법론 페이지 본문은 예외다.
- 제목 위에 붙는 작은 라벨(eyebrow·kicker: `기획`, `22대 국회의원` 등)은 어디에도 쓰지 않는다. 필요한 정보는 제목 아래 줄이나 카드 맨 아래로 옮긴다 (원칙 문서 3.6).
- 검색 노출(SEO·AEO·GEO): 새 페이지는 `pageMetadata`(`src/lib/seo/site.ts`)로 제목·설명(해요체 문장, 기록에 있는 사실과 숫자만)·canonical을 넣고, `src/app/sitemap.ts`에 주소를 더한다. 상세 페이지는 `JsonLd`(`src/components/seo/JsonLd.tsx`)로 schema.org 구조화 데이터와 이동 경로를 넣는다. 메뉴·지표가 바뀌면 `src/app/llms.txt/route.ts`도 맞춘다.
- 데이터를 기다리는 곳(Suspense fallback)은 "불러오는 중…" 글이나 빈칸 대신 SEED Skeleton 조각(`src/components/skeleton/`)으로, 실제 화면과 같은 틀·높이로 그린다. 새 페이지는 `PageSkeletons.tsx`에 그 페이지 모양의 틀을 하나 더한다.

## 데이터 (Nest API)

- web은 DB에 붙지 않는다. 조회 함수(`src/lib/*queries.ts`, `quiz/data.ts`, `briefing/briefings.ts`)는 `src/lib/api.ts`로 Nest API(`API_URL`, 기본 4000)를 부른다.
  주소는 `packages/contracts/src/routes.ts`에 더한다(조회 비교 테스트와 같은 목록). 응답 모양은 API의 조회 비교가 지킨다.
- 캐시는 `"use cache"` + `apiCache("hours" | "days")`(태그 `api`). 수집이 끝나면 API가 `POST /api/revalidate`로 비운다.
- 브리핑 글은 DB에 있다(API `GET /briefings/:week`의 MDX 본문). 본문에서 쓰는 컴포넌트는 `storyComponents`에 있어야 하고, import·export는 쓸 수 없다.
- 의원 사진 `/member-photos/{monaCd}.webp`는 `next.config.ts` rewrite로 API 사진 중개에 넘어간다. `public/member-photos`는 없다.
