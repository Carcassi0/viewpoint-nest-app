/**
 * 주간 국회 브리핑 CLI (docs/plan-v2.md 8.1)
 *
 *   npm run briefing -- data  --week 2026-W47     # content/briefings/2026-W47.data.json (+ weeks.json)
 *   npm run briefing -- data  --from 2026-W38 --to 2026-W48
 *   npm run briefing -- draft --week 2026-W47     # data.json → 2026-W47.mdx 초안 (Claude API, 키가 있을 때만)
 *   npm run briefing -- check [--week 2026-W47]   # 본문 숫자·링크 검증 (주를 빼면 전체)
 *
 * 초안은 항상 status: "draft"로 만든다. 사람이 읽고 고친 뒤 "published"로 바꾼다.
 */
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { checkBriefing } from "@/lib/briefing/check";
import { WEEK_RE, addDays, weekLabel, weekRange, weeksBetween } from "@/lib/briefing/week";
import { sql } from "../lib/db";
import { buildBriefingData } from "./data";

const DIR = path.resolve("content/briefings");
const MODEL = "claude-opus-5-5";
const PROMPT = "prompt_v1";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function requireWeek() {
  const week = arg("week");
  if (!week || !WEEK_RE.test(week)) throw new Error("--week 2026-W47 형식으로 주를 알려 주세요");
  weekRange(week); // 없는 주면 여기서 멈춘다
  return week;
}

const dataPath = (week: string) => path.join(DIR, `${week}.data.json`);
const mdxPath = (week: string) => path.join(DIR, `${week}.mdx`);

async function cmdData(week: string) {
  const data = await buildBriefingData(sql, week);
  fs.writeFileSync(dataPath(week), JSON.stringify(data, null, 2) + "\n");
  writeIndex();
  console.log(`${dataPath(week)}: 표결 ${data.summary.rollCalls}건, 갈린 표결 ${data.summary.contested}건, 공포 ${data.promulgated.length}건`);
}

/** content/briefings/weeks.json: data.json이 있는 주와 표결 수. 목록 페이지가 "본회의 없음"을 표시할 때 쓴다. */
function writeIndex() {
  const weeks = fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".data.json"))
    .map((f) => {
      const d = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));
      return { week: d.week as string, rollCalls: d.summary.rollCalls as number, plenaryDays: d.plenaryDays as string[] };
    })
    .sort((a, b) => b.week.localeCompare(a.week));
  fs.writeFileSync(path.join(DIR, "weeks.json"), JSON.stringify(weeks, null, 2) + "\n");
}

async function cmdDraft(week: string) {
  if (fs.existsSync(mdxPath(week)) && !process.argv.includes("--force")) {
    throw new Error(`${mdxPath(week)}이 이미 있어요. 덮어쓰려면 --force를 붙여 주세요.`);
  }
  if (!fs.existsSync(dataPath(week))) await cmdData(week);
  const data = JSON.parse(fs.readFileSync(dataPath(week), "utf8"));

  const system = fs.readFileSync(path.resolve(`ingest/briefing/${PROMPT}.md`), "utf8");
  const client = new Anthropic(); // ANTHROPIC_API_KEY 또는 `ant auth login` 프로필
  let text: string;
  try {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 32000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content: `data.json (${weekLabel(week)}):\n\n${JSON.stringify(data, null, 2)}` }],
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new Error(`모델이 초안 작성을 거절했어요: ${msg.stop_details?.explanation ?? ""}`);
    if (msg.stop_reason === "max_tokens") throw new Error("초안이 길이 제한에서 잘렸어요");
    text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("Claude API 인증 정보가 없어요. `ant auth login`으로 로그인하거나 ANTHROPIC_API_KEY를 설정해 주세요.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("요청 한도에 걸렸어요. 잠시 뒤 다시 실행해 주세요.");
    if (e instanceof Anthropic.APIError) throw new Error(`Claude API 오류 ${e.status}: ${e.message}`);
    throw e;
  }

  const title = /^TITLE:\s*(.+)$/m.exec(text)?.[1].trim();
  const summary = /^SUMMARY:\s*(.+)$/m.exec(text)?.[1].trim();
  if (!title || !summary) throw new Error("초안 첫 두 줄에 TITLE/SUMMARY가 없어요");
  const body = text.replace(/^TITLE:.*\n/m, "").replace(/^SUMMARY:.*\n/m, "").trim();
  const { to } = weekRange(week);
  const meta = {
    title,
    summary,
    week,
    date: addDays(to, 1),
    asOf: to,
    authors: ["ViewPoint"],
    status: "draft",
    draftedBy: `${MODEL} / ${PROMPT}`,
    corrections: [],
  };
  fs.writeFileSync(mdxPath(week), `export const meta = ${JSON.stringify(meta, null, 2)};\n\n${body}\n`);
  console.log(`${mdxPath(week)} 초안을 만들었어요. content/briefings/index.ts에 등록하고 check를 돌려 주세요.`);
  await cmdCheck([week]);
}

async function cmdCheck(weeks: string[]) {
  let failed = 0;
  for (const week of weeks) {
    const mdx = fs.readFileSync(mdxPath(week), "utf8");
    const data = JSON.parse(fs.readFileSync(dataPath(week), "utf8"));
    const r = checkBriefing(mdx, data);
    const problems: string[] = r.unknown.map((u) => `data.json에 없는 숫자 ${u.value}: …${u.context}…`);
    if (r.voteIds.length) {
      const found = await sql<{ id: number }[]>`select id from roll_calls where id = any(${r.voteIds}::int[])`;
      const ok = new Set(found.map((f) => f.id));
      for (const id of r.voteIds) if (!ok.has(id)) problems.push(`없는 표결 /votes/${id}`);
    }
    if (r.monaCds.length) {
      const found = await sql<{ mona_cd: string }[]>`select mona_cd from members where mona_cd = any(${r.monaCds})`;
      const ok = new Set(found.map((f) => f.mona_cd));
      for (const m of r.monaCds) if (!ok.has(m)) problems.push(`없는 의원 ${m}`);
    }
    if (problems.length) {
      failed++;
      console.log(`✗ ${week}\n  ${problems.join("\n  ")}`);
    } else console.log(`✓ ${week}: 숫자와 링크가 모두 data.json·DB와 맞아요`);
  }
  if (failed) process.exitCode = 1;
}

async function main() {
  const [cmd] = process.argv.slice(2);
  switch (cmd) {
    case "data": {
      // --from 2026-W38 --to 2026-W48 이면 그 사이 모든 주
      const from = arg("from");
      const to = arg("to");
      if (from && to) for (const w of weeksBetween(from, to).reverse()) await cmdData(w);
      else await cmdData(requireWeek());
      break;
    }
    case "draft":
      await cmdDraft(requireWeek());
      break;
    case "check": {
      const week = arg("week");
      const weeks = week ? [week] : fs.readdirSync(DIR).filter((f) => f.endsWith(".mdx")).map((f) => f.replace(/\.mdx$/, "")).sort();
      await cmdCheck(weeks);
      break;
    }
    default:
      console.log("사용법: npm run briefing -- data|draft|check --week 2026-W47");
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
