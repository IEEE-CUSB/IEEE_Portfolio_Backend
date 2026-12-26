import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import {
  GUEST_CV_PREFIX,
  resolveApplicant,
  toGuestColumns,
  withResolvedUser,
} from './guest-applicant';
import { EventsService } from 'src/events/events.service';
import { WorkshopsService } from 'src/workshops/workshops.service';
import { RecruitmentService } from 'src/recruitment/recruitment.service';
import { buildApplicationsWorkbook } from 'src/recruitment/applications-export.builder';
import { buildRegistrationsWorkbook } from 'src/shared-registrations/registrations-export.builder';
import { RegistrationStatus } from './registration-status';

const VALID_GUEST = {
  name: 'Sara Hassan',
  email: 'Sara.Hassan@Example.com',
  phone: '+201001234567',
  university: 'Cairo University',
  faculty: 'Faculty of Engineering',
  academic_year: 3,
  major: 'Computer Engineering',
};

describe('Guest registration & vacancy requires_cv', () => {
  describe('guest-applicant helpers', () => {
    it('normalizes guest columns and validates CV key prefix', () => {
      const cols = toGuestColumns({
        ...VALID_GUEST,
        cv_file_key: `${GUEST_CV_PREFIX}abc.pdf`,
      });
      expect(cols).toEqual({
        guest_name: 'Sara Hassan',
        guest_email: 'sara.hassan@example.com',
        guest_phone: '+201001234567',
        guest_university: 'Cairo University',
        guest_faculty: 'Faculty of Engineering',
        guest_academic_year: 3,
        guest_major: 'Computer Engineering',
        guest_cv_file_key: `${GUEST_CV_PREFIX}abc.pdf`,
      });

      expect(() =>
        toGuestColumns({ ...VALID_GUEST, cv_file_key: '../secret.pdf' }),
      ).toThrow(BadRequestException);
    });

    it('resolves guest, member, and edited-member applicant data', () => {
      const guestResolved = resolveApplicant({
        user_id: null,
        user: null,
        guest_name: 'Guest User',
        guest_email: 'guest@example.com',
        guest_phone: '+201000000000',
        guest_university: 'Cairo University',
        guest_faculty: 'Engineering',
        guest_academic_year: 2,
        guest_major: 'General',
        guest_cv_file_key: `${GUEST_CV_PREFIX}g.pdf`,
      });
      expect(guestResolved.is_guest).toBe(true);
      expect(guestResolved.has_cv).toBe(true);
      expect(guestResolved.email).toBe('guest@example.com');

      const editedMember = withResolvedUser({
        id: 'reg-1',
        user_id: 'u-1',
        user: {
          id: 'u-1',
          name: 'Old Name',
          username: 'member1',
          email: 'member@example.com',
          phone: '+201111111111',
          university: 'Cairo University',
          faculty: 'Engineering',
          academic_year: 3,
          major: 'General',
          cv_file_key: 'CV/old.pdf',
        },
        guest_phone: '+201999999999',
        guest_cv_file_key: `${GUEST_CV_PREFIX}new.pdf`,
      });
      expect(editedMember.is_guest).toBe(false);
      expect(editedMember.user?.phone).toBe('+201999999999');
      expect(editedMember.user?.cv_file_key).toBe(`${GUEST_CV_PREFIX}new.pdf`);
      expect(editedMember.user?.username).toBe('member1');
    });
  });

  describe('EventsService.register', () => {
    const makeService = (event: any, dupRow: any = null, taken = 0) => {
      const saved: any[] = [];
      const qb = {
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(dupRow),
      };
      const manager = {
        findOne: jest.fn(async (entity: any) =>
          entity.name === 'Event' ? event : null,
        ),
        find: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(taken),
        createQueryBuilder: jest.fn().mockReturnValue(qb),
        create: jest.fn((_e: any, data: any) => ({ ...data })),
        save: jest.fn(async (row: any) => {
          saved.push(row);
          return { id: 'reg-1', ...row };
        }),
      };
      const dataSource = {
        transaction: jest.fn((cb: any) => cb(manager)),
      };
      const service = new EventsService(
        {} as any,
        {} as any,
        dataSource as any,
        {} as any,
      );
      return { service, saved };
    };

    const futureDate = new Date(Date.now() + 86400_000);

    it('rejects a guest when allow_guest_registration is false', async () => {
      const { service } = makeService({
        id: 'e-1',
        allow_guest_registration: false,
        requires_cv: false,
        requires_approval: false,
        capacity: 10,
        registration_deadline: futureDate,
      });

      await expect(
        service.register('e-1', null, {}, VALID_GUEST),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('registers a guest when allow_guest_registration is true', async () => {
      const { service, saved } = makeService({
        id: 'e-1',
        allow_guest_registration: true,
        requires_cv: false,
        requires_approval: false,
        capacity: 10,
        registration_deadline: futureDate,
      });

      const res = await service.register('e-1', null, {}, VALID_GUEST);
      expect(res.user_id).toBeNull();
      expect(saved[0].guest_email).toBe('sara.hassan@example.com');
      expect(saved[0].status).toBe(RegistrationStatus.ACCEPTED);
    });

    it('requires a guest CV when requires_cv is true', async () => {
      const { service } = makeService({
        id: 'e-1',
        allow_guest_registration: true,
        requires_cv: true,
        requires_approval: false,
        capacity: 10,
        registration_deadline: futureDate,
      });

      await expect(
        service.register('e-1', null, {}, VALID_GUEST),
      ).rejects.toThrow(ForbiddenException);

      const ok = await service.register(
        'e-1',
        null,
        {},
        { ...VALID_GUEST, cv_file_key: `${GUEST_CV_PREFIX}sara.pdf` },
      );
      expect(ok.guest_cv_file_key).toBe(`${GUEST_CV_PREFIX}sara.pdf`);
    });

    it('rejects duplicate guest email', async () => {
      const { service } = makeService(
        {
          id: 'e-1',
          allow_guest_registration: true,
          requires_cv: false,
          requires_approval: false,
          capacity: 10,
          registration_deadline: futureDate,
        },
        { id: 'existing-reg' },
      );

      await expect(
        service.register('e-1', null, {}, VALID_GUEST),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('WorkshopsService.register', () => {
    const futureDate = new Date(Date.now() + 86400_000);

    it('allows a guest with CV when allow_guest_registration is true and rejects when false', async () => {
      const saved: any[] = [];
      const repo = {
        findById: jest.fn(),
        findQuestions: jest.fn().mockResolvedValue([]),
        findActiveRegistrationByWorkshopAndEmail: jest
          .fn()
          .mockResolvedValue(null),
        countRegistrationsByStatuses: jest.fn().mockResolvedValue(0),
        createRegistration: jest.fn((d: any) => ({ ...d })),
        saveRegistration: jest.fn(async (r: any) => {
          saved.push(r);
          return r;
        }),
      };
      const service = new WorkshopsService(repo as any);

      repo.findById.mockResolvedValueOnce({
        id: 'w-1',
        allow_guest_registration: false,
        requires_cv: true,
        capacity: 20,
        registration_deadline: futureDate,
      });
      await expect(
        service.register('w-1', null, {}, VALID_GUEST),
      ).rejects.toThrow(UnauthorizedException);

      repo.findById.mockResolvedValueOnce({
        id: 'w-1',
        allow_guest_registration: true,
        requires_cv: true,
        capacity: 20,
        registration_deadline: futureDate,
      });
      await service.register(
        'w-1',
        null,
        {},
        { ...VALID_GUEST, cv_file_key: `${GUEST_CV_PREFIX}sara.pdf` },
      );
      expect(saved[0].user_id).toBeNull();
      expect(saved[0].guest_email).toBe('sara.hassan@example.com');
    });
  });

  describe('RecruitmentService.applyToVacancy', () => {
    const makeService = (vacancy: any, user: any = null) => {
      const saved: any[] = [];
      const service = new RecruitmentService(
        { findById: jest.fn().mockResolvedValue(vacancy) } as any,
        {
          findByUserAndVacancy: jest.fn().mockResolvedValue(null),
          findByEmailAndVacancy: jest.fn().mockResolvedValue(null),
          create: jest.fn((d: any) => ({ ...d })),
          save: jest.fn(async (a: any) => {
            saved.push(a);
            return a;
          }),
        } as any,
        { findById: jest.fn().mockResolvedValue(user) } as any,
        {} as any,
        {} as any,
        {} as any,
      );
      return { service, saved };
    };

    it('lets signed-in users without CV apply when vacancy.requires_cv is false', async () => {
      const { service, saved } = makeService(
        {
          id: 'v-1',
          is_open: true,
          requires_cv: false,
          allow_guest_registration: false,
          questions: [],
        },
        {
          id: 'u-1',
          email: 'member@example.com',
          phone: '+201001234567',
          faculty: 'Engineering',
          university: 'Cairo University',
          academic_year: 3,
          major: 'CS',
          cv_file_key: null,
        },
      );

      await service.applyToVacancy('u-1', 'v-1', { extra_data: {} });
      expect(saved).toHaveLength(1);
      expect(saved[0].user_id).toBe('u-1');
    });

    it('allows guests when allow_guest_registration is true and enforces requires_cv', async () => {
      const { service } = makeService({
        id: 'v-1',
        is_open: true,
        requires_cv: true,
        allow_guest_registration: true,
        questions: [],
      });

      await expect(
        service.applyToVacancy(null, 'v-1', {
          extra_data: {},
          guest_info: VALID_GUEST,
        }),
      ).rejects.toThrow(BadRequestException);

      const ok = await service.applyToVacancy(null, 'v-1', {
        extra_data: {},
        guest_info: {
          ...VALID_GUEST,
          cv_file_key: `${GUEST_CV_PREFIX}sara.pdf`,
        },
      });
      expect(ok.user_id).toBeNull();
      expect(ok.guest_email).toBe('sara.hassan@example.com');
    });
  });

  describe('Excel exports with multiple guests', () => {
    it('keeps every guest application row instead of deduplicating null user_ids', async () => {
      const now = new Date();
      const { fileBuffer } = await buildApplicationsWorkbook(
        { id: 'v-1', title: 'RAS Member', questions: [] } as any,
        [
          {
            id: 'a-1',
            user_id: null,
            user: null,
            status: 'PENDING',
            created_at: now,
            updated_at: now,
            extra_data: {},
            guest_name: 'Guest One',
            guest_email: 'one@example.com',
            guest_phone: '+201000000001',
            guest_university: 'Cairo University',
            guest_faculty: 'Engineering',
            guest_academic_year: 2,
            guest_major: 'General',
            guest_cv_file_key: `${GUEST_CV_PREFIX}1.pdf`,
          } as any,
          {
            id: 'a-2',
            user_id: null,
            user: null,
            status: 'PENDING',
            created_at: now,
            updated_at: now,
            extra_data: {},
            guest_name: 'Guest Two',
            guest_email: 'two@example.com',
            guest_phone: '+201000000002',
            guest_university: 'Ain Shams University',
            guest_faculty: 'Computer Science',
            guest_academic_year: 3,
            guest_major: 'AI',
            guest_cv_file_key: null,
          } as any,
        ],
        (a) => `https://example.com/${a.id}/cv`,
      );

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(fileBuffer as any);
      const sheet = wb.getWorksheet('Applications')!;
      expect(sheet.rowCount).toBe(3); // 1 header + 2 guest rows
    });

    it('exports guest details in registrations workbook', async () => {
      const now = new Date();
      const { fileBuffer } = await buildRegistrationsWorkbook(
        'Open Event',
        'event',
        [],
        [
          {
            id: 'r-1',
            user_id: null,
            user: null,
            status: 'accepted',
            created_at: now,
            updated_at: now,
            answers: {},
            guest_name: 'Guest Attendee',
            guest_email: 'attendee@example.com',
            guest_phone: '+201000000003',
            guest_university: 'Cairo University',
            guest_faculty: 'Engineering',
            guest_academic_year: 4,
            guest_major: 'Power',
            guest_cv_file_key: null,
          },
        ],
        (r) => `https://example.com/${r.id}/cv`,
      );

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(fileBuffer as any);
      const sheet = wb.getWorksheet('Registrations')!;
      expect(sheet.rowCount).toBe(2);
      expect(sheet.getRow(2).getCell('C').value).toBe('Guest Attendee');
      expect(sheet.getRow(2).getCell('E').value).toBe('attendee@example.com');
    });
  });
});
