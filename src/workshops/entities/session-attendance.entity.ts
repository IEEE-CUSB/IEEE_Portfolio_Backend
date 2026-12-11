import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { WorkshopSession } from './workshop-session.entity';
import { WorkshopRegistration } from './workshop-registration.entity';

export enum SessionAttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  LATE = 'LATE',
  EXCUSED = 'EXCUSED',
}

/**
 * Attendance of one registered participant at one session.
 * Linked to the registration (not the user) so only registered people can attend.
 * The DB also checks that the registration belongs to the session's workshop.
 */
@Entity('session_attendance')
@Unique('UQ_session_attendance_session_registration', [
  'session_id',
  'registration_id',
])
@Index('IDX_session_attendance_registration', ['registration_id'])
export class SessionAttendance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  session_id!: string;
  ///////////////////////////
  @ManyToOne(() => WorkshopSession, (session) => session.attendance, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'session_id' })
  session!: WorkshopSession;
  ///////////////////////////
  @Column('uuid')
  registration_id!: string;
  /** Removing a registration removes its attendance rows. */
  @ManyToOne(
    () => WorkshopRegistration,
    (registration) => registration.attendance,
    {
      nullable: false,
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({ name: 'registration_id' })
  registration!: WorkshopRegistration;
  ///////////////////////////
  @Column({
    type: 'enum',
    enum: SessionAttendanceStatus,
    default: SessionAttendanceStatus.PRESENT,
  })
  status!: SessionAttendanceStatus;

  /** When the participant checked in (null when marked ABSENT / EXCUSED). */
  @Column({ type: 'timestamptz', nullable: true })
  checked_in_at!: Date | null;

  /** Who took the attendance (instructor / committee member). */
  @Column({ type: 'uuid', nullable: true })
  marked_by!: string | null;
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'marked_by' })
  markedBy!: User | null;
  ////////////////////////////////

  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at!: Date;
}
