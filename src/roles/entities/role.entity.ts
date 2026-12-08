import { User } from '../../users/entities/user.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Permission } from './permission.entity';
import { RoleAssignment } from './role-assignment.entity';

/**
 * LEGACY: the four original roles, still used by `users.role_id`, AdminMiddleware
 * and SuperAdminGuard. Kept until phase 5. New roles are rows, not enum values.
 */
export enum RoleName {
  SUPER_ADMIN = 'Super Admin',
  ADMIN = 'Admin',
  FACULTY_MEMBER = 'Faculty Member',
  VISITOR = 'Visitor',
}

@Entity('roles')
export class Role {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Was an enum; now plain text
  @Column({ unique: true, type: 'varchar' })
  name!: string;

  @Column({ nullable: true })
  description!: string;

  // System roles cannot be deleted.
  @Column({ type: 'boolean', default: false })
  is_system!: boolean;

  /** LEGACY: users whose single `role_id` points here. */
  @OneToMany(() => User, (user) => user.role)
  users!: User[];

  /** The permissions this role bundles. */
  @ManyToMany(() => Permission, (permission) => permission.roles)
  @JoinTable({
    name: 'role_permissions',
    joinColumn: { name: 'role_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'permission_id', referencedColumnName: 'id' },
  })
  permissions!: Permission[];
  // one rule can appear in many role assignments
  @OneToMany(() => RoleAssignment, (assignment) => assignment.role)
  assignments!: RoleAssignment[];

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
