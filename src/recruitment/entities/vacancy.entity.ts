import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Application } from './application.entity';

import { Category } from '../../categories/entities/category.entity';
import { VacancyQuestion } from './vacancy-question.entity';
import { Society } from '../enums/society.enum';
import { OrgUnit } from '../../org-units/entities/org-unit.entity';

@Entity('vacancies')
@Index('IDX_vacancies_org_unit_id', ['org_unit_id'])
export class Vacancy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', nullable: true })
  org_unit_id!: string | null;

  @ManyToOne(() => OrgUnit, {
    nullable: true,
    onUpdate: 'CASCADE',
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'org_unit_id',
    foreignKeyConstraintName: 'FK_vacancies_org_unit',
  })
  orgUnit!: OrgUnit | null;

  @Column()
  title!: string;

  @Column({ type: 'varchar', nullable: true })
  image_url!: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_public_id!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ default: false })
  is_open!: boolean;

  @Column({ type: 'uuid', nullable: true })
  category_id!: string | null;

  @ManyToOne(() => Category, (category) => category.vacancies, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'category_id' })
  category!: Category | null;

  @OneToMany(() => Application, (application) => application.vacancy)
  applications!: Application[];

  @OneToMany(() => VacancyQuestion, (question) => question.vacancy, {
    cascade: true,
  })
  questions!: VacancyQuestion[];

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  // TODO: derive society from org_unit_id to avoid maintaining two sources of truth.
  @Column({ type: 'enum', enum: Society, nullable: true })
  society!: Society | null;
}
