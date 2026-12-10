import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { API_TAG } from "@/lib/api";

/**
 * 수집 파이프라인이 끝나면 API가 부른다(pipeline.completed → POST /api/revalidate).
 * API에서 받은 캐시(태그 "api")를 오래된 것으로 표시해, 다음 방문부터 새 데이터로 다시 그린다.
 * `Authorization: Bearer <REVALIDATE_SECRET>`가 맞아야 한다. 비밀값이 없으면 꺼 둔다.
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return Response.json({ message: "REVALIDATE_SECRET이 설정되지 않았어요" }, { status: 503 });
  if (!matches(req.headers.get("authorization"), `Bearer ${secret}`)) {
    return Response.json({ message: "인증이 필요해요" }, { status: 401 });
  }
  revalidateTag(API_TAG, "max");
  return Response.json({ revalidated: [API_TAG], at: new Date().toISOString() });
}

function matches(given: string | null, expected: string): boolean {
  const a = Buffer.from(given ?? "");
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
