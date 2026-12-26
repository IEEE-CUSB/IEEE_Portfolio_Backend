import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { ApplyToVacancyDto } from './dto/apply-to-vacancy.dto';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { VacanciesRepository } from './vacancies.repository';
import { ApplicationsRepository } from './applications.repository';
import { UsersRepository } from '../users/users.repository';
import { MediaService } from '../media/media.service';
import { StorageService } from '../storage/storage.service';
import {
  ALLOWED_CV_TYPES,
  ALLOWED_MAX_CV_SIZE,
} from '../storage/storage.constants';
import { JwtService } from '@nestjs/jwt';
import { buildApplicationsWorkbook } from './applications-export.builder';
import { attachFileUrls } from 'src/common/forms/attach-file-urls';
import {
  FORM_FILE_PREFIX,
  validateAnswers,
} from 'src/common/forms/validate-answers';
import {
  GUEST_CV_PREFIX,
  resolveApplicant,
  toGuestColumns,
} from 'src/common/registrations/guest-applicant';
import {
  QuestionType,
  VacancyQuestion,
} from './entities/vacancy-question.entity';

const APPLICATION_SHARE_DAYS = 30;

@Injectable()
export class RecruitmentService {
  constructor(
    private readonly vacanciesRepository: VacanciesRepository,
    private readonly applicationsRepository: ApplicationsRepository,
    private readonly usersRepository: UsersRepository,
    private readonly mediaService: MediaService,
    private readonly storageService: StorageService,
    private readonly jwtService: JwtService,
  ) {}

  async exportSharedApplications(token: string) {
    const payload = await this.verifyApplicationShare(token);
    const vacancy = await this.vacanciesRepository.findById(payload.vacancyId);
    if (!vacancy) throw new NotFoundException('Vacancy not found');

    const applications = await this.applicationsRepository.findByVacancy(
      payload.vacancyId,
      {},
    );
    return buildApplicationsWorkbook(
      vacancy,
      applications.map((app) => ({
        ...app,
        extra_data: attachFileUrls(app.extra_data, (key) =>
          this.storageService.getFileUrl(key),
        ),
      })),
      (app) =>
        `${process.env.BACKEND_URL ?? ''}/recruitment/shared-applications/${token}/${app.id}/cv`,
    );
  }

  async createApplicationShare(vacancyId: string) {
    const vacancy = await this.vacanciesRepository.findById(vacancyId);
    if (!vacancy) throw new NotFoundException('Vacancy not found');
    const token = await this.jwtService.signAsync(
      { purpose: 'vacancy_applications_share', vacancyId },
      { expiresIn: `${APPLICATION_SHARE_DAYS}d` },
    );
    return { token, expiresInDays: APPLICATION_SHARE_DAYS };
  }

  async getSharedApplications(token: string) {
    const payload = await this.verifyApplicationShare(token);
    const vacancy = await this.vacanciesRepository.findById(payload.vacancyId);
    if (!vacancy) throw new NotFoundException('Vacancy not found');
    const applications = await this.applicationsRepository.findByVacancy(
      payload.vacancyId,
      {},
    );

    // Every applicant's applications to *other* vacancies, so reviewers can
    // see what else they applied for. Only title + status are exposed: the
    // answers of other vacancies' forms are not part of this share.
    const userIds = [
      ...new Set(
        applications
          .map((application) => application.user_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const emails = [
      ...new Set(
        applications
          .map((application) => resolveApplicant(application).email?.toLowerCase())
          .filter((email): email is string => Boolean(email)),
      ),
    ];

    type OtherAppEntry = {
      id: string;
      status: string;
      created_at: Date;
      vacancy: { id: string; title: string } | null;
    };
    const otherApplicationsByKey = new Map<string, OtherAppEntry[]>();
    const addOther = (key: string, other: OtherAppEntry) => {
      const list = otherApplicationsByKey.get(key) ?? [];
      if (!list.some((item) => item.id === other.id)) {
        list.push(other);
        otherApplicationsByKey.set(key, list);
      }
    };

    const [byUsers, byEmails] = await Promise.all([
      this.applicationsRepository.findByUsers(userIds),
      this.applicationsRepository.findByEmails(emails),
    ]);
    for (const other of [...byUsers, ...byEmails]) {
      if (other.vacancy_id === payload.vacancyId) continue;
      const entry: OtherAppEntry = {
        id: other.id,
        status: other.status,
        created_at: other.created_at,
        vacancy: other.vacancy
          ? { id: other.vacancy.id, title: other.vacancy.title }
          : null,
      };
      if (other.user_id) addOther(`user:${other.user_id}`, entry);
      const otherEmail = resolveApplicant(other).email?.toLowerCase();
      if (otherEmail) addOther(`email:${otherEmail}`, entry);
    }

    return {
      vacancy: { id: vacancy.id, title: vacancy.title },
      expiresAt: new Date(payload.exp * 1000).toISOString(),
      applications: applications.map((application) => {
        const applicant = resolveApplicant(application);
        const related = new Map<string, OtherAppEntry>();
        if (application.user_id) {
          for (const item of otherApplicationsByKey.get(
            `user:${application.user_id}`,
          ) ?? []) {
            related.set(item.id, item);
          }
        }
        if (applicant.email) {
          for (const item of otherApplicationsByKey.get(
            `email:${applicant.email.toLowerCase()}`,
          ) ?? []) {
            related.set(item.id, item);
          }
        }

        return {
          id: application.id,
          status: application.status,
          created_at: application.created_at,
          is_guest: applicant.is_guest,
          extra_data: attachFileUrls(application.extra_data, (key) =>
            this.storageService.getFileUrl(key),
          ),
          other_applications: [...related.values()],
          user: {
            id: applicant.id,
            name: applicant.name,
            username: applicant.username,
            email: applicant.email,
            phone: applicant.phone,
            faculty: applicant.faculty,
            university: applicant.university,
            academic_year: applicant.academic_year,
            major: applicant.major,
            bio: applicant.bio,
            has_cv: applicant.has_cv,
          },
        };
      }),
    };
  }

  async getSharedApplicationCv(token: string, applicationId: string) {
    const payload = await this.verifyApplicationShare(token);
    const application =
      await this.applicationsRepository.findByIdWithUser(applicationId);
    if (!application || application.vacancy_id !== payload.vacancyId) {
      throw new NotFoundException('Application not found');
    }
    const cvKey = resolveApplicant(application).cv_file_key;
    if (!cvKey) {
      throw new NotFoundException('CV not found');
    }
    return this.storageService.getFile(cvKey);
  }

  /**
   * Validates a share token and makes sure the application belongs to the
   * shared vacancy. Used before a decision is taken through a share link.
   */
  async assertSharedApplication(token: string, applicationId: string) {
    const payload = await this.verifyApplicationShare(token);
    const application =
      await this.applicationsRepository.findByIdWithUser(applicationId);
    if (!application || application.vacancy_id !== payload.vacancyId) {
      throw new NotFoundException('Application not found');
    }
    return application;
  }

  private async verifyApplicationShare(token: string) {
    try {
      const payload = await this.jwtService.verifyAsync(token);
      if (
        payload.purpose !== 'vacancy_applications_share' ||
        !payload.vacancyId
      ) {
        throw new Error('Invalid share token');
      }
      return payload as { purpose: string; vacancyId: string; exp: number };
    } catch {
      throw new ForbiddenException(
        'This application share link is invalid or expired',
      );
    }
  }

  async getOpenVacancies(
    search?: string,
    category_id?: string,
    society?: string,
  ) {
    return this.vacanciesRepository.findOpen(search, category_id, society);
  }

  async getVacancyById(id: string) {
    const vacancy = await this.vacanciesRepository.findById(id);
    if (!vacancy) {
      throw new NotFoundException('Vacancy not found');
    }
    return vacancy;
  }

  async applyToVacancy(
    userId: string | null,
    vacancyId: string,
    dto: ApplyToVacancyDto,
  ) {
    const vacancy = await this.vacanciesRepository.findById(vacancyId);
    if (!vacancy) {
      throw new NotFoundException(ERROR_MESSAGES.VACANCY_NOT_FOUND);
    }

    if (!userId && !vacancy.allow_guest_registration) {
      throw new UnauthorizedException(
        'Please sign in to apply for this vacancy.',
      );
    }

    if (!vacancy.is_open) {
      throw new BadRequestException(ERROR_MESSAGES.VACANCY_CLOSED);
    }

    const requiresCv = vacancy.requires_cv ?? true;
    const guestCols =
      vacancy.allow_guest_registration && dto.guest_info
        ? toGuestColumns(dto.guest_info)
        : {};

    if (userId) {
      const user = await this.usersRepository.findById(userId);
      if (!user) {
        throw new UnauthorizedException('User is not authenticated');
      }

      const effectiveProfile = {
        phone: guestCols.guest_phone ?? user.phone,
        faculty: guestCols.guest_faculty ?? user.faculty,
        university: guestCols.guest_university ?? user.university,
        academic_year: guestCols.guest_academic_year ?? user.academic_year,
        major: guestCols.guest_major ?? user.major,
        cv_file_key: guestCols.guest_cv_file_key ?? user.cv_file_key,
      };

      const requiredFields: { key: keyof typeof effectiveProfile; label: string }[] = [
        { key: 'phone', label: 'Phone Number' },
        { key: 'faculty', label: 'Faculty' },
        { key: 'university', label: 'University' },
        { key: 'academic_year', label: 'Academic Year' },
        { key: 'major', label: 'Major' },
      ];
      if (requiresCv) {
        requiredFields.push({ key: 'cv_file_key', label: 'CV File' });
      }

      const missingFields = requiredFields
        .filter((field) => !effectiveProfile[field.key])
        .map((field) => field.label);

      if (missingFields.length > 0) {
        if (missingFields.length === 1 && missingFields[0] === 'CV File') {
          throw new BadRequestException(
            'You must upload your CV before applying.',
          );
        }
        throw new ForbiddenException({
          statusCode: 403,
          error: 'Forbidden',
          message: `Please complete your profile before applying. Missing fields: ${missingFields.join(', ')}.`,
          missingFields,
        });
      }

      const existingApplication =
        await this.applicationsRepository.findByUserAndVacancy(
          userId,
          vacancyId,
        );
      if (existingApplication) {
        throw new BadRequestException(ERROR_MESSAGES.ALREADY_APPLIED);
      }

      const emailToCheck = (guestCols.guest_email ?? user.email)?.toLowerCase();
      if (emailToCheck) {
        const dupByEmail =
          await this.applicationsRepository.findByEmailAndVacancy(
            vacancyId,
            emailToCheck,
          );
        if (dupByEmail) {
          throw new BadRequestException(ERROR_MESSAGES.ALREADY_APPLIED);
        }
      }
    } else {
      if (!dto.guest_info) {
        throw new BadRequestException(
          'Applicant details are required to apply without an account.',
        );
      }
      if (requiresCv && !guestCols.guest_cv_file_key) {
        throw new BadRequestException(
          'Please upload your CV (PDF) before applying.',
        );
      }

      const dupByEmail =
        await this.applicationsRepository.findByEmailAndVacancy(
          vacancyId,
          guestCols.guest_email!,
        );
      if (dupByEmail) {
        throw new BadRequestException(ERROR_MESSAGES.ALREADY_APPLIED);
      }
    }

    // Same checks as event and workshop registrations. Answers are saved
    // under each question's id, with the question's text and type.
    const questions = vacancy.questions ?? [];
    const snapshot = validateAnswers(
      questions,
      this.normalizeLegacyAnswers(questions, dto.extra_data ?? {}),
    );

    const application = this.applicationsRepository.create({
      user_id: userId,
      vacancy_id: vacancyId,
      extra_data: snapshot,
      ...guestCols,
    });

    try {
      return await this.applicationsRepository.save(application);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as any).driverError?.code === '23505'
      ) {
        throw new BadRequestException(ERROR_MESSAGES.ALREADY_APPLIED);
      }
      throw error;
    }
  }

  /**
   * Older clients send answers keyed by question text and file answers as
   * full storage URLs. Map those to question ids and file keys so they pass
   * the shared checks.
   */
  private normalizeLegacyAnswers(
    questions: VacancyQuestion[],
    answers: Record<string, any>,
  ): Record<string, any> {
    const byText = new Map(questions.map((q) => [q.question_text, q]));
    const byId = new Map(questions.map((q) => [q.id, q]));
    const out: Record<string, any> = {};

    for (const [key, value] of Object.entries(answers)) {
      const question = byId.get(key) ?? byText.get(key);
      if (!question) {
        out[key] = value; // unknown keys are rejected by validateAnswers
        continue;
      }
      let normalized = value;
      if (
        question.type === QuestionType.FILE &&
        typeof value === 'string' &&
        !value.startsWith(FORM_FILE_PREFIX)
      ) {
        const idx = value.indexOf(`/${FORM_FILE_PREFIX}`);
        if (idx !== -1) normalized = value.slice(idx + 1).split('?')[0];
      }
      if (out[question.id] === undefined) out[question.id] = normalized;
    }
    return out;
  }

  async getMyApplications(userId: string) {
    return this.applicationsRepository.findByUser(userId);
  }

  async revokeApplication(userId: string, applicationId: string) {
    const application = await this.applicationsRepository.findByIdForUser(
      applicationId,
      userId,
    );

    if (!application) {
      throw new NotFoundException(ERROR_MESSAGES.APPLICATION_NOT_FOUND);
    }

    await this.applicationsRepository.remove(application);
    return { success: true };
  }

  async uploadApplicationFile(file: any) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    const fileBuffer = file.buffer || file.stream || file.data;
    if (!fileBuffer) {
      throw new BadRequestException('Invalid file format');
    }

    const uploadResponse = await this.storageService.uploadFile({
      fileName: file.originalname || 'application_file.pdf',
      fileBuffer: fileBuffer,
      contentType: file.mimetype || 'application/pdf',
      prefix: 'applications/',
      maxSize: ALLOWED_MAX_CV_SIZE,
      metadata: {
        uploadType: 'application',
        uploadedAt: new Date().toISOString(),
      },
    });

    return {
      url: uploadResponse.fileUrl,
      public_id: uploadResponse.fileKey,
    };
  }

  async uploadGuestCv(file: any) {
    if (!file) {
      throw new BadRequestException('CV file is required');
    }

    const fileBuffer = file.buffer || file.stream || file.data;
    if (!fileBuffer) {
      throw new BadRequestException('Invalid CV file format');
    }

    const uploadResponse = await this.storageService.uploadFile({
      fileName: file.originalname || 'cv.pdf',
      fileBuffer,
      contentType: file.mimetype || 'application/pdf',
      prefix: GUEST_CV_PREFIX,
      allowedTypes: ALLOWED_CV_TYPES,
      maxSize: ALLOWED_MAX_CV_SIZE,
      metadata: {
        uploadType: 'guest-cv',
        uploadedAt: new Date().toISOString(),
      },
    });

    return {
      url: uploadResponse.fileUrl,
      public_id: uploadResponse.fileKey,
    };
  }
}
