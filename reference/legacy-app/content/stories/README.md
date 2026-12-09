# 기획 글 쓰기

글 한 편 = `content/stories/{slug}.mdx` 파일 하나 + `index.ts`에 한 줄. 라우트는 `/stories/{slug}`.

## 메타데이터

파일 맨 위에 값만 넣는다(식·변수 금지, 테스트가 그대로 읽는다).

```js
export const meta = {
  title: "제목",
  summary: "목록과 글 머리에 나오는 한두 문장",
  date: "2026-12-05",      // 게시일
  asOf: "2026-11-20",      // 데이터 기준일. 게시일보다 늦을 수 없다
  authors: ["ViewPoint"],
  status: "draft",          // 검수 뒤 "published"
  tags: [],
  corrections: [],          // 게시 뒤 고친 것: { date: "YYYY-MM-DD", text: "무엇을 왜 고쳤는지" }
};
```

## 장 나누기 (화면 구성)

글 화면은 랜딩 페이지처럼 장마다 한 화면을 차지해요. `## 제목`이 곧 한 장이고, 첫 `##` 앞의 글은 도입 장이 돼요. 장 번호(01, 02…)와 오른쪽 차례는 자동으로 붙어요(`src/components/story/landing/`).

- 한 장에는 문단 몇 개와 그림 한두 개 정도가 알맞아요. 너무 길면 장을 나눠 주세요.
- 그림(VoteBar 등)은 화면에 들어올 때 차오르니, 그림을 설명하는 문단은 그림 바로 앞이나 뒤에 두세요.

## 기준일 규칙

본문의 숫자는 `asOf`까지의 표결로 쓴다. 내장 컴포넌트도 자동으로 `asOf`까지의 표결만 센다(글에서 따로 넘기지 않는다).
기준일 이후 표결을 인용하면 개발 서버에서는 빨간 상자가 뜨고, `next build`는 실패한다.
숫자를 새로 확인하려면 `src/lib/story/data.ts`의 함수를 같은 `asOf`로 부른다.

## 내장 컴포넌트

| 컴포넌트 | 쓰는 법 | 내용 |
| --- | --- | --- |
| `VoteBar` | `<VoteBar rollCall={7779} />` | 표결 한 건의 정당별 찬반 비율. `minMembers`(기본 5) 미만 정당 생략, `title`로 제목 교체 |
| `Hemicycle` | `<Hemicycle rollCall={7457} title="…" />` | 표결 한 건의 의석 배치도 |
| `MemberCard` | `<MemberCard mona="JQA21112" age={22} />` | 의원 한 명의 대수 표결 요약 |
| `DeviationOverview` | `<DeviationOverview />` | 대수별 정당 다수와 다른 찬반(이탈) |
| `DeviationByParty` | `<DeviationByParty age={22} minBase={10000} />` | 정당별 이탈률 |
| `DeviationLeaders` | `<DeviationLeaders age={22} party={9} minBase={500} limit={5} />` | 이탈률 상위 의원. `party`는 정당 id |
| `MostDeviatedVotes` | `<MostDeviatedVotes age={22} limit={5} />` | 이탈 표가 많았던 표결 |
| `BoycottOverview` | `<BoycottOverview />` | 대수별 정당 집단 불참 표결 |
| `BoycottByParty` | `<BoycottByParty age={22} />` | 정당별 집단 불참 |
| `BoycottDays` | `<BoycottDays age={22} limit={5} />` | 집단 불참이 많았던 날 |
| `BoycottByYear` | `<BoycottByYear />` | 해별 집단 불참 표결 수 |
| `Stats`, `Stat` | `<Stats><Stat label="…" value="…" /></Stats>` | 숫자 타일(값은 글쓴이가 넣음) |
| `Note` | `<Note>…</Note>` | 회색 상자 |

마크다운 표(GFM)와 링크도 쓸 수 있다. `/`로 시작하는 링크는 사이트 안 링크로 바뀐다.

## 문장 규칙

`docs/writing-principles.md`를 따른다. 본문은 해요체, 사실만, 정당은 같은 형식으로. 숫자에는 그 숫자를 보여 주는 컴포넌트나 링크를 붙인다.
