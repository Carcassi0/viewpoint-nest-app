/**
 * 수집 CLI
 *
 *   npm run ingest -- base                 # 대수·정당·의원·임기·소속 정당 구간 (20~22대)
 *   npm run ingest -- roll-calls 22        # 의안 + 표결 목록
 *   npm run ingest -- votes 22 [--force] [--limit=50]
 *   npm run ingest -- bill-details 22 [--force] [--limit=50]  # 의안 경과·제안이유 및 주요내용
 *   npm run ingest -- photos [--force]     # 의원 사진 내려받기(public/member-photos)
 *   npm run ingest -- links                # 의원 블로그·SNS 주소
 *   npm run ingest -- finalize 22          # 표결 당시 정당 배정 + 검증
 *   npm run ingest -- committees [22]      # 상임위원회·위원 명단·계류/처리 의안 (지금 구성)
 *   npm run ingest -- committee-bill-details [--force] [--limit=50]  # 위원회 의안 중 표결 없는 의안의 경과·주요내용
 *   npm run ingest -- districts            # 지역구 찾기 대응표 적재 (생성은 npm run ingest:district)
 *   npm run ingest -- ideal-points [22]    # 표결 지도 모형 적재 (추정은 npm run analysis:nominate)
 *   npm run ingest -- all [22 21 20]       # 위 단계를 순서대로
 */
import { sql } from "./lib/db";
import { loadBase, TERMS } from "./steps/base";
import { loadBillDetails } from "./steps/bill-details";
import { loadCommitteeBillDetails, loadCommittees } from "./steps/committees";
import { loadDistricts } from "./steps/districts";
import { loadIdealPoints } from "./steps/ideal-points";
import { finalize } from "./steps/finalize";
import { loadLinks } from "./steps/links";
import { loadPhotos } from "./steps/photos";
import { loadRollCalls } from "./steps/roll-calls";
import { loadVotes } from "./steps/votes";

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = new Set(rest.filter((a) => a.startsWith("--")));
  const limit = Number(rest.find((a) => a.startsWith("--limit="))?.split("=")[1]) || undefined;
  const ages = rest.filter((a) => /^\d+$/.test(a)).map(Number);
  const targetAges = ages.length ? ages : Object.keys(TERMS).map(Number);

  switch (cmd) {
    case "base":
      await loadBase(targetAges);
      break;
    case "roll-calls":
      for (const age of targetAges) await loadRollCalls(age);
      break;
    case "ideal-points":
      await loadIdealPoints(targetAges);
      break;
    case "votes":
      for (const age of targetAges) await loadVotes(age, { force: flags.has("--force"), limit });
      break;
    case "bill-details":
      for (const age of targetAges) await loadBillDetails(age, { force: flags.has("--force"), limit });
      break;
    case "photos":
      await loadPhotos({ force: flags.has("--force") });
      break;
    case "links":
      await loadLinks();
      break;
    case "finalize":
      for (const age of targetAges) await finalize(age);
      break;
    case "districts":
      await loadDistricts();
      break;
    case "committee-bill-details":
      await loadCommitteeBillDetails({ force: flags.has("--force"), limit });
      break;
    case "committees":
      // 위원회 API는 지금 구성만 주므로 대수를 주지 않으면 지금 대수(22)만 받는다
      for (const age of ages.length ? ages : [Math.max(...Object.keys(TERMS).map(Number))]) await loadCommittees(age);
      break;
    case "all":
      await loadBase(targetAges);
      await loadPhotos();
      await loadLinks();
      for (const age of targetAges) {
        await loadRollCalls(age);
        await loadVotes(age, { force: flags.has("--force"), limit });
        await loadBillDetails(age, { force: flags.has("--force"), limit });
        await finalize(age);
      }
      await loadCommittees(Math.max(...Object.keys(TERMS).map(Number)));
      await loadCommitteeBillDetails();
      break;
    default:
      console.log(
        "사용법: npm run ingest -- <base|roll-calls|votes|bill-details|photos|links|finalize|districts|committees|committee-bill-details|all> [대수...] [--force] [--limit=N]",
      );
      process.exitCode = 1;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
