# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Authori** — 멀티테넌트 OAuth2 인증 서비스. NestJS 백엔드(`apps/api`) + Vue 3 프론트엔드(`apps/web`) 구조.

**모노레포**: Bun 워크스페이스 + Turborepo. 루트 `package.json`의 `workspaces: ["apps/*"]`로 `@authori/api`, `@authori/web` 두 워크스페이스를 관리한다. 의존성은 루트에서 `bun install` 한 번으로 설치되며 단일 `bun.lock`을 사용한다. 태스크 파이프라인은 `turbo.json`에 정의된다.

## Commands

### 루트 (Turborepo, 전체 앱 대상)
```bash
bun install                # 전체 워크스페이스 의존성 설치 (루트에서 한 번)
bun run dev                # api + web 개발 서버 동시 실행
bun run build              # 전체 빌드
bun run lint               # 전체 lint
bun run typecheck          # 전체 타입 체크
bun run test               # 전체 단위 테스트
bun run dev:api / dev:web  # 특정 앱 개발 서버만 (build:api / build:web 도 동일 패턴)
```

### API (`apps/api/`)
```bash
cd apps/api
bun run dev                # 개발 서버 (port 3000, watch 모드, = nest start --watch)
bun run build              # 프로덕션 빌드
bun run test               # 단위 테스트
bun run test:e2e           # E2E 테스트
bun run migration:generate -- src/database/migrations/MigrationName  # 마이그레이션 생성
bun run migration:run      # 마이그레이션 실행
bun run migration:revert   # 마이그레이션 롤백
```

### Web (`apps/web/`)
```bash
cd apps/web
bun run dev                # Vite 개발 서버 (port 5173)
bun run build              # 프로덕션 빌드
bun run preview            # 빌드 결과 미리보기
```

### Example server (`example/test_websvr/`)
```bash
bun run start:dev          # port 3001, Swagger at /docs
```

### Docker 이미지 빌드
```bash
./scripts/build.sh                 # web + api 이미지 모두 빌드 (build context = 저장소 루트)
./scripts/build.sh api             # api 만 (apps/api/Dockerfile)
./scripts/build.sh web             # web 만 (apps/web/Dockerfile)
# Windows: scripts/build.ps1 / scripts/build.bat 동일 인자
```

## Architecture

### Backend

**멀티테넌시**: 단일 DB 스키마 + `tenant_id` 컬럼으로 논리 격리. `TenantMiddleware`가 `/t/:tenantSlug/*path` 경로의 요청에서 slug → tenantId를 resolve하여 `req.tenantId`에 주입.

**모듈 구조**:
- `admin/` — 관리자 인증 (JWT, bcrypt), PLATFORM_ADMIN / TENANT_ADMIN 역할 분리
- `oauth/authorize/` — Authorization Code 흐름 시작. `PendingRequestStore`(인메모리)에 요청 상태 저장. GET 요청에서 `Accept: text/html` 감지 시 프론트엔드 `/login` 페이지로 리다이렉트
- `oauth/token/` — 토큰 발급: `authorization_code`, `refresh_token`, `client_credentials` grant 처리. RS256 JWT access token, opaque refresh token
- `oauth/keys/` — RSA 서명 키 관리 (DB 저장), JWKS 엔드포인트
- `oauth/revoke/` — 토큰 폐기
- `oauth/discovery/` — `.well-known/openid-configuration`
- `external-auth/` — 외부 인증 프로바이더 관리. `client_id`와 이메일 도메인(`email_domains`)을 조합해
  `client_id` 일치+도메인 일치 → client 기본(도메인 없음) → 테넌트 전체+도메인 일치 → 테넌트 전체 기본 순으로 선택한다.
  도메인은 저장 시 trim·`@` 제거·소문자화·중복 제거하며 정확히 일치해야 하고, 미매칭이면 로컬 비밀번호 인증으로 폴백한다.
- `users/` — 테넌트 내 사용자 CRUD, UserProfile(JSONB)
- `tenants/` — 테넌트 및 TenantSettings CRUD
- `profile-schema/` — JSON Schema Draft-07 기반 사용자 프로필 스키마 버전 관리
- `common/profile/` — `omitNullValues()`. **`user_profiles.profile_jsonb` 는 값 없음을 키 부재로만 표현한다**(`null` 값 키를 두지 않는다). 저장 경로(`users.service` 생성·수정, 외부 인증 `applyFieldMapping`)와 읽기 경로(UserInfo 클레임 빌더) 양쪽에서 강제한다. `null` 클레임을 그대로 내보내 소비자를 깨뜨린 전례가 있다(2026-09-02). `false`·`0`·`''` 는 유효한 값이므로 남긴다.
- `common/audit/` — AuditService: 모든 중요 동작을 AuditLog 테이블에 기록
- `common/crypto/` — CryptoUtil: bcrypt hash/verify, PKCE S256 검증, sha256Hex
- `common/notification/` — ezAria 알림 채널. `EzariaClient`(봇 API 전송), `PendingApprovalNotifierService`(승인 대기 알림), `PendingApprovalDigestService`(매일 09:00 KST 잔량 다이제스트)

**트랜잭션 패턴**: 여러 엔티티를 함께 저장할 때 `dataSource.transaction(async (manager) => { ... })` 사용. 감사 로그(`auditService.record()`)는 반드시 트랜잭션 커밋 후 호출.

**AuditContext 패턴**: 컨트롤러에서 `{ actorId, actorType, ipAddress, userAgent, requestId }`를 구성하여 서비스 메서드에 `ctx` 파라미터로 전달. `...ctx` 스프레드로 AuditEventDto에 병합.

**관리자 인증**: `AdminJwtGuard` → JWT 검증 (`type: 'admin'` 클레임 확인). `PlatformAdminGuard` → `role === PLATFORM_ADMIN`. `TenantAdminGuard` → PLATFORM_ADMIN이거나, TENANT_ADMIN이면서 경로의 `:tenantId`가 **배정된 테넌트인지** `admin_user_tenants`를 조회해 확인.

**관리자의 다중 테넌트**: 한 TENANT_ADMIN은 `admin_user_tenants`(N:M) 매핑으로 **여러 테넌트를 배정**받을 수 있다. 이 표가 접근 권한의 단일 진실이며 `admin_users.tenant_id` 컬럼은 제거됐다. **배정 목록을 JWT에 담지 않는다** — 담으면 배정을 해제해도 토큰이 만료될 때까지 접근이 유지되므로, 가드가 매 요청 DB를 조회해 회수가 즉시 반영되게 한다(`AdminTenantAccessService`). 배정은 PLATFORM_ADMIN만 변경할 수 있고, TENANT_ADMIN은 최소 1개가 필요하며 PLATFORM_ADMIN에게는 배정하지 않는다(역할에 전체 접근이 내재). 생성·수정 API는 `tenantIds` 배열을 **전체 교체**로 받는다. 프런트는 로그인 응답과 `GET /admin/auth/me`가 주는 목록을 localStorage에 캐시해 라우터 가드를 동기로 유지하지만, 이는 UX 장치이며 실제 차단은 서버가 한다. 배정이 2개 이상이면 로그인 후 `/admin/select-tenant` 선택 화면과 사이드바 전환 드롭다운이 나타나고, 1개면 기존과 동일하게 곧바로 대시보드로 간다.

**권한 부족은 403**: 인증 실패(토큰 부재·위조·만료)만 401이고, 역할·테넌트 경계 위반은 `ForbiddenException`(403)이다. 프런트 `http.ts`의 401 인터셉터가 무조건 로그아웃시키므로, 권한 부족에 401을 쓰면 로그인한 관리자가 권한 없는 화면에 진입하기만 해도 세션이 파기된다(2026-09-23).

**엔티티 목록**: Tenant, TenantSettings, User, UserProfile, ProfileSchemaVersion, OAuthClient, OAuthClientRedirectUri, AuthorizationCode, AccessToken, RefreshToken, Consent, SigningKey, AuditLog, AdminUser, AdminUserTenant, EmailVerificationToken

**회원가입 활성화 정책**: 공개 회원가입(`allowRegistration`) 시 신규 사용자 상태는 `TenantSettings`로 결정된다. `emailVerificationRequired`가 켜지면 `autoActivateRegistration`보다 우선하며, 사용자는 INACTIVE로 생성되고 가입 이메일의 인증 링크(`/verify-email`)를 클릭하면 활성화된다. 메일 발송은 전역 SMTP 접속 설정(`app.config.ts`의 `smtp`, `.env`의 `SMTP_HOST/PORT/USER/PASS/SECURE/TLS_REJECT_UNAUTHORIZED`)을 사용하는 `common/mail/MailService`가 담당하며, SMTP 미설정 시 인증 링크를 서버 로그로만 출력한다(개발용 폴백). 발신자 주소(`mailFrom`)와 개발용 강제 수신자(`mailDevRedirectTo`)는 환경변수가 아닌 **테넌트별 설정(`TenantSettings`)** 으로 관리한다: `mailFrom` 미설정 시 하드코딩 기본값을 쓰고, `mailDevRedirectTo`는 `NODE_ENV=development`에서만 설정·적용된다(production에서는 저장 API가 무시하고 관리 UI에도 노출되지 않음 — 서버가 내려주는 `mailDevRedirectEditable` 플래그로 판단). 인증 토큰은 `EmailVerificationToken`에 sha256 해시로 저장된다(`oauth/authorize/email-verification.service.ts`).

**승인 대기 알림**: 이메일 인증과 자동 활성화가 모두 꺼진 상태로 공개 가입이 발생하면 사용자는 관리자가 직접 활성화해야 하므로, `users.pendingApprovalSince`에 표식을 남기고(활성화 시 `null`로 해제) 테넌트별 ezAria 채팅방으로 **가입 즉시 1건 + 매일 09:00(KST) 잔량 다이제스트**를 발송한다. `status=INACTIVE`의 네 의미는 `deactivatedAt`(탈퇴) → `approvalHeldAt`(가입 보류) → `pendingApprovalSince`(승인 대기) → 모두 없음(이메일 인증 대기) 순으로 판정한다. 관리자는 승인 대기 사용자를 **가입 보류**(단건 `POST :id/hold`, 일괄 `POST bulk/hold`)하거나 **일괄 승인**(`POST bulk/activate`, 건별 부분 성공)할 수 있고, 보류 시 `approvalHeldAt`이 기록되어 승인 대기 집계·알림에서 즉시 제외된다(`pendingApprovalSince`는 신청 이력으로 보존, 보류 해제는 활성화로만 가능, 사유는 감사 로그 `USER.APPROVAL_HELD`의 metadata에만 저장). 봇 토큰·API base·관리 UI 링크 base는 전역 환경변수(`EZARIA_BOT_TOKEN`, `EZARIA_BOT_BASE_URL`, `ADMIN_BASE_URL`), 알림 사용 여부와 수신 채팅방은 **테넌트별 설정**(`pendingApprovalNotifyEnabled`, `ezariaChatRoomId`)으로 관리한다. 세 조건이 모두 충족되지 않으면 발송을 건너뛰고 로그만 남기며(SMTP 미설정 폴백과 동일), 알림 실패는 가입을 실패시키지 않는다. 알림 본문에는 마스킹된 이메일만 넣는다. 다이제스트는 `pg_try_advisory_xact_lock`으로 인스턴스 간 1회 실행을 보장한다. 관리자가 승인 대기·가입 보류 사용자를 활성화하면 `UsersService.activate()`가 사용자에게 **가입 승인 완료 안내 메일**을 보낸다(`MailService.sendApprovalCompletedEmail`, 단건·일괄·M2M 공통). 판정은 활성화 직전 `status=INACTIVE` + `pendingApprovalSince` 있음 + `deactivatedAt` 없음이며, 탈퇴 계정 복구나 이메일 인증 대기 사용자의 수동 활성화에는 보내지 않는다. 테넌트 토글 없이 항상 시도하고(SMTP 미설정 시 로그만), 저장·감사 로그 이후 best-effort로 보내 실패해도 활성화는 성공한다. 본문에 로그인 링크는 없다 — 사용자 레코드에 가입 클라이언트가 남지 않아 유효한 링크를 만들 수 없다.

### Frontend

**스택**: Vue 3 + Pinia + Vue Router 4 + Tailwind CSS v4 + axios

**레이아웃**: `meta.layout: 'auth'`이면 인증 레이아웃, 없으면 기본 관리자 레이아웃. `meta.public: true`이면 라우터 가드 우회.

**라우트 구조**:
- `/login` — 엔드유저 OAuth 로그인 폼 (`OAuthLoginView.vue`)
- `/admin/login`, `/admin/bootstrap` — 관리자 인증
- `/admin/select-tenant` — 여러 테넌트를 배정받은 관리자의 테넌트 선택
- `/admin/tenants/*` — Platform Admin 전용 (테넌트 관리)
- `/admin/admins/*` — Platform Admin 전용 (관리자 계정 관리)
- `/admin/tenants/:tenantId/clients/*` — 클라이언트 관리
- `/admin/tenants/:tenantId/users/*` — 사용자 관리
- `/admin/tenants/:tenantId/schemas/*` — 프로필 스키마 관리
- `/admin/tenants/:tenantId/audit` — 감사 로그

**API 클라이언트**: `src/api/` 폴더의 각 모듈별 파일. 공통 axios 인스턴스(`src/api/http.ts`)에 401 인터셉터(→ `/admin/login`)가 달려 있음. **OAuth 엔드포인트 호출 시 별도 `axios.create()` 인스턴스를 사용해야 함** (401이 관리자 로그아웃을 트리거하지 않도록).

**조회 실패 표시**: 목록·대시보드는 `catch`에서 `utils/api-error.ts`의 `toApiErrorMessage()`로 문구를 얻어 `components/shared/ErrorState.vue`로 보여준다. 문구와 모양이 화면마다 갈라지지 않게 한 곳에 모았다. 401은 인터셉터가 처리하므로 매핑하지 않고, 403은 재시도해도 결과가 같아 재시도 버튼을 감춘다.

**프로필 폼**: `UserCreateView.vue`에서 활성 스키마를 조회하여 field type(string/number/boolean/enum)에 따라 동적 폼 렌더링.

### OAuth 플로우 요약

| 클라이언트 타입 | Grant | 특징 |
|---|---|---|
| `PUBLIC` | authorization_code + PKCE | code_challenge/code_verifier 필수, client_secret 없음 |
| `CONFIDENTIAL` | authorization_code | client_secret Basic Auth 또는 body 전달 |
| `CONFIDENTIAL` | client_credentials | 서버 간 M2M, 사용자 없음 |

Refresh token은 rotation + family 추적 방식. 재사용 감지 시 동일 family 전체 폐기.

### DB / 마이그레이션

TypeORM DataSource 설정: `apps/api/src/database/data-source.ts`. 엔티티: `apps/api/src/database/entities/`. 마이그레이션: `apps/api/src/database/migrations/`.

환경변수: `.env` 파일 (DATABASE_URL, JWT_SECRET, JWT_ISSUER, API_PREFIX, LOGIN_PAGE_URL 등).

> **DB 접속**: `DATABASE_URL` 하나로 지정한다(`postgresql://user:password@host:port/dbname`). 비밀번호의 `@`·`:`·`/` 는 퍼센트 인코딩하고, TLS 가 필요하면 `?sslmode=require`(검증까지 원하면 `verify-full`)를 덧붙인다. 해석은 `database/database-url.ts`의 `resolveDatabaseConnection()`으로 단일화되어 런타임(`DatabaseModule`)과 마이그레이션 CLI(`data-source.ts`)가 같은 결과를 쓴다. **형식이 잘못되면 기동 시점에 오류로 실패한다** — 조용히 localhost 로 떨어져 엉뚱한 DB 에 붙지 않게 하기 위해서다. 개별 `DB_HOST`/`DB_PORT`/`DB_USERNAME`/`DB_PASSWORD`/`DB_NAME` 은 폐기 예정 폴백으로만 남아 있다(쓰면 경고 로그).

> **엔티티 등록**: DataSource 에 올릴 엔티티는 `database/entities/index.ts`의 `ALL_ENTITIES` 한 곳에만 정의한다. 런타임과 CLI 가 목록을 각각 들고 있던 탓에 `AdminUserTenant` 가 런타임에서만 누락돼 `No metadata for ... was found` 로 실패한 전례가 있다(2026-09-23). 엔티티를 새로 만들면 export 와 함께 이 배열에도 추가한다.

> **issuer 규칙**: `JWT_ISSUER`는 외부에서 보이는 전체 base URL이며 `API_PREFIX`가 설정된 경우 그 prefix까지 포함해야 한다(예: `https://auth.example.com/api`). issuer 계산은 `common/tenant/issuer.util.ts`의 `resolveTenantIssuer()`로 단일화되어 있어 discovery 문서의 `issuer`/엔드포인트 URL과 access token의 `iss` 클레임이 항상 일치한다. 테넌트별 `issuer` 컬럼이 설정되면 그 값을 그대로 사용하고, 없으면 `{JWT_ISSUER}/t/{slug}`로 폴백한다.

### Swagger

백엔드: 비프로덕션 환경에서 `http://localhost:3000/docs`

Example server: `http://localhost:3001/docs`

## Documentation

`docs/`는 SDLC 단계별 산출물 저장소다. 작성 규칙·디렉터리 구조·파일명 규칙·추적성 규칙은 [docs/README.md](docs/README.md)를 따른다. 되돌리기 어려운 기술 결정은 `docs/adr/`에 기록한다(예: `0001-auth-strategy`, `0002-rbac-model`, `0003-data-standards`). 모든 문서는 한국어로 작성한다.

## Agent Operating Rules

### Edit Workflow
- 모든 에이전트는 파일을 편집하기 전에 현재 저장소에서 직접 작업하지 말고 별도 `git worktree`를 생성해 작업한다.
- worktree 브랜치는 작업 유형에 맞는 prefix와 목적이 드러나는 짧은 이름을 사용한다. prefix는 `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `style` 중 하나를 선택한다. 예: `feat/<task-slug>`, `fix/<task-slug>`, `docs/<task-slug>`.
- worktree 생성 전에는 `git status --short --branch`로 현재 브랜치와 미커밋 변경을 확인한다.
- 기존 사용자 변경사항을 되돌리거나 덮어쓰지 않는다. 충돌이 있으면 해당 변경을 보존한 상태로 해결한다.
- 편집, 테스트, 검증은 생성한 worktree 안에서 수행한다.
- 작업이 끝나면 변경사항을 커밋하고 원격 브랜치로 push한다.
- push 후 검증이 모두 통과했으면 `develop`에 병합하고 원격으로 push한다 (절차는 5단계 참조).
- 병합까지 마친 뒤 사용자에게 브랜치명, 커밋 해시, 병합 결과, 실행한 검증 명령을 보고한다.

### Suggested Commands
- Create: `git worktree add .worktree/<task-slug> -b <prefix>/<task-slug>` (prefix: feat|fix|docs|chore|refactor|test|style)
- Work: `cd .worktree/<task-slug>`
- Verify: 프로젝트에 맞는 테스트, 린트, 빌드 명령 실행
- Commit: `git add <files> && git commit -m "<message>"`
- Push: `git push -u origin feat/<task-slug>`
- Sync: `git fetch origin develop && git merge origin/develop` (작업 브랜치에서 충돌 선해소)
- Merge: `git checkout develop && git pull --ff-only origin develop && git merge --no-ff feat/<task-slug>`
- Publish: `git push origin develop`

## Development Process (개발 프로세스 표준)

모든 기능 개발 및 수정 작업은 아래 5단계 프로세스를 반드시 준수한다.

### 1단계 — 요구사항 수집 및 분석

사용자 요청을 받으면 구현 전에 먼저 아래를 수행한다.

- 요청 내용을 분석하고 브레인스토밍한다 (기능 범위, 영향 범위, 엣지 케이스, 대안).
- 불명확한 항목은 사용자에게 질문하여 확인한다.
- **요구사항정의서**를 작성한다: `docs/requirements/YYYY-MM-DD-<topic>-requirements.md`
  - 문제 정의와 목표, 기능/비기능 요구사항, 제외 범위, 성공 기준 포함.

문서 작성 후 커밋한 뒤 사용자에게 보고하여 승인을 받는다.

### 2단계 — 설계 및 계획 수립

요구사항이 확정되면 구현 전에 아래 두 문서를 작성한다.

- **개발설계서**: `docs/specs/YYYY-MM-DD-<topic>-spec.md`
  - 아키텍처, API, 데이터 모델, UI/UX 설계, 보안/성능 제약, 관련 요구사항 링크 포함.
- **개발계획서**: `docs/plans/YYYY-MM-DD-<topic>-plan.md`
  - Goal, 변경 파일 목록, **체크박스 작업 단계**, 검증 명령과 기대 결과, 리스크 포함.
  - 체크박스 형식 예시: `- [ ] API 엔드포인트 구현`

문서 작성 후 커밋한 뒤 사용자에게 보고하고 승인을 받은 뒤 구현을 시작한다.

### 3단계 — 단위 작업 구현

개발계획서의 체크박스 순서대로 작업한다.

- 각 단위 작업 완료 시 개발계획서의 해당 체크박스를 `- [x]`로 변경한다.
- **코드 변경과 계획서 체크박스 갱신을 같은 커밋에 포함한다.**
- 계획이 변경되면 코드만 바꾸지 말고 계획서도 함께 갱신한다.

### 4단계 — 빌드 및 테스트

모든 작업이 완료되면 아래를 순서대로 실행한다.

```
bun run lint
bun run typecheck
bun run test
bun run build
```

실패 시 원인을 수정하고 재실행한다. 통과 후 다음 단계로 진행한다.

### 5단계 — 개발완료보고서 작성 · develop 병합 · 알림

**순서를 지킨다: 보고서 작성 → develop 병합 및 push → 알림 발송.** 알림은 병합 결과를 담아야 하므로 반드시 마지막이다.

#### 5-1. 개발완료보고서

- **개발완료보고서**를 작성한다: `docs/reviews/YYYY-MM-DD-<topic>-review.md`
  - 구현 요약, 완료된 작업 목록, 빌드/테스트 실행 결과, 남은 리스크 또는 후속 작업 포함.
  - 관련 요구사항정의서, 개발설계서, 개발계획서 링크 포함.

#### 5-2. develop 병합 및 push

4단계 검증이 **모두 통과한 경우에만** 수행한다.

- 작업 브랜치의 모든 변경을 커밋하고 원격에 push한다.
- 작업 브랜치에서 최신 `develop`을 먼저 병합해 충돌을 해소한다. 충돌 해소는 `develop`이 아니라 작업 브랜치에서 한다.
- 병합으로 코드가 바뀌었으면 4단계 검증을 다시 실행한다.
- `develop`으로 옮겨 작업 브랜치를 `--no-ff`로 병합하고 push한다.

```bash
# 작업 worktree에서
git push -u origin <branch>
git fetch origin develop && git merge origin/develop   # 충돌은 여기서 해소
bun run lint && bun run typecheck && bun run test && bun run build   # 병합으로 코드가 바뀌었으면 재검증

# 메인 worktree에서
git checkout develop && git pull --ff-only origin develop
git merge --no-ff <branch> -m "Merge branch '<branch>' into develop"
git push origin develop
```

**병합하지 말아야 하는 경우** — 아래에 해당하면 병합을 중단하고 사용자에게 판단을 요청한다.

- 4단계 검증 중 하나라도 실패했을 때 (기존 저장소 baseline 오류는 예외이나, 신규 유입이 없음을 확인하고 보고서에 명시한다).
- 충돌을 안전하게 해소할 수 없거나 다른 사람의 변경을 덮어써야 할 때.
- push 권한이나 자격증명이 없어 `develop` push가 실패할 때.

#### 5-3. 알림

`develop` push가 성공한 뒤 개인 알림 채널로 완료 상황을 간략히 알린다 (브랜치명, 주요 변경 내용, 검증 결과, 병합 결과, 남은 작업).

- **1순위 — ezaria**: `ezaria-personal-notify` 스킬이 있으면 해당 스킬의 절차에 따라 개인 채팅방으로 발송한다.
- **2순위 — 텔레그램**: `ezaria-personal-notify` 스킬이 없을 때만 `telegram-cli -V`로 사용 가능 여부를 확인한다. 버전이 출력되면 `telegram-cli "<메시지>"` 한 줄로 발송한다.
- 두 수단을 모두 사용할 수 없으면 알림 단계를 건너뛴다.
- 병합을 건너뛰었거나 실패했으면 알림을 생략하지 말고 **그 사실과 이유를 본문에 명시**해 발송한다.
- **메시지 형식**: 브랜치명 · 주요 변경 · 검증 결과 · 병합 결과 · 남은 작업을 5줄 내외로 요약한다.

```bash
# ezaria-personal-notify 스킬이 없을 때만 실행
telegram-cli -V || echo "telegram-cli 미설치 — 알림 생략"
telegram-cli "[Authori] <작업명> 완료
• 브랜치: <branch>
• 변경: <핵심 변경 요약>
• 검증: <lint/test/build 결과>
• 병합: develop 병합 및 push 완료 (<merge commit>) / 또는 미수행 사유
• 남은 작업: <후속 또는 없음>"
```

### 문서-코드 추적성

```
요구사항정의서 (requirements/) → 개발설계서 (specs/) → 개발계획서 (plans/) → 개발완료보고서 (reviews/)
```

모든 문서는 이전 단계 문서를 링크하여 추적성을 유지한다.

### 릴리스 · 버전 상향

"X.Y.Z 로 올려줘" · "X.Y.Z 버전으로 올려줘" · "X.Y.Z 릴리스 진행해줘" 같은 버전 요청은 **버전 파일만 고치는 일이 아니라 릴리스 파이프라인의 시작 승인**이다. 손대기 전에 [AGENTS.md](AGENTS.md) 의 「릴리스 파이프라인 (CI/CD)」 · 「버전 상향」 · 「릴리스 노트 (태그마다 한 번)」 세 절을 읽고 그대로 따른다. 절차의 단일 출처는 AGENTS.md 이며 여기에는 옮겨 적지 않는다(두 벌이 되면 어긋난다).

- **한 번의 요청으로 이어서 끝내는 범위(1~6단계).** 릴리스 노트 작성(`Status: Draft`) → 버전 bump(`scripts/bump-version.sh bump X.Y.Z`) → `main` 병합 · push → 이미지 빌드(`jenkins-cicd` 스킬 `run authori-build-images BUILD_TAG=X.Y.Z`) → git 태그 · 노트 확정. **중간에 "이어서 진행할까요?" 라고 묻지 않는다.**
- **멈추는 곳.** 개발 서버 배포(7단계)와 운영 서버 배포(10단계)는 각각 별도 승인이 있어야 넘어간다. 어느 단계든 실패하면 다음으로 가지 않고 오류 원문과 함께 보고한다.
- **범위를 좁힌 요청.** 사용자가 "버전만 올려줘" 처럼 명시했을 때만 bump 에서 멈춘다.

이 절이 없던 탓에 1.4.3 요청에서 버전 파일만 올리고 멈춘 전례가 있다(2026-12-03) — Claude Code 는 AGENTS.md 를 자동으로 읽지 않으므로 이 진입점이 필요하다.
