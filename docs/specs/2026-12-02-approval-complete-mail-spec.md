# 개발설계서 — 가입 승인 완료 안내 메일

- 작성일: 2026-12-02
- 관련 요구사항: [2026-12-02-approval-complete-mail-requirements.md](../requirements/2026-12-02-approval-complete-mail-requirements.md)

## 1. 범위

관리자가 가입을 승인(활성화)할 때 사용자에게 승인 완료 안내 메일을 보낸다. 백엔드 `apps/api` 의 `MailService` 와 `UsersService` 만 바꾼다. API 계약·DB 스키마·프런트엔드는 바뀌지 않는다.

## 2. 아키텍처

활성화 경로는 세 곳이지만 모두 `UsersService.activate()` 를 거친다.

| 경로 | 호출 |
|---|---|
| 관리 API 단건 활성화 | `users.controller.ts` → `activate()` |
| 일괄 승인 `POST bulk/activate` | `bulkActivate()` → 건별 `activate()` |
| M2M 사용자 API | `rbac/m2m-users.controller.ts` → `activate()` |

따라서 발송 판정과 발송을 **`activate()` 한 곳**에 둔다(FR-4). 이메일 인증 링크 클릭(`email-verification.service.ts`)과 자동 활성화(`authorize.service.ts`)는 `activate()` 를 거치지 않으므로 자연히 대상에서 빠진다(FR-3).

### 2.1 `UsersService.activate()` 흐름

```
1. findOne(tenantId, id)                     — 없으면 NotFoundException (기존)
2. wasPendingApproval 판정                    — 상태를 바꾸기 전에 계산
3. status=ACTIVE, 표식 3종 null → save       — 기존
4. auditService.record(USER.ACTIVATED)       — 기존
5. wasPendingApproval 이면 sendApprovalCompletedMail(tenantId, user)   — 신규, best-effort
```

판정식(FR-2):

```ts
const wasPendingApproval =
  user.status === UserStatus.INACTIVE &&
  user.pendingApprovalSince !== null &&
  user.deactivatedAt === null;
```

- `approvalHeldAt` 은 보지 않는다 — 보류 사용자의 활성화도 승인이다.
- `hold()` 의 `isPendingApproval` 과 조건이 다르므로(`approvalHeldAt === null` 유무) 공용화하지 않는다.
- 3단계에서 `pendingApprovalSince` 를 지우므로 판정은 반드시 그 전에 한다. 승인된 사용자에 대해 `activate()` 가 다시 호출돼도 표식이 이미 없어 재발송되지 않는다.

### 2.2 발송 헬퍼 (실패 격리, FR-8)

`deactivate()` 의 비활성화 안내 메일과 같은 형태로, 테넌트 조회까지 `try` 안에 넣는다.

```ts
private async sendApprovalCompletedMail(tenantId: string, user: User): Promise<void> {
  try {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId }, relations: ['settings'] });
    await this.mailService.sendApprovalCompletedEmail({
      to: user.email,
      serviceName: tenant?.name ?? '계정',
      from: tenant?.settings?.mailFrom ?? null,
      devRedirectTo: tenant?.settings?.mailDevRedirectTo ?? null,
    });
  } catch (error) {
    this.logger.error(`승인 완료 안내 메일 처리 실패 userId=${user.id}: ${(error as Error).message}`);
  }
}
```

- 테넌트 설정으로 발송을 가리지 않는다(FR-5). 비활성화 메일과 달리 `emailVerificationRequired` 조건이 없다.
- 예외를 삼키므로 `bulkActivate()` 에서 메일 실패가 해당 건을 실패 목록으로 보내지 않는다.
- 발송은 `await` 한다(기존 메일과 동일). 일괄 승인은 건별 순차 처리라 SMTP 지연이 응답 시간에 더해진다 — 6절 참조.

### 2.3 `MailService.sendApprovalCompletedEmail()`

```ts
export interface ApprovalCompletedEmailParams {
  to: string;
  serviceName: string;
  from?: string | null;
  devRedirectTo?: string | null;
}
```

기존 세 메서드와 같은 구조다.

- 제목: `[<serviceName>] 가입 승인 완료 안내` (FR-7)
- SMTP 미설정: `SMTP 미설정 — 승인 완료 안내 메일을 발송하지 않습니다. to=...` 경고 로그 후 반환(FR-5)
- 수신자: `resolveRecipient(to, devRedirectTo)` (FR-6)
- 발신자: `from || DEFAULT_MAIL_FROM` (FR-6)
- 발송 실패: 오류 로그 후 rethrow — 격리는 호출자가 한다.

본문(`renderApprovalCompletedHtml`)은 비활성화 안내 메일과 같은 카드 레이아웃이다. `serviceName` 은 `escapeHtml` 한다(NFR-2).

> **<서비스 이름>**
> **가입 승인 완료 안내**
> 가입 신청이 승인되어 계정이 활성화되었습니다. 이제 가입하신 이메일과 비밀번호로 서비스에 로그인하실 수 있습니다.

로그인 링크·버튼은 넣지 않는다(요구사항 5절).

## 3. API · 데이터 모델 · UI

변경 없음. 활성화 API 의 요청·응답·상태 코드가 그대로다.

## 4. 보안

- 메일은 가입 시 입력한 이메일로만 간다. 본문에 토큰·링크·개인정보가 없다.
- 개발 환경에서는 `mailDevRedirectTo` 로 실 사용자 오발송을 막는다(기존 규칙).
- `UsersService` 의 실패 로그에는 `userId` 만 남긴다(NFR-3).

## 5. 테스트 설계 (NFR-4)

`users.service.spec.ts`

| 케이스 | 기대 |
|---|---|
| 승인 대기 사용자 활성화 | `sendApprovalCompletedEmail` 1회, `to`·`serviceName`·`from`·`devRedirectTo` 일치 |
| 가입 보류 사용자 활성화 | 발송 |
| 탈퇴(`deactivatedAt` 있음) 사용자 활성화 | 미발송 |
| 이메일 인증 대기(표식 없음) 사용자 활성화 | 미발송 |
| 이미 ACTIVE 인 사용자 활성화 | 미발송 |
| 발송은 감사 로그 기록 이후 | 호출 순서 검증 |
| 메일 발송 실패 | `activate()` 가 throw 하지 않음 |
| 테넌트 조회 실패 | `activate()` 가 throw 하지 않음 |
| `bulkActivate` | 성공 건마다 1통, 메일 실패 건도 `succeeded` |

`mail.service.spec.ts`

| 케이스 | 기대 |
|---|---|
| 승인 완료 메일 발송 | 제목 형식, 본문에 안내 문구, 수신자·발신자 |
| `serviceName` 에 HTML 포함 | 이스케이프 |
| SMTP 미설정 | throw 없이 반환, `sendMail` 미호출 |

M2M 경로는 같은 `activate()` 를 호출하므로 서비스 테스트로 갈음한다.

## 6. 제약과 대안

- **일괄 승인의 응답 지연**: 건별로 SMTP 왕복이 더해진다. 대안으로 fire-and-forget(`void`)을 검토했으나, 기존 메일이 모두 `await` 이고 프로세스 종료 시 유실·미처리 rejection 위험이 있어 채택하지 않았다. 대량 승인에서 지연이 문제 되면 발송 큐 도입을 별도 작업으로 다룬다.
- **별도 서비스로 분리**: `PendingApprovalNotifierService` 처럼 전용 서비스를 둘 수도 있으나, 조건 판정이 `activate()` 내부 상태에 의존하고 분량이 작아 `UsersService` 의 private 헬퍼로 둔다.
