/**
 * 직전 히스토리 항목이 목록 화면(listPath)인지 판정한다.
 *
 * Vue Router 4 는 각 히스토리 항목의 `history.state.back` 에 직전 위치의 fullPath 를 기록한다
 * (직접 진입·새 탭이면 null). 목록 화면은 검색·필터·페이지를 쿼리에 보관하므로, 직전이 목록이면
 * `router.back()` 만으로 보던 상태 그대로 돌아갈 수 있다. 쿼리·해시는 무시하고 경로만 비교한다.
 */
export function cameFromList(back: unknown, listPath: string): boolean {
  if (typeof back !== 'string') return false
  return back.split(/[?#]/, 1)[0] === listPath
}
