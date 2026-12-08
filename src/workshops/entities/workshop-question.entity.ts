import { QuestionType } from '../../recruitment/entities/vacancy-question.entity';
import { Workshop } from './workshop.entity';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('workshop_questions')
export class WorkshopQuestion {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column('uuid') workshop_id!: string;
  @ManyToOne(() => Workshop, (e) => e.questions, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'workshop_id' })
  workshop!: Workshop;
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
