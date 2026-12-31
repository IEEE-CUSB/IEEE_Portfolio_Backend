import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Category } from '../../categories/entities/category.entity';
import { Role } from './role.entity';
import { OrgUnit } from '../../org-units/entities/org-unit.entity';

/**
 * "User X holds role R at org unit U", optionally for every unit below U and
 * optionally narrowed to the committees of one category.
 *
 * A user's permissions = the union of every *active* assignment
 * (starts_at <= now AND (ends_at IS NULL OR ends_at > now)). Default is deny.
 *
 * Database rules (see migration AddPermissionsAndRoleAssignments):
 *  - category_id needs inherit_down = true                      (CHECK below)
 *  - ends_at must be after starts_at                           (CHECK below)
 * A category grant must sit on a BRANCH or SOCIETY unit	Trigger
 * The category must be of type COMMITTEE	Trigger
 * A category in use can't have its type changed	Trigger on categories *    (needs other tables, so a trigger enforces it)
 */
@Entity('role_assignments')
// @Check(
//   'CHK_role_assignments_category_inherit',
//   `"category_id" IS NULL OR "inherit_down" = true`,
// )
@Check(
  'CHK_role_assignments_dates', //constraint in sql
  `"ends_at" IS NULL OR "ends_at" > "starts_at"`,
)
@Index('IDX_role_assignments_user', ['user_id'])
@Index('IDX_role_assignments_org_unit', ['org_unit_id'])
export class RoleAssignment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;
  ///////////// user (Many to One)
  @Column('uuid')
  user_id!: string;
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;
  ///////////// role (Many to One)
  @Column('uuid')
  role_id!: string;
  @ManyToOne(() => Role, (role) => role.assignments, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'role_id' })
  role!: Role;

  /**
   * Scope of the grant (FK to org_units).
   */
  @Column('uuid')
  org_unit_id!: string;
  @ManyToOne(() => OrgUnit, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'org_unit_id',
    foreignKeyConstraintName: 'FK_role_assignments_org_unit',
  })
  org_unit!: OrgUnit;

  /** true = also covers every descendant unit (society -> its committees). */
  @Column({ type: 'boolean', default: false })
  inherit_down!: boolean;

  /**
   * Optional category filter: only committees of this category under org_unit_id
   * (e.g. a Webmaster = Section Supervisor at the Branch, category "IT").
   */
  // @Column({ type: 'uuid', nullable: true })
  // category_id!: string | null;
  // @ManyToOne(() => Category, { nullable: true, onDelete: 'RESTRICT' })
  // @JoinColumn({ name: 'category_id' })
  // category!: Category | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  starts_at!: Date;

  /** null = never expires. */
  @Column({ type: 'timestamptz', nullable: true })
  ends_at!: Date | null;

  /** Who granted it. null for rows created by a migration or by the system. */
  @Column({ type: 'uuid', nullable: true })
  granted_by!: string | null;
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'granted_by' })
  grantedBy!: User | null;
  ///////////////////////
  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;
}
