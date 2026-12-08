import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Society } from './society.entity';
import { Committee } from '../../committees/entities/committee.entity';

export enum OrgUnitType {
  BRANCH = 'branch',
  SOCIETY = 'society',
  COMMITTEE = 'committee',
}

@Entity('org_units')
@Check('CHK_org_units_depth_range', '"depth" >= 1 AND "depth" <= 3')
@Check(
  'CHK_org_units_root_consistency',
  '("parent_id" IS NULL AND "depth" = 1 AND "type" = \'branch\') OR ("parent_id" IS NOT NULL AND "depth" > 1 AND "type" <> \'branch\')',
)
@Index('UQ_org_units_single_branch', ['type'], {
  unique: true,
  where: '"parent_id" IS NULL',
})
export class OrgUnit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  slug!: string;

  @Column({ type: 'enum', enum: OrgUnitType })
  type!: OrgUnitType;

  @Column({ type: 'uuid', nullable: true })
  parent_id!: string | null;

  @ManyToOne(() => OrgUnit, (unit) => unit.children, {
    nullable: true,
    onUpdate: 'CASCADE',
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'parent_id' })
  parent!: OrgUnit | null;

  @OneToMany(() => OrgUnit, (unit) => unit.parent)
  children!: OrgUnit[];

  @Column({ type: 'int' })
  depth!: number;

  @OneToOne(() => Society, (society) => society.orgUnit)
  society?: Society;

  @OneToOne(() => Committee, (committee) => committee.orgUnit)
  committee?: Committee;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
