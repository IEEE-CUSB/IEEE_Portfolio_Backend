import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event } from 'src/events/entities/event.entity';
import { EventRegistration } from 'src/events/entities/event-registration.entity';
import { Workshop } from 'src/workshops/entities/workshop.entity';
import { WorkshopRegistration } from 'src/workshops/entities/workshop-registration.entity';
import { AdminEventsService } from 'src/admin/events/admin-events.service';
import { AdminWorkshopsService } from 'src/admin/workshops/admin-workshops.service';
import { StorageService } from 'src/storage/storage.service';
import { attachFileUrls } from 'src/common/forms/attach-file-urls';
import { RegistrationStatus } from 'src/common/registrations/registration-status';
import { resolveApplicant } from 'src/common/registrations/guest-applicant';
import {
  buildRegistrationsWorkbook,
  ExportRegistration,
} from './registrations-export.builder';

export type ShareKind = 'event' | 'workshop';
export const SHARE_KINDS: ShareKind[] = ['event', 'workshop'];
export type SharedDecision = 'ACCEPTED' | 'REJECTED';

const PURPOSE = 'registrations_share';
const SHARE_DAYS = 7;
const INVALID_LINK = 'This registrations share link is invalid or expired';

interface SharePayload {
  purpose: string;
  kind: ShareKind;
  targetId: string;
  exp: number;
}

type RegistrationRow = ExportRegistration & { user_id: string | null };

/**
 * Read-only links (valid 7 days) to an event's or a workshop's registrations,
 * for people without an admin account. Whoever holds the link can see the
 * registrants and accept or reject pending ones; decisions go through the
 * same admin logic (capacity checks, emails) as the admin portal.
 */
@Injectable()
export class SharedRegistrationsService {
  private readonly logger = new Logger(SharedRegistrationsService.name);

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(Event)
    private readonly eventsRepository: Repository<Event>,
    @InjectRepository(Workshop)
    private readonly workshopsRepository: Repository<Workshop>,
    @InjectRepository(EventRegistration)
    private readonly eventRegistrationsRepository: Repository<EventRegistration>,
    @InjectRepository(WorkshopRegistration)
    private readonly workshopRegistrationsRepository: Repository<WorkshopRegistration>,
    private readonly adminEventsService: AdminEventsService,
    private readonly adminWorkshopsService: AdminWorkshopsService,
    private readonly storageService: StorageService,
  ) {}

  async createShare(kind: ShareKind, targetId: string) {
    await this.findTarget(kind, targetId);
    const token = await this.jwtService.signAsync(
      { purpose: PURPOSE, kind, targetId },
      { expiresIn: `${SHARE_DAYS}d` },
    );
    return { token, expiresInDays: SHARE_DAYS };
  }

  async getShared(token: string) {
    const { kind, targetId, exp } = await this.verify(token);
    const target = await this.findTarget(kind, targetId);
    const registrations = await this.findRegistrations(kind, targetId);

    return {
      kind,
      target: { id: target.id, title: target.title },
      expiresAt: new Date(exp * 1000).toISOString(),
      registrations: registrations.map((reg) => {
        const applicant = resolveApplicant(reg);
        return {
          id: reg.id,
          status: reg.status,
          created_at: reg.created_at,
          is_guest: applicant.is_guest,
          answers: attachFileUrls(reg.answers, (key) =>
            this.storageService.getFileUrl(key),
          ),
          user: {
            name: applicant.name,
            username: applicant.username,
            email: applicant.email,
            phone: applicant.phone,
            faculty: applicant.faculty,
            university: applicant.university,
            academic_year: applicant.academic_year,
            major: applicant.major,
            has_cv: applicant.has_cv,
          },
        };
      }),
    };
  }

  async getCv(token: string, registrationId: string) {
    const { kind, targetId } = await this.verify(token);
    const reg = await this.findRegistration(kind, targetId, registrationId);
    const cvKey = resolveApplicant(reg).cv_file_key;
    if (!cvKey) throw new NotFoundException('CV not found');
    return this.storageService.getFile(cvKey);
  }

  async exportExcel(token: string) {
    const { kind, targetId } = await this.verify(token);
    const target = await this.findTarget(kind, targetId);
    const registrations = await this.findRegistrations(kind, targetId);
    return buildRegistrationsWorkbook(
      target.title,
      kind,
      target.questions ?? [],
      registrations.map((reg) => ({
        ...reg,
        answers: attachFileUrls(reg.answers, (key) =>
          this.storageService.getFileUrl(key),
        ),
      })),
      (reg) =>
        `${process.env.BACKEND_URL ?? ''}/shared-registrations/${token}/${reg.id}/cv`,
    );
  }

  /**
   * Excel for admins. CV links in the file point to a fresh 7-day share
   * link, so they open without an admin login.
   */
  async exportExcelForAdmin(kind: ShareKind, targetId: string) {
    const { token } = await this.createShare(kind, targetId);
    return this.exportExcel(token);
  }

  async decide(
    token: string,
    registrationId: string,
    decision: SharedDecision,
    signedBy: string,
    meta: { ip?: string; userAgent?: string },
    message?: string,
  ) {
    const { kind, targetId } = await this.verify(token);
    const status =
      decision === 'ACCEPTED'
        ? RegistrationStatus.ACCEPTED
        : RegistrationStatus.REJECTED;

    // The admin services check that the registration belongs to this
    // event/workshop, that the change is allowed, and the capacity.
    const saved =
      kind === 'event'
        ? await this.adminEventsService.updateRegistrationStatus(
            targetId,
            registrationId,
            status,
            message,
          )
        : await this.adminWorkshopsService.updateRegistrationStatus(
            targetId,
            registrationId,
            status,
            message,
          );

    this.logger.warn(
      `Share-link decision: ${kind} registration ${registrationId} ${status} ` +
        `signed by "${signedBy}" ip=${meta.ip ?? 'unknown'} ua="${meta.userAgent ?? 'unknown'}"`,
    );
    return { id: saved.id, status: saved.status };
  }

  private async verify(token: string): Promise<SharePayload> {
    try {
      const payload = await this.jwtService.verifyAsync<SharePayload>(token);
      if (
        payload.purpose !== PURPOSE ||
        !SHARE_KINDS.includes(payload.kind) ||
        !payload.targetId
      ) {
        throw new Error('Invalid share token');
      }
      return payload;
    } catch {
      throw new ForbiddenException(INVALID_LINK);
    }
  }

  private async findTarget(kind: ShareKind, id: string) {
    const target =
      kind === 'event'
        ? await this.eventsRepository.findOne({
            where: { id },
            relations: ['questions'],
          })
        : await this.workshopsRepository.findOne({
            where: { id },
            relations: ['questions'],
          });
    if (!target) {
      throw new NotFoundException(
        kind === 'event' ? 'Event not found' : 'Workshop not found',
      );
    }
    return target;
  }

  private async findRegistrations(
    kind: ShareKind,
    targetId: string,
  ): Promise<RegistrationRow[]> {
    const options = {
      relations: ['user'],
      order: { created_at: 'DESC' as const },
    };
    return kind === 'event'
      ? this.eventRegistrationsRepository.find({
          where: { event_id: targetId },
          ...options,
        })
      : this.workshopRegistrationsRepository.find({
          where: { workshop_id: targetId },
          ...options,
        });
  }

  private async findRegistration(
    kind: ShareKind,
    targetId: string,
    id: string,
  ): Promise<RegistrationRow> {
    const reg =
      kind === 'event'
        ? await this.eventRegistrationsRepository.findOne({
            where: { id, event_id: targetId },
            relations: ['user'],
          })
        : await this.workshopRegistrationsRepository.findOne({
            where: { id, workshop_id: targetId },
            relations: ['user'],
          });
    if (!reg) throw new NotFoundException('Registration not found');
    return reg;
  }
}
