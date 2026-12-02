import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import UserDetailView from './UserDetailView.vue'
import { usersApi } from '@/api/users'
import { rbacApi } from '@/api/rbac'
import { schemasApi } from '@/api/schemas'

const LIST_PATH = '/admin/tenants/tenant-1/users'

const push = vi.fn()
const back = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ push, back, resolve: () => ({ path: LIST_PATH }) }),
  useRoute: () => ({ params: { tenantId: 'tenant-1', userId: 'user-1' } }),
}))

vi.mock('@/api/users', () => ({
  usersApi: { findOne: vi.fn() },
}))

vi.mock('@/api/rbac', () => ({
  rbacApi: { getUserRoles: vi.fn() },
}))

vi.mock('@/api/schemas', () => ({
  schemasApi: { findActive: vi.fn() },
}))

const mockedUsersApi = vi.mocked(usersApi)
const mockedRbacApi = vi.mocked(rbacApi)
const mockedSchemasApi = vi.mocked(schemasApi)

const user = {
  id: 'user-1',
  email: 'user@example.com',
  loginId: null,
  status: 'ACTIVE',
  failedLoginAttempts: 0,
  lastLoginAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
}

function mountView() {
  return mount(UserDetailView, {
    global: {
      // 조회 실패 케이스에서 onMounted 의 rejection 이 테스트를 깨뜨리지 않게 한다.
      config: { errorHandler: () => {} },
      stubs: {
        RouterLink: true,
        StatusBadge: true,
        ConfirmDialog: true,
        UserRoleDialog: true,
        ChangePasswordDialog: true,
        HoldUsersDialog: true,
      },
    },
  })
}

function setHistoryBack(value: string | null) {
  window.history.replaceState({ back: value }, '')
}

describe('UserDetailView — 사용자 목록 버튼', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedUsersApi.findOne.mockResolvedValue({ data: user } as never)
    mockedRbacApi.getUserRoles.mockResolvedValue({ data: [] } as never)
    mockedSchemasApi.findActive.mockResolvedValue({ data: null } as never)
  })

  afterEach(() => {
    window.history.replaceState(null, '')
  })

  it('직전 화면이 사용자 목록이면 히스토리를 되돌려 목록 상태를 유지한다', async () => {
    setHistoryBack(`${LIST_PATH}?status=PENDING_APPROVAL&page=3`)
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="back-to-list"]').trigger('click')

    expect(back).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
  })

  it('직접 진입했으면 기본 목록으로 이동한다', async () => {
    setHistoryBack(null)
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="back-to-list"]').trigger('click')

    expect(back).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith({ name: 'user-list', params: { tenantId: 'tenant-1' } })
  })

  it('수정 화면을 거쳐 돌아왔으면 기본 목록으로 이동한다', async () => {
    setHistoryBack(`${LIST_PATH}/user-1/edit`)
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="back-to-list"]').trigger('click')

    expect(back).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith({ name: 'user-list', params: { tenantId: 'tenant-1' } })
  })

  it('사용자 조회에 실패해도 버튼이 보인다', async () => {
    mockedUsersApi.findOne.mockRejectedValue(new Error('boom'))
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('[data-testid="back-to-list"]').exists()).toBe(true)
  })
})
