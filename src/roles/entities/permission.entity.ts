import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Role } from './role.entity';

/** Which portal shows the permission in the UI. Grouping only, never used for enforcement. */
export enum PermissionPortal {
  ADMIN = 'ADMIN',
  HR = 'HR',
  BOTH = 'BOTH',
}

// permissions never carry scope: the scope comes from the role assignment.
@Entity('permissions')
export class Permission {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Format resource:action or resource:sub:action
  @Column({ type: 'varchar', unique: true })
  key!: string;

  @Column({ type: 'varchar', nullable: true })
  description!: string | null;

  @Column({
    type: 'enum',
    enum: PermissionPortal,
    default: PermissionPortal.ADMIN,
  })
  portal!: PermissionPortal;

  /** Roles that bundle this permission (through `role_permissions`). */
  @ManyToMany(() => Role, (role) => role.permissions)
  roles!: Role[];

  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;
}
