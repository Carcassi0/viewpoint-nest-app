# 기존 앱 사본 (수정 금지)

`~/viewpoint-app` 커밋 `4076c3f7ed9f487b6a18d48648b0b840decec7fb`을 `git archive`로 꺼낸 사본이에요.
조회 스냅샷 생성, 수집 비교, 화면 비교(포트 3200)의 기준으로만 써요. 코드는 고치지 않아요.

- 빼 둔 것: `deploy/`(실제 서버 배포 스크립트), `docker-compose.yml`(기존 DB 컨테이너 이름과 겹침), `.github/`
- DB는 항상 새 compose의 `viewpoint_ref`(localhost:5434)에 붙여요. 기존 DB(5433)에는 붙이지 않아요.
