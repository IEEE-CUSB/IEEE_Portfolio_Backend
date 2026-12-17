import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum AuditAction {
  GRANT = 'GRANT',
  REVOKE = 'REVOKE',
  ESCALATION_DENIED = 'ESCALATION_DENIED',
}

@Entity('audit_log')
@Index('IDX_audit_log_actor', ['actor_id'])
@Index('IDX_audit_log_target_user', ['target_user_id'])
@Index('IDX_audit_log_created_at', ['created_at'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 40 })
  action!: AuditAction;

  /** Who did it (or tried to). */
  @Column({ type: 'uuid', nullable: true })
  actor_id!: string | null;

  /** The user who received or lost the role. */
  @Column({ type: 'uuid', nullable: true })
  target_user_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  role_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  org_unit_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  assignment_id!: string | null;

  /** Extra context: inheritDown, dates, role name, and for denials the reason. */
  @Column({ type: 'jsonb', nullable: true })
  details!: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;
}