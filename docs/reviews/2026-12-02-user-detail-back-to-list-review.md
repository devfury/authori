# 개발완료보고서 — 사용자 상세 화면의 "목록으로" 버튼

- 작성일: 2026-12-02
- 브랜치: `feat/user-detail-back-to-list`
- 관련 요구사항: [2026-12-02-user-detail-back-to-list-requirements.md](../requirements/2026-12-02-user-detail-back-to-list-requirements.md)
- 관련 설계: [2026-12-02-user-detail-back-to-list-spec.md](../specs/2026-12-02-user-detail-back-to-list-spec.md)
- 관련 계획: [2026-12-02-user-detail-back-to-list-plan.md](../plans/2026-12-02-user-detail-back-to-list-plan.md)

## 1. 구현 요약

사용자 상세 화면 제목 위에 `← 사용자 목록` 버튼을 추가했다. 직전 화면이 같은 테넌트의 사용자 목록이면 `router.back()` 으로 돌아가 검색·필터·페이지·페이지 크기가 유지되고, 그 외(직접 진입, 새 탭, 수정 화면 경유)에는 기본 목록으로 이동한다. 버튼은 조회 중·조회 실패 시에도 보인다.

## 2. 완료된 작업

| 파일 | 내용 |
|---|---|
| `apps/web/src/utils/back-to-list.ts` | `cameFromList()` — `history.state.back` 의 경로가 목록 경로와 정확히 일치하는지 판정 |
| `apps/web/src/utils/back-to-list.spec.ts` | 판정 함수 테스트 6건 |
| `apps/web/src/views/tenant/users/UserDetailView.vue` | 버튼과 `goToList()` 핸들러 |
| `apps/web/src/views/tenant/users/UserDetailView.spec.ts` | 버튼 동작 테스트 4건 |

요구사항 대응: FR-1~FR-5, NFR-1~NFR-3 모두 충족. 백엔드·라우트 정의·공용 `PageHeader` 는 변경하지 않았다.

## 3. 빌드/테스트 실행 결과

| 명령 | 결과 |
|---|---|
| `bun run lint` | **실패 — 기존 api baseline** (아래 3.1) |
| `bun run typecheck` | 통과 (api·web) |
| `bun run test` | 통과 (api 29 suites / 283 tests, web 신규 10건 포함 전체 통과) |
| `bun run build` | 통과 (api·web) |

### 3.1 lint baseline

`apps/api` lint 가 `✖ 122 problems (67 errors, 55 warnings)` 로 실패한다. [2026-09-23 multi-tenant-admin 보고서](2026-09-23-multi-tenant-admin-review.md)에 기록된 `develop` baseline 과 수치가 동일하고, 이번 작업은 `apps/api` 파일을 하나도 변경하지 않았으므로(`git diff origin/develop -- apps/api` 비어 있음) 신규 유입은 없다. `apps/web` 에는 lint 스크립트가 없어 대상이 아니다.

### 3.2 검증하지 못한 것

브라우저에서의 수동 확인(실제 목록 → 상세 → 버튼 클릭)은 수행하지 않았다. 동작은 단위 테스트(라우터 목)로만 검증했다.

## 4. 남은 리스크 · 후속 작업

| 항목 | 내용 |
|---|---|
| Vue Router 내부 형식 의존 | `history.state.back` 형식이 바뀌면 상태 복원 없이 기본 목록으로 이동한다(기능 자체는 유지). |
| 수정 화면 경유 시 상태 미복원 | 상세 → 수정 → 저장 후에는 기본 목록으로 간다. 필요해지면 설계서 대안 C(목록 상태 별도 보관) 검토. |
| 다른 상세 화면 | 클라이언트 등 다른 상세 화면에는 같은 버튼이 없다. 요청 시 `cameFromList()` 를 재사용해 확장 가능. |
| 상세 화면 조회 실패 표시 | 조회 실패 시 버튼만 보이고 오류 문구가 없다(기존 동작). `ErrorState` 적용은 별도 과제. |
