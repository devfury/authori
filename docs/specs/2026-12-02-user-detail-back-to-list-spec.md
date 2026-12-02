# 개발설계서 — 사용자 상세 화면의 "목록으로" 버튼

- 작성일: 2026-12-02
- 관련 요구사항: [2026-12-02-user-detail-back-to-list-requirements.md](../requirements/2026-12-02-user-detail-back-to-list-requirements.md)

## 1. 범위

프런트엔드(`apps/web`)만 변경한다. API·데이터 모델·라우트 정의는 변경하지 않는다.

## 2. 대안과 채택 근거

| 대안 | 내용 | 판단 |
|---|---|---|
| A. 고정 링크 | 항상 `user-list` 라우트로 이동 | 가장 단순하지만 검색·필터·페이지가 풀린다. 요구사항 FR-2 불충족. |
| **B. 직전 화면 판정 (채택)** | 직전 히스토리 항목이 사용자 목록이면 `router.back()`, 아니면 `user-list` 로 `push` | 목록이 이미 상태를 URL 쿼리에 보관하므로 추가 저장소 없이 상태가 복원된다. 스크롤 위치도 브라우저가 복원한다. |
| C. 목록 상태 별도 보관 | 목록이 마지막 쿼리를 sessionStorage 에 저장, 상세가 읽어 링크 구성 | 수정 화면을 거친 뒤에도 복원되지만, 저장소·동기화 코드가 늘고 탭 간 상태가 섞인다. 현 요구에 비해 과하다. |

## 3. 설계

### 3.1 판정 함수 — `apps/web/src/utils/back-to-list.ts`

```ts
/** 직전 히스토리 항목이 listPath(쿼리·해시 제외) 화면인지 판정한다. */
export function cameFromList(back: unknown, listPath: string): boolean
```

- Vue Router 4 는 각 히스토리 항목의 `history.state.back` 에 직전 위치의 fullPath(예: `/admin/tenants/t1/users?page=3`)를 기록한다. 직접 진입·새 탭이면 `null` 이다.
- `back` 이 문자열이고, `?`·`#` 앞의 경로가 `listPath` 와 **정확히 일치**할 때만 `true`. `/users/new`, `/users/:id/edit` 같은 하위 경로는 `false`.
- 순수 함수로 두어 단위 테스트한다.

### 3.2 화면 — `UserDetailView.vue`

```
← 사용자 목록
user@example.com                    [수정] (ACTIVE)
```

- `PageHeader` 위에 `<button type="button">` 을 둔다(`lucide-vue-next` 의 `ArrowLeft` 아이콘 + "사용자 목록"). 로딩/실패 분기 바깥에 두어 항상 보이게 한다(FR-4).
- 클릭 핸들러:

```ts
function goToList() {
  const listPath = router.resolve({ name: 'user-list', params: { tenantId } }).path
  if (cameFromList(window.history.state?.back, listPath)) router.back()
  else router.push({ name: 'user-list', params: { tenantId } })
}
```

- 공용 `PageHeader` 는 수정하지 않는다(다른 화면 영향 없음).

## 4. 보안·성능 제약

- 권한 변화 없음. 목록 접근 차단은 기존 라우터 가드와 서버 가드가 그대로 담당한다.
- `history.state.back` 은 같은 출처의 라우터가 기록한 값만 읽으며, 이동 대상은 `router.back()` 또는 고정 라우트뿐이라 임의 URL 로의 이동(오픈 리다이렉트)이 생기지 않는다.

## 5. 테스트 설계

- `back-to-list.spec.ts`: 쿼리 포함/미포함 목록 경로, 해시, 하위 경로(`/new`, `/:id/edit`), 다른 테넌트, `null`·비문자열.
- `UserDetailView.spec.ts`: 직전이 목록이면 `router.back()`, 아니면 `router.push({ name: 'user-list' })`, 조회 실패 시에도 버튼 표시.
