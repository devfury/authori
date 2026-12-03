import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ClientDetailView from './ClientDetailView.vue'
import { clientsApi } from '@/api/clients'
import { scopesApi } from '@/api/scopes'

const LIST_PATH = '/admin/tenants/tenant-1/clients'

const push = vi.fn()
const back = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ push, back, resolve: () => ({ path: LIST_PATH }) }),
  useRoute: () => ({ params: { tenantId: 'tenant-1', clientId: 'client-1' } }),
}))

vi.mock('@/api/clients', () => ({
  clientsApi: { findOne: vi.fn() },
}))

vi.mock('@/api/scopes', () => ({
  scopesApi: { findAll: vi.fn() },
}))

const mockedClientsApi = vi.mocked(clientsApi)
const mockedScopesApi = vi.mocked(scopesApi)

const client = {
  id: 'row-1',
  clientId: 'client-1',
  name: 'My Server App',
  type: 'CONFIDENTIAL',
  status: 'ACTIVE',
  allowedScopes: [],
  allowedGrants: [],
  redirectUris: [],
  branding: null,
  postVerificationRedirectUri: null,
  createdAt: '2026-12-01T00:00:00.000Z',
}

function mountView() {
  return mount(ClientDetailView, {
    global: {
      // 조회 실패 케이스에서 onMounted 의 rejection 이 테스트를 깨뜨리지 않게 한다.
      config: { errorHandler: () => {} },
      stubs: { StatusBadge: true, CopyableField: true, ConfirmDialog: true },
    },
  })
}

function setHistoryBack(value: string | null) {
  window.history.replaceState({ back: value }, '')
}

describe('ClientDetailView — 클라이언트 목록 버튼', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedClientsApi.findOne.mockResolvedValue({ data: client } as never)
    mockedScopesApi.findAll.mockResolvedValue({ data: [] } as never)
  })

  afterEach(() => {
    window.history.replaceState(null, '')
  })

  it('직전 화면이 클라이언트 목록이면 히스토리를 되돌려 목록 상태를 유지한다', async () => {
    setHistoryBack(`${LIST_PATH}?search=app&page=2`)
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
    expect(push).toHaveBeenCalledWith({ name: 'client-list', params: { tenantId: 'tenant-1' } })
  })

  it('생성 화면에서 넘어왔으면 생성 폼이 아니라 기본 목록으로 이동한다', async () => {
    setHistoryBack(`${LIST_PATH}/new`)
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="back-to-list"]').trigger('click')

    expect(back).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith({ name: 'client-list', params: { tenantId: 'tenant-1' } })
  })

  it('클라이언트 조회에 실패해도 버튼이 보인다', async () => {
    mockedClientsApi.findOne.mockRejectedValue(new Error('boom'))
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('[data-testid="back-to-list"]').exists()).toBe(true)
  })
})
