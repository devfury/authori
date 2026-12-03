<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { clientsApi, type OAuthClient, type LoginBranding } from '@/api/clients'
import { scopesApi, type TenantScope } from '@/api/scopes'
import PageHeader from '@/components/shared/PageHeader.vue'
import StatusBadge from '@/components/shared/StatusBadge.vue'
import CopyableField from '@/components/shared/CopyableField.vue'
import ConfirmDialog from '@/components/shared/ConfirmDialog.vue'
import { cameFromList } from '@/utils/back-to-list'

const route = useRoute()
const router = useRouter()
const tenantId = route.params.tenantId as string
const clientId = route.params.clientId as string

const client = ref<OAuthClient | null>(null)
const loading = ref(true)
const newSecret = ref<string | null>(null)
const showRotateConfirm = ref(false)
const rotating = ref(false)

const availableScopes = ref<TenantScope[]>([])

// ── 수정 모드 ───────────────────────────────────────────
const editing = ref(false)
const editName = ref('')
const editType = ref<'PUBLIC' | 'CONFIDENTIAL'>('CONFIDENTIAL')
const editScopes = ref<string[]>([])
const editGrants = ref<string[]>([])
const editRedirectUris = ref('')
const editPostVerificationRedirectUri = ref('')
const editBranding = ref<LoginBranding>({})
const saving = ref(false)
const saveError = ref('')

const GRANT_OPTIONS = [
  { value: 'authorization_code', label: 'Authorization Code', description: '사용자 로그인 플로우 (PKCE 포함)' },
  { value: 'refresh_token', label: 'Refresh Token', description: '액세스 토큰 갱신' },
  { value: 'client_credentials', label: 'Client Credentials', description: '서버 간 인증 (사용자 없음)' },
] as const

function startEdit() {
  if (!client.value) return
  editName.value = client.value.name
  editType.value = client.value.type
  editScopes.value = [...client.value.allowedScopes]
  editGrants.value = [...client.value.allowedGrants]
  editRedirectUris.value = client.value.redirectUris.map((r) => r.uri).join('\n')
  editPostVerificationRedirectUri.value = client.value.postVerificationRedirectUri ?? ''
  editBranding.value = client.value.branding ? { ...client.value.branding } : {}
  saveError.value = ''
  editing.value = true
}

function cancelEdit() {
  editing.value = false
}

async function saveEdit() {
  if (editGrants.value.length === 0) {
    saveError.value = '하나 이상의 Grant Type을 선택하세요.'
    return
  }
  saving.value = true
  saveError.value = ''
  try {
    const { data } = await clientsApi.update(tenantId, clientId, {
      name: editName.value,
      type: editType.value,
      allowedScopes: editScopes.value,
      allowedGrants: editGrants.value,
      redirectUris: editRedirectUris.value.split('\n').map((s) => s.trim()).filter(Boolean),
      branding: Object.keys(editBranding.value).length > 0 ? editBranding.value : null,
      // 빈 문자열은 서버에서 null로 변환(emptyToNull)되어 초기화된다.
      postVerificationRedirectUri: editPostVerificationRedirectUri.value.trim(),
    })
    client.value = data.client
    if (data.plainSecret) newSecret.value = data.plainSecret
    editing.value = false
  } catch (e: unknown) {
    const axiosError = e as { response?: { data?: { message?: string | string[] } } }
    const msg = axiosError.response?.data?.message
    saveError.value = Array.isArray(msg) ? msg.join(', ') : (msg ?? '저장 중 오류가 발생했습니다.')
  } finally {
    saving.value = false
  }
}

async function load() {
  try {
    const [clientRes, scopesRes] = await Promise.all([
      clientsApi.findOne(tenantId, clientId),
      scopesApi.findAll(tenantId),
    ])
    client.value = clientRes.data
    availableScopes.value = scopesRes.data || []
  } catch (e) {
    // Fallback if scopes API fails
    const { data } = await clientsApi.findOne(tenantId, clientId)
    client.value = data
  } finally {
    loading.value = false
  }
}

async function rotateSecret() {
  rotating.value = true
  showRotateConfirm.value = false
  try {
    const { data } = await clientsApi.rotateSecret(tenantId, clientId)
    newSecret.value = data.plainSecret
  } finally {
    rotating.value = false
  }
}

/**
 * 목록에서 들어왔으면 히스토리를 되돌려 검색·필터·페이지 상태를 유지하고,
 * 직접 진입 등 직전 화면이 목록이 아니면 기본 목록으로 이동한다.
 */
function goToList() {
  const listRoute = { name: 'client-list', params: { tenantId } }
  if (cameFromList(window.history.state?.back, router.resolve(listRoute).path)) {
    router.back()
  } else {
    router.push(listRoute)
  }
}

onMounted(load)
</script>

<template>
  <div>
    <button
      type="button"
      data-testid="back-to-list"
      class="mb-3 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 transition-colors"
      @click="goToList"
    >
      <ArrowLeft class="w-4 h-4" />
      클라이언트 목록
    </button>
    <div v-if="loading" class="text-sm text-gray-400">불러오는 중...</div>
    <template v-else-if="client">
      <PageHeader :title="client.name">
        <template #actions>
          <StatusBadge :status="client.status" />
        </template>
      </PageHeader>

      <div class="space-y-4">
        <!-- 기본 정보 -->
        <div class="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <CopyableField :value="client.clientId" label="Client ID" />

          <div v-if="newSecret">
            <div class="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800 mb-3">
              새 Client Secret입니다. 지금만 확인 가능합니다.
            </div>
            <CopyableField :value="newSecret" label="New Client Secret" />
          </div>

          <!-- 보기 모드 -->
          <template v-if="!editing">
            <div class="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p class="text-xs text-gray-400 mb-1">타입</p>
                <p class="text-gray-800">{{ client.type }}</p>
              </div>
              <div>
                <p class="text-xs text-gray-400 mb-1">생성일</p>
                <p class="text-gray-800">{{ new Date(client.createdAt).toLocaleDateString('ko-KR') }}</p>
              </div>
              <div>
                <p class="text-xs text-gray-400 mb-1">허용 스코프</p>
                <p class="text-gray-800 font-mono text-xs">{{ client.allowedScopes.join(' ') }}</p>
              </div>
              <div>
                <p class="text-xs text-gray-400 mb-1">허용 Grant</p>
                <p class="text-gray-800 font-mono text-xs">{{ client.allowedGrants.join(', ') }}</p>
              </div>
              <div class="col-span-2">
                <p class="text-xs text-gray-400 mb-1">Redirect URIs</p>
                <p
                  v-for="r in client.redirectUris"
                  :key="r.uri"
                  class="text-gray-800 font-mono text-xs"
                >{{ r.uri }}</p>
                <p v-if="client.redirectUris.length === 0" class="text-gray-400 text-xs">—</p>
              </div>
              <div class="col-span-2">
                <p class="text-xs text-gray-400 mb-1">인증 후 리다이렉트 URL</p>
                <p class="text-gray-800 font-mono text-xs">{{ client.postVerificationRedirectUri || '—' }}</p>
              </div>
              <div v-if="client.branding && Object.keys(client.branding).length > 0" class="col-span-2">
                <p class="text-xs text-gray-400 mb-1">로그인 브랜딩</p>
                <div class="flex items-center gap-3 text-xs">
                  <img v-if="client.branding.logoUrl" :src="client.branding.logoUrl" class="h-6 object-contain" alt="logo" />
                  <span v-if="client.branding.primaryColor" class="flex items-center gap-1">
                    <span class="w-3 h-3 rounded-full inline-block border border-gray-200" :style="{ backgroundColor: client.branding.primaryColor }" />
                    {{ client.branding.primaryColor }}
                  </span>
                  <span v-if="client.branding.title" class="text-gray-600 italic">{{ client.branding.title }}</span>
                </div>
              </div>
            </div>
            <div class="pt-2">
              <button
                class="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                @click="startEdit"
              >
                수정
              </button>
            </div>
          </template>

          <!-- 편집 모드 -->
          <template v-else>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">클라이언트 이름</label>
                <input
                  v-model="editName"
                  type="text"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">클라이언트 타입</label>
                <div class="flex gap-3">
                  <label
                    class="flex-1 flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors"
                    :class="editType === 'CONFIDENTIAL' ? 'border-indigo-300 bg-indigo-50' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'"
                  >
                    <input v-model="editType" type="radio" value="CONFIDENTIAL" class="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0" />
                    <div>
                      <div class="text-sm font-medium text-gray-800">Confidential</div>
                      <div class="text-xs text-gray-500 mt-0.5">Client Secret 인증 (서버 사이드 앱)</div>
                    </div>
                  </label>
                  <label
                    class="flex-1 flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors"
                    :class="editType === 'PUBLIC' ? 'border-indigo-300 bg-indigo-50' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'"
                  >
                    <input v-model="editType" type="radio" value="PUBLIC" class="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0" />
                    <div>
                      <div class="text-sm font-medium text-gray-800">Public</div>
                      <div class="text-xs text-gray-500 mt-0.5">Secret 없음, PKCE 필수 (SPA · 모바일)</div>
                    </div>
                  </label>
                </div>
                <p v-if="client && editType !== client.type && editType === 'CONFIDENTIAL'" class="mt-2 text-xs text-amber-600">
                  Public → Confidential 전환 시 새 Client Secret이 발급됩니다. 저장 후 한 번만 표시됩니다.
                </p>
                <p v-if="client && editType !== client.type && editType === 'PUBLIC'" class="mt-2 text-xs text-red-600">
                  Confidential → Public 전환 시 기존 Client Secret이 즉시 삭제됩니다.
                </p>
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">허용 Grant Type</label>
                <div class="space-y-2">
                  <label
                    v-for="opt in GRANT_OPTIONS"
                    :key="opt.value"
                    class="flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors"
                    :class="editGrants.includes(opt.value)
                      ? 'border-indigo-300 bg-indigo-50'
                      : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'"
                  >
                    <input
                      v-model="editGrants"
                      type="checkbox"
                      :value="opt.value"
                      class="mt-0.5 w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
                    />
                    <div>
                      <div class="text-sm font-medium text-gray-800">{{ opt.label }}</div>
                      <div class="text-xs text-gray-500 mt-0.5">{{ opt.description }}</div>
                    </div>
                  </label>
                </div>
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">허용 스코프</label>
                <div v-if="availableScopes.length > 0" class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    v-for="scope in availableScopes"
                    :key="scope.id"
                    class="flex items-center gap-2 p-2 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
                  >
                    <input
                      v-model="editScopes"
                      type="checkbox"
                      :value="scope.name"
                      class="w-4 h-4 accent-indigo-600 cursor-pointer"
                    />
                    <div>
                      <div class="text-sm font-medium text-gray-800">{{ scope.name }}</div>
                      <div class="text-xs text-gray-500">{{ scope.displayName }}</div>
                    </div>
                  </label>
                </div>
                <div v-else>
                  <input
                    type="text"
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    :value="editScopes.join(' ')"
                    placeholder="openid profile email"
                    @input="(e) => editScopes = (e.target as HTMLInputElement).value.split(/\s+/).filter(Boolean)"
                  />
                  <p class="mt-1 text-xs text-gray-400">공백으로 구분하여 입력하세요.</p>
                </div>
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Redirect URIs <span class="text-xs font-normal text-gray-400">(줄바꿈 구분)</span></label>
                <textarea
                  v-model="editRedirectUris"
                  rows="3"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
                />
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  인증 후 리다이렉트 URL
                  <span class="text-xs font-normal text-gray-400">(선택)</span>
                </label>
                <input
                  v-model="editPostVerificationRedirectUri"
                  type="text"
                  placeholder="https://app.example.com/login"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
                <p class="mt-1 text-xs text-gray-400">
                  이메일 인증 완료 후 사용자를 보낼 기본 목적지. 등록한 Redirect URI와 같은 origin이어야 합니다. 비우면 초기화됩니다.
                </p>
              </div>

              <div class="border-t border-gray-100 pt-4">
                <label class="block text-sm font-medium text-gray-700 mb-3">로그인 화면 브랜딩 <span class="text-xs font-normal text-gray-400">(선택)</span></label>
                <div class="grid grid-cols-2 gap-3">
                  <div class="col-span-2">
                    <label class="block text-xs text-gray-500 mb-1">로고 URL</label>
                    <input
                      v-model="editBranding.logoUrl"
                      type="url"
                      placeholder="https://cdn.example.com/logo.png"
                      class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">주 색상</label>
                    <div class="flex gap-2 items-center">
                      <input
                        v-model="editBranding.primaryColor"
                        type="color"
                        :disabled="!editBranding.primaryColor"
                        class="h-9 w-14 px-1 py-1 border border-gray-300 rounded-lg cursor-pointer disabled:opacity-30"
                      />
                      <input
                        v-model="editBranding.primaryColor"
                        type="text"
                        placeholder="#4f46e5"
                        class="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      />
                      <button
                        v-if="editBranding.primaryColor"
                        type="button"
                        title="기본값으로 초기화"
                        class="text-gray-400 hover:text-gray-600 text-xs px-1"
                        @click="editBranding.primaryColor = ''"
                      >✕</button>
                    </div>
                  </div>
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">배경 색상</label>
                    <div class="flex gap-2 items-center">
                      <input
                        v-model="editBranding.bgColor"
                        type="color"
                        :disabled="!editBranding.bgColor"
                        class="h-9 w-14 px-1 py-1 border border-gray-300 rounded-lg cursor-pointer disabled:opacity-30"
                      />
                      <input
                        v-model="editBranding.bgColor"
                        type="text"
                        placeholder="#f9fafb"
                        class="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      />
                      <button
                        v-if="editBranding.bgColor"
                        type="button"
                        title="기본값으로 초기화"
                        class="text-gray-400 hover:text-gray-600 text-xs px-1"
                        @click="editBranding.bgColor = ''"
                      >✕</button>
                    </div>
                  </div>
                  <div class="col-span-2">
                    <label class="block text-xs text-gray-500 mb-1">로그인 타이틀 <span class="text-gray-400">(기본: "{앱이름}에 로그인")</span></label>
                    <input
                      v-model="editBranding.title"
                      type="text"
                      placeholder="MyApp 계정으로 로그인"
                      class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              <p v-if="saveError" class="text-sm text-red-600">{{ saveError }}</p>

              <div class="flex gap-3">
                <button
                  type="button"
                  :disabled="saving"
                  class="px-4 py-2 text-sm bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                  @click="saveEdit"
                >
                  {{ saving ? '저장 중...' : '저장' }}
                </button>
                <button
                  type="button"
                  class="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  @click="cancelEdit"
                >
                  취소
                </button>
              </div>
            </div>
          </template>
        </div>

        <!-- 시크릿 관리 -->
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <h2 class="text-sm font-semibold text-gray-900 mb-3">시크릿 관리</h2>
          <button
            :disabled="rotating"
            class="px-4 py-2 text-sm border border-orange-300 text-orange-700 rounded-lg hover:bg-orange-50 disabled:opacity-50 transition-colors"
            @click="showRotateConfirm = true"
          >
            {{ rotating ? '회전 중...' : 'Client Secret 재발급' }}
          </button>
        </div>
      </div>
    </template>

    <ConfirmDialog
      :open="showRotateConfirm"
      title="Client Secret 재발급"
      message="기존 Secret은 즉시 무효화됩니다. 계속하시겠습니까?"
      confirm-label="재발급"
      danger
      @confirm="rotateSecret"
      @cancel="showRotateConfirm = false"
    />
  </div>
</template>
