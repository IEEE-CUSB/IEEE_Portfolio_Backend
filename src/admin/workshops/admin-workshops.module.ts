import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Workshop } from 'src/workshops/entities/workshop.entity';
import { Instructor } from 'src/workshops/entities/instructor.entity';
import { WorkshopRegistration } from 'src/workshops/entities/workshop-registration.entity';
import { WorkshopImage } from 'src/workshops/entities/workshop-image.entity';
import { User } from 'src/users/entities/user.entity';
import { MediaModule } from 'src/media/media.module';
import { AdminInstructorsController } from './admin-instructors.controller';
import { AdminInstructorsService } from './admin-instructors.service';
import { AdminWorkshopsController } from './admin-workshops.controller';
import { AdminWorkshopsService } from './admin-workshops.service';
import { WorkshopQuestion } from 'src/workshops/entities/workshop-question.entity';
import { MailModule } from 'src/mail/mail.module';
import { OrgUnitsModule } from 'src/org-units/org-units.module';
import { RbacModule } from 'src/rbac/rbac.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Workshop,
      Instructor,
      WorkshopRegistration,
      WorkshopImage,
      User,
      WorkshopQuestion,
    ]),
    MediaModule,
    MailModule,
    OrgUnitsModule,
    RbacModule,
  ],
  controllers: [AdminInstructorsController, AdminWorkshopsController],
  providers: [AdminInstructorsService, AdminWorkshopsService],
  exports: [AdminInstructorsService, AdminWorkshopsService],
})
export class AdminWorkshopsModule {}
