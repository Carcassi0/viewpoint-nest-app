import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL이 설정되지 않았습니다 (.env.local 확인)");

// 개발 중 HMR로 연결이 계속 늘어나지 않도록 전역에 보관
const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
/** 집계 쿼리는 SQL로 직접 쓴다(docs/plan.md 3장: SQL을 지표 기준으로 삼는다). */
export const sql = globalForDb.pg ?? postgres(url, { max: 10 });
if (process.env.NODE_ENV !== "production") globalForDb.pg = sql;

export const db = drizzle(sql, { schema });
export { schema };
