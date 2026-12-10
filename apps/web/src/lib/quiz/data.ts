import "server-only";
import { api, apiCache, ROUTES } from "@/lib/api";
import type { QuizData } from "./compute";

/**
 * 성향 테스트 데이터. 22대 현직 의원(임기가 끝나지 않은 의원)의 문항별 선택과 표결 당시 정당별 다수 의견.
 * 계산은 브라우저에서 하고, 이 데이터는 페이지에 그대로 실린다 (docs/plan-v2.md 6.2).
 * 문항 목록(content/quiz/v1.ts)은 API(apps/api/src/quiz/quiz-v1.ts)로 옮겼다.
 */
export async function getQuizData(): Promise<QuizData> {
  "use cache";
  apiCache("hours");
  return api<QuizData>(ROUTES.getQuizData());
}
