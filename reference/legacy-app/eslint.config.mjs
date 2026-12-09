import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // SEED CLI가 생성한 스니펫. 직접 수정하지 않는다(docs/plan.md 6.1).
    "seed-design/**",
    // Python PoC (다른 작업)
    ".venv/**",
    "pipeline/**",
  ]),
]);

export default eslintConfig;
