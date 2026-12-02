# 개발계획서 — 사용자 상세 화면의 "목록으로" 버튼

- 작성일: 2026-12-02
- 관련 요구사항: [2026-12-02-user-detail-back-to-list-requirements.md](../requirements/2026-12-02-user-detail-back-to-list-requirements.md)
- 관련 설계: [2026-12-02-user-detail-back-to-list-spec.md](../specs/2026-12-02-user-detail-back-to-list-spec.md)
- 브랜치: `feat/user-detail-back-to-list`

## Goal

사용자 상세 화면에서 한 번의 클릭으로 목록에 돌아가되, 목록에서 들어온 경우 검색·필터·페이지 상태를 유지한다.

## 변경 파일 목록

| 파일 | 구분 | 역할 |
|---|---|---|
| `apps/web/src/utils/back-to-list.ts` | 신규 | 직전 화면이 목록인지 판정하는 순수 함수 |
| `apps/web/src/utils/back-to-list.spec.ts` | 신규 | 판정 함수 테스트 |
| `apps/web/src/views/tenant/users/UserDetailView.vue` | 수정 | "사용자 목록" 버튼과 핸들러 |
| `apps/web/src/views/tenant/users/UserDetailView.spec.ts` | 신규 | 버튼 동작 테스트 |

## 작업 단계

- [x] `cameFromList()` 테스트 작성 후 구현
- [x] `UserDetailView` 버튼 동작 테스트 작성 후 버튼·핸들러 구현
- [ ] 4단계 검증(lint → typecheck → test → build)
- [ ] 개발완료보고서 작성

## 검증 명령과 기대 결과

| 명령 | 기대 결과 |
|---|---|
| `bun run lint` | 오류 0 |
| `bun run typecheck` | 오류 0 |
| `bun run test` | 신규 테스트 포함 전체 통과 |
| `bun run build` | api·web 빌드 성공 |

## 리스크

| 리스크 | 대응 |
|---|---|
| `history.state.back` 은 Vue Router 4 내부 기록 형식에 의존한다 | 값이 없거나 형식이 달라지면 `false` 로 떨어져 기본 목록으로 이동한다(기능은 유지, 상태 복원만 빠짐). |
| 수정 화면을 거친 뒤에는 목록 상태가 복원되지 않는다 | 요구사항 제외 범위로 명시. 필요해지면 설계서 대안 C 를 후속으로 검토한다. |
