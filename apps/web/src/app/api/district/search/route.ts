import type { NextRequest } from "next/server";
import { searchPlaces } from "@/lib/queries";

/** 우리 지역 찾기 검색: ?q=지역 이름이나 의원 이름 */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 30);
  return Response.json(q ? await searchPlaces(q) : []);
}
