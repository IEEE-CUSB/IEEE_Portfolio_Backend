import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// Relative paths: the TypeORM CLI does not resolve the "src/..." alias.
import { User } from '../../users/entities/user.entity';
import { OrgUnit } from '../../org-units/entities/org-unit.entity';

export enum MembershipStatus {
  ACTIVE = 'ACTIVE',
  ENDED = 'ENDED',
}

export enum MembershipSource {
  BOARD = 'board',
  COMMITTEE_MEMBERS = 'committee_members',
}

@Entity('memberships')
@Index('IDX_memberships_user_org', ['user_id', 'org_unit_id'])
@Index('IDX_memberships_org_unit', ['org_unit_id'])
@Index('UQ_memberships_source', ['source_table', 'source_id'], { unique: true })
@Check('CHK_memberships_term', '"ends_at" >= "starts_at"')
export class Membership {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Null for people who have no account.
  @Column({ type: 'uuid', nullable: true })
  user_id!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user!: User | null;

  @Column({ type: 'uuid' })
  org_unit_id!: string;

  @ManyToOne(() => OrgUnit, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'org_unit_id' })
  org_unit!: OrgUnit;

  @Column({ type: 'varchar', length: 100 })
  position!: string;

  @Column({
    type: 'enum',
    enum: MembershipStatus,
    enumName: 'membership_status_enum',
    default: MembershipStatus.ACTIVE,
  })
  status!: MembershipStatus;

  @Column({ type: 'timestamptz', nullable: true })
  starts_at!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  ends_at!: Date | null;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email!: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_url!: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_public_id!: string | null;

  @Column({ type: 'text', nullable: true })
  bio!: string | null;

  @Column({ type: 'varchar', nullable: true })
  linkedin!: string | null;

  @Column({ type: 'varchar', nullable: true })
  github!: string | null;

  @Column({ type: 'varchar', nullable: true })
  twitter!: string | null;

  @Column({ type: 'int', nullable: true })
  display_order!: number | null;

  // Old table and row this was copied from. Both null for new memberships.
  @Column({ type: 'varchar', length: 50, nullable: true })
  source_table!: MembershipSource | null;

  @Column({ type: 'uuid', nullable: true })
  source_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator!: User | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at!: Date;
}
