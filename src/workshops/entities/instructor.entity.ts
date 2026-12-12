import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Workshop } from './workshop.entity';
import { OrgUnit } from '../../org-units/entities/org-unit.entity';

@Entity('instructors')
@Index('IDX_instructors_org_unit_id', ['org_unit_id'])
export class Instructor {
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
    foreignKeyConstraintName: 'FK_instructors_org_unit',
  })
  orgUnit!: OrgUnit | null;

  @Column()
  name!: string;

  @Column({ type: 'text', nullable: true })
  bio!: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_url!: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_public_id!: string | null;

  @ManyToMany(() => Workshop, (workshop) => workshop.instructors)
  workshops!: Workshop[];

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
