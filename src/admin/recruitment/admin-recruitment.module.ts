import { Module } from '@nestjs/common';
import { StorageModule } from '../../storage/storage.module';
import { RecruitmentModule } from '../../recruitment/recruitment.module';
import { AdminRecruitmentController } from './admin-recruitment.controller';
import { AdminRecruitmentService } from './admin-recruitment.service';
import { SharedApplicationDecisionController } from './shared-application-decision.controller';
import { MailModule } from '../../mail/mail.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VacancyQuestion } from 'src/recruitment/entities/vacancy-question.entity';
import { OrgUnitsModule } from 'src/org-units/org-units.module';
import { RbacModule } from 'src/rbac/rbac.module';
@Module({
  // Vacancy/Application repositories come from the non-admin module so both
  // sides share one query surface per entity.
  imports: [
    RecruitmentModule,
    OrgUnitsModule,
    RbacModule,
    StorageModule,
    MailModule,

    TypeOrmModule.forFeature([VacancyQuestion]),
  ],

  controllers: [
    AdminRecruitmentController,
    SharedApplicationDecisionController,
  ],
  providers: [AdminRecruitmentService],
  exports: [AdminRecruitmentService],
})
export class AdminRecruitmentModule {}
