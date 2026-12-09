import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/lib/db/schema";
import { requireEnv } from "./env";

// src/lib/db/index.ts는 server-only라 Next 밖(수집 CLI)에서는 이 클라이언트를 쓴다.
export const sql = postgres(requireEnv("DATABASE_URL"), { max: 4, onnotice: () => {} });
export const db = drizzle(sql, { schema });
export { schema };
