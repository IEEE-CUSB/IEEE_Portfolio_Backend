import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Workshop } from 'src/workshops/entities/workshop.entity';
import { Instructor } from 'src/workshops/entities/instructor.entity';
import { WorkshopRegistration } from 'src/workshops/entities/workshop-registration.entity';
import { WorkshopImage } from 'src/workshops/entities/workshop-image.entity';
import { User } from 'src/users/entities/user.entity';
import { MediaModule } from 'src/media/media.module';
import { CategoriesModule } from 'src/categories/categories.module';
import { AdminInstructorsController } from './admin-instructors.controller';
import { AdminInstructorsService } from './admin-instructors.service';
import { AdminWorkshopsController } from './admin-workshops.controller';
import { AdminWorkshopsService } from './admin-workshops.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Workshop,
      Instructor,
      WorkshopRegistration,
      WorkshopImage,
      User,
    ]),
    MediaModule,
    CategoriesModule,
  ],
  controllers: [AdminInstructorsController, AdminWorkshopsController],
  providers: [AdminInstructorsService, AdminWorkshopsService],
  exports: [AdminInstructorsService, AdminWorkshopsService],
})
export class AdminWorkshopsModule {}
