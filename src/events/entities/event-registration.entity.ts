import { User } from '../../users/entities/user.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import { Event } from './event.entity';

// export enum EventRegistrationStatus {
//   REGISTERED = 'registered',
//   CANCELLED = 'cancelled',
//   ATTENDED = 'attended',
//   WAITLISTED = 'waitlisted',
// }

import { RegistrationStatus } from '../../common/registrations/registration-status';
export { RegistrationStatus as EventRegistrationStatus };

@Entity('event_registrations')
@Unique('UQ_event_registration_unique', ['event_id', 'user_id'])
export class EventRegistration {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', nullable: true })
  user_id!: string | null;

  @ManyToOne(() => User, {
    nullable: true,
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user!: User | null;

  @Column('uuid')
  event_id!: string;

  @ManyToOne(() => Event, (event) => event.registrations, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'event_id' })
  event!: Event;

  @Column({
    type: 'enum',
    enum: RegistrationStatus,
    default: RegistrationStatus.ACCEPTED,
  })
  status!: RegistrationStatus;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @Column({ type: 'jsonb', nullable: true })
  answers!: Record<string, any> | null;

  @Column({ type: 'varchar', nullable: true })
  guest_name!: string | null;

  @Column({ type: 'varchar', nullable: true })
  guest_email!: string | null;

  @Column({ type: 'varchar', nullable: true })
  guest_phone!: string | null;

  @Column({ type: 'varchar', nullable: true })
  guest_university!: string | null;

  @Column({ type: 'varchar', nullable: true })
  guest_faculty!: string | null;

  @Column({ type: 'int', nullable: true })
  guest_academic_year!: number | null;

  @Column({ type: 'varchar', nullable: true })
  guest_major!: string | null;

  @Column({ type: 'varchar', nullable: true })
  guest_cv_file_key!: string | null;
}
