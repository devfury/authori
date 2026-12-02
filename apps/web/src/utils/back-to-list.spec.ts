import { describe, expect, it } from 'vitest'
import { cameFromList } from './back-to-list'

const LIST = '/admin/tenants/t1/users'

describe('cameFromList', () => {
  it('직전 화면이 쿼리 없는 목록이면 true', () => {
    expect(cameFromList(LIST, LIST)).toBe(true)
  })

  it('직전 화면이 검색·필터·페이지 쿼리가 붙은 목록이면 true', () => {
    expect(cameFromList(`${LIST}?status=PENDING_APPROVAL&page=3`, LIST)).toBe(true)
  })

  it('해시가 붙어도 경로가 같으면 true', () => {
    expect(cameFromList(`${LIST}#top`, LIST)).toBe(true)
  })

  it('목록의 하위 경로(생성·수정·다른 상세)는 false', () => {
    expect(cameFromList(`${LIST}/new`, LIST)).toBe(false)
    expect(cameFromList(`${LIST}/u1/edit`, LIST)).toBe(false)
    expect(cameFromList(`${LIST}/u2`, LIST)).toBe(false)
  })

  it('다른 테넌트의 목록이나 다른 화면은 false', () => {
    expect(cameFromList('/admin/tenants/t2/users?page=2', LIST)).toBe(false)
    expect(cameFromList('/admin/tenants/t1/audit', LIST)).toBe(false)
  })

  it('직전 화면이 없거나(직접 진입) 문자열이 아니면 false', () => {
    expect(cameFromList(null, LIST)).toBe(false)
    expect(cameFromList(undefined, LIST)).toBe(false)
    expect(cameFromList(42, LIST)).toBe(false)
  })
})
