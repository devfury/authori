# 개발설계서 — 클라이언트 상세 화면의 "목록으로" 버튼

- 작성일: 2026-12-03
- 관련 요구사항: [2026-12-03-client-detail-back-to-list-requirements.md](../requirements/2026-12-03-client-detail-back-to-list-requirements.md)
- 선행 설계: [2026-12-02-user-detail-back-to-list-spec.md](2026-12-02-user-detail-back-to-list-spec.md)

## 1. 범위

프런트엔드 `ClientDetailView.vue` 와 그 테스트만 변경한다. API·데이터 모델·라우트 정의는 변경하지 않는다.

## 2. 대안과 채택 근거

| 대안 | 내용 | 판단 |
|---|---|---|
| A. 고정 링크 | 항상 `client-list` 로 이동 | 검색·필터·페이지가 풀린다. FR-2 불충족. |
| **B. 직전 화면 판정 (채택)** | 선행 작업의 `cameFromList()` 재사용. 직전이 목록이면 `router.back()`, 아니면 `client-list` 로 `push` | 사용자 상세와 동작이 같아지고 새 로직이 없다. |
| C. 공용 `BackToListButton` 컴포넌트 추출 | 버튼+핸들러를 컴포넌트로 묶어 두 화면이 공유 | 사용처가 2곳이고 버튼 마크업이 9줄이라 지금은 이르다. 세 번째 사용처가 생기면 추출한다. |

## 3. 설계

```
← 클라이언트 목록
My Server App                              (ACTIVE)
```

- `PageHeader` 위, 로딩/조회 분기 바깥에 `<button type="button" data-testid="back-to-list">` 를 둔다. 아이콘·클래스는 `UserDetailView.vue` 와 동일하게 한다.
- 핸들러:

```ts
function goToList() {
  const listRoute = { name: 'client-list', params: { tenantId } }
  if (cameFromList(window.history.state?.back, router.resolve(listRoute).path)) router.back()
  else router.push(listRoute)
}
```

- 이 화면은 지금 `useRouter` 를 쓰지 않으므로 import 를 추가한다.
- 클라이언트 생성 직후에는 직전 화면이 `/clients/new` 이므로 판정이 `false` 가 되어 기본 목록으로 간다(생성 폼으로 되돌아가지 않는다).

## 4. 보안·성능 제약

권한 변화 없음. 이동 대상은 `router.back()` 또는 고정 라우트뿐이라 임의 URL 이동이 생기지 않는다.

## 5. 테스트 설계

`ClientDetailView.spec.ts` (신규): 직전이 목록(쿼리 포함)이면 `router.back()`, 직접 진입이면 `push({ name: 'client-list' })`, 생성 화면에서 넘어왔으면 `push`, 조회 실패 시에도 버튼 표시. `cameFromList()` 자체는 선행 작업의 테스트가 검증한다.
