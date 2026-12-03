# 개발완료보고서 — 클라이언트 상세 화면의 "목록으로" 버튼

- 작성일: 2026-12-03
- 브랜치: `feat/client-detail-back-to-list`
- 관련 요구사항: [2026-12-03-client-detail-back-to-list-requirements.md](../requirements/2026-12-03-client-detail-back-to-list-requirements.md)
- 관련 설계: [2026-12-03-client-detail-back-to-list-spec.md](../specs/2026-12-03-client-detail-back-to-list-spec.md)
- 관련 계획: [2026-12-03-client-detail-back-to-list-plan.md](../plans/2026-12-03-client-detail-back-to-list-plan.md)
- 선행 작업: [2026-12-02-user-detail-back-to-list-review.md](2026-12-02-user-detail-back-to-list-review.md)

## 1. 구현 요약

클라이언트 상세 화면 제목 위에 `← 클라이언트 목록` 버튼을 추가했다. 직전 화면이 같은 테넌트의 클라이언트 목록이면 `router.back()` 으로 돌아가 검색·필터·페이지·페이지 크기가 유지되고, 그 외(직접 진입, 새 탭, 생성 화면에서 넘어온 경우)에는 기본 목록으로 이동한다. 판정은 선행 작업의 `cameFromList()` 를 그대로 재사용했고, 모양과 동작은 사용자 상세 화면과 같다.

## 2. 완료된 작업

| 파일 | 내용 |
|---|---|
| `apps/web/src/views/tenant/clients/ClientDetailView.vue` | 버튼과 `goToList()` 핸들러, `useRouter` 도입 |
| `apps/web/src/views/tenant/clients/ClientDetailView.spec.ts` | 버튼 동작 테스트 4건(신규) |

요구사항 대응: FR-1~FR-5, NFR-1~NFR-3 모두 충족.

## 3. 빌드/테스트 실행 결과

| 명령 | 결과 |
|---|---|
| `bun run lint` | **실패 — 기존 api baseline** (아래 3.1) |
| `bun run typecheck` | 통과 (api·web) |
| `bun run test` | 통과 (api 29 suites / 299 tests, web 14 files / 69 tests — 신규 4건 포함) |
| `bun run build` | 통과 (api·web) |

### 3.1 lint baseline

`apps/api` lint 가 `✖ 122 problems (67 errors, 55 warnings)` 로 실패한다. 이전 보고서들에 기록된 `develop` baseline 과 수치가 동일하고, 이번 작업은 `apps/api` 파일을 변경하지 않았으므로(`git diff origin/develop -- apps/api` 비어 있음) 신규 유입은 없다. `apps/web` 에는 lint 스크립트가 없다.

### 3.2 검증하지 못한 것

브라우저에서의 수동 확인은 수행하지 않았다. 동작은 단위 테스트(라우터 목)로만 검증했다.

## 4. 남은 리스크 · 후속 작업

| 항목 | 내용 |
|---|---|
| Vue Router 내부 형식 의존 | `history.state.back` 형식이 바뀌면 상태 복원 없이 기본 목록으로 이동한다(기능 자체는 유지). |
| 편집 중 이탈 | 인라인 편집 중 버튼을 누르면 미저장 변경이 사라진다. 사이드바 이동과 같은 기존 동작이며 제외 범위. |
| 버튼 중복 | 같은 버튼 마크업·핸들러가 사용자·클라이언트 상세 2곳에 있다. 세 번째 사용처가 생기면 공용 컴포넌트로 추출한다. |
| 제외된 후보 | 외부 인증 프로바이더 폼, 사용자 수정 화면의 상단 이동 버튼은 사용자 결정으로 진행하지 않았다. |
