import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Event } from 'src/events/entities/event.entity';
import { EventImage } from 'src/events/entities/event-image.entity';
import { EventRegistration } from 'src/events/entities/event-registration.entity';
import { User } from 'src/users/entities/user.entity';
import { AdminEventsController } from './admin-events.controller';
import { AdminEventsService } from './admin-events.service';
import { EventQuestion } from 'src/events/entities/event-question.entity';
import { EventSpeaker } from 'src/events/entities/event-speaker.entity';
import { MailModule } from 'src/mail/mail.module';
import { StorageModule } from 'src/storage/storage.module';

@Module({
  imports: [
    MailModule,
    StorageModule,
    TypeOrmModule.forFeature([
      Event,
      EventImage,
      EventRegistration,
      User,
      EventQuestion,
      EventSpeaker,
    ]),
  ],
  controllers: [AdminEventsController],
  providers: [AdminEventsService],
  exports: [AdminEventsService],
})
export class AdminEventsModule {}
