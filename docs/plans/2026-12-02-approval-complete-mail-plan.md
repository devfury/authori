# 개발계획서 — 가입 승인 완료 안내 메일

- 작성일: 2026-12-02
- 관련 요구사항: [2026-12-02-approval-complete-mail-requirements.md](../requirements/2026-12-02-approval-complete-mail-requirements.md)
- 관련 설계: [2026-12-02-approval-complete-mail-spec.md](../specs/2026-12-02-approval-complete-mail-spec.md)
- 브랜치: `feat/approval-complete-mail`

## Goal

관리자가 승인 대기·가입 보류 사용자를 활성화하면 사용자에게 승인 완료 안내 메일을 1통 보낸다. 메일 실패는 활성화를 실패시키지 않는다.

## 변경 파일 목록

| 파일 | 변경 |
|---|---|
| `apps/api/src/common/mail/mail.service.ts` | `ApprovalCompletedEmailParams`, `sendApprovalCompletedEmail()`, `renderApprovalCompletedHtml()` 추가 |
| `apps/api/src/common/mail/mail.service.spec.ts` | 승인 완료 메일 테스트 추가 |
| `apps/api/src/users/users.service.ts` | `activate()` 에 발송 판정·발송 추가, `sendApprovalCompletedMail()` 헬퍼 |
| `apps/api/src/users/users.service.spec.ts` | 발송 판정·실패 격리·일괄 승인 테스트 추가 |
| `CLAUDE.md` | 승인 대기 알림 절에 승인 완료 메일 동작 추가 |

변경 없음: 컨트롤러, DB 스키마·마이그레이션, 프런트엔드.

## 작업 단계

- [x] 1. `MailService.sendApprovalCompletedEmail()` + 템플릿 + 테스트 (FR-5, FR-6, FR-7, NFR-2)
- [x] 2. `UsersService.activate()` 발송 판정·발송·실패 격리 + 테스트 (FR-1~FR-4, FR-8, NFR-3)
- [x] 3. `CLAUDE.md` 갱신
- [x] 4. 4단계 검증 명령 전체 실행 및 통과

1 을 먼저 하는 이유: 2 가 새 메서드에 의존한다. 각 단계는 테스트를 먼저 작성해 실패를 확인한 뒤 구현한다.

## 검증 명령과 기대 결과

```bash
bun run lint        # develop baseline 대비 신규 유입 0건
bun run typecheck   # 타입 오류 없음
bun run test        # 신규 테스트 포함 전체 통과
bun run build       # api·web 빌드 성공
```

## 리스크

| 리스크 | 대응 |
|---|---|
| 일괄 승인 시 건별 SMTP 왕복으로 응답 지연 | 기존 메일과 같은 `await` 방식 유지. 문제 되면 발송 큐를 후속 작업으로 |
| 기존 `activate`·`bulkActivate` 테스트가 `tenantRepo`·`mailService` 를 빈 객체로 주입 | 발송 대상 픽스처를 쓰는 테스트에 목을 주입하도록 함께 수정 |
| 메일 실패가 사용자에게 드러나지 않음 | 서버 오류 로그로 추적. 재발송 기능은 제외 범위 |
