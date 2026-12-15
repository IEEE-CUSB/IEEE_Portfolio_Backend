import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Workshop } from './entities/workshop.entity';
import { Instructor } from './entities/instructor.entity';
import { WorkshopRegistration } from './entities/workshop-registration.entity';
import { WorkshopImage } from './entities/workshop-image.entity';
import { WorkshopSession } from './entities/workshop-session.entity';
import { SessionAttendance } from './entities/session-attendance.entity';
import { InstructorsController } from './instructors.controller';
import { InstructorRepository } from './instructors.repository';
import { InstructorsService } from './instructors.service';
import { WorkshopsController } from './workshops.controller';
import { WorkshopsService } from './workshops.service';
import { WorkshopsRepository } from './workshops.repository';
import { WorkshopQuestion } from './entities/workshop-question.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Workshop,
      Instructor,
      WorkshopRegistration,
      WorkshopImage,
      WorkshopSession,
      SessionAttendance,
      WorkshopQuestion,
    ]),
  ],
  controllers: [InstructorsController, WorkshopsController],
  providers: [
    InstructorsService,
    WorkshopsService,
    WorkshopsRepository,
    InstructorRepository,
  ],
  exports: [
    InstructorsService,
    WorkshopsService,
    WorkshopsRepository,
    InstructorRepository,
  ],
})
export class WorkshopsModule {}
