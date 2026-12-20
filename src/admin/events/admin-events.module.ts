import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Event } from 'src/events/entities/event.entity';
import { EventImage } from 'src/events/entities/event-image.entity';
import { EventRegistration } from 'src/events/entities/event-registration.entity';
import { User } from 'src/users/entities/user.entity';
import { AdminEventsController } from './admin-events.controller';
import { AdminEventsService } from './admin-events.service';
import { EventQuestion } from 'src/events/entities/event-question.entity';
import { MailModule } from 'src/mail/mail.module';
import { OrgUnitsModule } from 'src/org-units/org-units.module';
import { RbacModule } from 'src/rbac/rbac.module';

@Module({
  imports: [
    MailModule,
    OrgUnitsModule,
    RbacModule,
    TypeOrmModule.forFeature([
      Event,
      EventImage,
      EventRegistration,
      User,
      EventQuestion,
    ]),
  ],
  controllers: [AdminEventsController],
  providers: [AdminEventsService],
  exports: [AdminEventsService],
})
export class AdminEventsModule {}
