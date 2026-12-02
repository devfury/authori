import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { MailService, VerificationEmailParams } from './mail.service';

jest.mock('nodemailer');

function makeService(host: string): MailService {
  const config = {
    get: (key: string) => {
      if (key === 'app.smtp')
        return { host, port: 587, secure: false, user: '', pass: '', tlsRejectUnauthorized: true };
      if (key === 'app.nodeEnv') return 'development';
      return undefined;
    },
  } as unknown as ConfigService;
  return new MailService(config);
}

describe('MailService', () => {
  const sendMail = jest.fn();

  const baseParams: VerificationEmailParams = {
    to: 'user@example.com',
    verifyUrl: 'https://auth.example.com/verify-email?token=abc',
    serviceName: 'Acme',
    brandColor: null,
    ttlSeconds: 86400,
  };

  function buildService(nodeEnv: 'development' | 'production') {
    const config = {
      get: jest.fn((key: string) => {
        if (key === 'app.smtp') {
          return {
            host: 'smtp.example.com',
            port: 587,
            secure: false,
            user: 'u',
            pass: 'p',
            tlsRejectUnauthorized: true,
          };
        }
        if (key === 'app.nodeEnv') return nodeEnv;
        return undefined;
      }),
    };
    return new MailService(config as never);
  }

  beforeEach(() => {
    sendMail.mockReset();
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });
  });

  it('테넌트 from이 없으면 기본 발신자를 사용한다', async () => {
    const service = buildService('development');
    await service.sendVerificationEmail({ ...baseParams, from: null });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'Authori <no-reply@authori.local>' }),
    );
  });

  it('테넌트 from이 있으면 그 값을 발신자로 사용한다', async () => {
    const service = buildService('development');
    await service.sendVerificationEmail({ ...baseParams, from: 'Acme <no-reply@acme.com>' });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'Acme <no-reply@acme.com>' }),
    );
  });

  it('development에서 devRedirectTo가 설정되면 수신자를 강제 변경한다', async () => {
    const service = buildService('development');
    await service.sendVerificationEmail({ ...baseParams, devRedirectTo: 'dev@acme.com' });

    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'dev@acme.com' }));
  });

  it('production에서는 devRedirectTo가 설정되어도 원래 수신자로 발송한다', async () => {
    const service = buildService('production');
    await service.sendVerificationEmail({ ...baseParams, devRedirectTo: 'dev@acme.com' });

    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'user@example.com' }));
  });

  it('devRedirectTo가 없으면 원래 수신자로 발송한다', async () => {
    const service = buildService('development');
    await service.sendVerificationEmail({ ...baseParams, devRedirectTo: null });

    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'user@example.com' }));
  });

  it('development에서 devRedirectTo에 콤마로 여러 주소를 넣으면 모두에게 발송한다', async () => {
    const service = buildService('development');
    await service.sendVerificationEmail({
      ...baseParams,
      devRedirectTo: 'dev1@acme.com, dev2@acme.com , dev3@acme.com',
    });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: ['dev1@acme.com', 'dev2@acme.com', 'dev3@acme.com'] }),
    );
  });

  it('devRedirectTo가 콤마와 공백뿐이면 원래 수신자로 발송한다', async () => {
    const service = buildService('development');
    await service.sendVerificationEmail({ ...baseParams, devRedirectTo: ' , ' });

    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'user@example.com' }));
  });
});

describe('MailService.sendApprovalCompletedEmail', () => {
  const sendMail = jest.fn();

  beforeEach(() => {
    sendMail.mockReset();
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });
  });

  it('승인 완료 제목·본문으로 가입 이메일에 발송한다', async () => {
    await makeService('smtp.example.com').sendApprovalCompletedEmail({
      to: 'user@example.com',
      serviceName: 'Acme',
      from: 'Acme <no-reply@acme.test>',
    });

    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0] as { subject: string; html: string };
    expect(mail).toEqual(
      expect.objectContaining({
        from: 'Acme <no-reply@acme.test>',
        to: 'user@example.com',
        subject: '[Acme] 가입 승인 완료 안내',
      }),
    );
    expect(mail.html).toContain('가입 신청이 승인되어 계정이 활성화되었습니다');
  });

  it('from이 없으면 기본 발신자를, development의 devRedirectTo가 있으면 강제 수신자를 쓴다', async () => {
    await makeService('smtp.example.com').sendApprovalCompletedEmail({
      to: 'user@example.com',
      serviceName: 'Acme',
      devRedirectTo: 'dev@example.com',
    });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'Authori <no-reply@authori.local>', to: 'dev@example.com' }),
    );
  });

  it('serviceName의 HTML을 이스케이프한다', async () => {
    await makeService('smtp.example.com').sendApprovalCompletedEmail({
      to: 'user@example.com',
      serviceName: '<script>alert(1)</script>',
    });

    const mail = sendMail.mock.calls[0][0] as { html: string };
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
  });

  it('SMTP 미설정이면 발송하지 않고 throw 없이 반환한다', async () => {
    await expect(
      makeService('').sendApprovalCompletedEmail({ to: 'u@e.com', serviceName: 'svc' }),
    ).resolves.toBeUndefined();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('발송 실패는 호출자에게 전파한다', async () => {
    sendMail.mockRejectedValue(new Error('smtp down'));
    await expect(
      makeService('smtp.example.com').sendApprovalCompletedEmail({
        to: 'u@e.com',
        serviceName: 'svc',
      }),
    ).rejects.toThrow('smtp down');
  });
});

describe('MailService.isConfigured', () => {
  it('SMTP host 미설정이면 false', () => {
    expect(makeService('').isConfigured).toBe(false);
  });

  it('SMTP host 설정이면 true', () => {
    expect(makeService('smtp.example.com').isConfigured).toBe(true);
  });

  it('미설정 상태에서 재설정 메일은 throw 없이 반환한다', async () => {
    await expect(
      makeService('').sendPasswordResetEmail({
        to: 'u@e.com',
        resetUrl: 'https://x/reset?token=t',
        serviceName: 'svc',
        ttlSeconds: 3600,
      }),
    ).resolves.toBeUndefined();
  });
});
