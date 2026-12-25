import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { EventsRepository } from './events.repository';
import { EventRegistrationsRepository } from './event-registrations.repository';
import { Event } from './entities/event.entity';
import { EventRegistration } from './entities/event-registration.entity';
import { EventImage } from './entities/event-image.entity';
import { EventQuestion } from './entities/event-question.entity';
import { EventSpeaker } from './entities/event-speaker.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Event,
      EventRegistration,
      EventImage,
      EventQuestion,
      EventSpeaker,
    ]),
  ],
  controllers: [EventsController],
  providers: [EventsService, EventsRepository, EventRegistrationsRepository],
  exports: [EventsService, EventsRepository, EventRegistrationsRepository],
})
export class EventsModule {}
