import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ApplyToVacancyDto } from './dto/apply-to-vacancy.dto';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { VacanciesRepository } from './vacancies.repository';
import { ApplicationsRepository } from './applications.repository';
import { UsersRepository } from '../users/users.repository';
import { MediaService } from '../media/media.service';
import { StorageService } from '../storage/storage.service';
import { JwtService } from '@nestjs/jwt';
import { ForbiddenException } from '@nestjs/common';
import { buildApplicationsWorkbook } from './applications-export.builder';
import { attachFileUrls } from 'src/common/forms/attach-file-urls';
import {
  FORM_FILE_PREFIX,
  validateAnswers,
} from 'src/common/forms/validate-answers';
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
      ...new Set(applications.map((application) => application.user_id)),
    ];
    const otherApplicationsByUser = new Map<
      string,
      {
        id: string;
        status: string;
        created_at: Date;
        vacancy: { id: string; title: string } | null;
      }[]
    >();
    for (const other of await this.applicationsRepository.findByUsers(
      userIds,
    )) {
      if (other.vacancy_id === payload.vacancyId) continue;
      const list = otherApplicationsByUser.get(other.user_id) ?? [];
      list.push({
        id: other.id,
        status: other.status,
        created_at: other.created_at,
        vacancy: other.vacancy
          ? { id: other.vacancy.id, title: other.vacancy.title }
          : null,
      });
      otherApplicationsByUser.set(other.user_id, list);
    }

    return {
      vacancy: { id: vacancy.id, title: vacancy.title },
      expiresAt: new Date(payload.exp * 1000).toISOString(),
      applications: applications.map((application) => ({
        id: application.id,
        status: application.status,
        created_at: application.created_at,
        extra_data: attachFileUrls(application.extra_data, (key) =>
          this.storageService.getFileUrl(key),
        ),
        other_applications:
          otherApplicationsByUser.get(application.user_id) ?? [],
        user: application.user
          ? {
              id: application.user.id,
              name: application.user.name,
              username: application.user.username,
              email: application.user.email,
              phone: application.user.phone,
              faculty: application.user.faculty,
              university: application.user.university,
              academic_year: application.user.academic_year,
              major: application.user.major,
              bio: application.user.bio,
              has_cv: Boolean(application.user.cv_file_key),
            }
          : null,
      })),
    };
  }

  async getSharedApplicationCv(token: string, applicationId: string) {
    const payload = await this.verifyApplicationShare(token);
    const application =
      await this.applicationsRepository.findByIdWithUser(applicationId);
    if (!application || application.vacancy_id !== payload.vacancyId) {
      throw new NotFoundException('Application not found');
    }
    if (!application.user?.cv_file_key) {
      throw new NotFoundException('CV not found');
    }
    return this.storageService.getFile(application.user.cv_file_key);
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
    userId: string,
    vacancyId: string,
    dto: ApplyToVacancyDto,
  ) {
    const user = await this.usersRepository.findById(userId);
    if (!user?.cv_file_key) {
      throw new BadRequestException(
        'You must upload your CV in your profile before applying.',
      );
    }

    const vacancy = await this.vacanciesRepository.findById(vacancyId);
    if (!vacancy) {
      throw new NotFoundException(ERROR_MESSAGES.VACANCY_NOT_FOUND);
    }

    if (!vacancy.is_open) {
      throw new BadRequestException(ERROR_MESSAGES.VACANCY_CLOSED);
    }

    const existingApplication =
      await this.applicationsRepository.findByUserAndVacancy(userId, vacancyId);

    if (existingApplication) {
      throw new BadRequestException(ERROR_MESSAGES.ALREADY_APPLIED);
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
    });

    return this.applicationsRepository.save(application);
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
}
