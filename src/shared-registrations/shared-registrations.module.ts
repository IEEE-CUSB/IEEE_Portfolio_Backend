import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Event } from 'src/events/entities/event.entity';
import { EventRegistration } from 'src/events/entities/event-registration.entity';
import { Workshop } from 'src/workshops/entities/workshop.entity';
import { WorkshopRegistration } from 'src/workshops/entities/workshop-registration.entity';
import { AdminEventsModule } from 'src/admin/events/admin-events.module';
import { AdminWorkshopsModule } from 'src/admin/workshops/admin-workshops.module';
import { StorageModule } from 'src/storage/storage.module';
import { SharedRegistrationsService } from './shared-registrations.service';
import { SharedRegistrationsController } from './shared-registrations.controller';
import { AdminSharedRegistrationsController } from './admin-shared-registrations.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Event,
      EventRegistration,
      Workshop,
      WorkshopRegistration,
    ]),
    JwtModule.register({ secret: process.env.JWT_TOKEN_SECRET }),
    AdminEventsModule,
    AdminWorkshopsModule,
    StorageModule,
  ],
  controllers: [
    SharedRegistrationsController,
    AdminSharedRegistrationsController,
  ],
  providers: [SharedRegistrationsService],
})
export class SharedRegistrationsModule {}
