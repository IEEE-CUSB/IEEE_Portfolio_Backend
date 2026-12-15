import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Workshop } from './workshop.entity';
import { SessionAttendance } from './session-attendance.entity';

/**
 * Lifecycle of one session:
 * SCHEDULED -> OPEN (attendance can be taken) -> CLOSED, or CANCELLED at any point.
 */
export enum WorkshopSessionStatus {
  SCHEDULED = 'SCHEDULED',
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
}

// there is a trigger for seeison attedance check workshop
// requires that the regestration and the session belong to same workshop

/** One meeting of a workshop (a workshop has many sessions). */
@Entity('workshop_sessions')
@Check('CHK_workshop_sessions_time_range', `"ends_at" > "starts_at"`)
@Index('IDX_workshop_sessions_workshop_starts', ['workshop_id', 'starts_at'])
export class WorkshopSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  workshop_id!: string;

  /** Deleting a workshop deletes its sessions. */
  //workshop can have many sessions
  @ManyToOne(() => Workshop, (workshop) => workshop.sessions, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'workshop_id' })
  workshop!: Workshop;

  @Column({ type: 'varchar' })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  /** Falls back to the workshop's location when null. */
  @Column({ type: 'varchar', nullable: true })
  location!: string | null;

  @Column({ type: 'timestamptz' })
  starts_at!: Date;

  @Column({ type: 'timestamptz' })
  ends_at!: Date;

  @Column({
    type: 'enum',
    enum: WorkshopSessionStatus,
    default: WorkshopSessionStatus.SCHEDULED,
  })
  status!: WorkshopSessionStatus;

  //session can have many attendances (the fk is in session-attendance entity)
  @OneToMany(() => SessionAttendance, (attendance) => attendance.session)
  attendance!: SessionAttendance[];

  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at!: Date;
}
