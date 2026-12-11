import { QuestionType } from '../../recruitment/entities/vacancy-question.entity';
import { Event } from './event.entity';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('event_questions')
export class EventQuestion {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column('uuid') event_id!: string;
  @ManyToOne(() => Event, (e) => e.questions, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'event_id' })
  event!: Event;
  @Column({ type: 'text' }) question_text!: string;
  @Column({ type: 'enum', enum: QuestionType }) type!: QuestionType;
  @Column({ type: 'text', array: true, nullable: true }) options!:
    | string[]
    | null;
  @Column({ type: 'boolean', default: true }) is_required!: boolean;
  @Column({ type: 'int', default: 0 }) order!: number;
  @Column({ type: 'boolean', default: false })
  allow_multiple_selection!: boolean;
}
