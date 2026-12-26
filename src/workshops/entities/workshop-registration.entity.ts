import { User } from '../../users/entities/user.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import { Workshop } from './workshop.entity';
import { SessionAttendance } from './session-attendance.entity';

// export enum WorkshopRegistrationStatus {
//   PENDING = 'pending',
//   ACCEPTED = 'accepted',
//   REJECTED = 'rejected',
//   CANCELLED = 'cancelled',
//   ATTENDED = 'attended',
// }

import { RegistrationStatus } from '../../common/registrations/registration-status';
export { RegistrationStatus as WorkshopRegistrationStatus };

@Entity('workshop_registrations')
@Unique('UQ_workshop_registration_unique', ['workshop_id', 'user_id'])
export class WorkshopRegistration {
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
  workshop_id!: string;

  @ManyToOne(() => Workshop, (workshop) => workshop.registrations, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'workshop_id' })
  workshop!: Workshop;

  // @Column({
  //   type: 'enum',
  //   enum: WorkshopRegistrationStatus,
  //   default: WorkshopRegistrationStatus.PENDING,
  // })
  // status!: WorkshopRegistrationStatus;

  @Column({
    type: 'enum',
    enum: RegistrationStatus,
    default: RegistrationStatus.PENDING,
  })
  status!: RegistrationStatus;

  /** One row per session this participant was marked for. */
  @OneToMany(() => SessionAttendance, (attendance) => attendance.registration)
  attendance!: SessionAttendance[];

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
