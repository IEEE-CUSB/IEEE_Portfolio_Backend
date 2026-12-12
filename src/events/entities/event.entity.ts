import { User } from '../../users/entities/user.entity';
import {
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
import { EventRegistration } from './event-registration.entity';
import { EventImage } from './event-image.entity';

import { Category } from '../../categories/entities/category.entity';
import { EventQuestion } from './event-question.entity';
import { OrgUnit } from '../../org-units/entities/org-unit.entity';

@Entity('events')
@Index('IDX_events_org_unit_id', ['org_unit_id'])
export class Event {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', nullable: true })
  org_unit_id!: string | null;

  @ManyToOne(() => OrgUnit, {
    nullable: true,
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
  })
  @JoinColumn({
    name: 'org_unit_id',
    foreignKeyConstraintName: 'FK_events_org_unit',
  })
  orgUnit!: OrgUnit | null;

  @Column()
  title!: string;

  @Column({ type: 'varchar', nullable: true })
  image_url!: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_public_id!: string | null;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'uuid', nullable: true })
  category_id!: string | null;

  @ManyToOne(() => Category, (category) => category.events, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'category_id' })
  category!: Category | null;

  @Column()
  location!: string;

  @Column({ type: 'timestamp' })
  start_time!: Date;

  @Column({ type: 'timestamp' })
  end_time!: Date;

  @Column({ type: 'int' })
  capacity!: number;

  @Column({ type: 'timestamp' })
  registration_deadline!: Date;

  @Column('uuid')
  created_by!: string;

  @ManyToOne(() => User, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'created_by' })
  createdBy!: User;

  @OneToMany(() => EventRegistration, (registration) => registration.event)
  registrations!: EventRegistration[];

  @OneToMany(() => EventImage, (image) => image.event)
  images!: EventImage[];

  @Column({ default: true })
  is_published!: boolean;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @OneToMany(() => EventQuestion, (q) => q.event)
  questions!: EventQuestion[];

  @Column({ type: 'boolean', default: false })
  requires_approval!: boolean;
}
