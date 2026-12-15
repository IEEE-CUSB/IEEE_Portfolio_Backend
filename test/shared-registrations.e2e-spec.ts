/**
 * HTTP-level test for event and workshop registration share links.
 * Uses the real controllers, service, JWT share tokens, ValidationPipe and
 * response interceptor; repositories, storage and the admin services that
 * change a registration's status are in-memory fakes.
 */
import {
  BadRequestException,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { SharedRegistrationsController } from '../src/shared-registrations/shared-registrations.controller';
import { AdminSharedRegistrationsController } from '../src/shared-registrations/admin-shared-registrations.controller';
import { SharedRegistrationsService } from '../src/shared-registrations/shared-registrations.service';
import { AdminEventsService } from '../src/admin/events/admin-events.service';
import { AdminWorkshopsService } from '../src/admin/workshops/admin-workshops.service';
import { StorageService } from '../src/storage/storage.service';
import { Event } from '../src/events/entities/event.entity';
import { EventRegistration } from '../src/events/entities/event-registration.entity';
import { Workshop } from '../src/workshops/entities/workshop.entity';
import { WorkshopRegistration } from '../src/workshops/entities/workshop-registration.entity';
import { ResponseInterceptor } from '../src/interceptor/response.interceptor';
import { canTransition } from '../src/common/registrations/registration-status';

const EVENT_ID = '00000000-0000-4000-8000-00000000000e';
const OTHER_EVENT_ID = '00000000-0000-4000-8000-0000000000ee';
const WORKSHOP_ID = '00000000-0000-4000-8000-00000000000f';
const REG_PENDING = '11111111-1111-4111-8111-111111111111';
const REG_OTHER_EVENT = '22222222-2222-4222-8222-222222222222';
const REG_REJECTED = '33333333-3333-4333-8333-333333333333';
const WREG_PENDING = '44444444-4444-4444-8444-444444444444';

const user = (n: string, cv = true) => ({
  id: `user-${n}`,
  name: `User ${n}`,
  username: `user${n}`,
  email: `${n}@example.com`,
  phone: '0100',
  faculty: 'Engineering',
  university: 'Cairo University',
  academic_year: 3,
  major: 'CS',
  bio: null,
  password: 'secret-hash',
  cv_file_key: cv ? `cvs/${n}.pdf` : null,
});

describe('Shared registrations (e2e)', () => {
  let app: INestApplication;
  let eventRegs: Record<string, any>;
  let workshopRegs: Record<string, any>;
  let eventsUpdate: jest.Mock;
  let workshopsUpdate: jest.Mock;

  // Same rules as the real admin services: the registration must belong to
  // the given event/workshop, and the status change must be allowed.
  const fakeUpdate =
    (regs: () => Record<string, any>, key: string) =>
    async (targetId: string, regId: string, status: any) => {
      const reg = regs()[regId];
      if (!reg || reg[key] !== targetId)
        throw new NotFoundException('Registration not found');
      if (!canTransition(reg.status, status))
        throw new BadRequestException('Not allowed');
      reg.status = status;
      return reg;
    };

  const repoOf = (rows: () => Record<string, any>, key?: string) => ({
    findOne: jest.fn(async ({ where }: any) => {
      const row = rows()[where.id];
      if (!row) return null;
      if (key && where[key] && row[key] !== where[key]) return null;
      return row;
    }),
    find: jest.fn(async ({ where }: any) =>
      Object.values(rows()).filter((r: any) => !key || r[key] === where[key]),
    ),
  });

  beforeEach(async () => {
    eventRegs = {
      [REG_PENDING]: {
        id: REG_PENDING,
        event_id: EVENT_ID,
        user_id: 'user-a',
        status: 'pending',
        created_at: new Date('2026-12-01'),
        updated_at: new Date('2026-12-01'),
        answers: {
          q1: { question: 'Why?', type: 'TEXT', answer: 'Because' },
          q2: {
            question: 'Portfolio',
            type: 'FILE',
            answer: 'applications/p.pdf',
          },
        },
        user: user('a'),
      },
      [REG_OTHER_EVENT]: {
        id: REG_OTHER_EVENT,
        event_id: OTHER_EVENT_ID,
        user_id: 'user-b',
        status: 'pending',
        created_at: new Date('2026-12-02'),
        updated_at: new Date('2026-12-02'),
        answers: null,
        user: user('b'),
      },
      [REG_REJECTED]: {
        id: REG_REJECTED,
        event_id: EVENT_ID,
        user_id: 'user-c',
        status: 'rejected',
        created_at: new Date('2026-12-03'),
        updated_at: new Date('2026-12-03'),
        answers: null,
        user: user('c', false),
      },
    };
    workshopRegs = {
      [WREG_PENDING]: {
        id: WREG_PENDING,
        workshop_id: WORKSHOP_ID,
        user_id: 'user-d',
        status: 'pending',
        created_at: new Date('2026-12-04'),
        updated_at: new Date('2026-12-04'),
        answers: null,
        user: user('d'),
      },
    };
    eventsUpdate = jest.fn(fakeUpdate(() => eventRegs, 'event_id'));
    workshopsUpdate = jest.fn(fakeUpdate(() => workshopRegs, 'workshop_id'));

    const events = {
      [EVENT_ID]: {
        id: EVENT_ID,
        title: 'Robotics Day',
        questions: [{ id: 'q1', question_text: 'Why?', order: 0 }],
      },
      [OTHER_EVENT_ID]: { id: OTHER_EVENT_ID, title: 'Other', questions: [] },
    };
    const workshops = {
      [WORKSHOP_ID]: { id: WORKSHOP_ID, title: 'Embedded 101', questions: [] },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [
        SharedRegistrationsController,
        AdminSharedRegistrationsController,
      ],
      providers: [
        SharedRegistrationsService,
        { provide: getRepositoryToken(Event), useValue: repoOf(() => events) },
        {
          provide: getRepositoryToken(Workshop),
          useValue: repoOf(() => workshops),
        },
        {
          provide: getRepositoryToken(EventRegistration),
          useValue: repoOf(() => eventRegs, 'event_id'),
        },
        {
          provide: getRepositoryToken(WorkshopRegistration),
          useValue: repoOf(() => workshopRegs, 'workshop_id'),
        },
        {
          provide: AdminEventsService,
          useValue: { updateRegistrationStatus: eventsUpdate },
        },
        {
          provide: AdminWorkshopsService,
          useValue: { updateRegistrationStatus: workshopsUpdate },
        },
        {
          provide: StorageService,
          useValue: {
            getFileUrl: (key: string) => `https://files.test/${key}`,
            getFile: jest.fn(async () => ({
              fileBuffer: Buffer.from('%PDF'),
              contentType: 'application/pdf',
            })),
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    // same global setup as src/create-app.ts
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { exposeDefaultValues: true },
      }),
    );
    app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));
    await app.init();
  });

  afterEach(async () => app.close());

  const http = () => request(app.getHttpServer());
  const eventToken = async () =>
    (await http().post(`/admin/events/${EVENT_ID}/registrations/share`)).body
      .data.token as string;
  const workshopToken = async () =>
    (await http().post(`/admin/workshops/${WORKSHOP_ID}/registrations/share`))
      .body.data.token as string;
  const decision = {
    status: 'ACCEPTED',
    message: '<p>See you</p>',
    acknowledged: true,
    signed_by: 'Ahmed Fathy',
  };

  it('creates a 7-day link for an event and a workshop', async () => {
    const res = await http().post(
      `/admin/events/${EVENT_ID}/registrations/share`,
    );
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      token: expect.any(String),
      expiresInDays: 7,
    });
    expect(
      (await http().post(`/admin/workshops/${WORKSHOP_ID}/registrations/share`))
        .status,
    ).toBe(201);
  });

  it('refuses to create a link for an event or workshop that does not exist', async () => {
    const missing = '99999999-9999-4999-8999-999999999999';
    expect(
      (await http().post(`/admin/events/${missing}/registrations/share`))
        .status,
    ).toBe(404);
    expect(
      (await http().post(`/admin/workshops/${missing}/registrations/share`))
        .status,
    ).toBe(404);
  });

  it('lists only the shared event registrations, without private user fields', async () => {
    const res = await http().get(`/shared-registrations/${await eventToken()}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.kind).toBe('event');
    expect(data.target).toEqual({ id: EVENT_ID, title: 'Robotics Day' });
    expect(new Date(data.expiresAt).getTime()).toBeGreaterThan(
      Date.now() + 6 * 86400_000,
    );
    expect(data.registrations.map((r: any) => r.id).sort()).toEqual(
      [REG_PENDING, REG_REJECTED].sort(),
    );
    const pending = data.registrations.find((r: any) => r.id === REG_PENDING);
    expect(pending.user).toEqual(
      expect.objectContaining({
        name: 'User a',
        email: 'a@example.com',
        has_cv: true,
      }),
    );
    expect(pending.user.password).toBeUndefined();
    expect(pending.user.cv_file_key).toBeUndefined();
    expect(pending.answers.q2.url).toBe(
      'https://files.test/applications/p.pdf',
    );
  });

  it('lists workshop registrations with a workshop link', async () => {
    const res = await http().get(
      `/shared-registrations/${await workshopToken()}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data.kind).toBe('workshop');
    expect(res.body.data.target.title).toBe('Embedded 101');
    expect(res.body.data.registrations.map((r: any) => r.id)).toEqual([
      WREG_PENDING,
    ]);
  });

  it('refuses invalid, expired and vacancy links', async () => {
    const jwt = app.get(JwtService);
    const expired = await jwt.signAsync(
      { purpose: 'registrations_share', kind: 'event', targetId: EVENT_ID },
      { expiresIn: '-1s' },
    );
    const vacancy = await jwt.signAsync({
      purpose: 'vacancy_applications_share',
      vacancyId: EVENT_ID,
    });
    const badKind = await jwt.signAsync({
      purpose: 'registrations_share',
      kind: 'vacancy',
      targetId: EVENT_ID,
    });
    for (const t of [
      'not-a-token',
      (await eventToken()).slice(0, -3) + 'abc',
      expired,
      vacancy,
      badKind,
    ]) {
      expect((await http().get(`/shared-registrations/${t}`)).status).toBe(403);
      expect(
        (
          await http()
            .patch(`/shared-registrations/${t}/${REG_PENDING}/status`)
            .send(decision)
        ).status,
      ).toBe(403);
    }
    expect(eventsUpdate).not.toHaveBeenCalled();
  });

  it('accepts a pending event registration through the admin logic', async () => {
    const res = await http()
      .patch(
        `/shared-registrations/${await eventToken()}/${REG_PENDING}/status`,
      )
      .set('User-Agent', 'jest')
      .send(decision);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: REG_PENDING, status: 'accepted' });
    expect(eventsUpdate).toHaveBeenCalledWith(
      EVENT_ID,
      REG_PENDING,
      'accepted',
      '<p>See you</p>',
    );
    expect(workshopsUpdate).not.toHaveBeenCalled();
  });

  it('rejects a pending workshop registration through the workshop logic', async () => {
    const res = await http()
      .patch(
        `/shared-registrations/${await workshopToken()}/${WREG_PENDING}/status`,
      )
      .send({ ...decision, status: 'REJECTED', message: undefined });
    expect(res.status).toBe(200);
    expect(workshopRegs[WREG_PENDING].status).toBe('rejected');
    expect(workshopsUpdate).toHaveBeenCalledWith(
      WORKSHOP_ID,
      WREG_PENDING,
      'rejected',
      undefined,
    );
  });

  it('refuses without the signed pledge or with another status', async () => {
    const t = await eventToken();
    const url = `/shared-registrations/${t}/${REG_PENDING}/status`;
    expect(
      (
        await http()
          .patch(url)
          .send({ ...decision, acknowledged: false })
      ).status,
    ).toBe(400);
    expect(
      (
        await http()
          .patch(url)
          .send({ ...decision, signed_by: '' })
      ).status,
    ).toBe(400);
    expect(
      (
        await http()
          .patch(url)
          .send({ ...decision, status: 'ATTENDED' })
      ).status,
    ).toBe(400);
    expect(eventsUpdate).not.toHaveBeenCalled();
    expect(eventRegs[REG_PENDING].status).toBe('pending');
  });

  it('cannot touch a registration of another event, or one already decided', async () => {
    const t = await eventToken();
    expect(
      (
        await http()
          .patch(`/shared-registrations/${t}/${REG_OTHER_EVENT}/status`)
          .send(decision)
      ).status,
    ).toBe(404);
    expect(eventRegs[REG_OTHER_EVENT].status).toBe('pending');
    expect(
      (
        await http()
          .patch(`/shared-registrations/${t}/${REG_REJECTED}/status`)
          .send(decision)
      ).status,
    ).toBe(400);
    expect(eventRegs[REG_REJECTED].status).toBe('rejected');
  });

  it('serves the CV of a shared registration only', async () => {
    const t = await eventToken();
    const cv = await http().get(`/shared-registrations/${t}/${REG_PENDING}/cv`);
    expect(cv.status).toBe(200);
    expect(cv.headers['content-type']).toContain('application/pdf');
    expect(
      (await http().get(`/shared-registrations/${t}/${REG_OTHER_EVENT}/cv`))
        .status,
    ).toBe(404);
    expect(
      (await http().get(`/shared-registrations/${t}/${REG_REJECTED}/cv`))
        .status,
    ).toBe(404);
  });

  it('exports the shared registrations as an Excel file', async () => {
    const res = await http()
      .get(`/shared-registrations/${await eventToken()}/export/excel`)
      .buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.headers['content-disposition']).toContain('Robotics');
  });
  it('lets admins download event and workshop registrations as Excel', async () => {
    const ev = await http()
      .get(`/admin/events/${EVENT_ID}/registrations/export/excel`)
      .buffer(true);
    expect(ev.status).toBe(200);
    expect(ev.headers['content-type']).toContain('spreadsheetml');
    expect(ev.headers['content-disposition']).toContain('Robotics');
    const ws = await http()
      .get(`/admin/workshops/${WORKSHOP_ID}/registrations/export/excel`)
      .buffer(true);
    expect(ws.status).toBe(200);
    expect(ws.headers['content-disposition']).toContain('Embedded');
    const missing = '99999999-9999-4999-8999-999999999999';
    expect(
      (await http().get(`/admin/events/${missing}/registrations/export/excel`))
        .status,
    ).toBe(404);
  });
});
