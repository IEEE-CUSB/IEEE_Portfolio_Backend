/**
 * HTTP-level test for accepting / rejecting applications through a share link.
 * Uses the real controller, services, JWT share tokens, ValidationPipe and
 * response interceptor; only the database repositories and the mailer are
 * replaced by in-memory fakes (no emails are sent).
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { SharedApplicationDecisionController } from '../src/admin/recruitment/shared-application-decision.controller';
import { AdminRecruitmentService } from '../src/admin/recruitment/admin-recruitment.service';
import { RecruitmentService } from '../src/recruitment/recruitment.service';
import { VacanciesRepository } from '../src/recruitment/vacancies.repository';
import { ApplicationsRepository } from '../src/recruitment/applications.repository';
import { UsersRepository } from '../src/users/users.repository';
import { MediaService } from '../src/media/media.service';
import { StorageService } from '../src/storage/storage.service';
import { MailService } from '../src/mail/mail.service';
import { VacancyQuestion } from '../src/recruitment/entities/vacancy-question.entity';
import { ResponseInterceptor } from '../src/interceptor/response.interceptor';

const VACANCY_ID = '00000000-0000-4000-8000-00000000000a';
const OTHER_VACANCY_ID = '00000000-0000-4000-8000-00000000000b';
const APP_ID = '11111111-1111-4111-8111-111111111111';
const APP_OTHER_VACANCY = '22222222-2222-4222-8222-222222222222';
const APP_DECIDED = '33333333-3333-4333-8333-333333333333';

describe('Shared application decision (e2e)', () => {
  let app: INestApplication;
  let admin: AdminRecruitmentService;
  let apps: Record<string, any>;
  const sendRecruitmentResultEmail = jest.fn().mockResolvedValue(undefined);

  beforeEach(async () => {
    apps = {
      [APP_ID]: { id: APP_ID, vacancy_id: VACANCY_ID, status: 'PENDING', user: { email: 'a@example.com', name: 'Applicant A' } },
      [APP_OTHER_VACANCY]: { id: APP_OTHER_VACANCY, vacancy_id: OTHER_VACANCY_ID, status: 'PENDING', user: { email: 'b@example.com', name: 'B' } },
      [APP_DECIDED]: { id: APP_DECIDED, vacancy_id: VACANCY_ID, status: 'REJECTED', user: { email: 'c@example.com', name: 'C' } },
    };
    sendRecruitmentResultEmail.mockClear();

    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [SharedApplicationDecisionController],
      providers: [
        AdminRecruitmentService,
        RecruitmentService,
        {
          provide: ApplicationsRepository,
          useValue: {
            findByIdWithUser: jest.fn(async (id: string) => (apps[id] ? { ...apps[id] } : null)),
            save: jest.fn(async (a: any) => (apps[a.id] = { ...a })),
          },
        },
        {
          provide: VacanciesRepository,
          useValue: { findById: jest.fn(async (id: string) => ({ id, title: 'Embedded', society: 'RAS' })) },
        },
        { provide: MailService, useValue: { sendRecruitmentResultEmail } },
        { provide: UsersRepository, useValue: {} },
        { provide: MediaService, useValue: {} },
        { provide: StorageService, useValue: {} },
        { provide: getRepositoryToken(VacancyQuestion), useValue: {} },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    // same global setup as src/create-app.ts
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, transformOptions: { exposeDefaultValues: true } }));
    app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));
    await app.init();
    admin = moduleRef.get(AdminRecruitmentService);
  });

  afterEach(async () => app.close());

  const token = async (vacancyId = VACANCY_ID) => (await admin.createApplicationShare(vacancyId)).token;
  const body = { status: 'ACCEPTED', message: '<p>Welcome!</p>', acknowledged: true, signed_by: 'Ahmed Fathy' };
  const url = (t: string, id: string) => `/recruitment/shared-applications/${t}/${id}/status`;

  it('creates a 30-day share token for a vacancy', async () => {
    const share = await admin.createApplicationShare(VACANCY_ID);
    expect(share.expiresInDays).toBe(30);
    const jwt = app.get(RecruitmentService)['jwtService'];
    const payload = await jwt.verifyAsync<{
      purpose: string;
      vacancyId: string;
      iat: number;
      exp: number;
    }>(share.token);
    expect(payload.purpose).toBe('vacancy_applications_share');
    expect(payload.vacancyId).toBe(VACANCY_ID);
    expect(payload.exp - payload.iat).toBe(30 * 24 * 60 * 60);
  });

  it('accepts a pending application with a valid link and sends one email', async () => {
    const res = await request(app.getHttpServer()).patch(url(await token(), APP_ID)).set('User-Agent', 'jest').send(body);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: APP_ID, status: 'ACCEPTED' });
    expect(apps[APP_ID].status).toBe('ACCEPTED');
    expect(sendRecruitmentResultEmail).toHaveBeenCalledTimes(1);
    expect(sendRecruitmentResultEmail).toHaveBeenCalledWith('a@example.com', expect.objectContaining({ decision: 'accepted', message: '<p>Welcome!</p>' }));
  });

  it('rejects a pending application', async () => {
    const res = await request(app.getHttpServer()).patch(url(await token(), APP_ID)).send({ ...body, status: 'REJECTED', message: undefined });
    expect(res.status).toBe(200);
    expect(apps[APP_ID].status).toBe('REJECTED');
    expect(sendRecruitmentResultEmail).toHaveBeenCalledWith('a@example.com', expect.objectContaining({ decision: 'rejected' }));
  });

  it('refuses without the signed pledge', async () => {
    const t = await token();
    const noAck = await request(app.getHttpServer()).patch(url(t, APP_ID)).send({ ...body, acknowledged: false });
    const noSig = await request(app.getHttpServer()).patch(url(t, APP_ID)).send({ ...body, signed_by: '' });
    expect(noAck.status).toBe(400);
    expect(noSig.status).toBe(400);
    expect(apps[APP_ID].status).toBe('PENDING');
    expect(sendRecruitmentResultEmail).not.toHaveBeenCalled();
  });

  it('refuses an invalid status value', async () => {
    const res = await request(app.getHttpServer()).patch(url(await token(), APP_ID)).send({ ...body, status: 'PENDING' });
    expect(res.status).toBe(400);
  });

  it('refuses an invalid, tampered or expired link', async () => {
    const tampered = (await token()).slice(0, -3) + 'abc';
    expect((await request(app.getHttpServer()).patch(url('not-a-token', APP_ID)).send(body)).status).toBe(403);
    expect((await request(app.getHttpServer()).patch(url(tampered, APP_ID)).send(body)).status).toBe(403);
    const jwt = app.get(RecruitmentService)['jwtService'];
    const expired = await jwt.signAsync({ purpose: 'vacancy_applications_share', vacancyId: VACANCY_ID }, { expiresIn: '-1s' });
    expect((await request(app.getHttpServer()).patch(url(expired, APP_ID)).send(body)).status).toBe(403);
    const wrongPurpose = await jwt.signAsync({ purpose: 'something_else', vacancyId: VACANCY_ID });
    expect((await request(app.getHttpServer()).patch(url(wrongPurpose, APP_ID)).send(body)).status).toBe(403);
    expect(sendRecruitmentResultEmail).not.toHaveBeenCalled();
  });

  it('cannot touch an application of another vacancy', async () => {
    const res = await request(app.getHttpServer()).patch(url(await token(), APP_OTHER_VACANCY)).send(body);
    expect(res.status).toBe(404);
    expect(apps[APP_OTHER_VACANCY].status).toBe('PENDING');
  });

  it('cannot change an application that was already decided', async () => {
    const res = await request(app.getHttpServer()).patch(url(await token(), APP_DECIDED)).send(body);
    expect(res.status).toBe(400);
    expect(apps[APP_DECIDED].status).toBe('REJECTED');
    expect(sendRecruitmentResultEmail).not.toHaveBeenCalled();
  });
});
