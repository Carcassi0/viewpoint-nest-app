import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name}이(가) 설정되지 않았습니다 (.env.local 확인)`);
  return v;
}
