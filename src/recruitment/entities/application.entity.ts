import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Vacancy } from './vacancy.entity';

@Entity('applications')
export class Application {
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
  vacancy_id!: string;

  @ManyToOne(() => Vacancy, (vacancy) => vacancy.applications, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vacancy_id' })
  vacancy!: Vacancy;

  @Column({
    type: 'enum',
    enum: ['PENDING', 'ACCEPTED', 'REJECTED'],
    default: 'PENDING',
  })
  status!: 'PENDING' | 'ACCEPTED' | 'REJECTED';

  @Column({ type: 'jsonb', nullable: true })
  extra_data!: Record<string, any> | null;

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

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
