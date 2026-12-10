# contracts

api와 web이 함께 쓰는 약속. 빌드 단계 없이 소스(.ts)를 그대로 import한다.

- `src/routes.ts`: 기존 조회 함수 호출 → Nest API 주소. 조회 비교 테스트(`apps/api/test/parity.e2e-spec.ts`)와
  프론트 API 클라이언트(`apps/web/src/lib/api.ts`)가 같은 목록을 쓴다.
