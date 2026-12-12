import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AwardSource } from '../enums/award-source.enum';
import { OrgUnit } from '../../org-units/entities/org-unit.entity';

@Entity('awards')
@Index('IDX_awards_org_unit_id', ['org_unit_id'])
export class Award {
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
    foreignKeyConstraintName: 'FK_awards_org_unit',
  })
  orgUnit!: OrgUnit | null;

  @Column({ type: 'varchar', nullable: true })
  image_url!: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_public_id!: string | null;

  @Column()
  title!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'int', array: true, default: [] })
  years!: number[];

  @Column({ type: 'jsonb', nullable: true })
  details!: any;

  @Column({ type: 'enum', enum: AwardSource, default: AwardSource.GLOBAL })
  source!: AwardSource;

  @Column({ type: 'int' })
  won_count!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
