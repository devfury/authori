# 개발계획서 — 클라이언트 상세 화면의 "목록으로" 버튼

- 작성일: 2026-12-03
- 관련 요구사항: [2026-12-03-client-detail-back-to-list-requirements.md](../requirements/2026-12-03-client-detail-back-to-list-requirements.md)
- 관련 설계: [2026-12-03-client-detail-back-to-list-spec.md](../specs/2026-12-03-client-detail-back-to-list-spec.md)
- 브랜치: `feat/client-detail-back-to-list`

## Goal

클라이언트 상세 화면에서 한 번의 클릭으로 목록에 돌아가되, 목록에서 들어온 경우 검색·필터·페이지 상태를 유지한다.

## 변경 파일 목록

| 파일 | 구분 | 역할 |
|---|---|---|
| `apps/web/src/views/tenant/clients/ClientDetailView.vue` | 수정 | "클라이언트 목록" 버튼과 핸들러 |
| `apps/web/src/views/tenant/clients/ClientDetailView.spec.ts` | 신규 | 버튼 동작 테스트 |

## 작업 단계

- [x] `ClientDetailView` 버튼 동작 테스트 작성 후 버튼·핸들러 구현
- [x] 4단계 검증(lint → typecheck → test → build)
- [x] 개발완료보고서 작성

## 검증 명령과 기대 결과

| 명령 | 기대 결과 |
|---|---|
| `bun run lint` | api 기존 baseline 과 동일(신규 유입 0) |
| `bun run typecheck` | 오류 0 |
| `bun run test` | 신규 테스트 포함 전체 통과 |
| `bun run build` | api·web 빌드 성공 |

## 리스크

| 리스크 | 대응 |
|---|---|
| `history.state.back` 은 Vue Router 4 내부 기록 형식에 의존한다 | 형식이 달라지면 기본 목록으로 이동한다(기능 유지, 상태 복원만 빠짐). |
| 편집 중 버튼을 누르면 미저장 변경이 사라진다 | 사이드바 이동과 동일한 기존 동작. 제외 범위로 명시. |
