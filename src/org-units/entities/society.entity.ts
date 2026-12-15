import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { OrgUnit } from './org-unit.entity';

@Entity('societies')
export class Society {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', unique: true })
  org_unit_id: string;

  @OneToOne(() => OrgUnit, (orgUnit) => orgUnit.society, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'org_unit_id' })
  orgUnit: OrgUnit;

  @Column({ type: 'varchar', length: 30, unique: true })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
